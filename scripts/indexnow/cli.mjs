#!/usr/bin/env node
// IndexNow command line.
//   state   [--dist dist]
//       Write <dist>/indexnow-state.json (URL -> content fingerprint, plus the commit). Runs after every `astro build`.
//   notify  --mode auto|dry-run|initial [--notified <file>] [--live <url|file>] [--expect-commit <sha>]
//           [--out-state <file>] [--confirm] [--strict]
//       Reconcile the last-notified state with the live production state and submit what is pending. Writes the
//       advanced notified state to --out-state only when IndexNow accepted (HTTP 200/202) at least one URL.
//       'initial' sends only with --confirm.
//   manual  --urls <u1,u2,...> [--confirm]
//       Fallback: notify specific URLs (dry run unless --confirm). Does not change the notified state.
// Writes GitHub Actions outputs (status, advanced, count) and a job summary when running in Actions.
import { readFileSync, writeFileSync, existsSync, readdirSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import {
  SITE, STATE_FILE, sitemapUrls, htmlPathFor, buildState, buildPayloads, submitPayload, verifyKeyFile,
  isSubmittableUrl, isValidKey, reconcile,
} from './lib.mjs';
import { INDEXNOW_KEY } from './key.mjs';

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = name => { const i = argv.indexOf(`--${name}`); return i > 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined; };
const flag = name => argv.includes(`--${name}`);
const inActions = !!process.env.GITHUB_ACTIONS;
const log = msg => console.log(`[indexnow] ${msg}`);
const warn = msg => console.log(inActions ? `::warning title=IndexNow::${msg}` : `[indexnow] WARNING: ${msg}`);
const summary = md => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n'); };
const output = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };

async function readJson(src) {
  if (/^https:\/\//.test(src)) {
    const url = new URL(src); url.searchParams.set('t', String(Date.now())); // bypass the Pages CDN cache
    const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  return existsSync(src) ? JSON.parse(readFileSync(src, 'utf8')) : null;
}

function cmdState() {
  const dist = opt('dist') ?? 'dist';
  const sitemaps = readdirSync(dist).filter(f => /^sitemap-\d+\.xml$/.test(f));
  if (!sitemaps.length) throw new Error(`No sitemap-N.xml in ${dist}`);
  const urls = sitemaps.flatMap(f => sitemapUrls(readFileSync(path.join(dist, f), 'utf8')));
  const entries = urls.map(url => { const file = path.join(dist, htmlPathFor(url)); return { url, html: existsSync(file) ? readFileSync(file, 'utf8') : null }; });
  const state = buildState(entries, { commit: process.env.GITHUB_SHA || null });
  writeFileSync(path.join(dist, STATE_FILE), JSON.stringify(state, null, 1) + '\n');
  log(`state: ${Object.keys(state.pages).length} indexable URLs fingerprinted (from ${urls.length} sitemap URLs)${state.commit ? ` for ${state.commit.slice(0, 7)}` : ''}`);
}

async function cmdNotify() {
  const mode = opt('mode') ?? 'auto';
  if (!['auto', 'dry-run', 'initial'].includes(mode)) throw new Error(`Unknown mode ${mode}`);
  if (mode === 'initial' && !flag('confirm')) throw new Error('The initial submission needs --confirm (use --mode dry-run to preview).');
  const notifiedFile = opt('notified');
  const notified = notifiedFile ? await readJson(notifiedFile) : null;
  const liveSrc = opt('live') ?? `${SITE}/${STATE_FILE}`;
  const r = await reconcile({
    mode, notified, key: INDEXNOW_KEY, expectedCommit: opt('expect-commit') || null, log,
    fetchLive: () => readJson(liveSrc),
    liveAttempts: Number(opt('live-attempts') ?? 10),
    verifyKey: key => verifyKeyFile(key),
    submit: payload => submitPayload(payload, { log }),
  });
  log(`status: ${r.status} - ${r.reason}`);
  for (const u of r.urls) log(`  ${r.accepted.includes(u) ? 'accepted' : r.failed.includes(u) ? 'pending ' : '        '} ${u}`);
  if (r.nextState && opt('out-state')) writeFileSync(opt('out-state'), JSON.stringify(r.nextState, null, 1) + '\n');
  output('status', r.status); output('advanced', r.nextState ? 'true' : 'false'); output('count', String(r.urls.length));
  summary(`### IndexNow (${mode})\n\n**${r.status}**: ${r.reason}\n\n${r.urls.map(u => `- ${r.accepted.includes(u) ? '✅' : r.failed.includes(u) ? '⏳' : '•'} ${u}`).join('\n')}\n\n` +
    (r.accepted.length ? 'Accepted means the search engines were notified. It does not mean the pages are indexed.\n' : ''));
  if (r.status === 'failed' || r.status === 'partial') warn(`${r.failed.length} URL(s) not accepted (${r.reason}). They stay pending and are retried automatically on the next run.`);
  if (r.status === 'deferred') warn(r.reason);
  return !['failed', 'partial'].includes(r.status);
}

async function cmdManual() {
  const urls = (opt('urls') ?? '').split(/[\s,]+/).filter(Boolean);
  if (!urls.length) throw new Error('Use --urls <list>.');
  const bad = urls.filter(u => !isSubmittableUrl(u));
  if (bad.length) throw new Error(`Refusing non-submittable URL(s): ${bad.join(', ')}`);
  const payloads = buildPayloads(urls, INDEXNOW_KEY);
  if (!flag('confirm')) { log(`dry run: would submit ${urls.length} URL(s):`); urls.forEach(u => log(`  ${u}`)); return true; }
  const k = await verifyKeyFile(INDEXNOW_KEY);
  if (!k.ok) throw new Error(`Key file not verifiable (${k.detail}).`);
  let ok = true;
  for (const p of payloads) { const r = await submitPayload(p, { log }); log(`HTTP ${r.status}: ${r.message}`); ok &&= r.ok; }
  return ok;
}

try {
  if (!isValidKey(INDEXNOW_KEY)) throw new Error('Invalid IndexNow key in scripts/indexnow/key.mjs');
  let ok = true;
  if (cmd === 'state') cmdState();
  else if (cmd === 'notify') ok = await cmdNotify();
  else if (cmd === 'manual') ok = await cmdManual();
  else { console.log('Usage: node scripts/indexnow/cli.mjs <state|notify|manual> ...'); process.exitCode = 2; }
  if (!ok && flag('strict')) process.exitCode = 1;
} catch (e) {
  console.error(`[indexnow] ERROR: ${e.message}`);
  if (cmd !== 'state') warn(e.message);
  process.exitCode = 1;
}
