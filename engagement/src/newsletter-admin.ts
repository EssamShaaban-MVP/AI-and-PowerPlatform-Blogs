// Newsletter section of the administration portal (admin host, /api/newsletter/*). handleAdminApi has already verified
// the Access JWT + allowlist, and the CSRF token + Origin for every non-GET request, before these run.
// Subscriber data is read live from Sender.net (the source of truth) and never stored in D1. Actions on a subscriber
// are written to the audit log with a masked address only. The postal address is never returned by any endpoint
// (only whether one is configured); it appears only inside rendered email previews, which are admin-only.
import type { Admin } from './access';
import { type Env, HttpError, json, readJson, nowIso, csv, csvResponse, dayOf, isContentId } from './util';
import {
  newsletterEnabled, normalizeEmail, maskEmail, emailHash, usage, limits, getSetting, setSetting, siteUrl, addUsage, nlConfig,
  campaignFooter, transactionalFooter, addressTag, UNSUBSCRIBE_TAGS, type NlConfig,
} from './newsletter';
import {
  getSubscriber, groupSubscribers, listSubscribers, unsubscribeSubscriber, enableTransactional, deleteSubscriber, getGroup, listGroups, createGroup, listCampaigns, getCampaign,
  campaignStat, createCampaign, sendCampaign, createSubscriber, addToGroup, resubscribe, sendTransactional, statusOf, tStatusOf, inGroup, SenderError,
  type SenderSubscriber, type SenderGroup,
} from './sender';
import { processPublish, fetchFeed } from './newsletter-publish';
import { articleEmail, confirmationEmail, welcomeEmail, type Rendered, type FooterAddress } from './newsletter-templates';

const SENDER_LINKS = {
  dashboard: 'https://app.sender.net/',
  apiTokens: 'https://app.sender.net/settings/tokens',
  apiDocs: 'https://api.sender.net/',
  freePlan: 'https://www.sender.net/help/account-settings-and-billing/free-plan-limits-explained/',
  tracking: 'https://www.sender.net/help/deliverability-compliance/how-to-let-subscribers-consent-to-open-and-click-tracking/',
  compliance: 'https://www.sender.net/help/deliverability-compliance/can-spam-and-gdpr-compliance/',
};
const TEST_EMAILS_PER_MONTH = 50;
const TEST_GROUP_TITLE = 'Newsletter test (essamshaaban.com)';
const TEST_GROUP_MAX = 3;                       // a test campaign is refused if the test group has more members
const STATUSES = ['active', 'unsubscribed', 'bounced', 'spam_reported'];

const audit = (env: Env, admin: Admin, target: string, action: string, note?: string | null) =>
  env.DB.prepare('INSERT INTO audit_log (target, action, actor, note, at) VALUES (?, ?, ?, ?, ?)').bind(target, action, admin.email, note ?? null, nowIso()).run();
const senderMsg = (e: unknown) => (e instanceof SenderError ? (e.code === 'not_configured' ? 'Sender.net is not configured.' : `Sender.net answered ${e.status || 'no response'} (${e.code}).`) : 'Sender.net request failed.');
const wrap = async <T>(f: () => Promise<T>): Promise<T> => {
  try { return await f(); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(502, 'sender_error', senderMsg(e)); }
};
const needToken = (env: Env) => { if (!env.SENDER_API_TOKEN) throw new HttpError(503, 'newsletter_not_configured', 'SENDER_API_TOKEN is not set.'); };
async function needGroup(env: Env, which: 'production' | 'test' = 'production'): Promise<{ cfg: NlConfig; gid: string }> {
  needToken(env);
  const cfg = await nlConfig(env);
  const gid = which === 'test' ? cfg.testGroupId : cfg.groupId;
  if (!gid) throw new HttpError(409, 'group_not_selected', which === 'test' ? 'Set up the test group first.' : 'Select the production subscriber group first.');
  return { cfg, gid };
}
const int = (v: string | null, def: number, min: number, max: number) => { const n = Number.parseInt(v ?? '', 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const subRow = (s: SenderSubscriber) => {
  const status = statusOf(s) || 'unknown';
  // Sender.net keeps the date of an earlier unsubscribe after a re-subscription: only shown while it applies.
  return { email: s.email, status, transactional: tStatusOf(s) || null, created: s.created ?? null, unsubscribedAt: status === 'unsubscribed' ? s.unsubscribed_at ?? null : null, bouncedAt: status === 'bounced' ? s.bounced_at ?? null : null };
};
const MAX_SCAN_PAGES = 25; // 25 x 100 contacts: the free plan's 2,500-subscriber limit

/**
 * The website's subscribers, whatever their status. Sender.net's group listing omits unsubscribed people, so this reads
 * every contact in the account and keeps those in the production group or with a consent record from this website
 * (matched by the keyed hash: D1 still holds no addresses).
 */
async function websiteContacts(env: Env, gid: string): Promise<{ list: SenderSubscriber[]; truncated: boolean }> {
  const { results } = await env.DB.prepare('SELECT email_hash FROM newsletter_consents').all<{ email_hash: string }>();
  const consented = new Set(results.map(r => r.email_hash));
  const list: SenderSubscriber[] = [];
  for (let page = 1; page <= MAX_SCAN_PAGES; page++) {
    const r = await listSubscribers(env, page, 100);
    for (const s of r.data) {
      if (inGroup(s, gid)) { list.push(s); continue; }
      const e = normalizeEmail(s.email);
      if (e && consented.has(await emailHash(env, e))) list.push(s);
    }
    if (!r.data.length || page >= (r.meta?.last_page ?? page)) return { list, truncated: false };
  }
  return { list, truncated: true };
}
const groupRow = (g: SenderGroup) => ({ id: String(g.id), title: g.title, active: g.active_subscribers ?? 0, unsubscribed: g.unsubscribed_count ?? 0, bounced: g.bounced_count ?? 0, total: g.recipient_count ?? null });
const adminList = (env: Env) => (env.ADMIN_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

// ---------- overview / health ----------
async function overview(env: Env) {
  const lim = limits(env);
  const used = await usage(env);
  const cfg = await nlConfig(env);
  const configured = {
    enabledFlag: env.NEWSLETTER_ENABLED === 'true', apiToken: !!env.SENDER_API_TOKEN,
    linkSecret: (env.NEWSLETTER_SECRET ?? '').length >= 32, publishSecret: (env.NEWSLETTER_PUBLISH_SECRET ?? '').length >= 32,
    fromEmail: env.NEWSLETTER_FROM_EMAIL ?? null, fromName: env.NEWSLETTER_FROM_NAME ?? null,
    addressSource: cfg.addressSource, addressTag: addressTag(env),
  };
  const api: { ok: boolean; ms: number | null; error: string | null } = { ok: false, ms: null, error: null };
  let groups: ReturnType<typeof groupRow>[] = [];
  if (env.SENDER_API_TOKEN) {
    const t0 = Date.now();
    try { groups = (await listGroups(env)).map(groupRow); api.ok = true; } catch (e) { api.error = senderMsg(e); }
    api.ms = Date.now() - t0;
  }
  const group = groups.find(g => g.id === cfg.groupId) ?? null;
  const testGroup = groups.find(g => g.id === cfg.testGroupId) ?? null;
  const db = env.DB;
  const [articles, runs, counts] = await db.batch([
    db.prepare(`SELECT article_id AS id, title, url, published_on AS date, status, campaign_id AS campaignId, recipients, attempts, last_error AS note, first_seen_at AS seenAt, sent_at AS sentAt
                FROM newsletter_articles WHERE status <> 'baseline' ORDER BY first_seen_at DESC LIMIT 30`),
    db.prepare('SELECT trigger, ref, started_at AS startedAt, finished_at AS finishedAt, result FROM newsletter_runs ORDER BY id DESC LIMIT 10'),
    db.prepare(`SELECT status, COUNT(*) AS n FROM newsletter_articles GROUP BY status`),
  ]);
  const articleCounts = Object.fromEntries((counts.results as { status: string; n: number }[]).map(r => [r.status, r.n]));
  const consents = await db.prepare('SELECT COUNT(*) AS n FROM newsletter_consents').first<{ n: number }>();
  const warnings: string[] = [];
  if (!configured.enabledFlag) warnings.push('The newsletter backend is switched off (NEWSLETTER_ENABLED). Sign-ups and campaigns are blocked; unsubscribing still works.');
  if (!configured.apiToken) warnings.push('SENDER_API_TOKEN is not set.');
  if (!configured.linkSecret) warnings.push('NEWSLETTER_SECRET is missing or shorter than 32 characters.');
  if (!configured.publishSecret) warnings.push('NEWSLETTER_PUBLISH_SECRET is not set: deployments cannot trigger article announcements (the daily check still runs).');
  if (env.SENDER_API_TOKEN && !api.ok) warnings.push(`Sender.net API check failed: ${api.error}`);
  if (api.ok && !cfg.groupId) warnings.push('No production subscriber group is selected.');
  if (api.ok && cfg.groupId && !group) warnings.push('The selected production group was not found in Sender.net.');
  if (cfg.groupId && cfg.groupId === cfg.testGroupId) warnings.push('The production group and the test group are the same group.');
  if (cfg.addressSource === 'none') warnings.push('No postal address source: article campaigns to subscribers stay paused (test campaigns to the test group are allowed).');
  const emailPct = lim.emails ? used.total / lim.emails : 0;
  if (emailPct >= 0.95) warnings.push(`Estimated monthly emails: ${used.total} of ${lim.emails} (95%+). New campaigns are paused when they would not fit.`);
  else if (emailPct >= 0.8) warnings.push(`Estimated monthly emails: ${used.total} of ${lim.emails} (80%+).`);
  if (group && group.active >= lim.subscribers * 0.8) warnings.push(`Active subscribers: ${group.active} of ${lim.subscribers} (${group.active >= lim.subscribers ? 'limit reached: new sign-ups are paused' : '80%+'}).`);
  if (used.confirmationsToday >= lim.dailyConfirmations) warnings.push(`Today's confirmation emails reached the daily cap (${lim.dailyConfirmations}); new sign-ups are paused until tomorrow (UTC).`);
  return json({
    enabled: newsletterEnabled(env), configured, api, groups, group, testGroup,
    settings: { subscriptions: cfg.subscriptions, automation: cfg.automation, groupId: cfg.groupId, testGroupId: cfg.testGroupId, unsubscribeTag: cfg.unsubscribeTag, unsubscribeTags: UNSUBSCRIBE_TAGS, testGroupTitle: TEST_GROUP_TITLE },
    usage: { ...used, remaining: Math.max(0, lim.emails - used.total) }, limits: lim,
    baselineDone: (await getSetting(env, 'baseline_done')) === '1', lastError: await getSetting(env, 'last_error'),
    articleCounts, consents: consents?.n ?? 0,
    articles: articles.results, runs: (runs.results as { result: string | null }[]).map(r => ({ ...r, result: r.result ? JSON.parse(r.result) : null })),
    warnings, links: SENDER_LINKS,
    notes: [
      'Email counts are this system’s own estimate of Sender.net usage: confirmation, welcome, test and campaign emails (a campaign counts as the group’s active subscribers at send time), per UTC calendar month. Sender.net’s billing page is authoritative; its API has no usage endpoint.',
      'The free-plan subscriber limit applies to all active contacts in the Sender.net account, not only this group.',
      'Campaign statistics are Sender.net’s figures: sent, opens, clicks, bounces, unsubscribes and complaints. Sender.net does not confirm delivery, so no "delivered" figure is shown.',
      'Open and click tracking cannot be set through the API. Switch both off in Sender.net (campaign Settings → Email activity tracking, and the account-level default) to avoid individual tracking.',
      'Postal address: either your Sender.net Company info (merge tag: the address never passes through this system) or the NEWSLETTER_POSTAL_ADDRESS Worker secret. Every recipient of a campaign sees it in the footer.',
    ],
  });
}

// ---------- settings ----------
async function updateSetting(req: Request, env: Env, admin: Admin) {
  const body = await readJson(req);
  const key = String(body.key ?? ''), value = body.value;
  const cfg = await nlConfig(env);
  if (key === 'subscriptions' || key === 'automation') {
    if (typeof value !== 'boolean') throw new HttpError(400, 'invalid_value');
    if (value && !newsletterEnabled(env)) throw new HttpError(409, 'newsletter_disabled', 'The newsletter backend is switched off.');
    if (value && !cfg.groupId) throw new HttpError(409, 'group_not_selected', 'Select the production subscriber group first.');
    if (value && cfg.groupId === cfg.testGroupId) throw new HttpError(409, 'invalid_group', 'The production group cannot be the test group.');
    await setSetting(env, key, value ? 'on' : 'off');
    await audit(env, admin, 'newsletter', `${key}_${value ? 'on' : 'off'}`);
    return json({ ok: true, key, value });
  }
  if (key === 'group_id' || key === 'test_group_id') {
    needToken(env);
    const id = String(value ?? '');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new HttpError(400, 'invalid_value');
    if (key === 'group_id' && cfg.subscriptions) throw new HttpError(409, 'subscriptions_on', 'Turn public subscriptions off before changing the production group.');
    const other = key === 'group_id' ? cfg.testGroupId : cfg.groupId;
    if (id === other) throw new HttpError(409, 'invalid_group', 'The production group and the test group must be different groups.');
    const g = await wrap(() => getGroup(env, id));
    if (!g) throw new HttpError(404, 'group_not_found', 'No such group in Sender.net.');
    await setSetting(env, key, id);
    await audit(env, admin, 'newsletter', `${key}_set`, `${g.title} (${id})`);
    return json({ ok: true, key, value: id });
  }
  if (key === 'address_source') {
    if (value !== 'sender' && value !== 'none') throw new HttpError(400, 'invalid_value');
    await setSetting(env, key, value);
    await audit(env, admin, 'newsletter', `address_source_${value}`);
    return json({ ok: true, key, value });
  }
  if (key === 'unsubscribe_tag') {
    if (!UNSUBSCRIBE_TAGS.includes(value as never)) throw new HttpError(400, 'invalid_value');
    await setSetting(env, key, value as string);
    await audit(env, admin, 'newsletter', 'unsubscribe_tag_set', value as string);
    return json({ ok: true, key, value });
  }
  throw new HttpError(400, 'invalid_setting');
}

/** Finds or creates the isolated test group and puts only the signed-in administrator in it. Sends nothing. */
async function setupTestGroup(env: Env, admin: Admin) {
  needToken(env);
  const cfg = await nlConfig(env);
  const me = admin.email.toLowerCase();
  return wrap(async () => {
    let g: SenderGroup | null = cfg.testGroupId ? await getGroup(env, cfg.testGroupId) : null;
    if (!g) g = (await listGroups(env)).find(x => x.title === TEST_GROUP_TITLE) ?? null;
    let created = false;
    if (!g) { g = await createGroup(env, TEST_GROUP_TITLE); created = true; }
    const gid = String(g.id);
    if (gid === cfg.groupId) throw new HttpError(409, 'invalid_group', 'The test group cannot be the production group.');
    const sub = await getSubscriber(env, me);
    const st = statusOf(sub);
    if (!sub) await createSubscriber(env, me, gid);
    else if (st === 'unsubscribed') await resubscribe(env, me, gid);
    else if (st !== 'active') throw new HttpError(409, 'suppressed', `Your address is ${st} in Sender.net and cannot receive campaigns.`);
    else if (!inGroup(sub, gid)) await addToGroup(env, me, gid);
    await setSetting(env, 'test_group_id', gid);
    await audit(env, admin, 'newsletter', 'test_group_setup', `${g.title} (${gid})${created ? ', created' : ''}`);
    return json({ ok: true, group: { id: gid, title: g.title }, created, member: maskEmail(me) });
  });
}

// ---------- subscribers ----------
async function subscribers(env: Env, url: URL) {
  const which = url.searchParams.get('group') === 'test' ? 'test' : 'production';
  const { gid } = await needGroup(env, which);
  const q = (url.searchParams.get('email') ?? '').trim();
  const status = url.searchParams.get('status') ?? '';
  return wrap(async () => {
    if (q) {
      // Sender.net can look a subscriber up by exact address only (no partial search in the API).
      const email = normalizeEmail(q);
      if (!email) throw new HttpError(400, 'invalid_email', 'Enter a complete email address to search.');
      const s = await getSubscriber(env, email);
      return json({ items: s ? [{ ...subRow(s), inGroup: inGroup(s, gid) }] : [], page: 1, pages: 1, total: s ? 1 : 0, search: true });
    }
    const page = int(url.searchParams.get('page'), 1, 1, 1000), limit = int(url.searchParams.get('limit'), 25, 5, 100);
    if (which === 'test') {
      const r = await groupSubscribers(env, gid, page, limit);
      return json({ items: r.data.map(subRow), page: r.meta?.current_page ?? page, pages: r.meta?.last_page ?? 1, total: r.meta?.total ?? r.data.length, search: false, filtered: false });
    }
    const { list, truncated } = await websiteContacts(env, gid);
    const all = list.map(subRow);
    const counts: Record<string, number> = {};
    for (const i of all) counts[i.status] = (counts[i.status] ?? 0) + 1;
    const rows = STATUSES.includes(status) ? all.filter(i => i.status === status) : all;
    const pages = Math.max(1, Math.ceil(rows.length / limit)), p = Math.min(page, pages);
    return json({ items: rows.slice((p - 1) * limit, p * limit), page: p, pages, total: rows.length, counts, truncated, search: false, filtered: STATUSES.includes(status) });
  });
}

async function exportSubscribers(env: Env, admin: Admin, url: URL) {
  const { gid } = await needGroup(env);
  const status = url.searchParams.get('status') ?? '';
  const rows: unknown[][] = [];
  await wrap(async () => {
    for (const s of (await websiteContacts(env, gid)).list) {
      const x = subRow(s);
      if (!STATUSES.includes(status) || x.status === status) rows.push([x.email, x.status, x.created, x.unsubscribedAt, x.bouncedAt]);
    }
  });
  await audit(env, admin, 'newsletter', 'export_subscribers', `${rows.length} rows${STATUSES.includes(status) ? ` (${status})` : ''}`);
  return csvResponse(`newsletter-subscribers-${dayOf()}.csv`, csv(['Email', 'Status', 'Subscribed (Sender.net)', 'Unsubscribed', 'Bounced'], rows));
}

async function subscriberAction(req: Request, env: Env, admin: Admin) {
  needToken(env);
  const body = await readJson(req);
  const email = normalizeEmail(body.email);
  if (!email) throw new HttpError(400, 'invalid_email');
  const action = body.action;
  if (action !== 'unsubscribe' && action !== 'delete' && action !== 'transactional_on') throw new HttpError(400, 'invalid_action');
  await wrap(async () => {
    if (action === 'unsubscribe') {
      const sub = await getSubscriber(env, email);
      if (!sub || !(await unsubscribeSubscriber(env, email, tStatusOf(sub) === 'active'))) throw new HttpError(404, 'not_found', 'No subscriber with this address.');
    } else if (action === 'transactional_on') {
      // For a person who asked to get emails again (e.g. to re-subscribe): bounced or spam-reported channels stay blocked.
      const sub = await getSubscriber(env, email);
      if (!sub) throw new HttpError(404, 'not_found', 'No subscriber with this address.');
      if (['bounced', 'spam_reported'].includes(tStatusOf(sub))) throw new HttpError(409, 'blocked', `This address is ${tStatusOf(sub).replace('_', ' ')} for transactional emails and can't be re-enabled.`);
      await enableTransactional(env, email);
    } else {
      await deleteSubscriber(env, email);
      await env.DB.prepare('DELETE FROM newsletter_consents WHERE email_hash = ?').bind(await emailHash(env, email)).run();
    }
  });
  await audit(env, admin, 'newsletter', action === 'delete' ? 'subscriber_delete' : action === 'transactional_on' ? 'subscriber_transactional_on' : 'subscriber_unsubscribe', maskEmail(email));
  return json({ ok: true, action, note: action === 'delete' ? 'Sender.net deletes subscribers asynchronously; it can take a short while.' : undefined });
}

// ---------- campaigns ----------
const kindOf = (title: string) => (title.startsWith('[auto] ') ? 'article' : title.startsWith('[test] ') ? 'test' : 'other');
async function campaigns(env: Env, url: URL) {
  needToken(env);
  const page = int(url.searchParams.get('page'), 1, 1, 500);
  return wrap(async () => {
    const r = await listCampaigns(env, page, 20);
    const { results: ours } = await env.DB.prepare('SELECT campaign_id, article_id FROM newsletter_articles WHERE campaign_id IS NOT NULL').all<{ campaign_id: string; article_id: string }>();
    const byCampaign = new Map(ours.map(o => [o.campaign_id, o.article_id]));
    return json({
      page: r.meta?.current_page ?? page, pages: r.meta?.last_page ?? 1, total: r.meta?.total ?? r.data.length,
      items: r.data.map(c => ({
        id: String(c.id), title: c.title ?? '', kind: kindOf(c.title ?? ''), subject: c.subject ?? '', status: c.status ?? '', sentAt: c.sent_time ?? null, scheduledAt: c.schedule_time ?? null,
        recipients: c.recipient_count ?? null, sent: c.sent_count ?? null, opens: c.opens ?? null, clicks: c.clicks ?? null, bounces: c.bounces_count ?? null,
        article: byCampaign.get(String(c.id)) ?? null,
      })),
    });
  });
}

async function campaignStats(env: Env, id: string) {
  needToken(env);
  return wrap(async () => {
    const c = await getCampaign(env, id);
    if (!c) throw new HttpError(404, 'not_found');
    const [unsubscribes, hardBounces, softBounces, complaints] = await Promise.all(
      (['unsubscribes', 'hard_bounces', 'soft_bounces', 'complaints'] as const).map(k => campaignStat(env, id, k).catch(() => null)));
    // Sender.net confirms sends, not deliveries: no "delivered" figure is derived from these numbers.
    return json({ id, status: c.status ?? null, recipients: c.recipient_count ?? null, sent: c.sent_count ?? null, opens: c.opens ?? null, clicks: c.clicks ?? null, bounces: c.bounces_count ?? null, unsubscribes, hardBounces, softBounces, complaints });
  });
}

// ---------- templates: preview, test email, test campaign ----------
/** Footer for admin previews: the secret address is shown (admin-only page); the Sender.net source is described. */
function previewFooter(env: Env, cfg: NlConfig): FooterAddress {
  if (cfg.addressSource === 'secret') return campaignFooter(env, cfg);
  if (cfg.addressSource === 'sender') return { text: '[Postal address from your Sender.net Company info, inserted by Sender.net]' };
  return {};
}
async function render(env: Env, template: string, articleId: string | null, cfg: NlConfig): Promise<Rendered> {
  const site = siteUrl(env);
  if (template === 'confirmation') return confirmationEmail(env, `${site}/newsletter/confirm/?t=PREVIEW-ONLY`, transactionalFooter(env));
  if (template === 'welcome') return welcomeEmail(env, `${site}/newsletter/unsubscribe/?t=PREVIEW-ONLY`, transactionalFooter(env));
  if (template === 'article') {
    const items = await fetchFeed(env);
    let item = articleId ? items.find(i => i.id === articleId) : items[0];
    if (!item && articleId) {
      // A pending article that is not (yet) in the deployed feed: preview from its stored title.
      const row = await env.DB.prepare('SELECT article_id, title, url, published_on FROM newsletter_articles WHERE article_id = ?').bind(articleId).first<{ article_id: string; title: string; url: string; published_on: string | null }>();
      if (row) item = { id: row.article_id, title: row.title, url: row.url, summary: '(The summary comes from the published article.)', cover: null, category: 'Article', date: row.published_on ?? dayOf(), readingMinutes: 5 };
    }
    if (!item) throw new HttpError(404, 'not_found', 'Article not found in the published feed.');
    // Sender.net merge tags cannot be resolved here; link to the website's unsubscribe page instead.
    return articleEmail(env, item, `${site}/newsletter/unsubscribe/`, previewFooter(env, cfg));
  }
  throw new HttpError(400, 'invalid_template');
}

/** Inlines images from the website as data: URIs so the preview renders under the portal's strict CSP. */
async function inlineImages(env: Env, html: string): Promise<string> {
  const site = siteUrl(env);
  const srcs = [...new Set([...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map(m => m[1]))].filter(s => s.startsWith(site + '/')).slice(0, 3);
  for (const src of srcs) {
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(10_000) });
      const type = res.headers.get('Content-Type') ?? '';
      if (!res.ok || !/^image\/(jpeg|png|gif|webp)/.test(type)) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 1_500_000) continue;
      let bin = ''; const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      html = html.split(`src="${src}"`).join(`src="data:${type.split(';')[0]};base64,${btoa(bin)}"`);
    } catch { /* keep the remote URL; the preview just shows no image */ }
  }
  return html;
}

const articleParam = (v: unknown) => { if (v === null || v === undefined || v === '') return null; if (!isContentId(v) || !String(v).startsWith('article:')) throw new HttpError(400, 'invalid_content_id'); return String(v); };

async function preview(env: Env, url: URL) {
  const r = await render(env, url.searchParams.get('template') ?? '', articleParam(url.searchParams.get('article')), await nlConfig(env));
  return json({ subject: r.subject, preheader: r.preheader, text: r.text }); // the HTML is opened via /preview.html
}

async function articleList(env: Env) {
  const items = await fetchFeed(env);
  const { results } = await env.DB.prepare('SELECT article_id, status, sent_at FROM newsletter_articles').all<{ article_id: string; status: string; sent_at: string | null }>();
  const st = new Map(results.map(r => [r.article_id, r]));
  return json({ items: items.map(i => ({ id: i.id, title: i.title, date: i.date, url: i.url, status: st.get(i.id)?.status ?? null, sentAt: st.get(i.id)?.sent_at ?? null })) });
}

/** The HTML email as a standalone document; index.ts serves it with a sandboxed, script-free CSP of its own. */
async function previewDocument(env: Env, url: URL) {
  const r = await render(env, url.searchParams.get('template') ?? '', articleParam(url.searchParams.get('article')), await nlConfig(env));
  return new Response(await inlineImages(env, r.html), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function quotaFor(env: Env, n: number) {
  const used = await usage(env);
  if (used.byKind.test + n > TEST_EMAILS_PER_MONTH) throw new HttpError(429, 'test_limit', `Test emails are limited to ${TEST_EMAILS_PER_MONTH} a month.`);
  if (used.total + n > limits(env).emails) throw new HttpError(429, 'email_quota', 'The monthly email allowance is used up.');
}

/** Transactional test of a template: only ever sent to the signed-in administrator's own (Access-verified) address. */
async function testEmail(req: Request, env: Env, admin: Admin) {
  needToken(env);
  const body = await readJson(req);
  const template = String(body.template ?? '');
  const article = articleParam(body.article);
  await quotaFor(env, 1);
  const r = await render(env, template, article, await nlConfig(env));
  await wrap(() => sendTransactional(env, { to: admin.email, subject: `[TEST] ${r.subject}`, html: r.html, text: r.text }, `nl-test-${crypto.randomUUID()}`));
  await addUsage(env, 'test', 1);
  await audit(env, admin, 'newsletter', 'test_email', template + (article ? ` ${article}` : ''));
  return json({ ok: true, to: maskEmail(admin.email) });
}

/**
 * A real Sender.net campaign of an article email, sent to the isolated test group only. This is the end-to-end check of
 * what subscribers will get: Sender.net's unsubscribe merge tag, the postal address source, rendering and the sender
 * domain's authentication. Refused unless the test group is distinct from the production group, has at most
 * TEST_GROUP_MAX active members, and every member is an administrator of this portal.
 */
async function testCampaign(req: Request, env: Env, admin: Admin) {
  const { cfg, gid } = await needGroup(env, 'test');
  if (gid === cfg.groupId) throw new HttpError(409, 'invalid_group', 'The test group cannot be the production group.');
  const body = await readJson(req);
  const article = articleParam(body.article);
  return wrap(async () => {
    const members = await groupSubscribers(env, gid, 1, 10);
    const active = members.data.filter(s => statusOf(s) === 'active');
    const admins = adminList(env);
    if (!active.length) throw new HttpError(409, 'empty_group', 'The test group has no active member. Set it up again.');
    if (active.length > TEST_GROUP_MAX || (members.meta?.total ?? 0) > 10 || active.some(s => !admins.includes(s.email.toLowerCase())))
      throw new HttpError(409, 'not_isolated', 'The test group contains addresses other than the portal administrators. Nothing was sent.');
    await quotaFor(env, active.length);
    const items = await fetchFeed(env);
    const item = article ? items.find(i => i.id === article) : items[0];
    if (!item) throw new HttpError(404, 'not_found', 'Article not found in the published feed.');
    const mail = articleEmail(env, item, cfg.unsubscribeTag, campaignFooter(env, cfg));
    const id = await createCampaign(env, { title: `[test] ${item.id} ${nowIso().slice(0, 16)}`, subject: `[TEST] ${mail.subject}`, preheader: mail.preheader, html: mail.html, groupId: gid });
    await addUsage(env, 'test', active.length); // counted before the send call: an uncertain answer stays counted
    await sendCampaign(env, id);
    await audit(env, admin, 'newsletter', 'test_campaign', `${item.id} -> test group (${active.length}), campaign ${id}, unsubscribe tag ${cfg.unsubscribeTag}`);
    return json({ ok: true, campaignId: id, recipients: active.length, unsubscribeTag: cfg.unsubscribeTag, addressSource: cfg.addressSource });
  });
}

// ---------- articles ----------
async function articleAction(req: Request, env: Env, admin: Admin) {
  const body = await readJson(req);
  const id = body.id, action = body.action;
  if (!isContentId(id) || !id.startsWith('article:')) throw new HttpError(400, 'invalid_content_id');
  let row = await env.DB.prepare('SELECT status, sent_at FROM newsletter_articles WHERE article_id = ?').bind(id).first<{ status: string; sent_at: string | null }>();
  if (!row && action === 'send') {
    // Any published article can be sent by hand, once: it must be in the deployed site's feed.
    const item = (await fetchFeed(env)).find(i => i.id === id);
    if (!item) throw new HttpError(404, 'not_found', 'This article is not in the published site.');
    const at = nowIso();
    await env.DB.prepare(`INSERT OR IGNORE INTO newsletter_articles (article_id, title, url, published_on, status, first_seen_at, updated_at) VALUES (?, ?, ?, ?, 'held', ?, ?)`)
      .bind(item.id, item.title, item.url, item.date, at, at).run();
    row = await env.DB.prepare('SELECT status, sent_at FROM newsletter_articles WHERE article_id = ?').bind(id).first<{ status: string; sent_at: string | null }>();
  }
  if (!row) throw new HttpError(404, 'not_found');
  if (action === 'skip') {
    if (!['held', 'failed', 'queued'].includes(row.status)) throw new HttpError(409, 'invalid_state', `Cannot skip an article that is ${row.status}.`);
    await env.DB.prepare(`UPDATE newsletter_articles SET status = 'skipped', last_error = 'skipped by the administrator', updated_at = ? WHERE article_id = ? AND status IN ('held', 'failed', 'queued')`).bind(nowIso(), id).run();
    await audit(env, admin, id, 'newsletter_skip');
    return json({ ok: true, status: 'skipped' });
  }
  if (action === 'send') {
    if (!newsletterEnabled(env)) throw new HttpError(503, 'newsletter_disabled', 'The newsletter backend is switched off.');
    // Any published article can be sent from the portal: new ones, older ones recorded as history ('baseline'), skipped
    // ones, and - only with the explicit `again` flag - ones already sent (a new campaign each time). Automatic runs
    // never resend. A resend within 10 minutes of the last send is refused (double click / duplicate request guard).
    if (row.status === 'sent') {
      if (body.again !== true) throw new HttpError(409, 'invalid_state', 'This article was already emailed to subscribers. Confirm to send it again.');
      if (row.sent_at && Date.now() - Date.parse(row.sent_at) < 10 * 60_000) throw new HttpError(409, 'recently_sent', 'This article was emailed less than 10 minutes ago.');
      const again = await env.DB.prepare(`UPDATE newsletter_articles SET status = 'queued', campaign_id = NULL, attempts = 0, last_error = NULL, updated_at = ? WHERE article_id = ? AND status = 'sent' RETURNING article_id`).bind(nowIso(), id).first();
      if (!again) throw new HttpError(409, 'invalid_state', 'This article is already being sent.');
      await audit(env, admin, id, 'newsletter_resend');
      return json({ ok: true, result: await processPublish(env, 'admin', null, id) });
    }
    if (!['held', 'failed', 'queued', 'baseline', 'skipped'].includes(row.status)) throw new HttpError(409, 'invalid_state', `Cannot send an article that is ${row.status}.`);
    await env.DB.prepare(`UPDATE newsletter_articles SET status = 'queued', last_error = NULL, attempts = CASE WHEN status = 'failed' THEN 0 ELSE attempts END, updated_at = ? WHERE article_id = ? AND status IN ('held', 'failed', 'queued', 'baseline', 'skipped')`).bind(nowIso(), id).run();
    await audit(env, admin, id, 'newsletter_send');
    const result = await processPublish(env, 'admin', null, id);
    return json({ ok: true, result });
  }
  throw new HttpError(400, 'invalid_action');
}

async function runNow(env: Env, admin: Admin) {
  if (!newsletterEnabled(env)) throw new HttpError(503, 'newsletter_disabled', 'The newsletter backend is switched off.');
  const result = await processPublish(env, 'admin');
  await audit(env, admin, 'newsletter', 'newsletter_check', `new ${result.discovered}, sent ${result.sent.length}, baseline ${result.baseline}`);
  return json(result);
}

export async function handleNewsletterAdmin(req: Request, env: Env, admin: Admin, path: string, url: URL): Promise<Response | null> {
  if (!path.startsWith('/api/newsletter/')) return null;
  const m = req.method, p = path.slice('/api/newsletter'.length);
  if (m === 'GET') {
    if (p === '/overview') return overview(env);
    if (p === '/subscribers') return subscribers(env, url);
    if (p === '/subscribers.csv') return exportSubscribers(env, admin, url);
    if (p === '/campaigns') return campaigns(env, url);
    const st = p.match(/^\/campaigns\/([0-9A-Za-z_-]{1,40})\/stats$/);
    if (st) return campaignStats(env, st[1]);
    if (p === '/preview') return preview(env, url);
    if (p === '/preview.html') return previewDocument(env, url);
    if (p === '/articles') return articleList(env);
  }
  if (m === 'POST') {
    if (p === '/settings') return updateSetting(req, env, admin);
    if (p === '/test-group') return setupTestGroup(env, admin);
    if (p === '/subscribers/action') return subscriberAction(req, env, admin);
    if (p === '/test') return testEmail(req, env, admin);
    if (p === '/test-campaign') return testCampaign(req, env, admin);
    if (p === '/articles/action') return articleAction(req, env, admin);
    if (p === '/run') return runNow(env, admin);
  }
  return null;
}
