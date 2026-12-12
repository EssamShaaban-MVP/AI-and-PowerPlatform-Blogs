// End-to-end local test for the newsletter (Sender.net) features of the engagement Worker. Nothing leaves this
// machine: Sender.net is replaced by a mock of the documented API v2 endpoints (127.0.0.1:8796) and the website by a
// mock serving /newsletter-feed.json and article pages (127.0.0.1:8797). No email is sent anywhere.
//   Phase 1  newsletter enabled, no postal address   (subscribe, confirm, unsubscribe, publish safety, admin)
//   Phase 2  postal address configured               (campaign sending, retries, quota guards)
//   Phase 3  newsletter disabled                     (every endpoint inert)
// Usage (from the repo root, after `npm run build`):  node engagement/test/newsletter.mjs
import { spawn, spawnSync } from 'node:child_process';
import { generateKeyPairSync, createSign, createHmac, randomUUID, randomBytes, webcrypto } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(here, '..');
const repo = path.resolve(workerDir, '..');
const API = 'http://127.0.0.1:8787';
const ADMIN = `${API}/admin`;
const SITE_ORIGIN = 'http://localhost:4321';
const MOCK_SITE = 'http://127.0.0.1:8797';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const TEAM = 'dev.cloudflareaccess.test', AUD = 'dev-audience', ADMIN_EMAIL = 'admin@example.test';
const TOKEN = 'test-sender-token-' + randomBytes(8).toString('hex');
const NL_SECRET = randomBytes(32).toString('base64url');
const PUB_SECRET = randomBytes(32).toString('base64url');
const GROUP = 'g_web';
const ADDRESS = 'Example Street 1, 00000 Testville, Testland (test value)';

// ---------- results ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const group = name => console.log(`\n## ${name}`);
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail !== '' ? `  -> ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}
async function until(fn, ms = 6000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(100); } return false; }

// ---------- Access token ----------
const b64u = b => Buffer.from(b).toString('base64url');
const key = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...key.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64u(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }))}.${b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, email: ADMIN_EMAIL, sub: 'u1', iat: now, nbf: now - 5, exp: now + 3600 }))}`;
  return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(key.privateKey).toString('base64url')}`;
}
const adminToken = jwt();
let csrf = '';

// ---------- http ----------
async function req(url, { method = 'GET', body, headers = {}, origin = SITE_ORIGIN, raw, ua = UA } = {}) {
  const h = { ...(ua ? { 'User-Agent': ua } : {}), ...headers };
  if (origin) h.Origin = origin;
  if ((body !== undefined || raw !== undefined) && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const res = await fetch(url, { method, headers: h, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, data, text };
}
const pub = (p, o) => req(API + p, o);
const admin = (p, o = {}) => req(ADMIN + p, { origin: o.method && o.method !== 'GET' ? API : null, ...o, headers: { 'Cf-Access-Jwt-Assertion': adminToken, ...(o.method && o.method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}), ...(o.headers || {}) } });
const subscribeBody = (email, extra = {}) => ({ email, consent: true, source: 'home', turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX', submissionId: randomUUID(), ...extra });
function signPublish(body, { ts = Math.floor(Date.now() / 1000), nonce = randomBytes(18).toString('base64url'), secret = PUB_SECRET } = {}) {
  const raw = JSON.stringify(body);
  return { raw, headers: { 'X-Newsletter-Timestamp': String(ts), 'X-Newsletter-Nonce': nonce, 'X-Newsletter-Signature': createHmac('sha256', secret).update(`${ts}.${nonce}.${raw}`).digest('hex') }, nonce };
}
const publish = (body = { ref: 'a'.repeat(40) }, opts) => { const s = signPublish(body, opts); return pub('/v1/newsletter/publish', { method: 'POST', raw: s.raw, headers: s.headers, origin: null, ua: 'essamshaaban-newsletter-workflow/1' }); };

// ---------- mock Sender.net API (documented v2 endpoints only) ----------
const S = { subs: new Map(), campaigns: new Map(), messages: [], dropped: [], calls: [], idem: new Map(), fail: {}, seq: 100, groupActiveOverride: null };
const subJson = s => ({ id: s.id, email: s.email, created: s.created, status: { email: s.status, temail: s.temail }, unsubscribed_at: s.unsubAt ?? (s.status === 'unsubscribed' ? s.created : null), bounced_at: s.status === 'bounced' ? s.created : null, subscriber_tags: [...s.groups].map(g => ({ id: g, title: 'Website subscribers' })) });
const addSub = (email, status = 'active', groups = [GROUP], temail = 'active') => S.subs.set(email, { id: 's' + (S.seq++), email, status, temail, groups: new Set(groups), created: '2026-12-01 10:00:00' });
const GROUPS = new Map([[GROUP, 'Website subscribers'], ['g_other', 'Other list']]);
const groupInfo = (gid = GROUP) => {
  const members = [...S.subs.values()].filter(s => s.groups.has(gid));
  const active = members.filter(s => s.status === 'active').length;
  return { id: gid, title: GROUPS.get(gid), recipient_count: members.length, active_subscribers: gid === GROUP ? (S.groupActiveOverride ?? active) : active, unsubscribed_count: members.filter(s => s.status === 'unsubscribed').length, bounced_count: members.filter(s => s.status === 'bounced').length };
};
const senderMock = http.createServer(async (q, s) => {
  let raw = ''; for await (const c of q) raw += c;
  const u = new URL(q.url, 'http://x'); const p = u.pathname.replace(/^\/v2/, ''); const m = q.method;
  const body = raw ? JSON.parse(raw) : undefined;
  S.calls.push({ m, p, q: u.search, body, idem: q.headers['idempotency-key'] ?? null });
  const send = (code, data) => { s.writeHead(code, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(data)); };
  if (q.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { message: 'Unauthenticated.' });
  const f = S.fail[`${m} ${p.replace(/\/[^/]+$/, '/:id')}`] ?? S.fail[`${m} ${p}`];
  if (f === 500) return send(500, { message: 'Server Error' });
  let mm;
  if (m === 'GET' && (mm = p.match(/^\/subscribers\/(.+)$/))) { const x = S.subs.get(decodeURIComponent(mm[1])); return x ? send(200, { data: subJson(x) }) : send(404, { message: 'Not found' }); }
  if (m === 'POST' && p === '/subscribers') {
    const x = S.subs.get(body.email);
    if (x) { for (const g of body.groups ?? []) x.groups.add(g); } else addSub(body.email, 'active', body.groups ?? []);
    return send(200, { success: true, message: 'Subscriber created', data: subJson(S.subs.get(body.email)) });
  }
  if (m === 'POST' && (mm = p.match(/^\/subscribers\/groups\/(.+)$/))) { for (const e of body.subscribers) S.subs.get(e)?.groups.add(mm[1]); return send(200, { success: true, message: { subscribers_added_to_group: body.subscribers, non_existing_subscribers: [] } }); }
  if (m === 'PATCH' && (mm = p.match(/^\/subscribers\/(.+)$/))) {
    const x = S.subs.get(decodeURIComponent(mm[1])); if (!x) return send(404, { message: 'Not found' });
    if (body.subscriber_status === 'ACTIVE' && S.refuseReactivate) return send(422, { message: 'The subscriber cannot be reactivated.' });
    if (body.subscriber_status) x.status = body.subscriber_status.toLowerCase();
    // Worst case modelled: unsubscribing without stating the transactional channel unsubscribes that channel too.
    if (body.transactional_email_status) x.temail = body.transactional_email_status.toLowerCase();
    else if (body.subscriber_status === 'UNSUBSCRIBED') x.temail = 'unsubscribed';
    for (const g of body.groups ?? []) x.groups.add(g);
    return send(200, { success: true, message: 'Success', data: [] });
  }
  if (m === 'DELETE' && p === '/subscribers') { for (const e of body.subscribers) S.subs.delete(e); return send(200, { message: 'Selected subscribers will be deleted shortly', delete_instance: 'd1' }); }
  if (m === 'GET' && (mm = p.match(/^\/groups\/([^/]+)$/))) return GROUPS.has(mm[1]) ? send(200, { data: groupInfo(mm[1]) }) : send(404, { message: 'Not found' });
  if (m === 'GET' && p === '/groups') return send(200, { data: [...GROUPS.keys()].map(groupInfo), meta: { total: GROUPS.size } });
  if (m === 'POST' && p === '/groups') { const id = 'g' + (S.seq++); GROUPS.set(id, body.title); return send(200, { success: true, data: groupInfo(id) }); }
  if (m === 'GET' && (mm = p.match(/^\/groups\/([^/]+)\/subscribers$/)) && GROUPS.has(mm[1])) {
    const page = Number(u.searchParams.get('page') || 1), limit = Number(u.searchParams.get('limit') || 10);
    // Modelled on Sender.net: the group listing omits contacts that are not active (they still carry the group).
    const all = [...S.subs.values()].filter(x => x.groups.has(mm[1]) && x.status === 'active');
    return send(200, { data: all.slice((page - 1) * limit, page * limit).map(subJson), meta: { current_page: page, last_page: Math.max(1, Math.ceil(all.length / limit)), total: all.length, per_page: limit } });
  }
  if (m === 'GET' && p === '/subscribers') {
    const page = Number(u.searchParams.get('page') || 1), limit = Number(u.searchParams.get('limit') || 10);
    const all = [...S.subs.values()];
    return send(200, { data: all.slice((page - 1) * limit, page * limit).map(subJson), meta: { current_page: page, last_page: Math.max(1, Math.ceil(all.length / limit)), total: all.length, per_page: limit } });
  }
  if (m === 'POST' && p === '/campaigns') { const id = 'c' + (S.seq++); S.campaigns.set(id, { id, ...body, status: 'DRAFT', sends: 0 }); return send(200, { success: true, message: 'Campaign created', data: { id, status: 'DRAFT' } }); }
  if (m === 'GET' && p === '/campaigns') { const st = u.searchParams.get('status'); const list = [...S.campaigns.values()].filter(c => !st || c.status === st); return send(200, { data: list.map(c => ({ id: c.id, title: c.title, subject: c.subject, status: c.status, sent_count: c.status === 'SENT' ? c.recipients : 0, opens: 1, clicks: 1, bounces_count: 0, recipient_count: c.recipients ?? 0 })), meta: { current_page: 1, last_page: 1, total: list.length } }); }
  if (m === 'GET' && (mm = p.match(/^\/campaigns\/([^/]+)$/))) { const c = S.campaigns.get(mm[1]); return c ? send(200, { data: { id: c.id, title: c.title, subject: c.subject, status: c.status, sent_count: c.status === 'SENT' ? c.recipients : 0, opens: 2, clicks: 1, bounces_count: 0, recipient_count: c.recipients ?? 0 } }) : send(404, { message: 'Not found' }); }
  if (m === 'POST' && (mm = p.match(/^\/campaigns\/([^/]+)\/send$/))) {
    const c = S.campaigns.get(mm[1]); if (!c) return send(404, {});
    if (f === 'send-then-fail') { c.status = 'SENT'; c.sends++; c.recipients = groupInfo().active_subscribers; return send(502, { message: 'Bad gateway' }); }
    c.status = 'SENT'; c.sends++; c.recipients = groupInfo().active_subscribers; return send(200, { success: true, message: 'Campaign started to send' });
  }
  if (m === 'GET' && (mm = p.match(/^\/campaigns\/([^/]+)\/(unsubscribes|hard_bounces|soft_bounces|complaints)$/))) return send(200, { data: [], meta: { total: mm[2] === 'unsubscribes' ? 1 : 0 } });
  if (m === 'POST' && p === '/message/send') {
    const k = q.headers['idempotency-key'];
    if (k && S.idem.has(k)) return send(200, S.idem.get(k));
    const r = { success: true, message: 'Email sent', emailId: 'e' + (S.seq++) };
    // Sender.net accepts but doesn't deliver to a contact whose transactional channel is not active (modelled).
    const tc = S.subs.get(body.to?.email);
    if (tc && tc.temail !== 'active') { S.dropped.push(body.to?.email); return send(200, r); }
    S.messages.push({ to: body.to?.email, from: body.from, subject: body.subject, html: body.html, text: body.text, idem: k });
    if (k) S.idem.set(k, r);
    return send(200, r);
  }
  send(404, { message: 'unknown mock route ' + m + ' ' + p });
}).listen(8796, '127.0.0.1');

// ---------- mock website (feed + article pages + a cover image) ----------
const today = new Date().toISOString().slice(0, 10);
const realFeed = JSON.parse(readFileSync(path.join(repo, 'dist', 'newsletter-feed.json'), 'utf8'));
const W = { items: realFeed.items.slice(0, 8).map(i => ({ ...i, url: i.url.replace('https://essamshaaban.com', MOCK_SITE), cover: i.cover ? `${MOCK_SITE}/og/cover.jpg` : null })), down: new Set() };
const art = (slug, over = {}) => ({ id: `article:${slug}`, title: `Test article ${slug} <b>bold</b> & "quoted"`, summary: 'A short summary of the test article. <script>alert(1)</script>', url: `${MOCK_SITE}/blog/${slug}/`, cover: `${MOCK_SITE}/og/cover.jpg`, category: 'Agentic AI', date: today, readingMinutes: 7, ...over });
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const siteMock = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/newsletter-feed.json') { s.writeHead(200, { 'Content-Type': 'application/json' }); return s.end(JSON.stringify({ version: 1, build: null, items: W.items })); }
  if (u.pathname === '/og/cover.jpg') { s.writeHead(200, { 'Content-Type': 'image/jpeg' }); return s.end(JPEG); }
  const slug = u.pathname.match(/^\/blog\/([^/]+)\/$/)?.[1];
  if (slug && !W.down.has(slug) && W.items.some(i => i.id === `article:${slug}`)) { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return s.end('<!doctype html><title>ok</title>'); }
  s.writeHead(404); s.end('not found');
}).listen(8797, '127.0.0.1');

// ---------- dev vars, database, wrangler dev ----------
const runName = `nl-${Date.now()}`;
mkdirSync(path.join(here, '.state', runName), { recursive: true });
const runDir = `test/.state/${runName}`;
const devVarsPath = path.join(workerDir, '.dev.vars');
const backup = devVarsPath + '.backup-by-nl-test';
if (existsSync(devVarsPath)) renameSync(devVarsPath, backup);
const baseVars = [
  'ENVIRONMENT=development', `SITE_ORIGINS=${SITE_ORIGIN}`, 'CONTENT_MANIFEST_URL=http://127.0.0.1:8797/none.json',
  `VISITOR_SALT=${randomUUID()}${randomUUID()}`, `IP_SALT=${randomUUID()}${randomUUID()}`, `CSRF_SECRET=${randomUUID()}${randomUUID()}`,
  'TURNSTILE_SECRET=1x0000000000000000000000000000000AA', `ADMIN_EMAILS=${ADMIN_EMAIL}`,
  `ACCESS_TEAM_DOMAIN=${TEAM}`, `ACCESS_AUD=${AUD}`, `ACCESS_JWKS=${JSON.stringify({ keys: [jwk] })}`,
  'NEWSLETTER_ENABLED=true', `SENDER_API_TOKEN=${TOKEN}`, `NEWSLETTER_SECRET=${NL_SECRET}`, `NEWSLETTER_PUBLISH_SECRET=${PUB_SECRET}`,
  'SENDER_API_BASE=http://127.0.0.1:8796/v2', `NEWSLETTER_SITE_URL=${MOCK_SITE}`, `NEWSLETTER_FEED_URL=${MOCK_SITE}/newsletter-feed.json`,
];
const writeVars = extra => writeFileSync(devVarsPath, [...baseVars, ...extra].join('\n') + '\n');
const restoreVars = () => { try { if (existsSync(backup)) renameSync(backup, devVarsPath); else writeFileSync(devVarsPath, '# removed by test runner\n'); } catch { /* ignore */ } };

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const sh = { cwd: workerDir, shell: process.platform === 'win32', encoding: 'utf8' };
const mig = spawnSync(npx, ['wrangler', 'd1', 'migrations', 'apply', 'engagement', '--local', '-y', '--persist-to', runDir], sh);
let db;
function localDb() {
  if (db) return db;
  const dir = path.join(here, '.state', runName, 'v3', 'd1', 'miniflare-D1DatabaseObject');
  db = new DatabaseSync(path.join(dir, readdirSync(dir).find(f => f.endsWith('.sqlite') && f !== 'metadata.sqlite')));
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}
const sql = c => localDb().exec(c);
const row = c => localDb().prepare(c).get() ?? null;
const rows = c => localDb().prepare(c).all();

let dev, devLog = '', fullLog = '';
async function startDev() {
  try { await fetch(API + '/'); throw new Error('Port 8787 is already in use. Stop the other `wrangler dev` and run again.'); } catch (e) { if (String(e.message).startsWith('Port')) throw e; }
  dev = spawn(npx, ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', '8787', '--persist-to', runDir, '--test-scheduled', '--show-interactive-dev-session=false', '--infer-origin-from-routes=false'], { cwd: workerDir, shell: process.platform === 'win32' });
  devLog = '';
  const onData = d => { devLog += d; fullLog += d; };
  dev.stdout.on('data', onData); dev.stderr.on('data', onData);
  for (let i = 0; i < 120; i++) { try { const r = await fetch(API + '/'); if (r.status) return; } catch { /* not up */ } await sleep(500); }
  throw new Error('wrangler dev did not start:\n' + devLog);
}
async function stopDev() {
  if (!dev) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']); else dev.kill('SIGTERM');
  dev = null;
  for (let i = 0; i < 40; i++) { try { await fetch(API + '/'); await sleep(250); } catch { break; } }
}
// Each test section simulates fresh visitors: clear the newsletter rate-limit windows (the limit itself is tested below).
const resetRate = () => sql(`DELETE FROM rate_limits WHERE key LIKE 'nl-%'`);
const usageTotal = () => row(`SELECT COALESCE(SUM(count),0) AS n FROM newsletter_usage WHERE month = '${today.slice(0, 7)}'`).n;
const msgsTo = e => S.messages.filter(m => m.to === e);
const tokenFrom = (msg, kind) => msg?.text.match(new RegExp(`/newsletter/${kind}/[?]t=(v2\\.[A-Za-z0-9_-]+)`))?.[1];
// Same construction as the Worker (AES-256-GCM, key = SHA-256("nl-link-key|" + secret)); used to forge test links.
async function forgeToken(payload, secret = NL_SECRET) {
  const te = new TextEncoder(), s = webcrypto.subtle;
  const key = await s.importKey('raw', await s.digest('SHA-256', te.encode(`nl-link-key|${secret}`)), 'AES-GCM', false, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await s.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('nl-link-v2') }, key, te.encode(JSON.stringify(payload))));
  return 'v2.' + Buffer.concat([iv, ct]).toString('base64url');
}
const nid = () => randomBytes(16).toString('base64url');
const autoCount = () => [...S.campaigns.values()].filter(c => String(c.title).startsWith('[auto] ')).length;
const setting = (key, value) => admin('/api/newsletter/settings', { method: 'POST', body: { key, value } });

// =====================================================================================================================
async function phase1() {
  writeVars([]);
  await startDev();
  const s = await admin('/api/session'); csrf = s.data?.csrf ?? '';
  check('Migrations applied (0003_newsletter)', mig.status === 0 && !!row(`SELECT name FROM sqlite_master WHERE name = 'newsletter_articles'`), mig.stderr);
  check('Automation is off by default', row(`SELECT value FROM newsletter_settings WHERE key = 'automation'`)?.value === 'off');
  check('Public subscriptions are off by default', row(`SELECT value FROM newsletter_settings WHERE key = 'subscriptions'`)?.value === 'off');

  group('Setup: production group and public subscriptions (admin portal)');
  let x0 = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('early@example.com') });
  check('Subscriptions off -> sign-up answers 503 newsletter_disabled, Sender.net not called', x0.status === 503 && x0.data?.error === 'newsletter_disabled' && S.calls.length === 0, x0);
  x0 = await setting('subscriptions', true);
  check('Subscriptions cannot be switched on before a production group is selected -> 409', x0.status === 409 && x0.data?.error === 'group_not_selected', x0);
  x0 = await admin('/api/newsletter/overview');
  check('Overview lists the Sender.net groups with their ids (for selection)', x0.status === 200 && x0.data.groups.some(g => g.id === GROUP && g.title === 'Website subscribers') && x0.data.group === null, x0.data?.groups);
  x0 = await setting('group_id', 'g_missing');
  check('Selecting an unknown group -> 404', x0.status === 404, x0);
  x0 = await setting('group_id', GROUP);
  check('Production group selected (stored in D1, audited)', x0.status === 200 && row(`SELECT value FROM newsletter_settings WHERE key = 'group_id'`)?.value === GROUP && !!row(`SELECT 1 AS x FROM audit_log WHERE action = 'group_id_set'`), x0);
  x0 = await setting('subscriptions', true);
  check('Public subscriptions switched on (audited)', x0.status === 200 && !!row(`SELECT 1 AS x FROM audit_log WHERE action = 'subscriptions_on'`), x0);
  x0 = await setting('nonsense', true);
  check('Unknown setting -> 400', x0.status === 400, x0.status);

  group('Subscribe: validation and abuse protection');
  let r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('not-an-email') });
  check('Invalid address -> 422 with a field message', r.status === 422 && !!r.data?.fields?.email, r);
  for (const bad of ['a@b', 'a..b@example.com', '.a@example.com', 'a b@example.com', 'x'.repeat(65) + '@example.com', `a@${'d'.repeat(250)}.com`]) {
    r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody(bad) });
    if (r.status !== 422) { check(`Rejects ${bad.slice(0, 30)}`, false, r.status); }
  }
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('ok@example.com', { consent: false }) });
  check('No consent -> 400 consent_required', r.status === 400 && r.data?.error === 'consent_required', r);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('ok@example.com', { submissionId: 'nope' }) });
  check('Invalid submission id -> 400', r.status === 400, r);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('ok@example.com', { turnstileToken: '' }) });
  check('Missing Turnstile token -> 400 verification_required', r.status === 400 && r.data?.error === 'verification_required', r);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('ok@example.com'), origin: 'https://evil.example' });
  check('Foreign Origin -> 403', r.status === 403, r.status);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('ok@example.com'), ua: 'curl/8.4.0' });
  check('Automated client -> 403', r.status === 403, r.status);
  const callsBefore = S.calls.length;
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('bot@example.com', { website: 'http://spam' }) });
  await sleep(600);
  check('Honeypot -> same 202 answer, Sender.net never called', r.status === 202 && r.data?.status === 'check_email' && S.calls.length === callsBefore, r);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', raw: '{"email":', headers: { 'Content-Type': 'application/json' } });
  check('Broken JSON -> 400', r.status === 400, r.status);

  group('Subscribe: double opt-in, no enumeration');
  resetRate();
  addSub('member@example.com', 'active');
  addSub('gone@example.com', 'unsubscribed');
  addSub('bounce@example.com', 'bounced');
  addSub('otherlist@example.com', 'active', ['g_other']);
  addSub('warmup@example.com', 'bounced'); // suppressed, so the warm-up sends no email
  // Warm-up: the first full request pays the cold-start cost (module load, first D1 writes), which isn't what's measured.
  await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('warmup@example.com') });
  await sleep(300); resetRate();
  const answers = [];
  for (const e of ['new.person@example.com', 'member@example.com', 'gone@example.com', 'bounce@example.com', 'otherlist@example.com']) {
    const t0 = Date.now();
    const x = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody(e.toUpperCase().replace('@EXAMPLE.COM', '@Example.com')) });
    answers.push({ e, status: x.status, text: x.text, ms: Date.now() - t0 });
  }
  check('Identical answer for new, subscribed, unsubscribed, bounced and other-list addresses (202 check_email)', answers.every(a => a.status === 202 && a.text === answers[0].text), answers.map(a => `${a.e}:${a.status}`).join(' '));
  check('Answer returned before Sender.net is contacted (timing does not depend on the address)', Math.max(...answers.map(a => a.ms)) - Math.min(...answers.map(a => a.ms)) < 400, answers.map(a => a.ms).join(','));
  await until(() => msgsTo('new.person@example.com').length && msgsTo('otherlist@example.com').length && msgsTo('gone@example.com').length && msgsTo('member@example.com').length);
  await sleep(500);
  const conf = msgsTo('new.person@example.com')[0];
  check('New address: one confirmation email via Sender.net transactional API', msgsTo('new.person@example.com').length === 1 && /confirm/i.test(conf?.subject ?? ''), S.messages.map(m => m.to));
  check('Address normalized to lower case (form sent mixed case)', !!conf && conf.to === 'new.person@example.com');
  check('Confirmation sent from the configured sender', conf?.from?.email === 'newsletter@essamshaaban.com' && conf?.from?.name === 'Essam Shaaban', conf?.from);
  check('Confirmation has HTML + text, a 48 h link to the website confirm page', !!tokenFrom(conf, 'confirm') && /48 hours/.test(conf.text) && conf.html.includes('Confirm subscription'), conf?.text);
  check('Confirmation sent with an Idempotency-Key', !!conf?.idem);
  check('Not subscribed yet: no subscriber created in Sender.net before confirmation', !S.subs.has('new.person@example.com') && !S.calls.some(c => c.m === 'POST' && c.p === '/subscribers'));
  const already = msgsTo('member@example.com');
  check('Already-subscribed address: one "already subscribed" note (no confirmation link, nothing changed)', already.length === 1 && /already subscribed/i.test(already[0].subject) && !/newsletter\/confirm/.test(already[0].text) && !S.calls.some(c => c.m === 'PATCH'), already.map(m => m.subject));
  check('The note carries a working unsubscribe link (query-string token)', !!tokenFrom(already[0], 'unsubscribe'), already[0]?.text);
  {
    // The website's confirm / unsubscribe page checks the token's shape before calling the API: it must accept real tokens.
    const src = readFileSync(path.join(repo, 'src/lib/newsletter-client.ts'), 'utf8');
    const m = src.match(/if \(!(\/\^v2[^\n]*?\$\/)\.test\(token\)\)/);
    const re = m ? eval(m[1]) : null;
    check('Website page accepts real confirmation and unsubscribe tokens (same shape check as the server)', !!re && re.test(tokenFrom(conf, 'confirm')) && re.test(tokenFrom(already[0], 'unsubscribe')), m?.[1]);
  }
  check('Confirmation link carries the token in the query string (survives link tracking)', /\/newsletter\/confirm\/\?t=v2\./.test(conf.text) && !conf.text.includes('#t='), conf.text.match(/https?:\S+confirm\S*/)?.[0]);
  check('Previously unsubscribed address: a confirmation email (renewed consent), not reactivated before confirming', msgsTo('gone@example.com').length === 1 && S.subs.get('gone@example.com').status === 'unsubscribed' && !S.calls.some(c => c.m === 'PATCH'));
  check('Confirmation link reveals no address (encrypted)', !Buffer.from(tokenFrom(conf, 'confirm').slice(3), 'base64url').toString('latin1').includes('new.person'));
  check('Bounced address: no email, untouched', msgsTo('bounce@example.com').length === 0 && S.subs.get('bounce@example.com').status === 'bounced');
  check('Active contact from another list: confirmation required (not silently added)', msgsTo('otherlist@example.com').length === 1 && !S.subs.get('otherlist@example.com').groups.has(GROUP));
  resetRate();
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('new.person@example.com') });
  await sleep(800);
  check('Repeat sign-up within 10 minutes: same answer, no second email (throttle)', r.status === 202 && msgsTo('new.person@example.com').length === 1);
  check('D1 stores no email address (throttle keyed by a 64-hex hash)', rows('SELECT email_hash FROM newsletter_throttle').every(x => /^[0-9a-f]{64}$/.test(x.email_hash)));
  check('Usage counted: 4 confirmation-type emails (3 confirmations + 1 already-subscribed note)', row(`SELECT count FROM newsletter_usage WHERE kind = 'confirmation'`)?.count === 4, rows('SELECT * FROM newsletter_usage'));
  check('Global daily cap counter: 4 (slot of the suppressed address released)', row(`SELECT count FROM newsletter_daily WHERE kind = 'confirmation'`)?.count === 4, rows('SELECT * FROM newsletter_daily'));
  resetRate();
  await Promise.all([1, 2, 3].map(() => pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('twin@example.com') })));
  await until(() => msgsTo('twin@example.com').length > 0); await sleep(800);
  check('Concurrent sign-ups of one address -> exactly one confirmation email', msgsTo('twin@example.com').length === 1, msgsTo('twin@example.com').length);

  group('Confirm');
  const ctoken = tokenFrom(conf, 'confirm');
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: 'abc.def' } });
  check('Malformed token -> 400', r.status === 400, r);
  const mid = Math.floor(ctoken.length / 2);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: ctoken.slice(0, mid) + (ctoken[mid] === 'A' ? 'B' : 'A') + ctoken.slice(mid + 1) } });
  check('Tampered link -> 400 (authenticated encryption)', r.status === 400, r);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'evil@example.com', p: 'c', x: Date.now() + 1e6, n: nid() }, 'wrong-secret-wrong-secret-wrong-secret') } });
  check('Link made with another secret -> 400', r.status === 400, r);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'late@example.com', p: 'c', x: Date.now() - 1000, n: nid() }) } });
  check('Expired link -> 410', r.status === 410 && r.data?.error === 'expired', r);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'late@example.com', p: 'c', x: Date.now() + 1e6 }) } });
  check('Confirmation link without a single-use id -> 400', r.status === 400, r);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'x@example.com', p: 'u' }) } });
  check('Unsubscribe link cannot confirm (purpose bound) -> 400', r.status === 400, r);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: ctoken } });
  check('Valid token -> 200 confirmed', r.status === 200 && r.data?.status === 'confirmed', r);
  const created = S.calls.find(c => c.m === 'POST' && c.p === '/subscribers');
  check('Subscriber created in the configured group, automations not triggered', created?.body?.email === 'new.person@example.com' && created?.body?.groups?.[0] === GROUP && created?.body?.trigger_automation === false, created?.body);
  await until(() => msgsTo('new.person@example.com').length === 2);
  const welcome = msgsTo('new.person@example.com')[1];
  check('Welcome email sent once, with an unsubscribe link', /welcome/i.test(welcome?.subject ?? '') && !!tokenFrom(welcome, 'unsubscribe'), welcome?.subject);
  const consent = rows('SELECT * FROM newsletter_consents');
  check('Consent recorded (hash, time, source, wording); no address stored', consent.length === 1 && /^[0-9a-f]{64}$/.test(consent[0].email_hash) && consent[0].source === 'home' && !!consent[0].confirmed_at && !!consent[0].wording, consent);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: ctoken } });
  await sleep(500);
  check('Second use of the link -> already_confirmed (single use), no second welcome', r.data?.status === 'already_confirmed' && msgsTo('new.person@example.com').length === 2, r.data);
  check('Used link recorded by its random id only', rows('SELECT id FROM newsletter_tokens').every(t => /^[A-Za-z0-9_-]{16,40}$/.test(t.id)));
  const otherTok = tokenFrom(msgsTo('otherlist@example.com')[0], 'confirm');
  const both = await Promise.all([1, 2].map(() => pub('/v1/newsletter/confirm', { method: 'POST', body: { token: otherTok } })));
  await sleep(800);
  check('Double click at the same time -> one confirmed + one already_confirmed, one welcome email', both.map(x => x.data?.status).sort().join() === 'already_confirmed,confirmed' && msgsTo('otherlist@example.com').length === 2, both.map(x => x.data));
  check('Confirming an active contact of another list adds it to the group', S.subs.get('otherlist@example.com').groups.has(GROUP));
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: tokenFrom(msgsTo('gone@example.com')[0], 'confirm') } });
  const reAct = S.calls.find(c => c.m === 'PATCH' && c.p === '/subscribers/gone%40example.com');
  check('Previously unsubscribed + renewed consent -> re-subscribed (status ACTIVE, group added)', r.data?.status === 'confirmed' && S.subs.get('gone@example.com').status === 'active' && S.subs.get('gone@example.com').groups.has(GROUP) && reAct?.body?.subscriber_status === 'ACTIVE' && reAct.body.trigger_automation === false, r.data);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'bounce@example.com', p: 'c', x: Date.now() + 1e6, n: nid() }) } });
  check('Bounced address stays suppressed even with a valid link -> not_reactivated', r.data?.status === 'not_reactivated' && S.subs.get('bounce@example.com').status === 'bounced' && !S.calls.some(c => c.m === 'PATCH' && c.p.includes('bounce')), r.data);
  addSub('spam@example.com', 'spam_reported');
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'spam@example.com', p: 'c', x: Date.now() + 1e6, n: nid() }) } });
  check('Spam-reported address stays suppressed -> not_reactivated', r.data?.status === 'not_reactivated' && S.subs.get('spam@example.com').status === 'spam_reported', r.data);
  addSub('refused@example.com', 'unsubscribed'); S.refuseReactivate = true;
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'refused@example.com', p: 'c', x: Date.now() + 1e6, n: nid() }) } });
  check('Sender.net refuses the re-subscription -> not_reactivated, no welcome, no consent record', r.data?.status === 'not_reactivated' && S.subs.get('refused@example.com').status === 'unsubscribed' && msgsTo('refused@example.com').length === 0, r.data);
  S.refuseReactivate = false;
  const refusedNote = row(`SELECT value FROM newsletter_settings WHERE key = 'last_error'`)?.value ?? '';
  check('Refusal recorded for the admin health panel (code only, no address)', /resubscribe: Sender\.net 422 validation/.test(refusedNote) && !/refused@/.test(refusedNote), refusedNote);
  sql(`DELETE FROM newsletter_settings WHERE key = 'last_error'`);

  group('Unsubscribe (welcome email link)');
  resetRate();
  const utoken = tokenFrom(welcome, 'unsubscribe');
  r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: ctoken } });
  check('Confirmation token cannot unsubscribe -> 400', r.status === 400);
  r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: utoken } });
  check('Valid unsubscribe token -> 200 and Sender.net status UNSUBSCRIBED', r.status === 200 && S.subs.get('new.person@example.com').status === 'unsubscribed', r);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('new.person@example.com') });
  await sleep(700);
  await until(() => msgsTo('new.person@example.com').length === 3);
  check('Signing up again right after unsubscribing: a new confirmation email (unsubscribing resets the address limit), still unsubscribed until confirmed', r.status === 202 && msgsTo('new.person@example.com').length === 3 && /confirm/i.test(msgsTo('new.person@example.com')[2].subject) && S.subs.get('new.person@example.com').status === 'unsubscribed', msgsTo('new.person@example.com').map(m => m.subject));
  addSub('leaver@example.com', 'active');
  await setting('subscriptions', false);
  r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: await forgeToken({ e: 'leaver@example.com', p: 'u' }) } });
  check('Unsubscribing works while public subscriptions are off', r.status === 200 && S.subs.get('leaver@example.com').status === 'unsubscribed', r);
  await setting('subscriptions', true);

  group('Unsubscribe keeps confirmation emails possible; re-subscribing works');
  resetRate();
  check('Unsubscribe link left the transactional channel active (stated explicitly to Sender.net)', S.subs.get('new.person@example.com').temail === 'active' && S.calls.filter(c => c.m === 'PATCH' && c.body?.subscriber_status === 'UNSUBSCRIBED').every(c => c.body.transactional_email_status === 'ACTIVE'), S.subs.get('new.person@example.com'));
  addSub('comeback@example.com', 'active');
  r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: await forgeToken({ e: 'comeback@example.com', p: 'u' }) } });
  resetRate();
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('comeback@example.com') });
  await until(() => msgsTo('comeback@example.com').length);
  check('Unsubscribed, then signs up again: the confirmation email is delivered', r.status === 202 && msgsTo('comeback@example.com').length === 1 && /confirm/i.test(msgsTo('comeback@example.com')[0].subject) && !S.dropped.includes('comeback@example.com'), S.dropped);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: tokenFrom(msgsTo('comeback@example.com')[0], 'confirm') } });
  check('...and confirming re-subscribes them', r.data?.status === 'confirmed' && S.subs.get('comeback@example.com').status === 'active', r.data);
  await until(() => msgsTo('comeback@example.com').length === 2); // the welcome email, before the error check below
  sql(`DELETE FROM newsletter_settings WHERE key = 'last_error'`);
  addSub('legacy@example.com', 'unsubscribed', [GROUP], 'unsubscribed');
  resetRate();
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('legacy@example.com') });
  await until(() => /not deliverable/.test(row(`SELECT value FROM newsletter_settings WHERE key = 'last_error'`)?.value ?? ''));
  const legacyErr = row(`SELECT value FROM newsletter_settings WHERE key = 'last_error'`)?.value ?? '';
  check('Transactional channel blocked in Sender.net: nothing sent, reason shown in the portal (no address)', r.status === 202 && !msgsTo('legacy@example.com').length && !S.dropped.includes('legacy@example.com') && /not deliverable: transactional email status is unsubscribed/.test(legacyErr) && !/legacy@/.test(legacyErr), legacyErr);
  r = await admin('/api/newsletter/subscribers?email=legacy@example.com');
  check('Portal search shows the transactional status', r.data?.items?.[0]?.transactional === 'unsubscribed' && r.data.items[0].status === 'unsubscribed', r.data);
  r = await admin('/api/newsletter/subscribers/action', { method: 'POST', body: { email: 'legacy@example.com', action: 'transactional_on' } });
  check('Portal "Allow confirmation emails": transactional channel active again, newsletter status unchanged, audited', r.status === 200 && S.subs.get('legacy@example.com').temail === 'active' && S.subs.get('legacy@example.com').status === 'unsubscribed' && !!row(`SELECT 1 AS x FROM audit_log WHERE action = 'subscriber_transactional_on'`), r);
  resetRate();
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('legacy@example.com') });
  await until(() => msgsTo('legacy@example.com').length);
  check('...the person can sign up again straight away and gets the confirmation', msgsTo('legacy@example.com').length === 1, S.dropped);
  // Full cycle by the same person, back to back: sign up -> confirm -> unsubscribe -> sign up again at once.
  resetRate();
  await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('cycle@example.com') });
  await until(() => msgsTo('cycle@example.com').length === 1);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: tokenFrom(msgsTo('cycle@example.com')[0], 'confirm') } });
  await until(() => msgsTo('cycle@example.com').length === 2);
  check('Cycle: confirmed, welcome email received', r.data?.status === 'confirmed' && /welcome/i.test(msgsTo('cycle@example.com')[1].subject), r.data);
  r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: tokenFrom(msgsTo('cycle@example.com')[1], 'unsubscribe') } });
  check('Cycle: unsubscribed with the welcome email link', r.status === 200 && S.subs.get('cycle@example.com').status === 'unsubscribed');
  for (let round = 1; round <= 3; round++) {
    resetRate();
    const before = msgsTo('cycle@example.com').length;
    await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('cycle@example.com') });
    await until(() => msgsTo('cycle@example.com').length > before);
    const m = msgsTo('cycle@example.com').at(-1);
    const ok = msgsTo('cycle@example.com').length === before + 1 && /confirm/i.test(m.subject);
    r = ok ? await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: tokenFrom(m, 'confirm') } }) : null;
    await until(() => msgsTo('cycle@example.com').length === before + 2);
    check(`Cycle round ${round}: signing up again right after unsubscribing sends the confirmation; confirming re-subscribes`, ok && r.data?.status === 'confirmed' && S.subs.get('cycle@example.com').status === 'active', { ok, r: r?.data, n: msgsTo('cycle@example.com').length - before });
    r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: tokenFrom(msgsTo('cycle@example.com').at(-1), 'unsubscribe') } });
  }
  resetRate();
  await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('cycle@example.com') });
  await sleep(300);
  const nCycle = msgsTo('cycle@example.com').length;
  await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('cycle@example.com') });
  await sleep(800);
  check('A repeated sign-up without confirming is still throttled (one email per 10 minutes)', msgsTo('cycle@example.com').length === nCycle, msgsTo('cycle@example.com').length - nCycle);
  addSub('hardbounce@example.com', 'unsubscribed', [GROUP], 'bounced');
  r = await admin('/api/newsletter/subscribers/action', { method: 'POST', body: { email: 'hardbounce@example.com', action: 'transactional_on' } });
  check('A bounced transactional channel cannot be re-enabled -> 409', r.status === 409 && S.subs.get('hardbounce@example.com').temail === 'bounced', r.status);
  sql(`DELETE FROM newsletter_settings WHERE key = 'last_error'`);

  group('Failures and limits');
  resetRate();
  const errBefore = row(`SELECT value FROM newsletter_settings WHERE key = 'last_error'`)?.value ?? null;
  sql(`DELETE FROM newsletter_settings WHERE key = 'last_error'`);
  S.fail['POST /message/send'] = 500;
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('fails@example.com') });
  await until(() => !!row(`SELECT value FROM newsletter_settings WHERE key = 'last_error'`));
  check('Sender.net outage: visitor still gets the normal answer', r.status === 202);
  const errNow = row(`SELECT value FROM newsletter_settings WHERE key = 'last_error'`)?.value ?? '';
  // SQLITE_BUSY can only come from this harness reading the local database file while the Worker writes to it.
  check('No background error before the outage (other than test-harness database lock contention)', errBefore === null || /SQLITE_BUSY/.test(errBefore), errBefore);
  check('Outage recorded for the admin health panel (code only, no address)', /confirmation: Sender\.net 500 server_error/.test(errNow) && !/fails@/.test(errNow), errNow);
  check('Failed email not counted as sent', row(`SELECT count FROM newsletter_usage WHERE kind = 'confirmation'`)?.count === 13, rows('SELECT * FROM newsletter_usage')); // + comeback@, legacy@, new.person@ again, cycle@ x5
  delete S.fail['POST /message/send'];
  sql(`INSERT INTO newsletter_usage (month, kind, count) VALUES ('${today.slice(0, 7)}', 'campaign', 14997) ON CONFLICT(month, kind) DO UPDATE SET count = 14997`);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('quota@example.com') });
  check('Monthly email allowance used up -> 503 newsletter_unavailable (no email)', r.status === 503 && r.data?.error === 'newsletter_unavailable', r);
  sql(`DELETE FROM newsletter_usage WHERE kind = 'campaign'`);
  resetRate();
  const capRow = row(`SELECT count FROM newsletter_daily WHERE kind = 'confirmation'`)?.count ?? 0;
  sql(`UPDATE newsletter_daily SET count = 100 WHERE kind = 'confirmation'`);
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('capped@example.com') });
  check('Global daily confirmation cap reached -> 503 newsletter_unavailable (no email)', r.status === 503 && r.data?.error === 'newsletter_unavailable', r);
  sql(`UPDATE newsletter_daily SET count = ${capRow} WHERE kind = 'confirmation'`);
  resetRate();
  S.groupActiveOverride = 2500;
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('full@example.com') });
  await sleep(800);
  check('Subscriber limit reached: same answer, no confirmation email', r.status === 202 && msgsTo('full@example.com').length === 0);
  S.groupActiveOverride = null;
  resetRate();
  let limited = 0;
  for (let i = 0; i < 6; i++) { const x = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody(`rl${i}@example.com`) }); if (x.status === 429) limited++; }
  check('Rate limit: too many sign-ups from one connection -> 429', limited > 0, limited);

  group('Publish webhook: authentication');
  r = await pub('/v1/newsletter/publish', { method: 'POST', raw: '{}', origin: null, ua: 'x' });
  check('Unsigned call -> 401', r.status === 401, r);
  const bad = signPublish({ ref: 'b'.repeat(40) }, { secret: 'not-the-secret-not-the-secret-not-the' });
  r = await pub('/v1/newsletter/publish', { method: 'POST', raw: bad.raw, headers: bad.headers, origin: null });
  check('Wrong secret -> 401', r.status === 401, r);
  const old = signPublish({ ref: 'b'.repeat(40) }, { ts: Math.floor(Date.now() / 1000) - 600 });
  r = await pub('/v1/newsletter/publish', { method: 'POST', raw: old.raw, headers: old.headers, origin: null });
  check('Stale timestamp (10 min) -> 401', r.status === 401, r);
  const tamper = signPublish({ ref: 'b'.repeat(40) });
  r = await pub('/v1/newsletter/publish', { method: 'POST', raw: JSON.stringify({ ref: 'c'.repeat(40) }), headers: tamper.headers, origin: null });
  check('Body changed after signing -> 401', r.status === 401, r);
  r = await pub('/v1/newsletter/publish', { method: 'GET', origin: null });
  check('GET -> 405', r.status === 405, r.status);

  group('Publish: first run records history, sends nothing');
  const once = signPublish({ ref: 'd'.repeat(40) });
  r = await pub('/v1/newsletter/publish', { method: 'POST', raw: once.raw, headers: once.headers, origin: null });
  check('First signed run -> 200 baseline of every published article', r.status === 200 && r.data?.baseline === W.items.length && r.data.sent.length === 0, r.data);
  r = await pub('/v1/newsletter/publish', { method: 'POST', raw: once.raw, headers: once.headers, origin: null });
  check('Replayed request (same nonce) -> 409', r.status === 409, r);
  check('No campaign created for historical articles', S.campaigns.size === 0);
  r = await publish();
  check('Second run without changes: nothing new', r.data?.discovered === 0 && r.data.baseline === 0, r.data);

  group('Publish: detection rules (automation off)');
  W.items[0] = { ...W.items[0], title: W.items[0].title + ' (updated)', summary: 'Changed summary' };
  W.items.unshift(art('fresh-one'));
  W.items.push(art('old-import', { date: '2020-01-01' }));
  W.items.push(art('not-live-yet')); W.down.add('not-live-yet');
  r = await publish();
  const st = id => row(`SELECT status, last_error FROM newsletter_articles WHERE article_id = 'article:${id}'`);
  check('Modified existing article is not treated as new', r.data?.discovered === 3, r.data);
  check('New article held while automation is off', st('fresh-one')?.status === 'held', st('fresh-one'));
  check('New article dated years ago is skipped (never emailed)', st('old-import')?.status === 'skipped', st('old-import'));
  check('Article not yet reachable is not recorded (picked up later)', !st('not-live-yet') && r.data.notReachable === 1, r.data);
  check('Nothing sent with automation off', S.campaigns.size === 0);
  W.down.delete('not-live-yet');
  r = await publish();
  check('Article recorded once it is reachable', st('not-live-yet')?.status === 'held', st('not-live-yet'));

  group('Admin portal: newsletter');
  r = await req(ADMIN + '/api/newsletter/overview', { origin: null });
  check('Overview without Access token -> 401', r.status === 401, r.status);
  r = await admin('/api/newsletter/settings', { method: 'POST', body: { key: 'automation', value: true }, headers: { 'X-CSRF-Token': 'bad' } });
  check('Write without valid CSRF -> 403', r.status === 403, r.status);
  r = await admin('/api/newsletter/overview');
  check('Overview: health, group, usage, limits, warnings', r.status === 200 && r.data.api.ok && r.data.group?.id === GROUP && r.data.limits.subscribers === 2500 && r.data.limits.emails === 15000 && Array.isArray(r.data.warnings), r.data);
  check('Overview warns that the postal address is missing', r.data.warnings.some(w => /postal address/i.test(w)));
  check('No secret values in the overview', !r.text.includes(TOKEN) && !r.text.includes(NL_SECRET) && !r.text.includes(PUB_SECRET));
  r = await admin('/api/newsletter/subscribers?page=1&limit=25');
  check('Subscriber list (paginated, live from Sender.net), unsubscribed people included', r.status === 200 && r.data.total === [...S.subs.values()].filter(x => x.groups.has(GROUP)).length && r.data.items[0].email && (r.data.counts?.unsubscribed ?? 0) > 0, r.data);
  addSub('elsewhere@example.com', 'active', ['g_other']);
  r = await admin('/api/newsletter/subscribers?page=1&limit=100');
  check('Contacts from other Sender.net lists (no website consent) are not shown', r.status === 200 && !r.data.items.some(i => i.email === 'elsewhere@example.com'), r.data.items.map(i => i.email));
  S.subs.delete('elsewhere@example.com');
  S.subs.get('gone@example.com').unsubAt = '2026-12-01 11:00:00'; // Sender.net keeps the old date after re-subscribing
  r = await admin('/api/newsletter/subscribers?page=1&limit=100');
  const reSub = r.data.items.find(i => i.email === 'gone@example.com');
  check('Re-subscribed contact: active, old unsubscribe date not shown', reSub?.status === 'active' && reSub.unsubscribedAt === null, reSub);
  r = await admin('/api/newsletter/subscribers?page=1&limit=100&status=unsubscribed');
  check('Status filter returns only that status', r.status === 200 && r.data.filtered && r.data.items.length > 0 && r.data.items.every(i => i.status === 'unsubscribed'), r.data);
  r = await admin('/api/newsletter/subscribers?email=MEMBER@example.com');
  check('Exact search finds a subscriber', r.data?.items?.[0]?.email === 'member@example.com', r.data);
  r = await admin('/api/newsletter/subscribers?email=memb');
  check('Partial search -> 400 with an explanation (API supports exact address only)', r.status === 400, r);
  r = await admin('/api/newsletter/subscribers.csv');
  check('CSV export with header and rows', r.status === 200 && /^﻿?"Email","Status"/.test(r.text) && r.text.includes('member@example.com') && /attachment/.test(r.headers.get('content-disposition') ?? ''), r.text.slice(0, 80));
  addSub('remove.me@example.com', 'active');
  r = await admin('/api/newsletter/subscribers/action', { method: 'POST', body: { email: 'remove.me@example.com', action: 'unsubscribe' } });
  check('Admin unsubscribe -> Sender.net status unsubscribed', r.status === 200 && S.subs.get('remove.me@example.com').status === 'unsubscribed', r);
  r = await admin('/api/newsletter/subscribers/action', { method: 'POST', body: { email: 'otherlist@example.com', action: 'delete' } });
  check('Admin delete -> removed from Sender.net and consent record deleted', r.status === 200 && !S.subs.has('otherlist@example.com') && rows('SELECT * FROM newsletter_consents').length === 4, r); // includes comeback@ and cycle@ (re-subscribed above)
  const auditRows = rows(`SELECT action, note FROM audit_log WHERE target = 'newsletter'`);
  check('Audit log records actions with masked addresses only', auditRows.some(a => a.action === 'subscriber_delete' && a.note === 'o***@example.com') && auditRows.every(a => !/[a-z0-9]{2,}@/i.test(a.note ?? '')), auditRows);
  r = await admin('/api/newsletter/subscribers/action', { method: 'POST', body: { email: 'nobody@example.com', action: 'unsubscribe' } });
  check('Unsubscribing an unknown address -> 404', r.status === 404, r.status);
  r = await admin('/api/newsletter/preview?template=article&article=article:fresh-one');
  check('Preview (article): subject, preheader and plain-text version (summary only, no full article)', r.status === 200 && r.data.subject.startsWith('New article: Test article fresh-one') && r.data.text.includes('Read the article:') && r.data.text.length < 2000, r.data);
  r = await admin('/api/newsletter/preview.html?template=article&article=article:fresh-one');
  const csp = r.headers.get('content-security-policy') ?? '';
  check('HTML preview served with a sandboxed, script-free CSP', r.status === 200 && /\bsandbox\b/.test(csp) && !/script-src/.test(csp) && /default-src 'none'/.test(csp), csp);
  check('HTML preview: user text escaped, cover embedded as data URI', r.text.includes('&lt;b&gt;bold&lt;/b&gt;') && !r.text.includes('<script>alert') && r.text.includes('src="data:image/jpeg;base64,'), r.text.slice(0, 200));
  r = await admin('/api/overview');
  check('Existing portal endpoints keep the strict portal CSP', /style-src 'self'/.test(r.headers.get('content-security-policy') ?? ''));
  for (const t of ['confirmation', 'welcome']) { const x = await admin(`/api/newsletter/preview?template=${t}`); check(`Preview (${t})`, x.status === 200 && x.data.subject, x.status); }
  const before = S.messages.length;
  r = await admin('/api/newsletter/test', { method: 'POST', body: { template: 'article', article: 'article:fresh-one' } });
  check('Test email goes only to the signed-in administrator', r.status === 200 && S.messages.length === before + 1 && S.messages.at(-1).to === ADMIN_EMAIL && S.messages.at(-1).subject.startsWith('[TEST]'), r);
  check('Test email counted as usage (test); answer shows a masked address', row(`SELECT count FROM newsletter_usage WHERE kind = 'test'`)?.count === 1 && r.data.to === 'a***@example.test', r.data);
  r = await admin('/api/newsletter/articles');
  check('Article list for the template picker', r.status === 200 && r.data.items.some(i => i.id === 'article:fresh-one'), r.status);
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:fresh-one', action: 'send' } });
  check('Manual send blocked without a postal address (held, paused)', r.status === 200 && r.data.result.sent.length === 0 && /postal address/.test(r.data.result.paused ?? '') && S.campaigns.size === 0, r.data);
  check('Article stays held with the reason', /postal address/.test(st('fresh-one')?.last_error ?? ''), st('fresh-one'));

  group('Admin portal: isolated test group and test campaigns');
  const msgsBefore = S.messages.length;
  r = await admin('/api/newsletter/test-group', { method: 'POST', body: {} });
  const tg = r.data?.group?.id;
  check('Test group created; only the signed-in administrator in it; no email sent', r.status === 200 && r.data.created && GROUPS.get(tg) === 'Newsletter test (essamshaaban.com)' && [...S.subs.values()].filter(x => x.groups.has(tg)).map(x => x.email).join() === ADMIN_EMAIL && S.messages.length === msgsBefore, r.data);
  r = await admin('/api/newsletter/test-group', { method: 'POST', body: {} });
  check('Setting it up again reuses the group (no duplicate group)', r.status === 200 && !r.data.created && r.data.group.id === tg && [...GROUPS.values()].filter(t => t.startsWith('Newsletter test')).length === 1, r.data);
  r = await setting('group_id', tg);
  check('The test group cannot become the production group -> 409', r.status === 409, r.status);
  r = await admin('/api/newsletter/test-campaign', { method: 'POST', body: { article: 'article:fresh-one' } });
  let tc = S.campaigns.get(r.data?.campaignId);
  check('Test campaign: real campaign sent to the test group only, [test] title and subject', r.status === 200 && tc?.groups?.length === 1 && tc.groups[0] === tg && tc.sends === 1 && tc.title.startsWith('[test] article:fresh-one') && tc.subject.startsWith('[TEST]'), r.data);
  check('Test campaign HTML: Sender.net unsubscribe merge tag; no address line without an address source', tc.content.includes('href="{{unsubscribe_link}}"') && !tc.content.includes('account.address') && !tc.content.includes('Testville'), tc.content.length);
  check('Test campaign counted (test emails)', row(`SELECT count FROM newsletter_usage WHERE kind = 'test'`)?.count === 2);
  r = await setting('unsubscribe_tag', '{{evil}}');
  check('Only the documented unsubscribe tags can be chosen -> 400', r.status === 400, r.status);
  r = await setting('unsubscribe_tag', '{$unsubscribe_link}');
  check('Unsubscribe tag switched to the alternative spelling', r.status === 200, r);
  r = await setting('address_source', 'sender');
  check('Postal address source: Sender.net Company info', r.status === 200, r);
  r = await admin('/api/newsletter/test-campaign', { method: 'POST', body: {} });
  tc = S.campaigns.get(r.data?.campaignId);
  check('Test campaign uses the chosen unsubscribe tag and the Company info merge tag (the address never passes through the Worker)', r.status === 200 && tc.content.includes('href="{$unsubscribe_link}"') && tc.content.includes('{{ account.address }}'), tc?.content?.slice(-600));
  r = await admin('/api/newsletter/preview.html?template=article&article=article:fresh-one');
  check('Admin preview describes the Company info address instead of a merge tag', r.text.includes('Sender.net Company info') && !r.text.includes('{{ account.address }}'));
  addSub('stranger@example.com', 'active', [tg]);
  const campsBefore = S.campaigns.size;
  r = await admin('/api/newsletter/test-campaign', { method: 'POST', body: {} });
  check('Test group with a non-administrator -> 409 not_isolated, nothing sent', r.status === 409 && r.data?.error === 'not_isolated' && S.campaigns.size === campsBefore, r);
  S.subs.get('stranger@example.com').groups.delete(tg);
  await setting('unsubscribe_tag', '{{unsubscribe_link}}');
  await setting('address_source', 'none');
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:not-live-yet', action: 'skip' } });
  check('Skip -> skipped', r.status === 200 && st('not-live-yet')?.status === 'skipped');
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:not-live-yet', action: 'send' } });
  check('A skipped article can still be sent on purpose (here paused: no postal address)', r.status === 200 && /postal address/.test(r.data.result.paused ?? '') && st('not-live-yet')?.status === 'held', r.data);
  await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:not-live-yet', action: 'skip' } });
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:never-published', action: 'send' } });
  check('Sending an article that is not in the published feed -> 404', r.status === 404, r.status);
  r = await admin('/api/newsletter/articles');
  check('Article picker lists every published article with its newsletter status', r.status === 200 && r.data.items.length === W.items.length && r.data.items.find(i => i.id === 'article:not-live-yet')?.status === 'skipped' && r.data.items.some(i => i.status === 'baseline'), r.data.items?.slice(0, 3));
  r = await req(API + '/api/newsletter/overview', { headers: { 'Cf-Access-Jwt-Assertion': adminToken }, origin: null });
  check('Newsletter admin API not reachable outside the admin path', r.status === 404, r.status);
  await stopDev();
}

// =====================================================================================================================
async function phase2() {
  writeVars([`NEWSLETTER_POSTAL_ADDRESS=${ADDRESS}`]);
  await startDev();
  const s = await admin('/api/session'); csrf = s.data?.csrf ?? '';
  const st = id => row(`SELECT status, campaign_id, recipients, last_error, attempts FROM newsletter_articles WHERE article_id = 'article:${id}'`);
  const active = () => [...S.subs.values()].filter(x => x.groups.has(GROUP) && x.status === 'active').length;

  group('Campaign: manual send of a held article');
  let r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:fresh-one', action: 'send' } });
  const camp = [...S.campaigns.values()].find(c => c.title === '[auto] article:fresh-one');
  check('Sent: one campaign created and sent', r.data?.result?.sent?.[0] === 'article:fresh-one' && autoCount() === 1 && camp?.sends === 1, r.data);
  check('Campaign targets only the configured group, title marks the article id', camp?.groups?.[0] === GROUP && camp.title === '[auto] article:fresh-one', camp);
  check('Campaign: HTML content, sender, reply-to, GA tagging off', camp.content_type === 'html' && camp.from === 'Essam Shaaban' && camp.reply_to === 'newsletter@essamshaaban.com' && camp.google_analytics === 0, camp);
  check('Campaign HTML: Sender.net unsubscribe tag, postal address, Read Article, no full article', camp.content.includes('href="{{unsubscribe_link}}"') && camp.content.includes(ADDRESS.split(',')[0]) && camp.content.includes('Read Article') && camp.content.length < 20000, camp.content.length);
  check('Campaign HTML escapes article text', camp.content.includes('&lt;b&gt;bold&lt;/b&gt; &amp; &quot;quoted&quot;') && !camp.content.includes('<script>'));
  check('Status sent, recipients recorded, campaign id stored', st('fresh-one')?.status === 'sent' && st('fresh-one').recipients === active() && st('fresh-one').campaign_id === camp.id, st('fresh-one'));
  check('Campaign recipients counted in monthly usage', row(`SELECT count FROM newsletter_usage WHERE kind = 'campaign'`)?.count === active());
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:fresh-one', action: 'send' } });
  check('Sending a sent article again -> 409 (never twice)', r.status === 409 && camp.sends === 1, r.status);
  r = await publish();
  check('Next deployment run: no duplicate', camp.sends === 1 && autoCount() === 1 && r.data.discovered === 0, r.data);

  group('Campaign: hand-picked older article (recorded as history)');
  const histId = row(`SELECT article_id FROM newsletter_articles WHERE status = 'baseline' ORDER BY article_id LIMIT 1`)?.article_id;
  check('Picked article is history (baseline)', row(`SELECT status FROM newsletter_articles WHERE article_id = '${histId}'`)?.status === 'baseline', histId);
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: histId, action: 'send' } });
  const histCamp = [...S.campaigns.values()].find(c => c.title === `[auto] ${histId}`);
  check('Older article sent once to the production group', r.data?.result?.sent?.[0] === histId && histCamp?.sends === 1 && histCamp.groups[0] === GROUP, r.data);
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: histId, action: 'send' } });
  check('Sending it a second time -> 409 already emailed', r.status === 409 && /already emailed/.test(r.data?.message ?? JSON.stringify(r.data)) && histCamp.sends === 1, r.data);
  r = await admin('/api/newsletter/articles');
  check('Article picker marks it as sent', r.data.items.find(i => i.id === histId)?.status === 'sent');

  group('Campaign: sending an already sent article again (explicit)');
  const campsBeforeResend = S.campaigns.size;
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: histId, action: 'send', again: true } });
  check('Resend within 10 minutes of the last send -> 409 recently_sent, nothing sent', r.status === 409 && r.data?.error === 'recently_sent' && S.campaigns.size === campsBeforeResend, r.data);
  sql(`UPDATE newsletter_articles SET sent_at = '2026-01-01T00:00:00.000Z' WHERE article_id = '${histId}'`);
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: histId, action: 'send' } });
  check('Without the explicit "again" flag -> still 409', r.status === 409 && S.campaigns.size === campsBeforeResend, r.status);
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: histId, action: 'send', again: true } });
  const resendCamps = [...S.campaigns.values()].filter(c => c.title === `[auto] ${histId}`);
  check('Explicit resend: a NEW campaign is created and sent once; the earlier campaign is not sent again', r.status === 200 && r.data?.result?.sent?.[0] === histId && resendCamps.length === 2 && resendCamps.every(c => c.sends === 1) && S.campaigns.size === campsBeforeResend + 1, { status: r.status, data: r.data, camps: resendCamps.map(c => c.sends) });
  check('Resend audited, article back to sent with a new date', !!row(`SELECT 1 AS x FROM audit_log WHERE action = 'newsletter_resend'`) && row(`SELECT status, sent_at FROM newsletter_articles WHERE article_id = '${histId}'`)?.sent_at > '2026-01-02', row(`SELECT status, sent_at FROM newsletter_articles WHERE article_id = '${histId}'`));
  const campsAfterResend = S.campaigns.size;
  r = await publish();
  check('Automatic runs never resend a sent article', S.campaigns.size === campsAfterResend && resendCamps.every(c => c.sends === 1), r.data);

  group('Campaign: automation on');
  r = await setting('automation', true);
  check('Automation switched on (audited)', r.data?.value === true && !!row(`SELECT 1 AS x FROM audit_log WHERE action = 'automation_on'`));
  W.items.unshift(art('auto-one'));
  r = await publish();
  check('New article sent automatically after deployment', r.data?.sent?.[0] === 'article:auto-one' && st('auto-one')?.status === 'sent', r.data);
  r = await publish();
  const sendsFor = id => [...S.campaigns.values()].filter(c => c.title === `[auto] article:${id}`).reduce((n, c) => n + c.sends, 0);
  check('Repeated deployment: still exactly one send', sendsFor('auto-one') === 1);

  group('Campaign: failures, retries, interruptions');
  W.items.unshift(art('flaky'));
  S.fail['POST /campaigns/c' + S.seq + '/send'] = 500; // the next campaign id the mock will assign
  r = await publish();
  check('Send failure -> failed, campaign id kept', st('flaky')?.status === 'failed' && !!st('flaky').campaign_id && r.data.failed[0] === 'article:flaky', { r: r.data, st: st('flaky') });
  for (const k of Object.keys(S.fail)) delete S.fail[k];
  const createsBefore = S.calls.filter(c => c.m === 'POST' && c.p === '/campaigns').length;
  r = await publish();
  check('Retry reuses the same campaign (no second campaign) and sends once', st('flaky')?.status === 'sent' && S.calls.filter(c => c.m === 'POST' && c.p === '/campaigns').length === createsBefore && sendsFor('flaky') === 1, { st: st('flaky'), sends: sendsFor('flaky') });
  W.items.unshift(art('ghost-success'));
  S.fail['POST /campaigns/c' + S.seq + '/send'] = 'send-then-fail';
  r = await publish();
  check('Sender.net sent but the response failed -> marked failed for now', st('ghost-success')?.status === 'failed', st('ghost-success'));
  for (const k of Object.keys(S.fail)) delete S.fail[k];
  r = await publish();
  check('Retry sees the campaign already SENT -> marked sent without sending again', st('ghost-success')?.status === 'sent' && sendsFor('ghost-success') === 1, { st: st('ghost-success'), sends: sendsFor('ghost-success') });
  W.items.unshift(art('interrupted'));
  sql(`INSERT INTO newsletter_articles (article_id, title, url, published_on, status, attempts, first_seen_at, updated_at) VALUES ('article:interrupted', 't', '${MOCK_SITE}/blog/interrupted/', '${today}', 'sending', 1, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`);
  r = await publish();
  check('Attempt stuck in "sending" (Worker stopped) is recovered and sent once', st('interrupted')?.status === 'sent' && sendsFor('interrupted') === 1, st('interrupted'));
  W.items.unshift(art('orphan-draft'));
  S.campaigns.set('c-orphan', { id: 'c-orphan', title: '[auto] article:orphan-draft', status: 'DRAFT', sends: 0, groups: [GROUP], content: 'x' });
  r = await publish();
  check('Draft created by an interrupted attempt (id not saved) is reused, not duplicated', st('orphan-draft')?.campaign_id === 'c-orphan' && S.campaigns.get('c-orphan').sends === 1 && [...S.campaigns.values()].filter(c => c.title === '[auto] article:orphan-draft').length === 1, st('orphan-draft'));

  group('Campaign: concurrency and bulk safety');
  W.items.unshift(art('race-a'));
  const [x1, x2] = await Promise.all([publish(), publish()]);
  check('Two simultaneous runs send an article once', sendsFor('race-a') === 1, [x1.data, x2.data]);
  for (let i = 0; i < 6; i++) W.items.unshift(art(`bulk-${i}`));
  r = await publish();
  check('More than 5 new articles at once: all held for review, none sent', r.data.held === 6 && r.data.sent.length === 0 && rows(`SELECT status FROM newsletter_articles WHERE article_id LIKE 'article:bulk-%'`).every(x => x.status === 'held'), r.data);

  group('Campaign: free-plan guards');
  W.items.unshift(art('quota'));
  sql(`UPDATE newsletter_usage SET count = 14900 WHERE kind = 'campaign'`);
  r = await publish();
  check('Not enough monthly emails left -> held and paused, nothing sent', st('quota')?.status === 'held' && /monthly email allowance/.test(r.data.paused ?? '') && sendsFor('quota') === 0, r.data);
  sql(`UPDATE newsletter_usage SET count = 0 WHERE kind = 'campaign'`);
  S.groupActiveOverride = 2600;
  r = await admin('/api/newsletter/articles/action', { method: 'POST', body: { id: 'article:quota', action: 'send' } });
  check('Active subscribers above 2,500 -> paused, nothing sent', /above the free-plan limit/.test(r.data?.result?.paused ?? '') && sendsFor('quota') === 0, r.data);
  S.groupActiveOverride = null;

  group('Daily cron fallback');
  W.items.unshift(art('cron-pick'));
  r = await fetch(`${API}/__scheduled?cron=17+3+*+*+*`);
  await until(() => st('cron-pick')?.status === 'sent', 8000);
  check('Scheduled run announces an article a deployment webhook missed', st('cron-pick')?.status === 'sent' && sendsFor('cron-pick') === 1, st('cron-pick'));

  group('Campaign list and statistics');
  r = await admin('/api/newsletter/campaigns');
  check('Campaign list with stats and article mapping', r.status === 200 && r.data.items.length === S.campaigns.size && r.data.items.some(c => c.article === 'article:fresh-one'), r.data?.items?.length);
  r = await admin(`/api/newsletter/campaigns/${camp.id}/stats`);
  check('Campaign statistics: Sender.net figures only, no derived "delivered" figure', r.status === 200 && !('delivered' in r.data) && r.data.sent >= 1 && r.data.unsubscribes === 1 && r.data.complaints === 0, r.data);
  r = await admin('/api/newsletter/campaigns');
  check('Campaign list has no "delivered" figure and labels article / test campaigns', !r.text.includes('delivered') && r.data.items.some(c => c.kind === 'test') && r.data.items.some(c => c.kind === 'article'));
  r = await admin('/api/newsletter/overview');
  check('Overview never returns the postal address (only its source)', r.data.configured.addressSource === 'secret' && !r.text.includes(ADDRESS) && !r.text.includes('Testville'), r.data.configured);

  group('Privacy');
  const dbText = JSON.stringify(rows(`SELECT * FROM newsletter_articles`)) + JSON.stringify(rows('SELECT * FROM newsletter_throttle')) + JSON.stringify(rows('SELECT * FROM newsletter_consents')) + JSON.stringify(rows('SELECT * FROM newsletter_runs')) + JSON.stringify(rows('SELECT * FROM newsletter_settings')) + JSON.stringify(rows('SELECT * FROM newsletter_tokens')) + JSON.stringify(rows('SELECT * FROM newsletter_daily'));
  check('No subscriber email address anywhere in the newsletter tables', !/[a-z0-9._-]+@example\.com/i.test(dbText));
  check('No subscriber address or secret in the Worker logs', !/(new\.person|member|gone|bounce|fails|quota|full|otherlist)@example\.com/i.test(fullLog) && !fullLog.includes(TOKEN) && !fullLog.includes(NL_SECRET) && !fullLog.includes(PUB_SECRET) && !fullLog.includes('Testville'));
  // Optional: screenshot the admin Newsletter tab against this mock-backed Worker (NL_SCREENSHOT_SCRIPT=<path to a node script>).
  if (process.env.NL_SCREENSHOT_SCRIPT) spawnSync(process.execPath, [process.env.NL_SCREENSHOT_SCRIPT, jwt()], { stdio: 'inherit' });
  await stopDev();
}

// =====================================================================================================================
async function phase3() {
  writeVars([`NEWSLETTER_POSTAL_ADDRESS=${ADDRESS}`].concat(['NEWSLETTER_ENABLED=false']));
  await startDev();
  group('Newsletter disabled');
  const calls = S.calls.length;
  let r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: subscribeBody('late@example.com') });
  check('Subscribe -> 503 newsletter_disabled', r.status === 503 && r.data?.error === 'newsletter_disabled', r);
  r = await pub('/v1/newsletter/confirm', { method: 'POST', body: { token: await forgeToken({ e: 'late@example.com', p: 'c', x: Date.now() + 1e6, n: nid() }) } });
  check('Confirm -> 503', r.status === 503, r.status);
  W.items.unshift(art('while-disabled'));
  r = await publish();
  check('Signed publish -> skipped, nothing processed', r.status === 200 && r.data?.skipped === 'newsletter_disabled', r);
  check('Sender.net not called at all while disabled', S.calls.length === calls, S.calls.slice(calls));
  addSub('late.leaver@example.com', 'active');
  r = await pub('/v1/newsletter/unsubscribe', { method: 'POST', body: { token: await forgeToken({ e: 'late.leaver@example.com', p: 'u' }) } });
  check('Unsubscribing still works with the backend switched off', r.status === 200 && S.subs.get('late.leaver@example.com').status === 'unsubscribed', r);
  r = await pub('/v1/stats?ids=article:x');
  check('Existing public API unaffected', r.status === 200 || r.status === 400, r.status);
  await stopDev();
}

try {
  await phase1();
  await phase2();
  await phase3();
} catch (e) {
  check('Test run completed without crashing', false, `${e.stack}\n--- wrangler dev log (tail) ---\n${devLog.slice(-3000)}`);
} finally {
  try { db?.close(); } catch { /* ignore */ }
  await stopDev();
  senderMock.close(); siteMock.close();
  restoreVars();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? `; FAILED: ${failed.map(f => f.name).join(' | ')}` : ''}`);
  writeFileSync(path.join(here, '.state', 'last-newsletter-results.json'), JSON.stringify(results, null, 1));
  process.exit(failed.length ? 1 : 0);
}
