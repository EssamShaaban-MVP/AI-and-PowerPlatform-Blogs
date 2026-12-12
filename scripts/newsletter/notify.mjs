// Called by .github/workflows/newsletter.yml after a successful production deployment.
// 1. Waits until the deployed site serves the newsletter feed built from this exact commit (so the Worker never reads
//    a stale copy from the CDN).
// 2. Calls the engagement Worker's signed webhook, which detects new articles and sends (or holds) announcements.
// No dependencies. Secrets come from the environment and are never printed.
//   NEWSLETTER_PUBLISH_SECRET  same value as the Worker secret of that name (required; the step is skipped without it)
//   DEPLOYED_SHA               commit that was deployed (github.event.workflow_run.head_sha)
//   SITE_URL / API_URL         optional overrides (defaults: production)
import { createHmac, randomBytes } from 'node:crypto';

const secret = process.env.NEWSLETTER_PUBLISH_SECRET ?? '';
const sha = (process.env.DEPLOYED_SHA ?? '').trim();
const site = (process.env.SITE_URL || 'https://essamshaaban.com').replace(/\/+$/, '');
const api = (process.env.API_URL || 'https://api.essamshaaban.com').replace(/\/+$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (secret.length < 32) {
  console.log('::notice::NEWSLETTER_PUBLISH_SECRET is not configured; skipping new-article announcements.');
  process.exit(0);
}
if (!/^[0-9a-f]{40}$/.test(sha)) { console.error('DEPLOYED_SHA is missing or invalid.'); process.exit(1); }

// 1. Wait for this build to be live (GitHub Pages can take a few minutes to serve a new deployment everywhere).
let live = false;
for (let i = 0; i < 40 && !live; i++) {
  try {
    const res = await fetch(`${site}/newsletter-feed.json?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
    if (res.ok) {
      const feed = await res.json();
      live = feed.build === sha;
      if (!live) console.log(`Feed is from ${String(feed.build).slice(0, 7)}; waiting for ${sha.slice(0, 7)}…`);
    } else console.log(`Feed answered ${res.status}; waiting…`);
  } catch (e) { console.log(`Feed not reachable (${e.message}); waiting…`); }
  if (!live) await sleep(15000);
}
if (!live) {
  console.log('::warning::The deployed feed did not show this build within 10 minutes. The Worker\'s daily check will pick up new articles.');
  process.exit(0);
}

// 2. Signed webhook call: HMAC-SHA256(secret, `${timestamp}.${nonce}.${body}`), fresh nonce, 5-minute validity.
const body = JSON.stringify({ ref: sha });
for (let attempt = 1; attempt <= 3; attempt++) {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(18).toString('base64url');
  const sig = createHmac('sha256', secret).update(`${ts}.${nonce}.${body}`).digest('hex');
  try {
    const res = await fetch(`${api}/v1/newsletter/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'essamshaaban-newsletter-workflow/1', 'X-Newsletter-Timestamp': ts, 'X-Newsletter-Nonce': nonce, 'X-Newsletter-Signature': sig },
      body,
    });
    const text = await res.text();
    if (res.ok) { console.log(`Worker result: ${text}`); process.exit(0); }
    console.log(`Attempt ${attempt}: Worker answered ${res.status} ${text.slice(0, 300)}`);
    if (res.status < 500) process.exit(1); // authentication or configuration problem: retrying will not help
  } catch (e) { console.log(`Attempt ${attempt}: ${e.message}`); }
  await sleep(attempt * 20000);
}
console.log('::warning::The Worker could not be reached. Its daily check will retry.');
process.exit(1);
