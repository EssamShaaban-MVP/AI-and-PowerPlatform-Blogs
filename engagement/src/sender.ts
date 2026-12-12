// Sender.net REST API v2 client: only endpoints documented at https://api.sender.net/ (reviewed 2026-12-11).
// The API token is a Worker secret (SENDER_API_TOKEN) and is only ever sent to api.sender.net. Errors carry the HTTP
// status and a short code, never request bodies or addresses, so they are safe to log and to store as last_error.
import { type Env, isDev } from './util';

const PROD_BASE = 'https://api.sender.net/v2';

export class SenderError extends Error {
  constructor(public status: number, public code: string) { super(`sender ${status} ${code}`); }
}

export interface SenderSubscriber {
  id: string;
  email: string;
  created?: string;
  status?: { email?: string; temail?: string };  // promotional / transactional email channel: 'active' | 'unsubscribed' | 'bounced' | 'spam_reported' (lower case)
  unsubscribed_at?: string | null;
  bounced_at?: string | null;
  subscriber_tags?: { id: string | number; title?: string }[]; // the groups the subscriber belongs to
}
export interface SenderGroup {
  id: string; title: string; recipient_count?: number; active_subscribers?: number; unsubscribed_count?: number; bounced_count?: number;
}
export interface SenderCampaign {
  id: string; title?: string; subject?: string; status?: string; created?: string; sent_time?: string | null; schedule_time?: string | null;
  recipient_count?: number; sent_count?: number; opens?: number; clicks?: number; bounces_count?: number;
}
export interface Page<T> { data: T[]; meta?: { current_page?: number; last_page?: number; total?: number; per_page?: number } }

export const senderBase = (env: Env) => (isDev(env) && env.SENDER_API_BASE ? env.SENDER_API_BASE.replace(/\/+$/, '') : PROD_BASE);
export const senderConfigured = (env: Env) => !!env.SENDER_API_TOKEN && !!env.SENDER_GROUP_ID;

async function call<T>(env: Env, method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<{ status: number; data: T }> {
  if (!env.SENDER_API_TOKEN) throw new SenderError(0, 'not_configured');
  let res: Response;
  try {
    res = await fetch(senderBase(env) + path, {
      method,
      headers: { Authorization: `Bearer ${env.SENDER_API_TOKEN}`, Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new SenderError(0, 'network');
  }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }
  if (res.status === 404) return { status: 404, data: data as T };
  if (!res.ok) {
    const code = res.status === 401 ? 'unauthorized' : res.status === 422 ? 'validation' : res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'server_error' : 'request_failed';
    throw new SenderError(res.status, code);
  }
  return { status: res.status, data: data as T };
}

const enc = encodeURIComponent;

// ---------- subscribers ----------
/** GET /subscribers/{email}: null when the address is not in the account. */
export async function getSubscriber(env: Env, email: string): Promise<SenderSubscriber | null> {
  const r = await call<{ data?: SenderSubscriber }>(env, 'GET', `/subscribers/${enc(email)}`);
  return r.status === 404 ? null : r.data?.data ?? null;
}

/** POST /subscribers: creates an ACTIVE subscriber in the group. Only called after the visitor confirmed. */
export async function createSubscriber(env: Env, email: string, groupId: string): Promise<void> {
  const r = await call(env, 'POST', '/subscribers', { email, groups: [groupId], trigger_automation: false });
  if (r.status === 404) throw new SenderError(404, 'not_found');
}

/** POST /subscribers/groups/{groupId}: adds an existing (active) subscriber to the group. */
export async function addToGroup(env: Env, email: string, groupId: string): Promise<void> {
  const r = await call(env, 'POST', `/subscribers/groups/${enc(groupId)}`, { subscribers: [email], trigger_automation: false });
  if (r.status === 404) throw new SenderError(404, 'group_not_found');
}

/**
 * PATCH /subscribers/{email} {subscriber_status: UNSUBSCRIBED}: unsubscribes from the newsletter (promotional email
 * channel). Sender.net keeps a separate transactional email channel; when it was active it is stated explicitly as
 * ACTIVE so that leaving the newsletter never blocks a later confirmation email if the person signs up again.
 * Returns false when the address does not exist.
 */
export async function unsubscribeSubscriber(env: Env, email: string, keepTransactional = false): Promise<boolean> {
  const r = await call(env, 'PATCH', `/subscribers/${enc(email)}`, { subscriber_status: 'UNSUBSCRIBED', ...(keepTransactional ? { transactional_email_status: 'ACTIVE' } : {}), trigger_automation: false });
  return r.status !== 404;
}

/** PATCH {transactional_email_status: ACTIVE}: administrator action, for a person who asked to receive emails again. */
export async function enableTransactional(env: Env, email: string): Promise<boolean> {
  const r = await call(env, 'PATCH', `/subscribers/${enc(email)}`, { transactional_email_status: 'ACTIVE', trigger_automation: false });
  return r.status !== 404;
}

/**
 * PATCH /subscribers/{email} {subscriber_status: ACTIVE, groups}: re-subscribes a contact that had UNSUBSCRIBED.
 * Only called after the person signed up again AND confirmed through the double opt-in link (Sender.net: "Re-adding
 * people who opted out isn't allowed unless they sign up again themselves"). Never used for bounced or spam-reported
 * contacts. Sender.net may refuse; the caller then reports that the address could not be re-subscribed.
 */
export async function resubscribe(env: Env, email: string, groupId: string): Promise<void> {
  const r = await call(env, 'PATCH', `/subscribers/${enc(email)}`, { subscriber_status: 'ACTIVE', groups: [groupId], trigger_automation: false });
  if (r.status === 404) throw new SenderError(404, 'not_found');
}

/** DELETE /subscribers {subscribers:[email]}: Sender.net deletes asynchronously. */
export async function deleteSubscriber(env: Env, email: string): Promise<void> {
  await call(env, 'DELETE', '/subscribers', { subscribers: [email] });
}

export const statusOf = (s: SenderSubscriber | null) => (s?.status?.email ?? '').toLowerCase();
/** Transactional email channel ('' when Sender.net doesn't report it). */
export const tStatusOf = (s: SenderSubscriber | null) => (s?.status?.temail ?? '').toLowerCase();
export const inGroup = (s: SenderSubscriber | null, groupId: string) => !!s?.subscriber_tags?.some(t => String(t.id) === String(groupId));

// ---------- groups ----------
export async function getGroup(env: Env, groupId: string): Promise<SenderGroup | null> {
  const r = await call<{ data?: SenderGroup }>(env, 'GET', `/groups/${enc(groupId)}`);
  return r.status === 404 ? null : r.data?.data ?? null;
}
export async function listGroups(env: Env): Promise<SenderGroup[]> {
  const r = await call<Page<SenderGroup>>(env, 'GET', '/groups?limit=100');
  return r.data?.data ?? [];
}
/** POST /groups {title}: returns the new group (used only for the isolated test group, when none exists). */
export async function createGroup(env: Env, title: string): Promise<SenderGroup> {
  const r = await call<{ data?: SenderGroup }>(env, 'POST', '/groups', { title });
  if (r.status === 404 || !r.data?.data?.id) throw new SenderError(r.status, 'no_group_id');
  return { ...r.data.data, id: String(r.data.data.id) };
}
/** GET /subscribers: every contact in the account, whatever its status (the group listing omits unsubscribed ones). */
export async function listSubscribers(env: Env, page: number, limit: number): Promise<Page<SenderSubscriber>> {
  const r = await call<Page<SenderSubscriber>>(env, 'GET', `/subscribers?page=${page}&limit=${limit}`);
  return r.data ?? { data: [] };
}

export async function groupSubscribers(env: Env, groupId: string, page: number, limit: number): Promise<Page<SenderSubscriber>> {
  const r = await call<Page<SenderSubscriber>>(env, 'GET', `/groups/${enc(groupId)}/subscribers?page=${page}&limit=${limit}`);
  if (r.status === 404) throw new SenderError(404, 'group_not_found');
  return r.data ?? { data: [] };
}

// ---------- campaigns ----------
export interface NewCampaign { title: string; subject: string; preheader: string; html: string; groupId: string }
export async function createCampaign(env: Env, c: NewCampaign): Promise<string> {
  const r = await call<{ data?: { id?: string | number } }>(env, 'POST', '/campaigns', {
    title: c.title, subject: c.subject, preheader: c.preheader, from: env.NEWSLETTER_FROM_NAME, reply_to: env.NEWSLETTER_FROM_EMAIL,
    content_type: 'html', content: c.html, groups: [c.groupId], google_analytics: 0,
  });
  const id = r.data?.data?.id;
  if (r.status === 404 || id === undefined || id === null) throw new SenderError(r.status, 'no_campaign_id');
  return String(id);
}
export async function sendCampaign(env: Env, id: string): Promise<void> {
  const r = await call(env, 'POST', `/campaigns/${enc(id)}/send`);
  if (r.status === 404) throw new SenderError(404, 'campaign_not_found');
}
export async function getCampaign(env: Env, id: string): Promise<SenderCampaign | null> {
  const r = await call<{ data?: SenderCampaign }>(env, 'GET', `/campaigns/${enc(id)}`);
  return r.status === 404 ? null : r.data?.data ?? null;
}
export async function listCampaigns(env: Env, page: number, limit: number, status?: string): Promise<Page<SenderCampaign>> {
  const r = await call<Page<SenderCampaign>>(env, 'GET', `/campaigns?page=${page}&limit=${limit}${status ? `&status=${enc(status)}` : ''}`);
  return r.data ?? { data: [] };
}
/** Totals of the per-campaign statistics lists (meta.total of a 1-row page). */
export async function campaignStat(env: Env, id: string, kind: 'unsubscribes' | 'hard_bounces' | 'soft_bounces' | 'complaints' | 'emails-sent'): Promise<number | null> {
  const r = await call<Page<unknown>>(env, 'GET', `/campaigns/${enc(id)}/${kind}?limit=1`);
  return r.status === 404 ? null : r.data?.meta?.total ?? (Array.isArray(r.data?.data) ? r.data.data.length : null);
}

// ---------- transactional email ----------
/** POST /message/send (transactional, no template). The idempotency key makes a retry within 1 hour send at most once. */
export async function sendTransactional(env: Env, msg: { to: string; subject: string; html: string; text: string }, idempotencyKey: string): Promise<void> {
  const r = await call(env, 'POST', '/message/send', {
    from: { email: env.NEWSLETTER_FROM_EMAIL, name: env.NEWSLETTER_FROM_NAME },
    to: { email: msg.to },
    subject: msg.subject, html: msg.html, text: msg.text,
  }, { 'Idempotency-Key': idempotencyKey.slice(0, 255) });
  if (r.status === 404) throw new SenderError(404, 'not_found');
}
