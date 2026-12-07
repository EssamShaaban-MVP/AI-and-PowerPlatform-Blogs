// IndexNow integration: pure, dependency-free logic (fingerprinting, URL filtering, change detection, payloads,
// response handling, retries, deployment conditions). The CLI (cli.mjs) does the file and network I/O.
// Protocol: https://www.indexnow.org/documentation
import { createHash } from 'node:crypto';

export const SITE = 'https://essamshaaban.com';
export const HOST = 'essamshaaban.com';
export const ENDPOINT = 'https://api.indexnow.org/indexnow';
export const MAX_URLS_PER_REQUEST = 10_000;
export const STATE_FILE = 'indexnow-state.json';
export const STATE_VERSION = 1;

// ---------- key ----------
/** IndexNow keys: 8-128 characters of a-z, A-Z, 0-9 and '-'. */
export const isValidKey = key => typeof key === 'string' && /^[A-Za-z0-9-]{8,128}$/.test(key);
export const keyLocation = key => `${SITE}/${key}.txt`;

// ---------- URL filtering ----------
// Only canonical production pages are ever submitted. Everything below is excluded even if it slips into a sitemap.
const EXCLUDED_PATH = [
  /^\/api(\/|$)/i, /^\/admin(\/|$)/i, /^\/v1(\/|$)/i,      // API / admin style paths
  /^\/_astro\//, /^\/(og|thumbs|blog-images|badges|logos)\//, // static assets
  /\.(json|xml|txt|js|mjs|css|map|jpe?g|png|webp|gif|svg|ico|pdf|woff2?|ttf)$/i, // technical files and assets
];
export function isSubmittableUrl(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || u.host !== HOST) return false; // rejects localhost, github.io, workers.dev, api./admin.
  if (u.search || u.hash || u.username || u.password || u.port) return false;
  return !EXCLUDED_PATH.some(re => re.test(u.pathname));
}

/** Extracts <loc> URLs from sitemap XML. */
export const sitemapUrls = xml => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));

/** Maps a site URL to its built HTML file path (relative to dist). */
export function htmlPathFor(url) {
  const p = decodeURIComponent(new URL(url).pathname);
  return (p.endsWith('/') ? p + 'index.html' : p.endsWith('.html') ? p : p + '/index.html').replace(/^\//, '');
}

// ---------- fingerprinting ----------
/** Removes every element whose start tag contains `attr` (handles nesting of the same tag name). */
export function removeElementsWithAttr(html, attr) {
  const startRe = new RegExp(`<([a-zA-Z][a-zA-Z0-9-]*)\\b[^>]*\\s${attr}(?=[\\s=>/])[^>]*>`, 'g');
  let out = html, m, guard = 0;
  while ((m = startRe.exec(out)) && guard++ < 10_000) {
    const tag = m[1].toLowerCase();
    const openRe = new RegExp(`<${tag}\\b[^>]*>|</${tag}\\s*>`, 'gi');
    openRe.lastIndex = m.index + m[0].length;
    let depth = 1, end = -1, t;
    if (/\/>$/.test(m[0])) end = m.index + m[0].length;
    while (end < 0 && (t = openRe.exec(out))) {
      if (t[0][1] === '/') { if (--depth === 0) end = t.index + t[0].length; }
      else if (!/\/>$/.test(t[0])) depth++;
    }
    if (end < 0) end = m.index + m[0].length; // unbalanced: drop just the start tag
    out = out.slice(0, m.index) + out.slice(end);
    startRe.lastIndex = m.index;
  }
  return out;
}

const metaContent = (html, re) => (html.match(re)?.[1] ?? '').trim();

/**
 * The meaningful, indexable content of a built page: title, description, canonical, robots, social image and the
 * <main> content. Excludes things that change without the content changing: scripts and styles, hashed asset names,
 * Astro build identifiers, comments, client-side engagement widgets (counts load at runtime) and the site chrome
 * (header/footer, e.g. the copyright year).
 */
export function meaningfulContent(html) {
  const title = metaContent(html, /<title>([\s\S]*?)<\/title>/i);
  const description = metaContent(html, /<meta\s+name="description"\s+content="([^"]*)"/i);
  const canonical = metaContent(html, /<link\s+rel="canonical"\s+href="([^"]*)"/i);
  const robots = metaContent(html, /<meta\s+name="robots"\s+content="([^"]*)"/i);
  const ogImage = metaContent(html, /<meta\s+property="og:image"\s+content="([^"]*)"/i);
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i);
  let main = mainMatch ? mainMatch[1] : html;
  main = main
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  for (const attr of ['data-eng-bar', 'data-eng-counts', 'data-eng-discussion', 'data-eng-consent']) main = removeElementsWithAttr(main, attr);
  // Keep what readers and crawlers get from the page (visible text, link targets, image sources and alt text) and
  // ignore pure layout/styling markup (wrapper elements, classes, inline styles, stylesheet links).
  const unhash = s => s.replace(/(\/_astro\/[^"'\s)?#]*?)\.[A-Za-z0-9_-]{8}(\.[a-z0-9]+)/g, '$1$2'); // hashed asset names
  const links = [...main.matchAll(/<a\b[^>]*\shref="([^"]*)"/gi)].map(m => unhash(m[1]));
  const images = [...main.matchAll(/<img\b[^>]*>/gi)].map(m => `${unhash(m[0].match(/\ssrc="([^"]*)"/i)?.[1] ?? '')}|${m[0].match(/\salt="([^"]*)"/i)?.[1] ?? ''}`);
  const text = main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return JSON.stringify({ title, description, canonical, robots, ogImage: unhash(ogImage), text, links, images });
}

export const fingerprint = html => createHash('sha256').update(meaningfulContent(html)).digest('hex').slice(0, 32);
export const isNoindex = html => /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html);

/** Builds the state object { version, pages: { url: fingerprint } } from sitemap URLs and their HTML. */
export function buildState(entries, { commit = null } = {}) {
  const pages = {};
  for (const { url, html } of entries) {
    if (!isSubmittableUrl(url) || html == null || isNoindex(html)) continue;
    pages[url] = fingerprint(html);
  }
  return { version: STATE_VERSION, site: SITE, commit, pages: Object.fromEntries(Object.entries(pages).sort(([a], [b]) => a.localeCompare(b))) };
}

// ---------- reconciliation: notified state vs live state ----------
// Two states are kept apart:
//   live state      /indexnow-state.json of the version currently in production (published by every build)
//   notified state  notified-state.json on the `indexnow-state` branch: the fingerprint of each URL as of its last
//                   notification that IndexNow accepted (HTTP 200/202)
// Every run submits exactly the difference, so anything not yet confirmed (cancelled runs, failed API calls,
// exhausted retries, unavailable state, deletions) stays pending and is picked up by the next run automatically.
export function validState(s) {
  return !!s && s.version === STATE_VERSION && s.site === SITE && s.pages && typeof s.pages === 'object' && !Array.isArray(s.pages);
}

/** URLs whose live content differs from what search engines were last told (new, updated, removed). */
export function planNotification(notified, live) {
  if (!validState(live)) throw new Error('Live state is invalid.');
  if (!validState(notified)) return { initialized: false, added: [], updated: [], removed: [], urls: [] };
  const prev = notified.pages, cur = live.pages;
  const added = Object.keys(cur).filter(u => !(u in prev)).sort();
  const updated = Object.keys(cur).filter(u => u in prev && prev[u] !== cur[u]).sort();
  const removed = Object.keys(prev).filter(u => !(u in cur)).sort();
  return { initialized: true, added, updated, removed, urls: [...added, ...updated, ...removed].filter(isSubmittableUrl).sort() };
}
/** Back-compat name used by earlier tests/docs: compares two states. */
export function detectChanges(previous, current) {
  const p = planNotification(previous, current);
  return { baseline: !p.initialized, added: p.added, updated: p.updated, removed: p.removed, urls: p.urls };
}

/**
 * Advances the notified state for the URLs IndexNow accepted only: accepted live URLs take their live fingerprint,
 * accepted removed URLs are dropped. Every other entry is left exactly as it was (still pending).
 */
export function advanceState(notified, live, acceptedUrls, { at = new Date().toISOString() } = {}) {
  const base = validState(notified) ? structuredClone(notified.pages) : {};
  for (const u of acceptedUrls) {
    if (u in live.pages) base[u] = live.pages[u];
    else delete base[u];
  }
  return { version: STATE_VERSION, site: SITE, notifiedAt: at, liveCommit: live.commit ?? null,
    pages: Object.fromEntries(Object.entries(base).sort(([a], [b]) => a.localeCompare(b))) };
}

/**
 * Initial submission: every live URL is notified once and the notified state is seeded from the live state.
 * Only allowed when nothing has been notified yet (or when explicitly forced).
 */
export function planInitial(notified, live, { force = false } = {}) {
  if (!validState(live)) throw new Error('Live state is invalid.');
  if (validState(notified) && !force) return { allowed: false, reason: 'initial submission already done; automatic reconciliation handles changes', urls: [] };
  return { allowed: true, reason: 'initial submission', urls: Object.keys(live.pages).filter(isSubmittableUrl).sort() };
}

/**
 * Whether the fetched live state can be trusted for this run. When a run was triggered by a specific deployment,
 * the live state must come from that commit (protects against a stale CDN copy); scheduled/manual runs accept the
 * current live state.
 */
export function liveStateUsable(live, expectedCommit) {
  if (!validState(live)) return { ok: false, reason: 'live state missing or invalid' };
  if (expectedCommit && live.commit !== expectedCommit) return { ok: false, reason: `live state is from ${live.commit ?? 'an unknown commit'}, expected ${expectedCommit} (stale or newer deployment)` };
  return { ok: true };
}

// ---------- payload ----------
export function buildPayloads(urls, key) {
  if (!isValidKey(key)) throw new Error('Invalid IndexNow key.');
  const clean = [...new Set(urls)].filter(isSubmittableUrl);
  const payloads = [];
  for (let i = 0; i < clean.length; i += MAX_URLS_PER_REQUEST)
    payloads.push({ host: HOST, key, keyLocation: keyLocation(key), urlList: clean.slice(i, i + MAX_URLS_PER_REQUEST) });
  return payloads;
}

// ---------- responses and retries ----------
const OUTCOMES = {
  200: { ok: true, retry: false, message: 'Submission accepted (URLs received; this is a notification, not indexing).' },
  202: { ok: true, retry: false, message: 'Accepted; IndexNow key validation pending.' },
  400: { ok: false, retry: false, message: 'Invalid request format.' },
  403: { ok: false, retry: false, message: 'Key validation failed (key file missing or does not contain the key).' },
  422: { ok: false, retry: false, message: 'URLs do not belong to the host, the key does not match the protocol schema, or URLs were resubmitted without changes.' },
  429: { ok: false, retry: true, message: 'Too many requests (rate limited).' },
};
export function classifyResponse(status) {
  if (OUTCOMES[status]) return { status, ...OUTCOMES[status] };
  if (status >= 500 || status === 0) return { status, ok: false, retry: true, message: 'Transient server or network error.' };
  return { status, ok: false, retry: false, message: `Unexpected HTTP ${status}.` };
}

/** Delay before the next attempt: Retry-After (seconds or HTTP date) when given, else exponential backoff; capped. */
export function retryDelayMs(attempt, retryAfter, { baseMs = 5_000, maxMs = 120_000, now = Date.now() } = {}) {
  if (retryAfter) {
    const s = Number(retryAfter);
    const ms = Number.isFinite(s) ? s * 1000 : Date.parse(retryAfter) - now;
    if (Number.isFinite(ms) && ms >= 0) return Math.min(ms, maxMs);
  }
  return Math.min(baseMs * 2 ** (attempt - 1), maxMs);
}

/** POSTs one payload with bounded retries for 429/5xx/network errors. Never throws. */
export async function submitPayload(payload, { fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), maxAttempts = 4, log = () => {} } = {}) {
  let last;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let status = 0, retryAfter = null;
    try {
      const res = await fetchImpl(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(payload) });
      status = res.status; retryAfter = res.headers?.get?.('retry-after') ?? null;
    } catch (e) { log(`attempt ${attempt}: network error: ${e.message}`); }
    last = { ...classifyResponse(status), attempts: attempt };
    log(`attempt ${attempt}: HTTP ${status} - ${last.message}`);
    if (!last.retry || attempt === maxAttempts) return last;
    await sleep(retryDelayMs(attempt, retryAfter));
  }
  return last;
}

// ---------- key file verification ----------
/** Confirms the production key file is public and contains exactly the key. Retries while Pages propagates. */
export async function verifyKeyFile(key, { fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), attempts = 6, delayMs = 20_000 } = {}) {
  let detail = '';
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetchImpl(`${keyLocation(key)}?verify=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
      const body = res.ok ? (await res.text()).replace(/^﻿/, '').trim() : '';
      if (res.ok && body === key) return { ok: true, attempts: i };
      detail = res.ok ? 'key file content does not match' : `HTTP ${res.status}`;
    } catch (e) { detail = e.message; }
    if (i < attempts) await sleep(delayMs);
  }
  return { ok: false, detail };
}

// ---------- run conditions ----------
/**
 * Automatic runs: after a successful deployment of main, on the daily schedule, or on demand. A deployment-triggered
 * run requires the deployment to have succeeded on main; failed deployments never notify (production did not change).
 */
export function shouldRun({ event, branch, conclusion }) {
  if (event === 'workflow_run') {
    if (branch !== 'main') return { run: false, reason: `deployment was for branch "${branch}"` };
    if (conclusion !== 'success') return { run: false, reason: `deployment conclusion is "${conclusion}"` };
  }
  if (event && !['workflow_run', 'schedule', 'workflow_dispatch'].includes(event)) return { run: false, reason: `unsupported trigger "${event}"` };
  return { run: true, reason: event ?? 'local' };
}

/** Back-compat helper used in tests: deploy-conditions + plan -> submit? */
export function shouldSubmit({ ref, deployResult, changes }) {
  if (ref !== 'refs/heads/main') return { submit: false, reason: 'not the production branch' };
  if (deployResult !== 'success') return { submit: false, reason: `deployment result is "${deployResult}"` };
  if (!changes) return { submit: false, reason: 'no change plan available' };
  if (changes.baseline) return { submit: false, reason: 'not initialized; run the initial submission' };
  if (!changes.urls.length) return { submit: false, reason: 'nothing pending' };
  return { submit: true, reason: `${changes.urls.length} pending URL(s)` };
}

// ---------- orchestration ----------
/**
 * One notification run. All I/O is injected so every reliability scenario is testable.
 *   mode 'auto'     submit everything pending (live vs notified); no-op until the initial submission is done
 *   mode 'dry-run'  report what 'auto' (or 'initial', when not yet initialized) would submit; sends nothing
 *   mode 'initial'  submit every live URL once and seed the notified state (only when not yet initialized)
 * Returns { status, reason, urls, accepted, failed, nextState } where nextState is non-null only when IndexNow
 * accepted (200/202) at least one URL. Status: up-to-date | awaiting-initial | dry-run | notified | partial |
 * failed | deferred | skipped.
 */
export async function reconcile({ mode = 'auto', notified, fetchLive, expectedCommit = null, key, submit, verifyKey,
  sleep = ms => new Promise(r => setTimeout(r, ms)), liveAttempts = 10, liveDelayMs = 30_000, log = () => {} }) {
  // 1. Live production state (must be the deployment that triggered this run, if any).
  let live = null, why = '';
  for (let i = 1; i <= liveAttempts; i++) {
    let candidate = null;
    try { candidate = await fetchLive(); } catch (e) { why = `live state unavailable (${e.message})`; }
    if (candidate) { const u = liveStateUsable(candidate, expectedCommit); if (u.ok) { live = candidate; break; } why = u.reason; }
    if (i < liveAttempts) { log(`waiting for the live state (${why})`); await sleep(liveDelayMs); }
  }
  if (!live) return { status: 'deferred', reason: `${why}; nothing submitted, everything stays pending for the next run`, urls: [], accepted: [], failed: [], nextState: null };

  // 2. What to send.
  let urls, initial = false;
  if (mode === 'initial') {
    const p = planInitial(notified, live);
    if (!p.allowed) return { status: 'skipped', reason: p.reason, urls: [], accepted: [], failed: [], nextState: null };
    urls = p.urls; initial = true;
  } else {
    const p = planNotification(notified, live);
    if (!p.initialized) {
      const all = planInitial(null, live).urls;
      return mode === 'dry-run'
        ? { status: 'dry-run', reason: 'not initialized: the initial submission would send every live URL', urls: all, accepted: [], failed: [], nextState: null }
        : { status: 'awaiting-initial', reason: 'the initial submission has not been made yet; nothing submitted automatically', urls: [], accepted: [], failed: [], nextState: null };
    }
    urls = p.urls;
    log(`pending: ${p.added.length} new, ${p.updated.length} updated, ${p.removed.length} removed`);
  }
  if (!urls.length) return { status: 'up-to-date', reason: 'search engines already have the current version of every page', urls, accepted: [], failed: [], nextState: null };
  if (mode === 'dry-run') return { status: 'dry-run', reason: `${urls.length} URL(s) would be submitted`, urls, accepted: [], failed: [], nextState: null };

  // 3. Key file must be live before anything is sent.
  const k = await verifyKey(key);
  if (!k.ok) return { status: 'deferred', reason: `key file not verifiable (${k.detail}); nothing submitted, everything stays pending`, urls, accepted: [], failed: urls, nextState: null };

  // 4. Submit; the notified state advances only for accepted (200/202) URLs.
  const accepted = [], failed = [], responses = [];
  for (const payload of buildPayloads(urls, key)) {
    const r = await submit(payload);
    responses.push(r);
    (r.ok ? accepted : failed).push(...payload.urlList);
  }
  // An initial submission that IndexNow rejected entirely still records an initialized (empty) notified state, so
  // every URL stays pending and the next automatic run resubmits them; partial acceptance keeps the accepted ones.
  const nextState = accepted.length ? advanceState(initial ? null : notified, live, accepted)
    : initial ? advanceState(null, live, []) : null;
  const status = !failed.length ? 'notified' : accepted.length ? 'partial' : 'failed';
  const last = responses.at(-1);
  return { status, reason: `HTTP ${last?.status}: ${last?.message}`, urls, accepted, failed, nextState, responses };
}
