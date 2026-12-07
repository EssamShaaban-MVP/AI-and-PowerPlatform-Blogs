// Tests for the IndexNow integration (node:test, no dependencies). Run: npm run test:indexnow
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isValidKey, keyLocation, isSubmittableUrl, sitemapUrls, htmlPathFor, fingerprint, meaningfulContent, removeElementsWithAttr,
  buildState, detectChanges, buildPayloads, classifyResponse, retryDelayMs, submitPayload, verifyKeyFile, shouldSubmit,
  MAX_URLS_PER_REQUEST, HOST, ENDPOINT, reconcile, advanceState, planNotification, planInitial, liveStateUsable, shouldRun,
} from './lib.mjs';
import { INDEXNOW_KEY } from './key.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const page = ({ title = 'Post', desc = 'Description', main = '<h1>Hello</h1><p>Body</p>', footer = '© 2026', extraHead = '' } = {}) =>
  `<!doctype html><html><head><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="https://essamshaaban.com/blog/x/">${extraHead}<script>var t=${Math.random()}</script></head>` +
  `<body><header>nav</header><main id="main">${main}</main><footer>${footer}</footer></body></html>`;

// ---------- key ----------
test('key: generated key is valid and the public key file contains exactly the key', () => {
  assert.ok(isValidKey(INDEXNOW_KEY));
  const file = path.join(root, 'public', `${INDEXNOW_KEY}.txt`);
  assert.ok(existsSync(file), 'public/<key>.txt exists');
  const raw = readFileSync(file);
  assert.equal(raw.toString('utf8'), INDEXNOW_KEY);
  assert.ok(!raw.toString('utf8').startsWith('﻿'), 'no BOM');
  assert.equal(keyLocation(INDEXNOW_KEY), `https://essamshaaban.com/${INDEXNOW_KEY}.txt`);
});
test('key: format rules (8-128 chars, a-z A-Z 0-9 -)', () => {
  assert.ok(isValidKey('abcd1234'));
  assert.ok(!isValidKey('short'));
  assert.ok(!isValidKey('x'.repeat(129)));
  assert.ok(!isValidKey('has space123'));
  assert.ok(!isValidKey('under_score1'));
});

// ---------- URL filtering ----------
test('filter: canonical production pages are submittable', () => {
  for (const u of ['https://essamshaaban.com/', 'https://essamshaaban.com/blog/post/', 'https://essamshaaban.com/tools/agent-orchestration/handoff/', 'https://essamshaaban.com/privacy/'])
    assert.ok(isSubmittableUrl(u), u);
});
test('filter: excluded hosts, schemes, admin/API, assets, technical files and manifests', () => {
  for (const u of [
    'http://essamshaaban.com/', 'https://www.essamshaaban.com/', 'https://api.essamshaaban.com/v1/stats', 'https://admin.essamshaaban.com/',
    'http://localhost:4321/', 'http://127.0.0.1:8787/', 'https://essamshaaban-mvp.github.io/AI-and-PowerPlatform-Blogs/', 'https://essamshaaban-engagement.x.workers.dev/',
    'https://essamshaaban.com/api/session', 'https://essamshaaban.com/admin/', 'https://essamshaaban.com/_astro/app.abc12345.js',
    'https://essamshaaban.com/og/blog/x.jpg', 'https://essamshaaban.com/thumbs/a.webp', 'https://essamshaaban.com/engagement-content.json',
    'https://essamshaaban.com/indexnow-state.json', 'https://essamshaaban.com/assistant-index.json', 'https://essamshaaban.com/sitemap-0.xml',
    'https://essamshaaban.com/rss.xml', 'https://essamshaaban.com/robots.txt', `https://essamshaaban.com/${INDEXNOW_KEY}.txt`,
    'https://essamshaaban.com/?q=1', 'https://essamshaaban.com/blog/#x', 'not a url',
  ]) assert.ok(!isSubmittableUrl(u), u);
});
test('sitemap parsing and HTML path mapping', () => {
  assert.deepEqual(sitemapUrls('<urlset><url><loc>https://essamshaaban.com/</loc></url><url><loc> https://essamshaaban.com/a/ </loc></url></urlset>'), ['https://essamshaaban.com/', 'https://essamshaaban.com/a/']);
  assert.equal(htmlPathFor('https://essamshaaban.com/'), 'index.html');
  assert.equal(htmlPathFor('https://essamshaaban.com/blog/x/'), 'blog/x/index.html');
});

// ---------- fingerprinting ----------
test('fingerprint: stable across scripts, hashed assets, build ids, chrome (footer year) and whitespace', () => {
  const a = page({ main: '<p class="a">Body <img src="/_astro/pic.AbCdEf12.webp" alt="x"></p><astro-island uid="Z1a">x</astro-island>', footer: '© 2026' });
  const b = page({ main: '<div><p class="b"  data-astro-cid-xyz12>Body\n <img src="/_astro/pic.ZzYy9876.webp" alt="x"></p></div><astro-island uid="Q9b">x</astro-island>', footer: '© 2027' });
  assert.equal(fingerprint(a), fingerprint(b));
});
test('fingerprint: engagement widgets and their counts never change it', () => {
  const plain = page({ main: '<h1>T</h1><p>Body</p>' });
  const withEng = page({ main: '<h1>T</h1><div class="eng-bar" data-eng-bar data-content-id="article:x"><span><span data-eng-n="views">1,234</span></span><button data-eng-love>Love</button></div><p>Body</p><section class="eng-discussion" id="discussion" data-eng-discussion><h2>Join the Discussion</h2><ul><li>Comment</li></ul></section><a href="/blog/y/"><span class="eng-counts" data-eng-counts><span>5</span></span>Read</a>' });
  const withEngMoreCounts = withEng.replace('1,234', '9,999');
  assert.equal(fingerprint(withEng), fingerprint(withEngMoreCounts));
  assert.equal(meaningfulContent(withEng).includes('Join the Discussion'), false);
  assert.equal(fingerprint(plain), fingerprint(withEng.replace('<a href="/blog/y/"><span class="eng-counts" data-eng-counts><span>5</span></span>Read</a>', '')));
});
test('fingerprint: real content changes are detected (text, title, description, links, images, robots)', () => {
  const base = fingerprint(page());
  assert.notEqual(base, fingerprint(page({ main: '<h1>Hello</h1><p>Body changed</p>' })));
  assert.notEqual(base, fingerprint(page({ title: 'New title' })));
  assert.notEqual(base, fingerprint(page({ desc: 'New description' })));
  assert.notEqual(base, fingerprint(page({ main: '<h1>Hello</h1><p>Body <a href="/new/">x</a></p>' })));
  assert.notEqual(fingerprint(page({ main: '<img src="/a.png" alt="old">' })), fingerprint(page({ main: '<img src="/a.png" alt="new">' })));
  assert.notEqual(base, fingerprint(page({ extraHead: '<meta name="robots" content="noindex">' })));
});
test('removeElementsWithAttr handles nesting', () => {
  assert.equal(removeElementsWithAttr('<p>a<div data-x><div>b</div><div>c</div></div>d</p>', 'data-x'), '<p>ad</p>');
  assert.equal(removeElementsWithAttr('<span data-x="1"><span>n</span></span>ok', 'data-x'), 'ok');
});

// ---------- state + change detection ----------
const S = pages => ({ version: 1, site: 'https://essamshaaban.com', pages });
test('buildState: excludes noindex pages, non-submittable URLs and missing files', () => {
  const st = buildState([
    { url: 'https://essamshaaban.com/a/', html: page() },
    { url: 'https://essamshaaban.com/soon/', html: page({ extraHead: '<meta name="robots" content="noindex, follow">' }) },
    { url: 'https://essamshaaban.com/x.json', html: '{}' },
    { url: 'https://essamshaaban.com/missing/', html: null },
  ]);
  assert.deepEqual(Object.keys(st.pages), ['https://essamshaaban.com/a/']);
});
test('detectChanges: new, updated and deleted pages; unchanged pages are not resubmitted', () => {
  const prev = S({ 'https://essamshaaban.com/': 'h1', 'https://essamshaaban.com/blog/old/': 'o1', 'https://essamshaaban.com/blog/gone/': 'g1', 'https://essamshaaban.com/tools/x/': 't1' });
  const cur = S({ 'https://essamshaaban.com/': 'h2', 'https://essamshaaban.com/blog/old/': 'o1', 'https://essamshaaban.com/blog/new/': 'n1', 'https://essamshaaban.com/tools/x/': 't1', 'https://essamshaaban.com/tools/new-tool/': 'nt' });
  const c = detectChanges(prev, cur);
  assert.equal(c.baseline, false);
  assert.deepEqual(c.added, ['https://essamshaaban.com/blog/new/', 'https://essamshaaban.com/tools/new-tool/']);
  assert.deepEqual(c.updated, ['https://essamshaaban.com/']);
  assert.deepEqual(c.removed, ['https://essamshaaban.com/blog/gone/']);
  assert.ok(!c.urls.includes('https://essamshaaban.com/blog/old/'), 'unchanged URL not submitted');
  assert.ok(!c.urls.includes('https://essamshaaban.com/tools/x/'));
  assert.equal(c.urls.length, 4);
});
test('detectChanges: identical builds (e.g. documentation-only commits) produce no URLs', () => {
  const s = S({ 'https://essamshaaban.com/': 'h', 'https://essamshaaban.com/a/': 'a' });
  assert.deepEqual(detectChanges(s, structuredClone(s)).urls, []);
});
test('detectChanges: missing or invalid previous state -> baseline, nothing submitted', () => {
  const cur = S({ 'https://essamshaaban.com/': 'h' });
  for (const prev of [null, undefined, {}, { version: 2, site: 'https://essamshaaban.com', pages: {} }, { version: 1, site: 'https://other.example', pages: {} }])
    assert.deepEqual(detectChanges(prev, cur), { baseline: true, added: [], updated: [], removed: [], urls: [] });
  assert.throws(() => detectChanges(cur, null));
});

// ---------- payload ----------
test('payload: protocol fields, canonical URLs only, de-duplicated, chunked at 10,000', () => {
  const [p] = buildPayloads(['https://essamshaaban.com/a/', 'https://essamshaaban.com/a/', 'http://localhost:4321/x'], INDEXNOW_KEY);
  assert.deepEqual(Object.keys(p), ['host', 'key', 'keyLocation', 'urlList']);
  assert.equal(p.host, HOST);
  assert.equal(p.key, INDEXNOW_KEY);
  assert.equal(p.keyLocation, `https://essamshaaban.com/${INDEXNOW_KEY}.txt`);
  assert.deepEqual(p.urlList, ['https://essamshaaban.com/a/']);
  const many = Array.from({ length: MAX_URLS_PER_REQUEST + 5 }, (_, i) => `https://essamshaaban.com/p${i}/`);
  const chunks = buildPayloads(many, INDEXNOW_KEY);
  assert.deepEqual(chunks.map(c => c.urlList.length), [MAX_URLS_PER_REQUEST, 5]);
  assert.throws(() => buildPayloads(['https://essamshaaban.com/'], 'bad key'));
  assert.equal(ENDPOINT, 'https://api.indexnow.org/indexnow');
});

// ---------- responses + retries ----------
test('responses: documented codes are classified correctly', () => {
  assert.deepEqual([200, 202].map(s => classifyResponse(s).ok), [true, true]);
  for (const s of [400, 403, 422]) assert.deepEqual([classifyResponse(s).ok, classifyResponse(s).retry], [false, false], String(s));
  assert.deepEqual([classifyResponse(429).ok, classifyResponse(429).retry], [false, true]);
  assert.equal(classifyResponse(503).retry, true);
  assert.equal(classifyResponse(0).retry, true);
  assert.equal(classifyResponse(418).retry, false);
});
test('retry delay: honours Retry-After, otherwise bounded exponential backoff', () => {
  assert.equal(retryDelayMs(1, '30'), 30_000);
  assert.equal(retryDelayMs(1, '99999'), 120_000);
  assert.equal(retryDelayMs(1, null), 5_000);
  assert.equal(retryDelayMs(3, null), 20_000);
  assert.equal(retryDelayMs(10, null), 120_000);
});
const fakeFetch = statuses => { const calls = []; return { calls, fn: async (url, init) => { calls.push({ url, init }); const s = statuses.shift(); if (s === 'throw') throw new Error('net'); return { status: s, headers: { get: () => null } }; } }; };
test('submit: 429 then 200 -> retried and accepted; request is a JSON POST to the official endpoint', async () => {
  const f = fakeFetch([429, 200]); const sleeps = [];
  const r = await submitPayload({ host: HOST, key: INDEXNOW_KEY, keyLocation: 'k', urlList: ['https://essamshaaban.com/'] }, { fetchImpl: f.fn, sleep: async ms => { sleeps.push(ms); } });
  assert.equal(r.ok, true); assert.equal(r.status, 200); assert.equal(r.attempts, 2); assert.equal(sleeps.length, 1);
  assert.equal(f.calls[0].url, 'https://api.indexnow.org/indexnow');
  assert.equal(f.calls[0].init.method, 'POST');
  assert.equal(f.calls[0].init.headers['Content-Type'], 'application/json; charset=utf-8');
  assert.deepEqual(JSON.parse(f.calls[0].init.body).urlList, ['https://essamshaaban.com/']);
});
test('submit: 202 accepted (key validation pending) without retry', async () => {
  const f = fakeFetch([202]);
  const r = await submitPayload({ urlList: [] }, { fetchImpl: f.fn, sleep: async () => {} });
  assert.equal(r.ok, true); assert.equal(r.attempts, 1);
});
test('submit: 400/403/422 are not retried', async () => {
  for (const s of [400, 403, 422]) {
    const f = fakeFetch([s, 200]);
    const r = await submitPayload({ urlList: [] }, { fetchImpl: f.fn, sleep: async () => {} });
    assert.equal(r.ok, false); assert.equal(r.attempts, 1, String(s));
  }
});
test('submit: bounded retries for persistent 429 / network errors; never throws', async () => {
  const f = fakeFetch([429, 'throw', 503, 429, 200]);
  const r = await submitPayload({ urlList: [] }, { fetchImpl: f.fn, sleep: async () => {}, maxAttempts: 4 });
  assert.equal(r.ok, false); assert.equal(r.attempts, 4); assert.equal(f.calls.length, 4);
});
test('key verification: succeeds only when the live file contains exactly the key; retries while propagating', async () => {
  let n = 0;
  const fetchImpl = async () => (++n < 3 ? { ok: false, status: 404, text: async () => '' } : { ok: true, status: 200, text: async () => INDEXNOW_KEY + '\n' });
  assert.deepEqual(await verifyKeyFile(INDEXNOW_KEY, { fetchImpl, sleep: async () => {}, attempts: 5 }), { ok: true, attempts: 3 });
  const wrong = async () => ({ ok: true, status: 200, text: async () => 'other-key-123' });
  const r = await verifyKeyFile(INDEXNOW_KEY, { fetchImpl: wrong, sleep: async () => {}, attempts: 2 });
  assert.equal(r.ok, false); assert.match(r.detail, /does not match/);
});

// ---------- deployment conditions ----------
test('deployment conditions: submit only on main, after a successful deploy, with real changes', () => {
  const changes = { baseline: false, urls: ['https://essamshaaban.com/'] };
  assert.equal(shouldSubmit({ ref: 'refs/heads/main', deployResult: 'success', changes }).submit, true);
  assert.equal(shouldSubmit({ ref: 'refs/heads/feature', deployResult: 'success', changes }).submit, false);
  for (const r of ['failure', 'cancelled', 'skipped', undefined]) assert.equal(shouldSubmit({ ref: 'refs/heads/main', deployResult: r, changes }).submit, false, String(r));
  assert.equal(shouldSubmit({ ref: 'refs/heads/main', deployResult: 'success', changes: null }).submit, false);
  assert.equal(shouldSubmit({ ref: 'refs/heads/main', deployResult: 'success', changes: { baseline: true, urls: [] } }).submit, false);
  assert.equal(shouldSubmit({ ref: 'refs/heads/main', deployResult: 'success', changes: { baseline: false, urls: [] } }).submit, false);
});

// ---------- integration with the real build (when dist/ exists) ----------
test('real build: state excludes noindex/redirect/soon pages and technical files', { skip: !existsSync(path.join(root, 'dist', 'indexnow-state.json')) }, () => {
  const st = JSON.parse(readFileSync(path.join(root, 'dist', 'indexnow-state.json'), 'utf8'));
  const urls = Object.keys(st.pages);
  assert.ok(urls.length >= 50);
  assert.ok(urls.every(isSubmittableUrl));
  for (const bad of ['/certifications/', '/expertise/', '/community/', '/projects/']) assert.ok(!urls.includes(`https://essamshaaban.com${bad}`), bad);
  assert.ok(urls.includes('https://essamshaaban.com/'));
  assert.ok(urls.includes('https://essamshaaban.com/tools/agentic-ai-patterns/'));
});

// ---------- reliability: notified state vs live state ----------
const U = p => `https://essamshaaban.com${p}`;
const live = (pages, commit = 'c1') => ({ version: 1, site: 'https://essamshaaban.com', commit, pages });
const ok = status => ({ ok: true, status, message: 'accepted', retry: false });
const bad = status => ({ ok: false, status, message: 'not accepted', retry: status === 429 });
/** Runs reconcile with stubs; `api` is a list of responses consumed per payload. */
async function run({ notified, liveState, mode = 'auto', expectedCommit = null, api = [ok(200)], keyOk = true, liveSeq, liveAttempts = 3 }) {
  const sent = []; let fetches = 0;
  const r = await reconcile({
    mode, notified, expectedCommit, key: INDEXNOW_KEY, liveAttempts, liveDelayMs: 0, sleep: async () => {},
    fetchLive: async () => { fetches++; if (liveSeq) { const v = liveSeq.shift(); if (v instanceof Error) throw v; return v; } return liveState; },
    verifyKey: async () => (keyOk ? { ok: true } : { ok: false, detail: 'HTTP 404' }),
    submit: async payload => { sent.push(...payload.urlList); return api.length > 1 ? api.shift() : api[0]; },
  });
  return { ...r, sent, fetches };
}
const L1 = live({ [U('/')]: 'h1', [U('/a/')]: 'a1', [U('/b/')]: 'b1' }, 'c1');

test('reliability: not initialized -> auto submits nothing; dry-run previews every live URL', async () => {
  const a = await run({ notified: null, liveState: L1 });
  assert.equal(a.status, 'awaiting-initial'); assert.deepEqual(a.sent, []); assert.equal(a.nextState, null);
  const d = await run({ notified: null, liveState: L1, mode: 'dry-run' });
  assert.equal(d.status, 'dry-run'); assert.equal(d.urls.length, 3); assert.deepEqual(d.sent, []);
});
test('reliability: initial submission seeds the notified state; a second initial is refused; then nothing is pending', async () => {
  const i = await run({ notified: null, liveState: L1, mode: 'initial', api: [ok(202)] });
  assert.equal(i.status, 'notified'); assert.equal(i.sent.length, 3);
  assert.deepEqual(i.nextState.pages, L1.pages);
  const again = await run({ notified: i.nextState, liveState: L1, mode: 'initial' });
  assert.equal(again.status, 'skipped'); assert.deepEqual(again.sent, []);
  const next = await run({ notified: i.nextState, liveState: L1 });
  assert.equal(next.status, 'up-to-date'); assert.deepEqual(next.sent, [], 'unchanged builds submit nothing');
});
test('reliability: API unavailable / retries exhausted -> state does not advance; the next run recovers the same URLs', async () => {
  const notified = live({ [U('/')]: 'h1', [U('/a/')]: 'a1' });
  const L2 = live({ [U('/')]: 'h2', [U('/a/')]: 'a1', [U('/new/')]: 'n1' }, 'c2');
  const fail = await run({ notified, liveState: L2, api: [bad(503)] });
  assert.equal(fail.status, 'failed'); assert.equal(fail.nextState, null, 'no advance without 200/202');
  assert.deepEqual(fail.failed.sort(), [U('/'), U('/new/')]);
  const exhausted = await run({ notified, liveState: L2, api: [bad(429)] });
  assert.equal(exhausted.nextState, null);
  const later = await run({ notified, liveState: L2, api: [ok(200)] }); // next deployment or daily schedule
  assert.equal(later.status, 'notified'); assert.deepEqual(later.sent.sort(), [U('/'), U('/new/')]);
  assert.deepEqual(later.nextState.pages, L2.pages);
});
test('reliability: cancelled notification run -> the next run submits both deployments\' changes', async () => {
  const notified = live({ [U('/')]: 'h1', [U('/a/')]: 'a1' });
  // deploy 1 changed /a/, its notification job was cancelled; deploy 2 added /b/ -> next run sees both
  const L3 = live({ [U('/')]: 'h1', [U('/a/')]: 'a2', [U('/b/')]: 'b1' }, 'c3');
  const r = await run({ notified, liveState: L3, expectedCommit: 'c3' });
  assert.equal(r.status, 'notified'); assert.deepEqual(r.sent.sort(), [U('/a/'), U('/b/')]);
});
test('reliability: deleted page whose notification failed stays pending and is submitted later', async () => {
  const notified = live({ [U('/')]: 'h1', [U('/gone/')]: 'g1' });
  const Lx = live({ [U('/')]: 'h1' }, 'c4');
  const f = await run({ notified, liveState: Lx, api: [bad(500)] });
  assert.equal(f.nextState, null);
  const s = await run({ notified, liveState: Lx, api: [ok(200)] });
  assert.deepEqual(s.sent, [U('/gone/')]);
  assert.ok(!(U('/gone/') in s.nextState.pages), 'removed from the notified state only after acceptance');
});
test('reliability: deployment without content changes still flushes earlier pending notifications', async () => {
  const notified = live({ [U('/')]: 'h1', [U('/a/')]: 'a1' });
  const Lp = live({ [U('/')]: 'h1', [U('/a/')]: 'a2' }, 'c5'); // /a/ changed earlier, notification failed
  const Ln = { ...Lp, commit: 'c6' };                              // new deployment: docs only, same fingerprints
  const r = await run({ notified, liveState: Ln, expectedCommit: 'c6' });
  assert.deepEqual(r.sent, [U('/a/')]);
});
test('reliability: stale live state (CDN) -> waits for the expected deployment, then proceeds', async () => {
  const notified = live({ [U('/')]: 'h1' });
  const stale = live({ [U('/')]: 'h1' }, 'old');
  const fresh = live({ [U('/')]: 'h2' }, 'c7');
  const r = await run({ notified, liveSeq: [stale, stale, fresh], expectedCommit: 'c7', liveAttempts: 5 });
  assert.equal(r.status, 'notified'); assert.equal(r.fetches, 3); assert.deepEqual(r.sent, [U('/')]);
});
test('reliability: live state unavailable or never matching -> deferred, nothing submitted, nothing advanced', async () => {
  const notified = live({ [U('/')]: 'h1' });
  const a = await run({ notified, liveSeq: [new Error('fetch failed'), new Error('fetch failed'), new Error('fetch failed')] });
  assert.equal(a.status, 'deferred'); assert.deepEqual(a.sent, []); assert.equal(a.nextState, null);
  const b = await run({ notified, liveSeq: [live({ [U('/')]: 'h9' }, 'newer'), live({ [U('/')]: 'h9' }, 'newer'), live({ [U('/')]: 'h9' }, 'newer')], expectedCommit: 'c8' });
  assert.equal(b.status, 'deferred'); assert.deepEqual(b.sent, [], 'an older deployment\'s run leaves the newer deployment to its own run / the daily run');
});
test('reliability: key file not verifiable -> deferred without sending', async () => {
  const r = await run({ notified: live({ [U('/')]: 'h1' }), liveState: live({ [U('/')]: 'h2' }), keyOk: false });
  assert.equal(r.status, 'deferred'); assert.deepEqual(r.sent, []); assert.equal(r.nextState, null);
});
test('reliability: partial acceptance advances only the accepted URLs', () => {
  const notified = live({ [U('/a/')]: 'a1', [U('/b/')]: 'b1', [U('/c/')]: 'c1' });
  const L = live({ [U('/a/')]: 'a2', [U('/b/')]: 'b2' }, 'c9'); // /c/ removed
  const next = advanceState(notified, L, [U('/a/'), U('/c/')]);
  assert.equal(next.pages[U('/a/')], 'a2', 'accepted update applied');
  assert.equal(next.pages[U('/b/')], 'b1', 'unaccepted update still pending');
  assert.ok(!(U('/c/') in next.pages), 'accepted removal applied');
  assert.deepEqual(planNotification(next, L).urls, [U('/b/')], 'only the unaccepted URL remains pending');
});
test('reliability: 202 (key validation pending) counts as accepted and advances the state', async () => {
  const r = await run({ notified: live({ [U('/')]: 'h1' }), liveState: live({ [U('/')]: 'h2' }), api: [ok(202)] });
  assert.equal(r.status, 'notified'); assert.equal(r.nextState.pages[U('/')], 'h2');
});
test('run conditions: deployment-triggered runs only for successful main deployments; schedule and manual always', () => {
  assert.equal(shouldRun({ event: 'workflow_run', branch: 'main', conclusion: 'success' }).run, true);
  assert.equal(shouldRun({ event: 'workflow_run', branch: 'main', conclusion: 'failure' }).run, false);
  assert.equal(shouldRun({ event: 'workflow_run', branch: 'main', conclusion: 'cancelled' }).run, false);
  assert.equal(shouldRun({ event: 'workflow_run', branch: 'dev', conclusion: 'success' }).run, false);
  assert.equal(shouldRun({ event: 'schedule' }).run, true);
  assert.equal(shouldRun({ event: 'workflow_dispatch' }).run, true);
  assert.equal(shouldRun({ event: 'pull_request' }).run, false);
  assert.equal(liveStateUsable(live({}, 'x'), 'x').ok, true);
  assert.equal(liveStateUsable(live({}, 'x'), 'y').ok, false);
  assert.equal(liveStateUsable(null, null).ok, false);
  assert.equal(planInitial(live({ [U('/')]: 'h' }), live({ [U('/')]: 'h' })).allowed, false);
});
test('workflow configuration: separate notification workflow, serialized, never cancelled, state written only after acceptance', () => {
  const wf = readFileSync(path.join(root, '.github', 'workflows', 'indexnow.yml'), 'utf8');
  assert.match(wf, /workflow_run:\s*\n\s*workflows: \["Deploy Astro to GitHub Pages"\]/);
  assert.match(wf, /schedule:/);
  assert.match(wf, /group: indexnow\s*\n\s*cancel-in-progress: false/);
  assert.match(wf, /if: steps\.notify\.outputs\.advanced == 'true'/);
  assert.match(wf, /workflow_run\.conclusion == 'success' &&\s*github\.event\.workflow_run\.head_branch == 'main'/);
  assert.match(wf, /\[ "\$CONFIRM" != "SUBMIT" \]/);
  assert.doesNotMatch(wf, /secrets\./, 'no long-lived credentials');
  const deploy = readFileSync(path.join(root, '.github', 'workflows', 'deploy.yml'), 'utf8');
  assert.doesNotMatch(deploy, /indexnow/i, 'the deployment workflow is unchanged');
});
test('reliability: an initial submission rejected entirely still initializes the state, so the next auto run resubmits everything', async () => {
  const i = await run({ notified: null, liveState: L1, mode: 'initial', api: [bad(503)] });
  assert.equal(i.status, 'failed');
  assert.ok(i.nextState, 'an initialized (empty) state is recorded');
  assert.deepEqual(i.nextState.pages, {});
  const auto = await run({ notified: i.nextState, liveState: L1, api: [ok(200)] });
  assert.equal(auto.status, 'notified'); assert.equal(auto.sent.length, 3);
  assert.deepEqual(auto.nextState.pages, L1.pages);
});
test('reliability: partial initial acceptance keeps the rest pending for the next auto run', async () => {
  const partial = advanceState(null, L1, [U('/')]);
  assert.deepEqual(planNotification(partial, L1).urls, [U('/a/'), U('/b/')]);
});
test('workflow security: trusted deployments only, single-file state commits, no force push', () => {
  const wf = readFileSync(path.join(root, '.github', 'workflows', 'indexnow.yml'), 'utf8');
  assert.match(wf, /head_repository\.full_name == github\.repository/);
  assert.match(wf, /workflow_run\.event == 'push'/);
  assert.match(wf, /git mktree/);
  assert.match(wf, /notified-state\.json/);
  assert.doesNotMatch(wf, /push[^\n]*(--force|-f\b|\+)/, 'never force-pushes');
  assert.match(wf, /permissions: \{\}/);
  assert.match(wf, /contents: write/);
  assert.doesNotMatch(wf, /(pages|id-token|actions|pull-requests|issues): write/);
});
