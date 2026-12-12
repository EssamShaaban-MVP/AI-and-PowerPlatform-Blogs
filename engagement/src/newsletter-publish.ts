// New-article announcements. Triggered after a successful production deployment (GitHub Actions calls the signed
// webhook POST /v1/newsletter/publish), with the daily cron as a fallback for retries.
//
// Safety rules (all enforced here, on the server):
//   * Articles come from the DEPLOYED site's /newsletter-feed.json (published, non-draft articles only; tools and
//     other pages are never in it), and each new article's page must answer 200 before anything is queued.
//   * Articles are identified by their stable id ('article:<slug>'); a changed title, summary or date is not "new".
//   * The first run records every existing article as 'baseline' and sends nothing (no historical announcements).
//   * Articles dated more than 30 days ago are skipped; more than 5 new articles in one run are all held for review.
//   * With automation off (the default), new articles are 'held' until the owner sends or skips them in the portal.
//   * An article is claimed atomically ('queued'/'failed' -> 'sending'), so the deploy webhook, a retried deployment,
//     the daily cron and the portal can run at the same time without double sends. Its Sender.net campaign id is
//     stored as soon as the campaign exists; before any retry the campaign's status is read back from Sender.net and
//     anything other than DRAFT counts as sent (an uncertain "send" answer is never repeated blindly). A campaign
//     created by an attempt that died before its id was stored is found again by its title and reused.
//   * Before every campaign: postal address configured (Worker secret or Sender.net Company info), production group
//     selected and found, active subscribers <= limit, and this month's email count + recipients <= monthly limit -
//     reserve. Otherwise the article is held and the run reports why.
import { type Env, HttpError, json, nowIso, hmacHex, safeEqual, isContentId } from './util';
import { newsletterEnabled, siteUrl, limits, usage, getSetting, addUsage, nlConfig, campaignFooter } from './newsletter';
import { getGroup, getCampaign, createCampaign, sendCampaign, listCampaigns, SenderError } from './sender';
import { articleEmail, type ArticleItem } from './newsletter-templates';

const MAX_NEW_PER_RUN = 5;      // more than this at once looks like a bulk import or a broken feed: hold everything
const MAX_SENDS_PER_RUN = 2;    // campaigns sent per run; the rest stay queued for the next run
const MAX_ATTEMPTS = 5;
const MAX_AGE_DAYS = 30;

export const campaignTitle = (id: string) => `[auto] ${id}`;

export interface RunResult {
  trigger: string; baseline: number; discovered: number; held: number; queued: number; skipped: number; notReachable: number;
  sent: string[]; failed: string[]; paused: string | null; message?: string;
}

// ---------- feed ----------
export async function fetchFeed(env: Env): Promise<ArticleItem[]> {
  const site = siteUrl(env);
  const feedUrl = env.NEWSLETTER_FEED_URL || `${site}/newsletter-feed.json`;
  let data: { version?: number; items?: unknown[] };
  try {
    const res = await fetch(`${feedUrl}?t=${Date.now()}`, { headers: { Accept: 'application/json' }, cf: { cacheTtl: 0 }, signal: AbortSignal.timeout(15_000) } as RequestInit);
    if (!res.ok) throw new Error(String(res.status));
    data = await res.json();
  } catch {
    throw new HttpError(502, 'feed_unavailable', 'Could not download the newsletter feed.');
  }
  if (data?.version !== 1 || !Array.isArray(data.items)) throw new HttpError(502, 'feed_invalid');
  const items: ArticleItem[] = [];
  const seen = new Set<string>();
  for (const r of data.items as Record<string, unknown>[]) {
    const id = r?.id;
    if (!isContentId(id) || !id.startsWith('article:') || seen.has(id)) throw new HttpError(502, 'feed_invalid', `Invalid item ${String(id)}`);
    const str = (k: string, max: number) => (typeof r[k] === 'string' && (r[k] as string).trim() && (r[k] as string).length <= max ? (r[k] as string).trim() : null);
    const title = str('title', 300), summary = str('summary', 2000), url = str('url', 500), category = str('category', 80), date = str('date', 10);
    const cover = r.cover === null || r.cover === undefined ? null : str('cover', 500);
    if (!title || !summary || !url || !category || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(502, 'feed_invalid', `Invalid fields for ${id}`);
    if (!url.startsWith(`${site}/blog/`) || (cover && !cover.startsWith(`${site}/`))) throw new HttpError(502, 'feed_invalid', `Foreign URL for ${id}`);
    const minutes = Number(r.readingMinutes);
    seen.add(id);
    items.push({ id, title, summary, url, cover, category, date, readingMinutes: Number.isFinite(minutes) && minutes > 0 && minutes < 300 ? Math.round(minutes) : 5 });
  }
  if (!items.length) throw new HttpError(502, 'feed_invalid', 'The feed has no articles.');
  return items;
}

async function isPublic(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { headers: { Accept: 'text/html' }, cf: { cacheTtl: 0 }, redirect: 'follow', signal: AbortSignal.timeout(15_000) } as RequestInit);
    return res.status === 200 && /text\/html/i.test(res.headers.get('Content-Type') ?? '');
  } catch { return false; }
}

// ---------- run ----------
export async function processPublish(env: Env, trigger: 'deploy' | 'cron' | 'admin', ref: string | null = null, only: string | null = null): Promise<RunResult> {
  const db = env.DB;
  const result: RunResult = { trigger, baseline: 0, discovered: 0, held: 0, queued: 0, skipped: 0, notReachable: 0, sent: [], failed: [], paused: null };
  const run = await db.prepare('INSERT INTO newsletter_runs (trigger, ref, started_at) VALUES (?, ?, ?) RETURNING id').bind(trigger, ref, nowIso()).first<{ id: number }>();
  try {
    const items = await fetchFeed(env);
    const byId = new Map(items.map(i => [i.id, i]));
    const at = nowIso();
    if ((await getSetting(env, 'baseline_done')) !== '1') {
      // First run: every article already published is history. Record it, send nothing.
      await db.batch([
        db.prepare(`INSERT OR IGNORE INTO newsletter_articles (article_id, title, url, published_on, status, first_seen_at, updated_at)
                    SELECT j.value ->> 'id', j.value ->> 'title', j.value ->> 'url', j.value ->> 'date', 'baseline', ?2, ?2 FROM json_each(?1) j`).bind(JSON.stringify(items), at),
        db.prepare(`INSERT INTO newsletter_settings (key, value, updated_at) VALUES ('baseline_done', '1', ?1) ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = ?1`).bind(at),
      ]);
      result.baseline = items.length;
      result.message = `Recorded ${items.length} existing articles as already published. Nothing was sent.`;
      return result;
    }
    const { results: known } = await db.prepare('SELECT article_id FROM newsletter_articles').all<{ article_id: string }>();
    const knownIds = new Set(known.map(k => k.article_id));
    const fresh = items.filter(i => !knownIds.has(i.id));
    result.discovered = fresh.length;
    const automation = (await nlConfig(env)).automation;
    const insert = (i: ArticleItem, status: string, note: string | null) =>
      db.prepare(`INSERT OR IGNORE INTO newsletter_articles (article_id, title, url, published_on, status, last_error, first_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(i.id, i.title, i.url, i.date, status, note, at, at);
    if (fresh.length > MAX_NEW_PER_RUN) {
      await db.batch(fresh.map(i => insert(i, 'held', `${fresh.length} new articles at once: held for review`)));
      result.held = fresh.length;
    } else {
      for (const i of fresh) {
        if (Date.now() - Date.parse(i.date + 'T00:00:00Z') > MAX_AGE_DAYS * 864e5) { await insert(i, 'skipped', `dated ${i.date}: older than ${MAX_AGE_DAYS} days`).run(); result.skipped++; continue; }
        if (!(await isPublic(i.url))) { result.notReachable++; continue; } // not live yet: picked up by a later run
        await insert(i, automation ? 'queued' : 'held', automation ? null : 'automation is off').run();
        automation ? result.queued++ : result.held++;
      }
    }
    // An attempt interrupted mid-way (Worker stopped) is retried; the stored campaign id prevents a second send.
    await db.prepare(`UPDATE newsletter_articles SET status = 'failed', last_error = 'interrupted; will be retried' WHERE status = 'sending' AND updated_at < ?`)
      .bind(new Date(Date.now() - 30 * 60_000).toISOString()).run();
    // Send queued articles (and retry failed ones), oldest first.
    const { results: due } = await db.prepare(
      `SELECT article_id FROM newsletter_articles WHERE (status = 'queued' OR (status = 'failed' AND attempts < ?1)) AND (?2 IS NULL OR article_id = ?2)
       ORDER BY first_seen_at LIMIT ?3`,
    ).bind(MAX_ATTEMPTS, only, MAX_SENDS_PER_RUN).all<{ article_id: string }>();
    for (const d of due) {
      const item = byId.get(d.article_id);
      if (!item) { await setStatus(env, d.article_id, 'skipped', 'no longer in the published feed'); result.skipped++; continue; }
      const outcome = await sendArticle(env, item);
      if (outcome === 'sent') result.sent.push(item.id);
      else if (outcome === 'failed') result.failed.push(item.id);
      else if (outcome !== 'skipped') { result.paused = outcome; break; }
    }
    return result;
  } catch (e) {
    result.message = e instanceof HttpError ? e.code : 'error';
    throw e;
  } finally {
    await db.prepare('UPDATE newsletter_runs SET finished_at = ?, result = ? WHERE id = ?').bind(nowIso(), JSON.stringify(result), run?.id ?? 0).run().catch(() => {});
  }
}

const setStatus = (env: Env, id: string, status: string, note: string | null) =>
  env.DB.prepare('UPDATE newsletter_articles SET status = ?, last_error = ?, updated_at = ? WHERE article_id = ?').bind(status, note, nowIso(), id).run();

class Paused extends Error {}

/** Returns 'sent' | 'failed' | 'skipped' | a pause reason. */
async function sendArticle(env: Env, item: ArticleItem): Promise<string> {
  const db = env.DB;
  const claim = await db.prepare(`UPDATE newsletter_articles SET status = 'sending', attempts = attempts + 1, updated_at = ?2 WHERE article_id = ?1 AND status IN ('queued', 'failed') RETURNING campaign_id`)
    .bind(item.id, nowIso()).first<{ campaign_id: string | null }>();
  if (!claim) return 'skipped'; // another run took it
  try {
    let campaignId = claim.campaign_id;
    if (campaignId) {
      // Retry after an interruption: never send again if Sender.net already started this campaign.
      const c = await getCampaign(env, campaignId);
      if (c && String(c.status ?? '').toUpperCase() !== 'DRAFT') { await markSent(env, item.id, c.recipient_count ?? null); return 'sent'; }
      if (!c) campaignId = null;
    }
    const cfg = await nlConfig(env);
    if (cfg.addressSource === 'none') throw new Paused('postal address not configured');
    if (!cfg.groupId) throw new Paused('no production subscriber group selected');
    const group = await getGroup(env, cfg.groupId);
    if (!group) throw new Paused('subscriber group not found in Sender.net');
    const active = group.active_subscribers ?? 0;
    const lim = limits(env);
    if (active > lim.subscribers) throw new Paused(`active subscribers (${active}) above the free-plan limit (${lim.subscribers})`);
    if (active === 0) { await setStatus(env, item.id, 'skipped', 'no active subscribers'); return 'skipped'; }
    const used = await usage(env);
    if (used.total + active > lim.emails - lim.reserve)
      throw new Paused(`monthly email allowance: ${used.total} used + ${active} recipients > ${lim.emails - lim.reserve} available`);
    if (!campaignId) {
      // A campaign created by an interrupted earlier attempt (id not saved) is reused instead of creating another.
      const drafts = await listCampaigns(env, 1, 50, 'DRAFT');
      campaignId = drafts.data.find(c => c.title === campaignTitle(item.id))?.id ?? null; // drafts only: a sent campaign is never reused
      if (!campaignId) {
        const mail = articleEmail(env, item, cfg.unsubscribeTag, campaignFooter(env, cfg));
        campaignId = await createCampaign(env, { title: campaignTitle(item.id), subject: mail.subject, preheader: mail.preheader, html: mail.html, groupId: cfg.groupId });
      }
      await db.prepare('UPDATE newsletter_articles SET campaign_id = ?, updated_at = ? WHERE article_id = ?').bind(String(campaignId), nowIso(), item.id).run();
    }
    await sendCampaign(env, String(campaignId));
    await markSent(env, item.id, active);
    await addUsage(env, 'campaign', active);
    return 'sent';
  } catch (e) {
    if (e instanceof Paused) { await setStatus(env, item.id, 'held', `paused: ${e.message}`); return e.message; }
    const note = e instanceof SenderError ? `Sender.net ${e.status || ''} ${e.code}`.replace(/\s+/g, ' ') : (e instanceof Error ? e.message : 'error').slice(0, 120);
    console.error('newsletter: campaign failed', item.id, note);
    await setStatus(env, item.id, 'failed', note);
    return 'failed';
  }
}

const markSent = (env: Env, id: string, recipients: number | null) =>
  env.DB.prepare(`UPDATE newsletter_articles SET status = 'sent', recipients = ?, sent_at = ?, last_error = NULL, updated_at = ? WHERE article_id = ?`)
    .bind(recipients, nowIso(), nowIso(), id).run();

// ---------- signed deployment webhook ----------
// POST /v1/newsletter/publish   headers: X-Newsletter-Timestamp (unix s), X-Newsletter-Nonce, X-Newsletter-Signature
// signature = hex HMAC-SHA256(NEWSLETTER_PUBLISH_SECRET, `${timestamp}.${nonce}.${rawBody}`); body {"ref":"<commit sha>"}
// Rejected when the timestamp is more than 5 minutes off or the nonce was already used (replay protection).
export async function publishHook(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
  const secret = env.NEWSLETTER_PUBLISH_SECRET ?? '';
  if (secret.length < 32) throw new HttpError(503, 'not_configured');
  const ts = req.headers.get('X-Newsletter-Timestamp') ?? '', nonce = req.headers.get('X-Newsletter-Nonce') ?? '', sig = req.headers.get('X-Newsletter-Signature') ?? '';
  if (!/^\d{9,12}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(sig)) throw new HttpError(401, 'unauthenticated');
  const raw = await req.text();
  if (raw.length > 2048) throw new HttpError(413, 'payload_too_large');
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) throw new HttpError(401, 'unauthenticated');
  if (!safeEqual(sig, await hmacHex(secret, `${ts}.${nonce}.${raw}`))) throw new HttpError(401, 'unauthenticated');
  const fresh = await env.DB.prepare('INSERT OR IGNORE INTO newsletter_nonces (nonce, at) VALUES (?, ?)').bind(nonce, Date.now()).run();
  if (!fresh.meta.changes) throw new HttpError(409, 'replayed');
  let ref: string | null = null;
  try { const b = JSON.parse(raw || '{}'); ref = typeof b.ref === 'string' && /^[0-9a-f]{7,40}$/.test(b.ref) ? b.ref : null; } catch { throw new HttpError(400, 'invalid_json'); }
  if (!newsletterEnabled(env)) return json({ skipped: 'newsletter_disabled' });
  return json(await processPublish(env, 'deploy', ref));
}

/** Daily maintenance: purge expired throttles, nonces and old run records. */
export async function newsletterCleanup(env: Env) {
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM newsletter_throttle WHERE last_at < ?').bind(new Date(Date.now() - 2 * 864e5).toISOString()),
    db.prepare('DELETE FROM newsletter_nonces WHERE at < ?').bind(Date.now() - 864e5),
    db.prepare('DELETE FROM newsletter_tokens WHERE expires_at < ?').bind(Date.now() - 864e5),
    db.prepare('DELETE FROM newsletter_daily WHERE day < ?').bind(new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)),
    db.prepare('DELETE FROM newsletter_runs WHERE id NOT IN (SELECT id FROM newsletter_runs ORDER BY id DESC LIMIT 200)'),
    db.prepare('DELETE FROM newsletter_usage WHERE month < ?').bind(new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 7)),
  ]);
}
