// Newsletter (Sender.net). Sender.net is the source of truth for subscribers, their status and unsubscribes.
//
// Double opt-in: Sender.net's API has no documented double opt-in (it is a setting of Sender-hosted forms only), and
// adding a subscriber through the API makes the contact active at once. So the Worker implements the confirmation
// step itself and only creates (or re-subscribes) the Sender.net contact AFTER the visitor confirms:
//   1. POST /v1/newsletter/subscribe   Turnstile + validation + rate limits; always answers the same way, then (in the
//                                       background) emails an encrypted, single-use confirmation link through
//                                       Sender.net's transactional API. Nothing is created in Sender.net, no address
//                                       is stored.
//   2. /newsletter/confirm/?t=…        website page; the visitor presses "Confirm subscription" (a button, so link
//                                       scanners that open URLs cannot subscribe anyone)
//   3. POST /v1/newsletter/confirm     opens the link (AES-GCM, 48 h, used once), creates the subscriber in the group
//                                       or re-subscribes a contact that had unsubscribed, records the consent (hashed
//                                       address), sends the welcome email.
// Bounced and spam-reported contacts stay suppressed: they get no confirmation email and are never reactivated.
//
// Switches (D1 newsletter_settings, managed in the admin portal; all default to off / unset):
//   NEWSLETTER_ENABLED = "true" (wrangler.toml)  master switch for the whole backend (kill switch)
//   subscriptions = on                          the public sign-up form accepts new subscriptions
//   automation    = on                          new articles are announced without manual review
// Unsubscribing works whenever the API token and link secret exist, whatever the switches say.
import { verifyTurnstile } from './turnstile';
import { type Env, HttpError, json, readJson, isUuid, rateLimit, isAutomated, hmacHex, nowIso, dayOf, toB64Url } from './util';
import { getSubscriber, createSubscriber, addToGroup, resubscribe, unsubscribeSubscriber, sendTransactional, getGroup, statusOf, tStatusOf, inGroup, SenderError } from './sender';
import { confirmationEmail, welcomeEmail, alreadySubscribedEmail, isMergeTag, type FooterAddress } from './newsletter-templates';

export const CONSENT_WORDING = 'v1-2026-12';     // version of the form text shown next to the Subscribe button
const CONFIRM_TTL_MS = 48 * 3600_000;
const SOURCES = ['home', 'article', 'footer'] as const;

export const NL_LIMITS = {
  subscribe: { scope: 'nl-subscribe', max: 5, windowSec: 600 },
  subscribeDaily: { scope: 'nl-subscribe-day', max: 20, windowSec: 86400 },
  confirm: { scope: 'nl-confirm', max: 20, windowSec: 600 },
  unsubscribe: { scope: 'nl-unsubscribe', max: 20, windowSec: 600 },
} as const;

const linkSecretOk = (env: Env) => (env.NEWSLETTER_SECRET ?? '').length >= 32;
/** Backend switched on (master switch) and the credentials it needs are present. */
export const newsletterEnabled = (env: Env) => env.NEWSLETTER_ENABLED === 'true' && !!env.SENDER_API_TOKEN && linkSecretOk(env);

export const siteUrl = (env: Env) => (env.NEWSLETTER_SITE_URL || 'https://essamshaaban.com').replace(/\/+$/, '');
const num = (v: string | undefined, def: number) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : def; };
export const limits = (env: Env) => ({
  subscribers: num(env.NEWSLETTER_SUBSCRIBER_LIMIT, 2500),
  emails: num(env.NEWSLETTER_EMAIL_LIMIT, 15000),
  reserve: num(env.NEWSLETTER_EMAIL_RESERVE, 300),          // kept free for confirmation and welcome emails
  dailyConfirmations: num(env.NEWSLETTER_DAILY_CONFIRMATIONS, 100), // global cap across all addresses
});

// ---------- settings (D1) ----------
export async function setSetting(env: Env, key: string, value: string) {
  await env.DB.prepare('INSERT INTO newsletter_settings (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .bind(key, value, nowIso()).run();
}
export async function getSetting(env: Env, key: string): Promise<string | null> {
  return (await env.DB.prepare('SELECT value FROM newsletter_settings WHERE key = ?').bind(key).first<{ value: string }>())?.value ?? null;
}
export const DEFAULT_UNSUBSCRIBE_TAG = '{{unsubscribe_link}}';
export const UNSUBSCRIBE_TAGS = ['{{unsubscribe_link}}', '{$unsubscribe_link}'] as const;   // the two spellings in Sender.net's docs
export const addressTag = (env: Env) => (env.NEWSLETTER_ADDRESS_TAG && isMergeTag(env.NEWSLETTER_ADDRESS_TAG) ? env.NEWSLETTER_ADDRESS_TAG : '{{ account.address }}');

export interface NlConfig {
  groupId: string | null; testGroupId: string | null; subscriptions: boolean; automation: boolean;
  /** secret: NEWSLETTER_POSTAL_ADDRESS Worker secret; sender: Sender.net Company info via merge tag; none: no address */
  addressSource: 'secret' | 'sender' | 'none'; unsubscribeTag: string;
}
export async function nlConfig(env: Env): Promise<NlConfig> {
  const { results } = await env.DB.prepare('SELECT key, value FROM newsletter_settings').all<{ key: string; value: string }>();
  const s = Object.fromEntries(results.map(r => [r.key, r.value]));
  const tag = s.unsubscribe_tag && isMergeTag(s.unsubscribe_tag) ? s.unsubscribe_tag : env.NEWSLETTER_UNSUBSCRIBE_TAG && isMergeTag(env.NEWSLETTER_UNSUBSCRIBE_TAG) ? env.NEWSLETTER_UNSUBSCRIBE_TAG : DEFAULT_UNSUBSCRIBE_TAG;
  return {
    groupId: s.group_id || env.SENDER_GROUP_ID || null,
    testGroupId: s.test_group_id || null,
    subscriptions: s.subscriptions === 'on',
    automation: s.automation === 'on',
    addressSource: (env.NEWSLETTER_POSTAL_ADDRESS ?? '').trim() ? 'secret' : s.address_source === 'sender' ? 'sender' : 'none',
    unsubscribeTag: tag,
  };
}
/** Address line for campaigns (Sender.net resolves merge tags in campaigns). */
export const campaignFooter = (env: Env, cfg: NlConfig): FooterAddress =>
  cfg.addressSource === 'secret' ? { text: env.NEWSLETTER_POSTAL_ADDRESS } : cfg.addressSource === 'sender' ? { tag: addressTag(env) } : {};
/** Address line for transactional emails (confirmation, welcome, tests): only the secret; merge tags aren't resolved there. */
export const transactionalFooter = (env: Env): FooterAddress => ({ text: (env.NEWSLETTER_POSTAL_ADDRESS ?? '').trim() || null });

// ---------- email addresses ----------
const EMAIL_RE = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/** Normalized address (trimmed, lower case) or null when it is not a plausible deliverable address. */
export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.normalize('NFC').trim().toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) return null;
  if (e.split('@')[0].length > 64) return null;
  return e;
}
/** Keyed, purpose-separated hash of an address: lets D1 throttle and record consent without storing the address. */
export const emailHash = (env: Env, email: string) => hmacHex(env.NEWSLETTER_SECRET ?? '', `nl-email|${email}`);
export const maskEmail = (e: string) => { const [l, d] = e.split('@'); return `${l.slice(0, 1)}***@${d ?? ''}`; };

// ---------- encrypted link tokens ----------
// "v2." + base64url(iv[12] | AES-256-GCM(JSON payload)). The key is derived from NEWSLETTER_SECRET. The link reveals
// nothing (the address is encrypted) and cannot be forged or altered (GCM authentication).
//   p: 'c' confirmation (expires after 48 h, single use via its random id n) | 'u' unsubscribe (no expiry, idempotent)
export interface TokenPayload { e: string; p: 'c' | 'u'; x?: number; s?: string; r?: string; n?: string }
const AAD = new TextEncoder().encode('nl-link-v2');
let keyCache: { secret: string; key: CryptoKey } | null = null;
async function linkKey(env: Env): Promise<CryptoKey> {
  const secret = env.NEWSLETTER_SECRET ?? '';
  if (keyCache?.secret === secret) return keyCache.key;
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`nl-link-key|${secret}`));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  keyCache = { secret, key };
  return key;
}
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const randomId = () => toB64Url(crypto.getRandomValues(new Uint8Array(16)).buffer as ArrayBuffer);

export async function sealToken(env: Env, p: TokenPayload): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, await linkKey(env), new TextEncoder().encode(JSON.stringify(p))));
  const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length);
  return `v2.${toB64Url(out.buffer as ArrayBuffer)}`;
}
const invalid = () => new HttpError(400, 'invalid_token', 'This link is not valid.');
export async function openToken(env: Env, token: unknown, purpose: 'c' | 'u'): Promise<TokenPayload> {
  if (typeof token !== 'string' || !/^v2\.[A-Za-z0-9_-]{40,1400}$/.test(token)) throw invalid();
  let p: TokenPayload;
  try {
    const bytes = fromB64u(token.slice(3));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: AAD }, await linkKey(env), bytes.slice(12));
    p = JSON.parse(new TextDecoder().decode(plain));
  } catch { throw invalid(); }
  if (p?.p !== purpose || !normalizeEmail(p.e)) throw invalid();
  if (purpose === 'c') {
    if (typeof p.n !== 'string' || !/^[A-Za-z0-9_-]{16,40}$/.test(p.n)) throw invalid();
    if (!p.x || p.x < Date.now()) throw new HttpError(410, 'expired', 'This confirmation link has expired. Please subscribe again.');
  }
  return p;
}

// ---------- usage (this system's own count of emails, per UTC calendar month) ----------
export const monthOf = (d = new Date()) => d.toISOString().slice(0, 7);
export type UsageKind = 'confirmation' | 'welcome' | 'test' | 'campaign';
export const addUsage = (env: Env, kind: UsageKind, n: number) =>
  env.DB.prepare('INSERT INTO newsletter_usage (month, kind, count) VALUES (?1, ?2, ?3) ON CONFLICT(month, kind) DO UPDATE SET count = count + excluded.count')
    .bind(monthOf(), kind, n).run();
export async function usage(env: Env) {
  const month = monthOf();
  const [m, d] = await env.DB.batch([
    env.DB.prepare('SELECT kind, count FROM newsletter_usage WHERE month = ?').bind(month),
    env.DB.prepare(`SELECT count FROM newsletter_daily WHERE day = ? AND kind = 'confirmation'`).bind(dayOf()),
  ]);
  const byKind: Record<UsageKind, number> = { confirmation: 0, welcome: 0, test: 0, campaign: 0 };
  for (const r of m.results as { kind: UsageKind; count: number }[]) byKind[r.kind] = r.count;
  const confirmationsToday = (d.results[0] as { count?: number } | undefined)?.count ?? 0;
  return { month, byKind, total: byKind.confirmation + byKind.welcome + byKind.test + byKind.campaign, confirmationsToday };
}

/** Records a background failure for the admin health panel (code and time only; never an address). */
export const noteError = (env: Env, where: string, e: unknown) => {
  const code = e instanceof SenderError ? `${where}: Sender.net ${e.status || ''} ${e.code}`.replace(/\s+/g, ' ') : `${where}: ${e instanceof Error ? e.message.slice(0, 80) : 'error'}`;
  console.error('newsletter:', code);
  return setSetting(env, 'last_error', `${nowIso()} ${code}`).catch(() => {});
};

const disabled = () => json({ error: 'newsletter_disabled', message: 'The newsletter is not available yet.' }, 503);
const unavailable = () => json({ error: 'newsletter_unavailable', message: 'Subscriptions are temporarily unavailable. Please try again later.' }, 503);
/** A Sender.net answer that will not change on retry (validation, refused): as opposed to network, 429 or 5xx. */
const permanent = (e: unknown) => e instanceof SenderError && e.status >= 400 && e.status < 500 && e.status !== 429 && e.status !== 401;

// ---------- 1. subscribe ----------
// POST /v1/newsletter/subscribe { email, consent: true, source, turnstileToken, submissionId, website? }
export async function subscribe(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!newsletterEnabled(env)) return disabled();
  const cfg = await nlConfig(env);
  if (!cfg.subscriptions || !cfg.groupId) return disabled();
  const body = await readJson(req);
  if (!isUuid(body.submissionId)) throw new HttpError(400, 'invalid_submission_id');
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: 'validation_failed', fields: { email: 'Enter a valid email address.' } }, 422);
  if (body.consent !== true) throw new HttpError(400, 'consent_required', 'Please confirm that you want to subscribe.');
  const source = SOURCES.includes(body.source as never) ? (body.source as string) : 'other';
  const accepted = json({ status: 'check_email' }, 202);
  // Honeypot: a hidden field real visitors never fill in. Same answer, nothing sent.
  if (typeof body.website === 'string' && body.website.trim()) return accepted;
  if (isAutomated(req)) throw new HttpError(403, 'automated');
  if (!(await rateLimit(env, req, NL_LIMITS.subscribe)) || !(await rateLimit(env, req, NL_LIMITS.subscribeDaily)))
    throw new HttpError(429, 'rate_limited', 'Too many attempts. Please try again later.');
  await verifyTurnstile(env, req, body.turnstileToken, 'newsletter', body.submissionId.toLowerCase());
  // Free-plan guard: a confirmation (and later a welcome) email must fit in this month's allowance and today's cap.
  const used = await usage(env), lim = limits(env);
  if (used.total + 2 > lim.emails || used.confirmationsToday >= lim.dailyConfirmations) return unavailable();
  // From here the answer is the same for every address (new, subscribed, unsubscribed, bounced), and it is returned
  // before Sender.net is contacted, so neither the content nor the timing reveals whether an address is known.
  ctx.waitUntil(sendConfirmation(env, cfg.groupId, email, source).catch(e => noteError(env, 'confirmation', e)));
  return accepted;
}

async function sendConfirmation(env: Env, groupId: string, email: string, source: string): Promise<void> {
  const db = env.DB, hash = await emailHash(env, email), today = dayOf(), now = Date.now();
  // Per address: at most one confirmation every 10 minutes and 3 a day, whoever submits it. The slot is claimed
  // atomically BEFORE anything is sent, so concurrent submissions cannot produce two emails.
  const slot = await db.prepare(
    `INSERT INTO newsletter_throttle (email_hash, last_at, day, sends) VALUES (?1, ?2, ?3, 1)
     ON CONFLICT(email_hash) DO UPDATE SET last_at = excluded.last_at,
       sends = CASE WHEN newsletter_throttle.day = excluded.day THEN newsletter_throttle.sends + 1 ELSE 1 END, day = excluded.day
     WHERE newsletter_throttle.last_at < ?4 AND (newsletter_throttle.day <> excluded.day OR newsletter_throttle.sends < 3)
     RETURNING email_hash`,
  ).bind(hash, nowIso(), today, new Date(now - 10 * 60_000).toISOString()).first();
  if (!slot) return;
  // Global: at most NEWSLETTER_DAILY_CONFIRMATIONS confirmation emails a day across all addresses.
  const cap = await db.prepare(
    `INSERT INTO newsletter_daily (day, kind, count) VALUES (?1, 'confirmation', 1)
     ON CONFLICT(day, kind) DO UPDATE SET count = count + 1 WHERE count < ?2 RETURNING count`,
  ).bind(today, limits(env).dailyConfirmations).first();
  if (!cap) throw new Error('daily confirmation cap reached');
  const release = () => db.prepare(`UPDATE newsletter_daily SET count = MAX(0, count - 1) WHERE day = ? AND kind = 'confirmation'`).bind(today).run();
  const sub = await getSubscriber(env, email);
  const st = statusOf(sub);
  // Bounced, spam-reported or any other non-subscribable state: suppressed, nothing is sent.
  if (sub && st !== 'active' && st !== 'unsubscribed') { await release(); return; }
  // Transactional email channel blocked in Sender.net (an earlier opt-out of that channel, a bounce or a complaint):
  // Sender.net would not deliver the email. Nothing is sent; the owner sees why in the admin portal.
  const tst = tStatusOf(sub);
  if (sub && tst && tst !== 'active') {
    await release();
    // Nothing was sent: free this address's slot so it can be retried as soon as the owner has fixed the status.
    await db.prepare(`UPDATE newsletter_throttle SET sends = MAX(0, sends - 1), last_at = '1970-01-01T00:00:00.000Z' WHERE email_hash = ?`).bind(hash).run();
    await noteError(env, 'confirmation', new Error(`not deliverable: transactional email status is ${tst} in Sender.net (Subscribers: search the address)`));
    return;
  }
  // Already active in the group: nothing to confirm. A short "you're already subscribed" note goes to the address
  // itself (the website's answer stays the same, so it reveals nothing to whoever submitted the form).
  if (sub && st === 'active' && inGroup(sub, groupId)) {
    const note = alreadySubscribedEmail(env, await unsubscribeUrl(env, email), transactionalFooter(env));
    try {
      await sendTransactional(env, { to: email, subject: note.subject, html: note.html, text: note.text }, `nl-already-${hash.slice(0, 32)}-${randomId()}`);
    } catch (e) { if (permanent(e)) await release(); throw e; }
    await addUsage(env, 'confirmation', 1);
    return;
  }
  // Subscriber limit of the free plan: no new confirmations once the group is full.
  const group = await getGroup(env, groupId);
  if (!group) { await release(); throw new SenderError(404, 'group_not_found'); }
  if ((group.active_subscribers ?? 0) >= limits(env).subscribers) { await release(); throw new Error('subscriber limit reached'); }
  // One id per claimed request: it makes the link single-use and is the email's idempotency key (retries of this
  // request are deduplicated by Sender.net; a later, separately claimed request is a new email).
  const nonce = randomId();
  const token = await sealToken(env, { e: email, p: 'c', x: now + CONFIRM_TTL_MS, s: source, r: nowIso(), n: nonce });
  // The token goes in the query string: link tracking and redirects in mail clients can drop a #fragment.
  const msg = confirmationEmail(env, `${siteUrl(env)}/newsletter/confirm/?t=${token}`, transactionalFooter(env));
  try {
    await sendTransactional(env, { to: email, subject: msg.subject, html: msg.html, text: msg.text }, `nl-confirm-${hash.slice(0, 32)}-${nonce}`);
  } catch (e) { if (permanent(e)) await release(); throw e; }  // an uncertain outcome keeps the email counted
  await addUsage(env, 'confirmation', 1);
}

// ---------- 2. confirm ----------
// POST /v1/newsletter/confirm { token }  ->  { status: 'confirmed' | 'already_subscribed' | 'already_confirmed' | 'not_reactivated' }
export async function confirm(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!newsletterEnabled(env)) return disabled();
  const cfg = await nlConfig(env);
  if (!cfg.groupId) return unavailable();
  const gid = cfg.groupId;
  const body = await readJson(req);
  if (!(await rateLimit(env, req, NL_LIMITS.confirm))) throw new HttpError(429, 'rate_limited', 'Too many attempts. Please try again later.');
  const p = await openToken(env, body.token, 'c');
  const email = p.e, db = env.DB;
  // Single use: the link id is claimed atomically. A second (or concurrent) use gets "already confirmed" and nothing
  // is sent again. If Sender.net cannot be reached the claim is released so the link can be retried.
  const claim = await db.prepare('INSERT OR IGNORE INTO newsletter_tokens (id, used_at, expires_at) VALUES (?, ?, ?)').bind(p.n, nowIso(), p.x).run();
  if (!claim.meta.changes) return json({ status: 'already_confirmed' });
  const release = () => db.prepare('DELETE FROM newsletter_tokens WHERE id = ?').bind(p.n).run().catch(() => {});
  try {
    const sub = await getSubscriber(env, email);
    const st = statusOf(sub);
    if (sub && st === 'active' && inGroup(sub, gid)) return json({ status: 'already_subscribed' });
    if (sub && st !== 'active' && st !== 'unsubscribed') return json({ status: 'not_reactivated' }); // bounced / spam-reported
    if (!sub || st === 'unsubscribed') {
      const group = await getGroup(env, gid);
      if (!group) throw new SenderError(404, 'group_not_found');
      if ((group.active_subscribers ?? 0) >= limits(env).subscribers) { await release(); return unavailable(); }
    }
    if (!sub) await createSubscriber(env, email, gid);
    else if (st === 'unsubscribed') {
      // Renewed, explicit consent (new sign-up + confirmed link): re-subscribe if Sender.net allows it.
      try { await resubscribe(env, email, gid); } catch (e) { if (permanent(e)) { await noteError(env, 'resubscribe', e); return json({ status: 'not_reactivated' }); } throw e; }
    } else await addToGroup(env, email, gid);
  } catch (e) { await release(); await noteError(env, 'confirm', e); return unavailable(); }
  const hash = await emailHash(env, email);
  await db.prepare(
    `INSERT INTO newsletter_consents (email_hash, confirmed_at, requested_at, source, wording) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(email_hash) DO UPDATE SET confirmed_at = excluded.confirmed_at, requested_at = excluded.requested_at, source = excluded.source, wording = excluded.wording`,
  ).bind(hash, nowIso(), typeof p.r === 'string' ? p.r.slice(0, 40) : null, typeof p.s === 'string' ? p.s.slice(0, 20) : null, CONSENT_WORDING).run();
  await resetThrottle(env, hash); // the request was completed by the address owner: a later sign-up starts afresh
  ctx.waitUntil(sendWelcome(env, email, hash, String(p.n)).catch(e => noteError(env, 'welcome', e)));
  return json({ status: 'confirmed' });
}

const unsubscribeUrl = async (env: Env, email: string) => `${siteUrl(env)}/newsletter/unsubscribe/?t=${await sealToken(env, { e: email, p: 'u' })}`;

/** Clears an address's confirmation-email throttle. Only called with a valid link token (the address owner acting). */
const resetThrottle = (env: Env, hash: string) => env.DB.prepare('DELETE FROM newsletter_throttle WHERE email_hash = ?').bind(hash).run();

async function sendWelcome(env: Env, email: string, hash: string, linkId: string): Promise<void> {
  const used = await usage(env);
  if (used.total + 1 > limits(env).emails) return; // allowance exhausted: skip the welcome email, keep the subscription
  const msg = welcomeEmail(env, await unsubscribeUrl(env, email), transactionalFooter(env));
  await sendTransactional(env, { to: email, subject: msg.subject, html: msg.html, text: msg.text }, `nl-welcome-${hash.slice(0, 32)}-${linkId}` /* one welcome per confirmation link (the link is single-use) */);
  await addUsage(env, 'welcome', 1);
}

// ---------- 3. unsubscribe (link in the welcome email; campaigns use Sender.net's own unsubscribe link) ----------
// POST /v1/newsletter/unsubscribe { token }  ->  { status: 'unsubscribed' }
// Works whatever the switches say (master switch, subscriptions, automation): only the token and secret are needed.
export async function unsubscribe(req: Request, env: Env): Promise<Response> {
  if (!env.SENDER_API_TOKEN || !linkSecretOk(env)) return disabled();
  const body = await readJson(req);
  if (!(await rateLimit(env, req, NL_LIMITS.unsubscribe))) throw new HttpError(429, 'rate_limited', 'Too many attempts. Please try again later.');
  const p = await openToken(env, body.token, 'u');
  try {
    const sub = await getSubscriber(env, p.e);
    if (sub && statusOf(sub) === 'active') await unsubscribeSubscriber(env, p.e, tStatusOf(sub) === 'active');
  } catch (e) { await noteError(env, 'unsubscribe', e); return unavailable(); }
  // The owner (who holds the link) changed the state: a sign-up right after unsubscribing gets its confirmation email.
  await resetThrottle(env, await emailHash(env, p.e)).catch(() => {});
  return json({ status: 'unsubscribed' });
}
