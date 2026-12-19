// Shared helpers: environment, responses, validation, hashing, rate limiting and CSV.

export interface Env {
  DB: D1Database;
  ENVIRONMENT: string;
  SITE_ORIGINS: string;
  API_HOST: string;
  ADMIN_HOST: string;
  CONTENT_MANIFEST_URL: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  AUTHOR_NAME: string;
  TURNSTILE_HOSTNAMES: string;
  RETENTION_DAYS: string;
  NEWSLETTER_ENABLED: string;
  // secrets
  VISITOR_SALT: string;
  IP_SALT: string;
  CSRF_SECRET: string;
  TURNSTILE_SECRET: string;
  ADMIN_EMAILS: string;
  SENDER_API_TOKEN?: string;
  // newsletter (Sender.net); see newsletter.ts. Vars in wrangler.toml, secrets with `wrangler secret put`.
  SENDER_GROUP_ID?: string;              // optional fallback; the group is normally selected in the admin portal (D1)
  NEWSLETTER_SECRET?: string;            // secret: encrypts confirmation / unsubscribe links, keys address hashes
  NEWSLETTER_PUBLISH_SECRET?: string;    // secret shared with GitHub Actions: signs the publish webhook
  NEWSLETTER_FROM_EMAIL?: string;
  NEWSLETTER_FROM_NAME?: string;
  NEWSLETTER_POSTAL_ADDRESS?: string;    // optional SECRET (never a var): postal address for email footers
  NEWSLETTER_ADDRESS_TAG?: string;       // Sender.net merge tag for the Company info address (default {{ account.address }})
  NEWSLETTER_UNSUBSCRIBE_TAG?: string;   // Sender.net unsubscribe merge tag used in campaign HTML
  NEWSLETTER_SITE_URL?: string;
  NEWSLETTER_FEED_URL?: string;
  NEWSLETTER_SUBSCRIBER_LIMIT?: string;
  NEWSLETTER_EMAIL_LIMIT?: string;
  NEWSLETTER_EMAIL_RESERVE?: string;
  NEWSLETTER_DAILY_CONFIRMATIONS?: string; // global daily cap on confirmation emails
  SENDER_API_BASE?: string;              // development only (local mock); ignored unless ENVIRONMENT = "development"
  // new-comment email notification (all three required, otherwise no email is sent)
  NOTIFY_EMAIL?: SendEmail;
  NOTIFY_TO?: string;
  NOTIFY_FROM?: string;
  // development only (ignored unless ENVIRONMENT = "development")
  ACCESS_JWKS?: string;
}

export const isDev = (env: Env) => env.ENVIRONMENT === 'development';

export const MAX_BODY_BYTES = 8 * 1024;

export class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string) { super(message ?? code); }
}

const BASE_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-site',
};

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...BASE_HEADERS, ...headers },
  });
}

export const errorResponse = (status: number, code: string, message?: string) =>
  json({ error: code, ...(message ? { message } : {}) }, status);

/** Reads a JSON object body with a hard size limit and a JSON content type. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get('Content-Type') ?? '';
  if (!/^application\/json\b/i.test(type)) throw new HttpError(415, 'unsupported_media_type');
  const declared = Number(req.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large');
  const buf = await req.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large');
  let data: unknown;
  try { data = JSON.parse(new TextDecoder().decode(buf)); } catch { throw new HttpError(400, 'invalid_json'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'invalid_json');
  return data as Record<string, unknown>;
}

// ---------- validation ----------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTENT_ID_RE = /^(article|tool):[a-z0-9][a-z0-9-]{0,119}$/;
const COMMENT_ID_RE = /^c_[0-9a-f]{24}$/;

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);
export const isContentId = (v: unknown): v is string => typeof v === 'string' && CONTENT_ID_RE.test(v);
export const isCommentId = (v: unknown): v is string => typeof v === 'string' && COMMENT_ID_RE.test(v);

export function requireContentId(v: unknown): string {
  if (!isContentId(v)) throw new HttpError(400, 'invalid_content_id');
  return v;
}

/** Removes control characters (keeping newlines when allowed), normalizes Unicode and trims. */
export function cleanText(v: unknown, { multiline = false } = {}): string {
  if (typeof v !== 'string') return '';
  let s = v.normalize('NFC').replace(/\r\n?/g, '\n');
  // strip C0/C1 controls (except \n when multiline), zero-width and bidi override characters
  s = s.replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g : /[\u0000-\u001F\u007F-\u009F]/g, '');
  s = s.replace(/[​-‏‪-‮⁠-⁤⁦-⁩﻿]/g, '');
  if (multiline) s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  else s = s.replace(/\s+/g, ' ');
  return s.trim();
}

export const charLength = (s: string) => [...s].length;

// ---------- time ----------
export const nowIso = () => new Date().toISOString();
export const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Parses a from/to date range (inclusive days, UTC). Defaults to the last 30 days; max 400 days. */
export function dateRange(url: URL): { from: string; to: string } {
  const today = dayOf();
  let to = url.searchParams.get('to') ?? today;
  let from = url.searchParams.get('from') ?? dayOf(new Date(Date.now() - 29 * 864e5));
  if (!DAY_RE.test(from) || !DAY_RE.test(to) || isNaN(Date.parse(from)) || isNaN(Date.parse(to))) throw new HttpError(400, 'invalid_date');
  if (from > to) [from, to] = [to, from];
  if ((Date.parse(to) - Date.parse(from)) / 864e5 > 400) throw new HttpError(400, 'range_too_large');
  return { from, to };
}

// ---------- hashing ----------
const enc = new TextEncoder();
const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    keyCache.set(secret, k);
  }
  return k;
}

export const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const toB64Url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function hmacHex(secret: string, message: string): Promise<string> {
  if (!secret || secret.length < 16) throw new HttpError(503, 'not_configured', 'Server secrets are not configured.');
  return toHex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(message)));
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/**
 * Pseudonymous hash of a browser identifier. The purpose prefix keeps hashes for different features unlinkable:
 * a visitor-statistics hash cannot be joined to a Love or report hash for the same browser.
 */
export const browserHash = (env: Env, purpose: 'visit' | 'love' | 'report', browserId: string) =>
  hmacHex(env.VISITOR_SALT, `${purpose}:${browserId}`);

/** Short label shown in the admin portal instead of a stored hash. */
export async function visitorLabel(env: Env, hash: string): Promise<string> {
  return 'V-' + (await hmacHex(env.VISITOR_SALT, `label:${hash}`)).slice(0, 8).toUpperCase();
}

export const newCommentId = () => 'c_' + toHex(crypto.getRandomValues(new Uint8Array(12)).buffer as ArrayBuffer);

// ---------- client network info (never stored raw) ----------
export const clientIp = (req: Request) => req.headers.get('CF-Connecting-IP') ?? req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ?? 'unknown';

// ---------- rate limiting (fixed window in D1; keys are daily-rotating keyed hashes of the IP) ----------
export interface Limit { scope: string; max: number; windowSec: number }

export async function rateLimit(env: Env, req: Request, limit: Limit): Promise<boolean> {
  const windowMs = limit.windowSec * 1000;
  const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
  const key = (await hmacHex(env.IP_SALT, `${limit.scope}|${clientIp(req)}|${dayOf()}`)).slice(0, 40);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`,
  ).bind(`${limit.scope}:${key}`, windowStart).first<{ count: number }>();
  return (row?.count ?? 0) <= limit.max;
}

// ---------- bots and prefetch ----------
// App names alone are not matched: LinkedIn, Telegram, Discord and Slack open links in in-app browsers whose user agent
// carries the app's name ("[LinkedInApp]", "Telegram-Android"), and those are real readers. Their link-preview robots
// all name themselves bots (LinkedInBot/1.0, TelegramBot, Discordbot/2.0, Slackbot-LinkExpanding), so bot\b|bot\/ catch them.
const BOT_RE = /bot\b|bot\/|crawl|spider|slurp|scrap|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|facebookexternalhit|embedly|whatsapp|skype|curl\/|wget|python-|httpclient|okhttp|go-http|java\/|axios|node-fetch|undici|postman/i;

export function isAutomated(req: Request): boolean {
  const ua = req.headers.get('User-Agent') ?? '';
  if (!ua || ua.length < 20 || BOT_RE.test(ua)) return true;
  const purpose = `${req.headers.get('Sec-Purpose') ?? ''} ${req.headers.get('Purpose') ?? ''} ${req.headers.get('X-Purpose') ?? ''}`;
  if (/prefetch|prerender|preview/i.test(purpose)) return true;
  if (req.headers.get('X-Moz') === 'prefetch') return true;
  return false;
}

// ---------- CSV ----------
/** Quotes every cell and neutralizes spreadsheet formulas (cells starting with = + - @ tab or CR). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function csv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export const csvResponse = (filename: string, body: string) =>
  new Response('﻿' + body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename.replace(/[^a-z0-9._-]/gi, '_')}"`,
      'Cache-Control': 'no-store',
      ...BASE_HEADERS,
    },
  });

export const splitList = (v: string | undefined) => (v ?? '').split(',').map(s => s.trim()).filter(Boolean);
