// End-to-end local test for the engagement Worker. Everything runs on this machine:
//   - generates a throwaway RSA key pair to sign Cloudflare Access-style admin tokens (JWKS passed via .dev.vars)
//   - applies the D1 migrations to a fresh local database under test/.state/<run>
//   - serves the site's content manifest (dist/engagement-content.json) on 127.0.0.1:8799
//   - starts `wrangler dev` on 127.0.0.1:8787 and runs the scenarios below against it
// Usage (from the repo root, after `npm run build`):  node engagement/test/run.mjs
// Uses Cloudflare's Turnstile test secret (always passes) - no real Turnstile, Access or remote resources involved.
import { spawn, spawnSync } from 'node:child_process';
import { generateKeyPairSync, createSign, randomUUID } from 'node:crypto';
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
const SITE = 'http://localhost:4321';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
// A real reader who opened a shared link inside the LinkedIn iPhone app (its in-app browser names the app).
const LINKEDIN_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30.4612';
const TEAM = 'dev.cloudflareaccess.test', AUD = 'dev-audience', ADMIN_EMAIL = 'admin@example.test';

// ---------- results ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
let section = '';
const group = name => { section = name; console.log(`\n## ${name}`); };
function check(name, ok, detail = '') {
  results.push({ section, name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  -> ${detail}` : ''}`);
}

// ---------- keys / tokens ----------
const b64u = b => Buffer.from(b).toString('base64url');
const mainKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...mainKey.publicKey.export({ format: 'jwk' }), kid: 'test-key-1', alg: 'RS256', use: 'sig' };
function jwt(claims = {}, { key = mainKey.privateKey, kid = 'test-key-1' } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = { aud: [AUD], iss: `https://${TEAM}`, email: ADMIN_EMAIL, sub: 'user-123', iat: now, nbf: now - 5, exp: now + 3600, type: 'app', ...claims };
  const unsigned = `${b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }))}.${b64u(JSON.stringify(body))}`;
  return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(key).toString('base64url')}`;
}

// ---------- http helpers ----------
async function req(url, { method = 'GET', body, headers = {}, origin = SITE, raw } = {}) {
  const h = { 'User-Agent': UA, ...headers };
  if (origin) h.Origin = origin;
  if ((body !== undefined || raw !== undefined) && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const res = await fetch(url, { method, headers: h, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, data, text };
}
const pub = (p, o) => req(API + p, o);
let adminToken = jwt();
let csrf = '';
const admin = (p, o = {}) => req(ADMIN + p, { origin: o.method && o.method !== 'GET' ? API : null, ...o, headers: { 'Cf-Access-Jwt-Assertion': adminToken, ...(o.method && o.method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}), ...(o.headers || {}) } });
const view = (contentId, eventId = randomUUID(), extra = {}, o = {}) => pub('/v1/views', { method: 'POST', body: { contentId, eventId, ...extra }, ...o });
const HEX64 = /\b[0-9a-f]{64}\b/;

// ---------- manifest server ----------
const manifestPath = path.join(repo, 'dist', 'engagement-content.json');
if (!existsSync(manifestPath)) { console.error('Run `npm run build` first (dist/engagement-content.json missing).'); process.exit(2); }
const realManifest = readFileSync(manifestPath, 'utf8');
let manifestBody = realManifest;
const manifestServer = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'application/json' }); s.end(manifestBody); }).listen(8799, '127.0.0.1');
const manifest = JSON.parse(realManifest);
const A = manifest.items.find(i => i.kind === 'article').id;
const B = manifest.items.filter(i => i.kind === 'article')[1].id;
const T = manifest.items.find(i => i.kind === 'tool').id;

// ---------- dev vars + database ----------
const runName = `run-${Date.now()}`;
mkdirSync(path.join(here, '.state', runName), { recursive: true });
const runDir = `test/.state/${runName}`; // relative to the Worker folder (avoids quoting paths with spaces)
const devVarsPath = path.join(workerDir, '.dev.vars');
const backup = devVarsPath + '.backup-by-test';
if (existsSync(devVarsPath)) renameSync(devVarsPath, backup);
writeFileSync(devVarsPath, [
  'ENVIRONMENT=development',
  `SITE_ORIGINS=${SITE}`,
  'CONTENT_MANIFEST_URL=http://127.0.0.1:8799/engagement-content.json',
  `VISITOR_SALT=${randomUUID()}${randomUUID()}`,
  `IP_SALT=${randomUUID()}${randomUUID()}`,
  `CSRF_SECRET=${randomUUID()}${randomUUID()}`,
  'TURNSTILE_SECRET=1x0000000000000000000000000000000AA',
  `ADMIN_EMAILS=${ADMIN_EMAIL}`,
  'NOTIFY_TO=owner@example.test',
  'NOTIFY_FROM=comments@example.test',
  `ACCESS_TEAM_DOMAIN=${TEAM}`,
  `ACCESS_AUD=${AUD}`,
  `ACCESS_JWKS=${JSON.stringify({ keys: [jwk] })}`,
].join('\n') + '\n');
const restoreVars = () => { try { if (existsSync(backup)) renameSync(backup, devVarsPath); else writeFileSync(devVarsPath, '# removed by test runner\n'); } catch { /* ignore */ } };

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const sh = { cwd: workerDir, shell: process.platform === 'win32', encoding: 'utf8' };
const mig = spawnSync(npx, ['wrangler', 'd1', 'migrations', 'apply', 'engagement', '--local', '-y', '--persist-to', runDir], sh);
// Direct access to the local D1 SQLite file for assertions and for simulating old history. (Running
// `wrangler d1 execute --local` while `wrangler dev` uses the same files can stop the dev server, so it isn't used.)
let db;
function localDb() {
  if (db) return db;
  const dir = path.join(here, '.state', runName, 'v3', 'd1', 'miniflare-D1DatabaseObject');
  const file = readdirSync(dir).find(f => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  db = new DatabaseSync(path.join(dir, file));
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}
const sql = command => localDb().exec(command);
const sqlRow = command => { try { return localDb().prepare(command).get() ?? null; } catch (e) { console.log('sql error:', e.message); return null; } };

let dev, devLog = '';
async function startDev() {
  try { await fetch(API + '/'); throw new Error('Port 8787 is already in use (another `wrangler dev`?). Stop it and run the tests again.'); }
  catch (e) { if (String(e.message).startsWith('Port 8787')) throw e; /* port free */ }
  dev = spawn(npx, ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', '8787', '--persist-to', runDir, '--test-scheduled', '--show-interactive-dev-session=false', '--infer-origin-from-routes=false'], { cwd: workerDir, shell: process.platform === 'win32' });
  devLog = '';
  dev.stdout.on('data', d => { devLog += d; });
  dev.stderr.on('data', d => { devLog += d; });
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(API + '/'); if (r.status) return devLog; } catch { /* not up */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('wrangler dev did not start:\n' + log);
}
function stopDev() {
  if (!dev) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']);
    // workerd can outlive the wrangler process tree on Windows: stop whatever this run left listening on 8787.
    spawnSync('powershell', ['-NoProfile', '-Command', 'Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }']);
  }
  else dev.kill('SIGTERM');
}

// ---------- scenarios ----------
async function main() {
  group('Setup');
  check('D1 migrations applied to a fresh local database', mig.status === 0 && /0001_init\.sql/.test(mig.stdout + mig.stderr), mig.stdout + mig.stderr);
  await startDev();
  const root = await pub('/');
  check('Worker responds on the public API', root.status === 200 && root.data?.status === 'ok', root.text);

  group('Admin authorization (Access JWT verified in the Worker)');
  let r = await req(ADMIN + '/api/session', { origin: null });
  check('No Access token -> 401', r.status === 401, r.status);
  r = await req(ADMIN + '/api/session', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': jwt({}, { key: otherKey.privateKey }) } });
  check('Token signed by an unknown key -> 401', r.status === 401, r.status);
  r = await req(ADMIN + '/api/session', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': jwt({ aud: ['other-app'] }) } });
  check('Wrong audience -> 401', r.status === 401, r.status);
  r = await req(ADMIN + '/api/session', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': jwt({ iss: 'https://evil.cloudflareaccess.com' }) } });
  check('Wrong issuer -> 401', r.status === 401, r.status);
  r = await req(ADMIN + '/api/session', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': jwt({ exp: Math.floor(Date.now() / 1000) - 120 }) } });
  check('Expired token -> 401', r.status === 401, r.status);
  r = await req(ADMIN + '/api/session', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': jwt({ email: 'someone@example.test' }) } });
  check('Valid token for a non-administrator -> 403', r.status === 403, r.status);
  const tampered = adminToken.split('.'); tampered[1] = b64u(JSON.stringify({ ...JSON.parse(Buffer.from(tampered[1], 'base64url')), email: 'x@example.test' }));
  r = await req(ADMIN + '/api/session', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': tampered.join('.') } });
  check('Tampered token -> 401', r.status === 401, r.status);
  r = await admin('/api/session');
  csrf = r.data?.csrf ?? '';
  check('Administrator session -> 200 with CSRF token', r.status === 200 && r.data?.email === ADMIN_EMAIL && csrf.length > 20, r.text);
  check('Local .dev.vars override applied (environment = development)', r.data?.environment === 'development', r.data?.environment);
  const shells = await Promise.all(['/', '/admin.js', '/admin.css'].map(p => req(ADMIN + p, { origin: null })));
  check('Admin portal files require a verified administrator too (no token -> 401)', shells.every(x => x.status === 401), shells.map(x => x.status).join());
  r = await req(ADMIN + '/', { origin: null, headers: { 'Cf-Access-Jwt-Assertion': adminToken } });
  check('Admin portal page served with strict CSP and frame denial', r.status === 200 && /default-src 'none'/.test(r.headers.get('content-security-policy') ?? '') && r.headers.get('x-frame-options') === 'DENY' && /<title>/.test(r.text), r.status);

  group('CSRF protection on admin writes');
  r = await admin('/api/content/sync', { method: 'POST', body: {}, headers: { 'X-CSRF-Token': '' } });
  check('Missing CSRF token -> 403', r.status === 403, r.status);
  r = await admin('/api/content/sync', { method: 'POST', body: {}, origin: 'https://evil.example' });
  check('Foreign Origin with valid token -> 403', r.status === 403, r.status);
  r = await admin('/api/content/sync', { method: 'POST', body: {}, headers: { 'Sec-Fetch-Site': 'cross-site' } });
  check('Sec-Fetch-Site cross-site -> 403', r.status === 403, r.status);

  group('Content sync');
  r = await view(A);
  check('View for content not yet registered -> 404', r.status === 404, r.status);
  r = await admin('/api/content/sync', { method: 'POST', body: { dryRun: true } });
  check('Dry run reports additions without writing', r.status === 200 && r.data.added === manifest.items.length && r.data.dryRun, r.text);
  r = await admin('/api/content/sync', { method: 'POST', body: {} });
  check(`Sync registers ${manifest.items.length} items`, r.status === 200 && r.data.added === manifest.items.length, r.text);
  r = await admin('/api/content/sync', { method: 'POST', body: { dryRun: true } });
  check('Second sync is a no-op', r.data?.added === 0 && r.data?.updated === 0 && r.data?.deactivated === 0, r.text);

  group('CORS and request hygiene (public API)');
  r = await pub('/v1/views', { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST' } });
  check('Preflight from the site origin -> 204 with exact Allow-Origin', r.status === 204 && r.headers.get('access-control-allow-origin') === SITE, `${r.status} ${r.headers.get('access-control-allow-origin')}`);
  r = await pub('/v1/views', { method: 'OPTIONS', origin: 'https://evil.example' });
  check('Preflight from another origin -> 403, no Allow-Origin', r.status === 403 && !r.headers.get('access-control-allow-origin'), r.status);
  r = await view(A, randomUUID(), {}, { origin: 'https://evil.example' });
  check('Write from another origin -> 403', r.status === 403, r.status);
  r = await view(A, randomUUID(), {}, { origin: null });
  check('Write without Origin -> 403', r.status === 403, r.status);
  r = await pub('/v1/views', { method: 'POST', raw: JSON.stringify({ contentId: A, eventId: randomUUID() }), headers: { 'Content-Type': 'text/plain' } });
  check('Non-JSON content type -> 415', r.status === 415, r.status);
  r = await pub('/v1/views', { method: 'POST', raw: JSON.stringify({ contentId: A, eventId: randomUUID(), pad: 'x'.repeat(9000) }) });
  check('Body over 8 KB -> 413', r.status === 413, r.status);
  r = await pub('/v1/views', { method: 'POST', raw: '{not json' });
  check('Malformed JSON -> 400', r.status === 400, r.status);
  r = await view(A, 'not-a-uuid');
  check('Invalid event id -> 400', r.status === 400, r.status);
  r = await view("article:x' OR 1=1 --");
  check('SQL-like content id rejected by validation -> 400', r.status === 400, r.status);
  r = await view('article:does-not-exist');
  check('Unknown content id -> 404', r.status === 404, r.status);
  r = await pub('/v1/nothing-here');
  check('Unknown route -> 404 JSON without internals', r.status === 404 && r.data?.error === 'not_found' && !/stack|at \w+ \(/i.test(r.text), r.text);

  group('Views');
  const before = (await pub(`/v1/stats?ids=${A}`)).data.stats[A].views;
  const events = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const counted = [];
  for (const id of events) counted.push((await view(A, id)).data?.counted);
  let s = (await pub(`/v1/stats?ids=${A}`)).data.stats[A].views; // may be edge-cached; use the view response instead
  r = await view(A, events[4]);
  check('5 page openings (5 event ids) -> 5 counted', counted.every(Boolean) && counted.length === 5, JSON.stringify(counted));
  check('Retry of the same event id -> not counted again', r.status === 200 && r.data.counted === false && r.data.stats.views === before + 5, r.text);
  r = await view(B, events[0]);
  check('Reusing an event id for different content -> not counted', r.data?.counted === false, r.text);
  r = await view(A, randomUUID(), {}, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } });
  check('Crawler user agent -> accepted but not counted', r.status === 202 && r.data.counted === false, r.text);
  r = await view(A, randomUUID(), {}, { headers: { 'User-Agent': 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)' } });
  check('LinkedIn link-preview robot -> not counted', r.status === 202 && r.data.counted === false, r.text);
  r = await view(A, randomUUID(), {}, { headers: { 'User-Agent': LINKEDIN_APP } });
  check('LinkedIn in-app browser (a real reader) -> counted', r.status === 201 && r.data.counted === true, r.text);
  r = await view(A, randomUUID(), {}, { headers: { 'Sec-Purpose': 'prefetch;prerender' } });
  check('Prefetch/prerender request -> not counted', r.status === 202 && r.data.counted === false, r.text);
  r = await view(A, randomUUID(), {}, { headers: { 'User-Agent': 'Mozilla/5.0 HeadlessChrome/131.0 Safari/537.36 (X11; Linux x86_64)' } });
  check('Headless browser -> not counted', r.data?.counted === false, r.text);
  const parallelId = randomUUID();
  const par = await Promise.all([view(B, parallelId), view(B, parallelId), view(B, parallelId)]);
  check('3 concurrent retries of one event id -> counted exactly once', par.filter(x => x.data?.counted).length === 1, JSON.stringify(par.map(x => x.data?.counted)));
  // Area 2: counting never depends on the optional analytics choice.
  const visitorsBefore = sqlRow('SELECT COUNT(*) AS n FROM visitors')?.n;
  const declined = [];
  for (let i = 0; i < 3; i++) declined.push(await view(T, randomUUID())); // no visitorId: statistics declined / GPC
  const dv = declined.map(x => x.data?.stats?.views);
  check('Declined analytics: 3 repeat openings -> 3 independent counts (+1 each)', declined.every(x => x.status === 201 && x.data.counted) && dv[1] === dv[0] + 1 && dv[2] === dv[1] + 1, JSON.stringify(dv));
  check('Declined analytics: no visitor record created', sqlRow('SELECT COUNT(*) AS n FROM visitors')?.n === visitorsBefore, String(visitorsBefore));
  check('Declined analytics: view events stored without any browser code', sqlRow(`SELECT COUNT(*) AS n FROM view_events WHERE content_id = '${T}' AND visitor_hash IS NOT NULL`)?.n === 0);
  const visitor = randomUUID();
  const consentedA = await view(T, randomUUID(), { visitorId: visitor });
  check('Consented visitor: each opening also counts +1 (same rule as everyone)', consentedA.data?.stats?.views === dv[2] + 1, consentedA.text);
  await view(T, randomUUID(), { visitorId: visitor });
  await view(T, randomUUID(), { visitorId: visitor });
  r = await view(T, randomUUID(), { visitorId: randomUUID() });
  check('Consented visits recorded (visitor id hashed server-side)', r.data?.counted === true, r.text);

  group('Batched card counters (read-only)');
  r = await pub(`/v1/stats?ids=${[A, B, T].join(',')}`);
  const ids3 = r.data?.stats ? Object.keys(r.data.stats).sort().join() : '';
  check('One request returns counters for several items', r.status === 200 && ids3 === [A, B, T].sort().join(), r.text);
  check('Card counters expose only views/loves/comments', Object.values(r.data.stats).every(x => Object.keys(x).sort().join() === 'comments,loves,views'), r.text);
  check('Stats response is edge-cacheable (public, max-age=30)', /public, max-age=30/.test(r.headers.get('cache-control') ?? ''), r.headers.get('cache-control'));
  const viewsAfterStats = (await view(B, randomUUID())).data.stats.views;
  await pub(`/v1/stats?ids=${B}`); await pub(`/v1/stats?ids=${B},${A}`);
  const v2 = (await view(B, randomUUID())).data.stats.views;
  check('Reading counters never increments views', v2 === viewsAfterStats + 1, `${viewsAfterStats} -> ${v2}`);
  r = await pub(`/v1/stats?ids=${Array.from({ length: 51 }, (_, i) => 'article:x' + i).join(',')}`);
  check('More than 50 ids -> 400', r.status === 400, r.status);

  group('Love (idempotent desired state)');
  const b1 = randomUUID(), b2 = randomUUID();
  const love = (bid, active, cid = A) => pub('/v1/reactions/love', { method: 'PUT', body: { contentId: cid, browserId: bid, active } });
  r = await love(b1, true); const l1 = r.data?.loves;
  r = await love(b1, true);
  check('Love twice from one browser -> counted once', r.data?.loves === l1 && l1 === 1, `${l1} ${r.text}`);
  r = await love(b2, true);
  check('Love from a second browser -> 2', r.data?.loves === 2, r.text);
  r = await pub('/v1/reactions/state', { method: 'POST', body: { contentId: A, browserId: b1 } });
  check('Love state reported for the browser', r.data?.loved === true, r.text);
  r = await love(b1, false); await love(b1, false);
  check('Un-love twice -> 1 (no negative drift)', (await love(b1, false)).data?.loves === 1, r.text);
  // Area 3: Love identification is separate from optional visitor analytics. Even if the same UUID were used for both,
  // the stored codes differ (purpose-separated HMAC), so reactions can't be joined to visitor statistics.
  const shared = randomUUID();
  await love(shared, true, T);
  await view(T, randomUUID(), { visitorId: shared });
  const joins = sqlRow('SELECT (SELECT COUNT(*) FROM reactions r JOIN visitors v ON v.visitor_hash = r.visitor_hash) AS rv, (SELECT COUNT(*) FROM reactions r JOIN view_events e ON e.visitor_hash = r.visitor_hash) AS re');
  check('Love codes never match visitor-statistics codes (no join possible)', joins && joins.rv === 0 && joins.re === 0, JSON.stringify(joins));
  const loveNoStats = randomUUID();
  const visitorsBeforeLove = sqlRow('SELECT COUNT(*) AS n FROM visitors')?.n;
  r = await love(loveNoStats, true, T);
  check('Love works without visitor statistics and creates no visitor record', r.status === 200 && r.data.loved && sqlRow('SELECT COUNT(*) AS n FROM visitors')?.n === visitorsBeforeLove, r.text);
  await love(shared, false, T); await love(loveNoStats, false, T);
  const fromLinkedIn = randomUUID();
  const lovesT = (await love(fromLinkedIn, false, T)).data?.loves;
  r = await pub('/v1/reactions/love', { method: 'PUT', body: { contentId: T, browserId: fromLinkedIn, active: true }, headers: { 'User-Agent': LINKEDIN_APP } });
  check('Love from the LinkedIn in-app browser -> saved', r.status === 200 && r.data.loved === true && r.data.loves === lovesT + 1, r.text);
  await love(fromLinkedIn, false, T);
  r = await pub('/v1/reactions/love', { method: 'PUT', body: { contentId: A, browserId: 'nope', active: true } });
  check('Invalid browser id -> 400', r.status === 400, r.status);
  r = await pub('/v1/reactions/love', { method: 'PUT', body: { contentId: A, browserId: b1, active: 'yes' } });
  check('Non-boolean state -> 400', r.status === 400, r.status);

  group('Comments: validation and submission');
  const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
  const comment = (extra = {}) => pub('/v1/comments', { method: 'POST', body: { contentId: A, displayName: 'Jane Reader', body: 'Great article, thanks!', turnstileToken: TOKEN, submissionId: randomUUID(), ...extra } });
  r = await comment({ displayName: 'J' });
  check('Name shorter than 2 characters -> 422 with field message', r.status === 422 && r.data.fields?.displayName, r.text);
  r = await comment({ body: 'x'.repeat(2001) });
  check('Comment over 2000 characters -> 422', r.status === 422 && r.data.fields?.body, r.text);
  for (const n of ['Essam Shaaban', 'ESSAM_SHAABAN', 'Essam  Shaaban (official)', 'Еssam Shaaban', 'Admin', 'Shaaban']) {
    r = await comment({ displayName: n });
    check(`Reserved name "${n}" -> 422`, r.status === 422 && /reserved/i.test(r.data.fields?.displayName ?? ''), r.text);
  }
  r = await comment({ turnstileToken: '' });
  check('Missing Turnstile token -> 400', r.status === 400 && r.data.error === 'verification_required', r.text);
  r = await comment({ parentId: 'c_000000000000000000000000' });
  check('Reply to a non-existent/unapproved comment -> 400', r.status === 400, r.text);
  const sub1 = randomUUID();
  const xssName = '<img src=x onerror=alert(1)>';
  r = await comment({ submissionId: sub1, displayName: xssName, body: 'Hello <script>alert(1)</script>\n\nSecond paragraph.' });
  const c1 = r.data?.id;
  check('Valid comment -> 202 pending', r.status === 202 && r.data.status === 'pending' && /^c_[0-9a-f]{24}$/.test(c1 ?? ''), r.text);
  r = await comment({ submissionId: sub1, displayName: xssName, body: 'Hello <script>alert(1)</script>\n\nSecond paragraph.' });
  check('Retried submission (same submission id) -> same comment, no duplicate', r.data?.id === c1, r.text);
  r = await comment({ website: 'http://spam.example' });
  const honeypotId = r.data?.id;
  check('Honeypot field filled -> fake success', r.status === 202, r.text);
  r = await pub(`/v1/comments?contentId=${A}`);
  check('Pending comments are not public', r.status === 200 && r.data.count === 0, r.text);
  await sleep(1500);
  check('Owner emailed about the new comment', devLog.includes(`comment notification sent ${c1}`), devLog.slice(-600));
  check('Honeypot submission sends no email', !devLog.includes(`comment notification sent ${honeypotId}`));

  group('Moderation');
  r = await admin('/api/comments?status=pending');
  check('Pending queue lists the comment (honeypot submission not stored)', r.data?.items?.some(c => c.id === c1) && !r.data.items.some(c => c.id === honeypotId), r.text);
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c1], action: 'approve' } });
  check('Approve -> 200', r.status === 200 && r.data.updated === 1, r.text);
  r = await pub(`/v1/comments?contentId=${A}`);
  const pubC = r.data?.comments?.[0];
  check('Approved comment is public', r.data?.count === 1 && pubC?.id === c1, r.text);
  check('Public comment has only public fields', pubC && Object.keys(pubC).sort().join() === 'body,id,isAuthor,name,parentId,publishedAt', JSON.stringify(pubC));
  check('Comment text stored as plain text (markup kept literally, rendered with textContent)', pubC?.name === xssName && pubC?.body.includes('<script>'), JSON.stringify(pubC));
  check('Approved count updates counters', (await view(A, randomUUID())).data?.stats.comments === 1);
  r = await comment({ parentId: c1, displayName: 'Sam Visitor', body: 'Replying to Jane.' });
  const c2 = r.data?.id;
  check('Visitor reply to an approved comment -> pending', r.status === 202, r.text);
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c2], action: 'approve', note: 'ok' } });
  r = await admin(`/api/comments/${c1}/reply`, { method: 'POST', body: { body: 'Thanks for reading, Jane!' } });
  const c3 = r.data?.id;
  check('Author reply -> published immediately', r.status === 201 && r.data.status === 'approved', r.text);
  r = await pub(`/v1/comments?contentId=${A}`);
  const byId = Object.fromEntries((r.data?.comments ?? []).map(c => [c.id, c]));
  check('Replies are threaded under the parent', byId[c2]?.parentId === c1 && byId[c3]?.parentId === c1 && r.data.count === 3, r.text);
  check('Author reply carries the verified Author flag; visitor names do not', byId[c3]?.isAuthor === true && byId[c3]?.name === 'Essam Shaaban' && byId[c2]?.isAuthor === false, r.text);
  r = await comment({ parentId: c2, displayName: 'Third Person', body: 'Nested reply' });
  const c4 = r.data?.id;
  await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c4], action: 'approve' } });
  r = await pub(`/v1/comments?contentId=${A}`);
  check('Reply to a reply is attached to the top-level comment (one level deep)', r.data?.comments?.find(c => c.id === c4)?.parentId === c1, r.text);
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c1], action: 'reject' } });
  r = await pub(`/v1/comments?contentId=${A}`);
  check('Rejecting a parent hides it and its replies', r.data?.count === 0, r.text);
  check('Comment counter recomputed after rejection', (await view(A, randomUUID())).data?.stats.comments === 0);
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c1], action: 'restore' } });
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c1], action: 'approve' } });
  r = await pub(`/v1/comments?contentId=${A}`);
  check('Restore + approve brings the thread back', r.data?.count === 4, r.text);
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c2, c4], action: 'spam' } });
  check('Bulk action on 2 comments', r.data?.updated === 2, r.text);
  await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c2, c4], action: 'approve' } });
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: [c1], action: 'teleport' } });
  check('Unknown moderation action -> 400', r.status === 400, r.status);
  r = await admin('/api/comments/moderate', { method: 'POST', body: { ids: Array.from({ length: 101 }, () => 'c_000000000000000000000000') } });
  check('More than 100 ids -> 400', r.status === 400, r.status);
  r = await admin(`/api/audit?target=${c1}`);
  const acts = (r.data?.items ?? []).map(a => `${a.action}:${a.fromStatus}->${a.toStatus}`);
  check('Audit history records each transition with actor', acts.includes('approve:pending->approved') && acts.includes('reject:approved->rejected') && r.data.items.every(a => a.actor === ADMIN_EMAIL), JSON.stringify(acts));

  group('Reports');
  const reporter = randomUUID();
  r = await pub(`/v1/comments/${c2}/report`, { method: 'POST', body: { reason: 'spam', browserId: reporter } });
  check('Report a published comment -> 202', r.status === 202, r.text);
  await pub(`/v1/comments/${c2}/report`, { method: 'POST', body: { reason: 'abuse', browserId: reporter } });
  r = await admin('/api/comments?status=reported');
  const rep = r.data?.items?.find(c => c.id === c2);
  check('Duplicate report from the same browser counted once', rep?.reports === 1, JSON.stringify(rep));
  r = await pub(`/v1/comments/${c2}/report`, { method: 'POST', body: { reason: 'because' } });
  check('Invalid report reason -> 400', r.status === 400, r.status);
  r = await pub(`/v1/comments?contentId=${A}`);
  check('Reported comment stays visible until moderated', r.data?.comments?.some(c => c.id === c2), r.text);
  r = await admin(`/api/comments/${c2}/dismiss-reports`, { method: 'POST', body: {} });
  r = await admin('/api/comments?status=reported');
  check('Dismiss reports clears the flag', !r.data?.items?.some(c => c.id === c2), r.text);

  group('Admin analytics and privacy of reports');
  r = await admin('/api/overview');
  check('Overview returns totals', r.status === 200 && r.data.views > 0 && r.data.lifetime.loves >= 1, r.text);
  check('Unique visitors = consented browsers (3) and views per visitor = 5/3', r.data?.uniqueVisitors === 3 && r.data?.viewsPerVisitor === 1.67, `${r.data?.uniqueVisitors} ${r.data?.viewsPerVisitor}`);
  r = await admin('/api/trends?grain=day');
  check('Daily trend series covers the range', r.status === 200 && r.data.series.length === 30 && r.data.series.at(-1).views > 0, r.text.slice(0, 200));
  r = await admin('/api/trends?grain=week');
  check('Weekly grouping', r.status === 200 && r.data.series.length >= 5, r.data?.series?.length);
  r = await admin('/api/trends?grain=month&from=2026-01-01&to=2026-12-31');
  check('Monthly grouping with a custom date range', r.status === 200 && r.data.series.length === 12, r.data?.series?.length);
  r = await admin('/api/trends?from=2020-01-01&to=2026-12-31');
  check('Range over 400 days -> 400', r.status === 400, r.status);
  r = await admin('/api/content?sort=rangeViews&kind=article');
  check('Content list sorted by views, filtered by type', r.status === 200 && r.data.items[0].id === A && r.data.items.every(i => i.kind === 'article'), r.text.slice(0, 200));
  r = await admin(`/api/content?q=${encodeURIComponent('%')}`);
  check('Search treats % literally (LIKE escaped)', r.status === 200 && r.data.total === 0, r.data?.total);
  r = await admin('/api/events?limit=200');
  const labels = new Set((r.data?.items ?? []).map(e => e.visitor).filter(Boolean));
  check('Event log shows pseudonymous labels only (V-XXXXXXXX), 3 distinct', [...labels].every(l => /^V-[0-9A-F]{8}$/.test(l)) && labels.size === 3, JSON.stringify([...labels]));
  const adminDump = JSON.stringify([(await admin('/api/overview')).data, (await admin('/api/events?limit=200')).data, (await admin('/api/comments?status=all')).data, (await admin('/api/content')).data, (await admin('/api/audit')).data]);
  check('No stored hashes (64-hex) in any admin report', !HEX64.test(adminDump));
  const pubDump = JSON.stringify([(await pub(`/v1/comments?contentId=${A}`)).data, (await pub(`/v1/stats?ids=${A},${T}`)).data]);
  check('No identifiers in public responses', !HEX64.test(pubDump) && !/visitor|hash|report_count|status/.test(pubDump), pubDump.slice(0, 200));

  group('CSV exports');
  await comment({ displayName: '=HYPERLINK("http://evil.example","x")', body: '+SUM(1,2) and @cmd' });
  r = await admin('/api/export/comments.csv?status=pending');
  check('CSV export served as attachment', r.status === 200 && /text\/csv/.test(r.headers.get('content-type') ?? '') && /attachment/.test(r.headers.get('content-disposition') ?? ''), r.status);
  check('Formula cells neutralized with a leading apostrophe', r.text.includes(`"'=HYPERLINK(""http://evil.example"",""x"")"`) && r.text.includes(`"'+SUM(1,2) and @cmd"`), r.text.slice(0, 400));
  check('Every cell quoted', r.text.replace(/^﻿/, '').split('\r\n').filter(Boolean).every(line => line.startsWith('"') && line.endsWith('"')));
  r = await admin('/api/export/events.csv');
  check('Events CSV uses labels, never hashes', r.status === 200 && /V-[0-9A-F]{8}/.test(r.text) && !HEX64.test(r.text), r.text.slice(0, 300));
  r = await admin('/api/export/content.csv');
  check('Content CSV export', r.status === 200 && r.text.includes(A), r.status);
  r = await admin('/api/export/daily.csv');
  check('Daily totals CSV export', r.status === 200 && r.text.split('\r\n').length > 2, r.status);
  r = await admin('/api/audit');
  check('Exports are recorded in the audit log', r.data?.items?.some(a => a.action === 'export_comments') && r.data.items.some(a => a.action === 'export_events'), r.text.slice(0, 200));

  group('Voilà answer feedback');
  const fb = (body, o = {}) => pub('/v1/voila/feedback', { method: 'POST', body: { question: 'What is Microsoft Foundry?', answer: 'Microsoft Foundry is a platform for building AI apps and agents.', intent: 'ai-grounded', page: '/blog/', lang: 'en', ...body }, ...o });
  const sid = randomUUID();
  r = await fb({ submissionId: sid, rating: 'down' });
  check('Not helpful rating recorded immediately -> 202', r.status === 202 && r.data?.saved === true, r.text);
  r = await fb({ submissionId: sid, rating: 'down', reason: 'incomplete', comment: 'It should mention   the agent service.\n=cmd' });
  const row1 = sqlRow(`SELECT COUNT(*) AS n, MAX(reason) AS reason, MAX(comment) AS comment, MAX(rating) AS rating FROM voila_feedback WHERE submission_id = '${sid}'`);
  check('Comment for the same answer updates the same row (no duplicate)', r.status === 202 && row1?.n === 1 && row1.reason === 'incomplete' && /agent service/.test(row1.comment ?? ''), JSON.stringify(row1));
  r = await fb({ submissionId: sid, rating: 'up' });
  const row2 = sqlRow(`SELECT rating, reason, comment FROM voila_feedback WHERE submission_id = '${sid}'`);
  check('Switching to helpful clears the reason and comment', row2?.rating === 'up' && row2.reason === null && row2.comment === null, JSON.stringify(row2));
  r = await fb({ submissionId: sid, rating: 'down', reason: 'inaccurate', comment: 'Outdated name.' });
  r = await fb({ submissionId: randomUUID(), rating: 'up', question: 'Arabic سؤال', lang: 'ar', page: '/tools/' });
  check('Helpful rating with Arabic text accepted', r.status === 202, r.text);
  r = await fb({ submissionId: 'nope', rating: 'up' });
  check('Invalid submission id -> 400', r.status === 400, r.status);
  r = await fb({ submissionId: randomUUID(), rating: 'meh' });
  check('Invalid rating -> 400', r.status === 400, r.status);
  r = await fb({ submissionId: randomUUID(), rating: 'down', reason: 'because' });
  check('Unknown reason -> 400', r.status === 400, r.status);
  r = await fb({ submissionId: randomUUID(), rating: 'down', comment: 'x'.repeat(1001) });
  check('Comment over 1000 characters -> 422 with field message', r.status === 422 && !!r.data?.fields?.comment, r.text);
  r = await fb({ submissionId: randomUUID(), rating: 'up', question: '' });
  check('Missing question -> 400', r.status === 400, r.status);
  const hp = randomUUID();
  r = await fb({ submissionId: hp, rating: 'down', website: 'http://spam.example' });
  check('Honeypot filled -> pretends success, stores nothing', r.status === 202 && sqlRow(`SELECT COUNT(*) AS n FROM voila_feedback WHERE submission_id = '${hp}'`)?.n === 0, r.text);
  r = await fb({ submissionId: randomUUID(), rating: 'up' }, { origin: 'https://evil.example' });
  check('Feedback from another origin -> 403', r.status === 403, r.status);
  r = await fb({ submissionId: randomUUID(), rating: 'up', page: 'javascript:alert(1)', intent: 'Bad Intent!' });
  const bad = sqlRow(`SELECT page_path, intent FROM voila_feedback ORDER BY created_at DESC, rowid DESC LIMIT 1`);
  check('Invalid page path and intent are dropped, not stored', r.status === 202 && bad?.page_path === null && bad?.intent === null, JSON.stringify(bad));
  check('No visitor identifiers stored with feedback', !Object.keys(sqlRow('SELECT * FROM voila_feedback LIMIT 1') ?? {}).some(k => /visitor|ip|hash|agent/i.test(k)));
  r = await admin('/api/feedback?rating=down');
  const item = r.data?.items?.find(i => i.question === 'What is Microsoft Foundry?');
  check('Admin lists not-helpful feedback with reason and comment', r.status === 200 && item?.reason === 'inaccurate' && item?.comment === 'Outdated name.' && item?.status === 'new', r.text.slice(0, 300));
  check('Admin feedback summary counts', r.data?.summary?.total === 3 && r.data.summary.up === 2 && r.data.summary.down === 1 && r.data.summary.withComment === 1 && r.data.summary.downNew >= 1, JSON.stringify(r.data?.summary));
  r = await admin('/api/feedback?q=' + encodeURIComponent('Outdated'));
  check('Admin feedback search matches comments', r.data?.total === 1, r.text.slice(0, 200));
  r = await admin('/api/overview');
  check('Overview includes feedback totals', r.data?.feedback?.total === 3 && r.data.feedback.downNew === 1, JSON.stringify(r.data?.feedback));
  r = await admin('/api/feedback/action', { method: 'POST', body: { ids: [item?.id], action: 'reviewed' }, headers: { 'X-CSRF-Token': '' } });
  check('Feedback action without CSRF token -> 403', r.status === 403, r.status);
  r = await admin('/api/feedback/action', { method: 'POST', body: { ids: ["f_x' OR 1=1"], action: 'reviewed' } });
  check('Feedback action with invalid id -> 400', r.status === 400, r.status);
  r = await admin('/api/feedback/action', { method: 'POST', body: { ids: [item?.id], action: 'reviewed' } });
  check('Mark feedback reviewed', r.status === 200 && r.data.updated === 1, r.text);
  r = await admin('/api/feedback?status=reviewed');
  check('Reviewed filter returns it', r.data?.items?.some(i => i.id === item?.id), r.text.slice(0, 200));
  r = await admin('/api/export/feedback.csv?rating=down');
  check('Feedback CSV export', r.status === 200 && /attachment/.test(r.headers.get('content-disposition') ?? '') && r.text.includes('Outdated name.'), r.text.slice(0, 200));
  const extra = (await admin('/api/feedback?rating=up')).data?.items?.[0]?.id;
  r = await admin('/api/feedback/action', { method: 'POST', body: { ids: [extra], action: 'delete' } });
  check('Delete feedback', r.status === 200 && r.data.updated === 1 && sqlRow(`SELECT COUNT(*) AS n FROM voila_feedback WHERE id = '${extra}'`)?.n === 0, r.text);
  r = await admin('/api/audit');
  check('Feedback review, deletion and export are audited', ['feedback_status', 'feedback_delete', 'export_feedback'].every(a => r.data?.items?.some(x => x.action === a)), r.text.slice(0, 200));

  group('Sync safety');
  manifestBody = JSON.stringify({ version: 1, items: manifest.items.slice(0, 2) });
  r = await admin('/api/content/sync', { method: 'POST', body: {} });
  check('Manifest that would deactivate most content -> 409 guard', r.status === 409 && r.data.error === 'sync_guard', r.text);
  manifestBody = JSON.stringify({ version: 1, items: manifest.items.filter(i => i.id !== B) });
  r = await admin('/api/content/sync', { method: 'POST', body: {} });
  check('Removed item is deactivated', r.data?.deactivated === 1, r.text);
  r = await view(B, randomUUID());
  check('Inactive content no longer accepts views', r.status === 404, r.status);
  manifestBody = '{"version":1,"items":[{"id":"article:Bad Id","kind":"article","title":"x","path":"/x/"}]}';
  r = await admin('/api/content/sync', { method: 'POST', body: {} });
  check('Invalid manifest rejected, nothing changed', r.status === 502, r.text);
  manifestBody = realManifest;
  r = await admin('/api/content/sync', { method: 'POST', body: {} });
  const back = await view(B, randomUUID());
  check('Item returning to the manifest is reactivated with its history', r.data?.updated === 1 && back.status === 201 && back.data.stats.views > 1, `${r.text} ${back.text}`);

  group('Retention cleanup keeps historical statistics (area 4)');
  // Simulate 3 views counted on 2024-01-01 exactly as the view transaction records them (events + daily total +
  // lifetime counter + one consented visitor), then run the daily cron that deletes detailed logs past retention.
  const old = '2024-01-01';
  const [C, D] = manifest.items.filter(i => i.kind === 'article').slice(2, 4).map(i => i.id);
  sql(`INSERT INTO view_events (event_id, content_id, visitor_hash, occurred_at, day, nonce) VALUES ('11111111-1111-4111-8111-111111111111', '${A}', 'oldvisitorhash', '${old}T10:00:00Z', '${old}', 'n1'), ('22222222-2222-4222-8222-222222222222', '${A}', NULL, '${old}T11:00:00Z', '${old}', 'n2'), ('33333333-3333-4333-8333-333333333333', '${A}', NULL, '${old}T12:00:00Z', '${old}', 'n3'); INSERT INTO daily_views (day, content_id, views) VALUES ('${old}', '${A}', 3); UPDATE content_stats SET views = views + 3 WHERE content_id = '${A}'; INSERT INTO visitors (visitor_hash, first_seen, last_seen, first_day, last_day, active_days, views) VALUES ('oldvisitorhash', '${old}T10:00:00Z', '${old}T10:00:00Z', '${old}', '${old}', 1, 1); INSERT INTO rate_limits (key, window_start, count) VALUES ('old:key', 1000, 1); INSERT INTO comments (id, content_id, display_name, body, status, created_at, updated_at) VALUES ('c_aaaaaaaaaaaaaaaaaaaaaaaa', '${A}', 'Old', 'spam', 'spam', '${old}T00:00:00Z', '${old}T00:00:00Z'); INSERT INTO voila_feedback (id, submission_id, rating, question, answer, status, created_at, updated_at) VALUES ('f_aaaaaaaaaaaaaaaaaaaaaaaa', '44444444-4444-4444-8444-444444444444', 'up', 'q', 'a', 'new', '${old}T00:00:00Z', '${old}T00:00:00Z')`);
  const snap = () => sqlRow(`SELECT (SELECT views FROM content_stats WHERE content_id = '${A}') AS a, (SELECT SUM(views) FROM content_stats) AS total, (SELECT SUM(views) FROM daily_views) AS daily, (SELECT COUNT(*) FROM view_events WHERE day = '${old}') AS ev, (SELECT COUNT(*) FROM visitors WHERE visitor_hash = 'oldvisitorhash') AS vis, (SELECT COUNT(*) FROM rate_limits WHERE key = 'old:key') AS rl, (SELECT COUNT(*) FROM comments WHERE id = 'c_aaaaaaaaaaaaaaaaaaaaaaaa') AS cm, (SELECT COUNT(*) FROM voila_feedback WHERE id = 'f_aaaaaaaaaaaaaaaaaaaaaaaa') AS fb, (SELECT COUNT(*) FROM voila_feedback) AS fbAll`);
  const pre = snap();
  const pubPre = (await pub(`/v1/stats?ids=${A},${C}`)).data?.stats?.[A]?.views;
  const ovPre = (await admin('/api/overview')).data?.lifetime?.views;
  check('Setup: old detailed events present before cleanup', pre?.ev === 3 && pre?.vis === 1, JSON.stringify(pre));
  r = await req(`${API}/__scheduled?cron=17+3+*+*+*`, { origin: null });
  await new Promise(res => setTimeout(res, 1500));
  const post = snap();
  check('Cron handler runs', r.status === 200, r.status);
  check('Detailed logs past retention deleted (view events, old visitor record, rate-limit rows, old spam)', post && post.ev === 0 && post.vis === 0 && post.rl === 0 && post.cm === 0, JSON.stringify(post));
  check('Voilà feedback past retention deleted, recent feedback kept', pre?.fb === 1 && post?.fb === 0 && post.fbAll === pre.fbAll - 1, JSON.stringify(post));
  check('Lifetime view counter for the item unchanged by cleanup', post?.a === pre?.a, `${pre?.a} -> ${post?.a}`);
  check('Sum of all lifetime counters unchanged', post?.total === pre?.total, `${pre?.total} -> ${post?.total}`);
  check('Daily totals unchanged (kept permanently)', post?.daily === pre?.daily, `${pre?.daily} -> ${post?.daily}`);
  const pubPost = (await pub(`/v1/stats?ids=${A},${C},${D}`)).data?.stats?.[A]?.views; // different id set = uncached read
  check('Public view count unchanged after cleanup', typeof pubPre === 'number' && pubPost === pubPre, `${pubPre} -> ${pubPost}`);
  check('Admin lifetime views unchanged after cleanup', typeof ovPre === 'number' && (await admin('/api/overview')).data?.lifetime?.views === ovPre, String(ovPre));
  r = await admin('/api/overview?from=2024-01-01&to=2024-12-31');
  check('Historical period still reports its views from daily totals (events gone)', r.data?.views === 3 && r.data?.uniqueVisitors === 0, `${r.data?.views} ${r.data?.uniqueVisitors}`);
  r = await admin('/api/trends?grain=month&from=2024-01-01&to=2024-12-31');
  check('Historical monthly trend still shows January 2024', r.data?.series?.find(s => s.period === '2024-01')?.views === 3, JSON.stringify(r.data?.series?.[0]));
  const v3 = await view(A, randomUUID());
  check('Counting continues from the preserved lifetime total', v3.data?.stats?.views === post.a + 1, `${post?.a} -> ${v3.data?.stats?.views}`);

  group('Other');
  r = await pub('/v1/newsletter/subscribe', { method: 'POST', body: { email: 'reader@example.test' } });
  check('Newsletter endpoint disabled (503), nothing sent', r.status === 503 && r.data.error === 'newsletter_disabled', r.text);

  group('Rate limits');
  let limited = false, n = 0;
  for (; n < 8 && !limited; n++) { r = await comment({ displayName: `Rate Tester ${n}`, body: `Message ${n}` }); limited = r.status === 429; }
  check('Comment rate limit (5 per 10 minutes per network) -> 429', limited, `stopped after ${n}`);
  check('Rate-limit message is human readable', /try again later/i.test(r.data?.message ?? ''), r.text);

  await productionIsolation();
}

// Area 1: one Worker, two domains. Restart the Worker in production mode (real hostnames from wrangler.toml,
// ENVIRONMENT=production, so the localhost /admin route and the local JWKS override are disabled) and send requests
// with explicit Host headers, as Cloudflare routes them.
function hostReq(host, p, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const q = http.request({ host: '127.0.0.1', port: 8787, path: p, method, headers: { Host: host, 'User-Agent': UA, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers } }, res => {
      let text = ''; res.on('data', c => (text += c)); res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* not json */ } resolve({ status: res.statusCode, headers: res.headers, text, data: json }); });
    });
    q.on('error', reject);
    if (data) q.write(data);
    q.end();
  });
}

async function productionIsolation() {
  group('Production host isolation (area 1)');
  const toml = readFileSync(path.join(workerDir, 'wrangler.toml'), 'utf8');
  check('wrangler.toml: workers.dev URL disabled', /^workers_dev\s*=\s*false/m.test(toml));
  check('wrangler.toml: preview URLs disabled', /^preview_urls\s*=\s*false/m.test(toml));
  const routes = [...toml.matchAll(/pattern\s*=\s*"([^"]+)",\s*custom_domain\s*=\s*true/g)].map(m => m[1]).sort();
  check('wrangler.toml: routes are exactly the two custom domains', routes.join() === 'admin.essamshaaban.com,api.essamshaaban.com', routes.join());
  const API_HOST = toml.match(/^API_HOST\s*=\s*"([^"]+)"/m)[1], ADMIN_HOST = toml.match(/^ADMIN_HOST\s*=\s*"([^"]+)"/m)[1];

  stopDev();
  for (let i = 0; i < 40; i++) { try { await fetch(API + '/'); await new Promise(r => setTimeout(r, 250)); } catch { break; } }
  const devVars = readFileSync(devVarsPath, 'utf8').replace(/^ENVIRONMENT=.*$/m, 'ENVIRONMENT=production').replace(/^SITE_ORIGINS=.*$/m, 'SITE_ORIGINS=https://essamshaaban.com');
  writeFileSync(devVarsPath, devVars); // ACCESS_JWKS deliberately left in: it must be ignored in production
  await startDev();

  const tok = { 'Cf-Access-Jwt-Assertion': adminToken, 'X-CSRF-Token': csrf };
  const adminPaths = ['/api/session', '/api/overview', '/api/comments?status=all', '/api/events', '/api/audit', '/api/export/events.csv', '/api/export/comments.csv', '/', '/admin.js', '/admin/', '/admin/api/session', '/admin/api/overview'];
  const onApi = await Promise.all(adminPaths.map(p => hostReq(API_HOST, p, { headers: tok })));
  check(`Admin pages and API unreachable on ${API_HOST} (${adminPaths.length - 1} paths, valid admin token sent) -> 404`, onApi.every((x, i) => adminPaths[i] === '/' ? x.data?.status === 'ok' : x.status === 404), onApi.map((x, i) => `${adminPaths[i]}=${x.status}`).join(' '));
  const writePaths = ['/api/comments/moderate', '/api/content/sync', '/api/comments/c_000000000000000000000000/reply', '/admin/api/comments/moderate'];
  const wBody = { ids: ['c_000000000000000000000000'], action: 'approve', body: 'x', force: true };
  const writes = await Promise.all(writePaths.map(p => hostReq(API_HOST, p, { method: 'POST', headers: { ...tok, Origin: 'https://essamshaaban.com' }, body: wBody })));
  check('Admin write endpoints unreachable on the API host, even from the site origin -> 404', writes.every(x => x.status === 404), writes.map(x => x.status).join());
  const writesForeign = await Promise.all(writePaths.map(p => hostReq(API_HOST, p, { method: 'POST', headers: { ...tok, Origin: `https://${API_HOST}` }, body: wBody })));
  check('Admin writes from any other origin rejected on the API host before routing -> 403', writesForeign.every(x => x.status === 403), writesForeign.map(x => x.status).join());
  check('Admin data never served from the API host (no CSRF token, no email in any response)', onApi.every(x => !/csrf|admin@example/i.test(x.text)));

  for (const host of ['essamshaaban-engagement.example.workers.dev', 'localhost:8787', '127.0.0.1:8787', 'essamshaaban.com', 'evil.example']) {
    const rs = await Promise.all(['/api/session', '/admin/', '/admin/api/session', '/v1/stats?ids=' + A].map(p => hostReq(host, p, { headers: tok })));
    check(`Alternate host ${host}: everything -> 404 (no admin, no API)`, rs.every(x => x.status === 404), rs.map(x => x.status).join());
  }

  r0: {
    const r = await hostReq(ADMIN_HOST, '/api/session');
    check(`${ADMIN_HOST} without an Access token -> 401`, r.status === 401, r.status);
    const r2 = await hostReq(ADMIN_HOST, '/api/session', { headers: tok });
    check('Locally signed token rejected in production mode (development key override ignored)', r2.status !== 200 && !/csrf/.test(r2.text), `${r2.status} ${r2.text}`);
    const r3 = await hostReq(ADMIN_HOST, '/api/session', { headers: { ...tok, Origin: 'https://essamshaaban.com' } });
    check('Admin host sends no CORS Allow-Origin', !r3.headers['access-control-allow-origin'], r3.headers['access-control-allow-origin']);
    const r4 = await Promise.all([hostReq(ADMIN_HOST, '/v1/stats?ids=' + A), hostReq(ADMIN_HOST, '/v1/views', { method: 'POST', headers: { Origin: 'https://essamshaaban.com' }, body: { contentId: A, eventId: randomUUID() } })]);
    check('Public API is not served on the admin host either', r4.every(x => x.status === 404), r4.map(x => x.status).join());
    const r5 = await hostReq(API_HOST, '/v1/stats?ids=' + A, { headers: { Origin: 'https://essamshaaban.com' } });
    check(`Public API works on ${API_HOST} with the production origin`, r5.status === 200 && r5.headers['access-control-allow-origin'] === 'https://essamshaaban.com', `${r5.status} ${r5.headers['access-control-allow-origin']}`);
    const r6 = await hostReq(API_HOST, '/v1/stats?ids=' + A, { headers: { Origin: 'http://localhost:4321' } });
    check('Production mode does not allow localhost origins', !r6.headers['access-control-allow-origin'], r6.headers['access-control-allow-origin']);
    break r0;
  }
}

try {
  await main();
} catch (e) {
  check('Test run completed without crashing', false, `${e.stack}\n--- wrangler dev log (tail) ---\n${devLog.slice(-3000)}`);
} finally {
  try { db?.close(); } catch { /* ignore */ }
  stopDev();
  manifestServer.close();
  restoreVars();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? `; FAILED: ${failed.map(f => f.name).join(' | ')}` : ''}`);
  writeFileSync(path.join(here, '.state', 'last-results.json'), JSON.stringify(results, null, 1));
  process.exit(failed.length ? 1 : 0);
}
