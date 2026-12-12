// Public REST API used by essamshaaban.com. Returns only aggregate counters and approved comments: no visitor
// analytics, event logs or identifiers are ever returned here.
import { verifyTurnstile } from './turnstile';
import { notifyNewComment } from './notify';
import {
  type Env, HttpError, json, readJson, isUuid, isContentId, isCommentId, requireContentId, cleanText, charLength,
  nowIso, dayOf, browserHash, newCommentId, rateLimit, isAutomated,
} from './util';

export const LIMITS = {
  views: { scope: 'views', max: 240, windowSec: 3600 },
  love: { scope: 'love', max: 60, windowSec: 3600 },
  comment: { scope: 'comment', max: 5, windowSec: 600 },
  commentDaily: { scope: 'comment-day', max: 20, windowSec: 86400 },
  report: { scope: 'report', max: 10, windowSec: 3600 },
  read: { scope: 'read', max: 600, windowSec: 600 },
  feedback: { scope: 'feedback', max: 30, windowSec: 3600 },
  feedbackDaily: { scope: 'feedback-day', max: 120, windowSec: 86400 },
} as const;

const NAME_MIN = 2, NAME_MAX = 50, BODY_MIN = 2, BODY_MAX = 2000;
const REPORT_REASONS = ['spam', 'abuse', 'off-topic', 'other'] as const;

type Stats = { views: number; loves: number; comments: number };
const ZERO: Stats = { views: 0, loves: 0, comments: 0 };

/** SQL that recomputes the public comment count: approved comments whose parent (if any) is also approved. */
export const recomputeComments = (db: D1Database, contentId: string) =>
  db.prepare(
    `UPDATE content_stats SET comments = (
       SELECT COUNT(*) FROM comments c WHERE c.content_id = ?1 AND c.status = 'approved'
         AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM comments p WHERE p.id = c.parent_id AND p.status = 'approved')))
     WHERE content_id = ?1`,
  ).bind(contentId);

async function activeContent(env: Env, contentId: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT 1 AS ok FROM content WHERE id = ? AND active = 1').bind(contentId).first();
  return !!row;
}

// GET /v1/stats?ids=a,b,c  (read-only; never increments anything; short edge cache)
async function getStats(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const ids = [...new Set((url.searchParams.get('ids') ?? '').split(',').map(s => s.trim()).filter(Boolean))].sort();
  if (!ids.length || ids.length > 50 || !ids.every(isContentId)) throw new HttpError(400, 'invalid_ids', 'Provide 1–50 content ids.');
  const cacheKey = new Request(`https://cache.internal/v1/stats?ids=${encodeURIComponent(ids.join(','))}`);
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(cacheKey);
  if (hit) return new Response(hit.body, hit);
  const { results } = await env.DB.prepare(
    `SELECT s.content_id AS id, s.views, s.loves, s.comments FROM content_stats s JOIN content c ON c.id = s.content_id
     WHERE c.active = 1 AND s.content_id IN (SELECT value FROM json_each(?))`,
  ).bind(JSON.stringify(ids)).all<Stats & { id: string }>();
  const stats: Record<string, Stats> = {};
  for (const r of results) stats[r.id] = { views: r.views, loves: r.loves, comments: r.comments };
  const res = json({ stats }, 200, { 'Cache-Control': 'public, max-age=30' });
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

// POST /v1/views  { contentId, eventId, visitorId? }
// Each qualifying page opening sends one new eventId; retries of the same opening reuse it, and the event_id primary
// key makes the increment happen at most once. All statements run in one D1 transaction (batch).
async function postView(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const contentId = requireContentId(body.contentId);
  if (!isUuid(body.eventId)) throw new HttpError(400, 'invalid_event_id');
  const eventId = body.eventId.toLowerCase();
  if (isAutomated(req)) return json({ counted: false, reason: 'automated' }, 202);
  if (!(await rateLimit(env, req, LIMITS.views))) return json({ counted: false, reason: 'rate_limited' }, 202);
  const visitorHash = isUuid(body.visitorId) ? await browserHash(env, 'visit', body.visitorId.toLowerCase()) : null;
  const nonce = crypto.randomUUID();
  const at = nowIso(), day = dayOf();
  const db = env.DB;
  const inserted = `EXISTS (SELECT 1 FROM view_events WHERE event_id = ?1 AND nonce = ?2)`;
  const stmts = [
    db.prepare(
      `INSERT OR IGNORE INTO view_events (event_id, content_id, visitor_hash, occurred_at, day, nonce)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM content WHERE id = ?2 AND active = 1)`,
    ).bind(eventId, contentId, visitorHash, at, day, nonce),
    db.prepare(`UPDATE content_stats SET views = views + 1 WHERE content_id = ?3 AND ${inserted}`).bind(eventId, nonce, contentId),
    db.prepare(
      `INSERT INTO daily_views (day, content_id, views) SELECT ?3, ?4, 1 WHERE ${inserted}
       ON CONFLICT(day, content_id) DO UPDATE SET views = daily_views.views + 1`,
    ).bind(eventId, nonce, day, contentId),
  ];
  if (visitorHash) {
    stmts.push(db.prepare(
      `INSERT INTO visitors (visitor_hash, first_seen, last_seen, first_day, last_day, active_days, views)
       SELECT ?3, ?4, ?4, ?5, ?5, 1, 1 WHERE ${inserted}
       ON CONFLICT(visitor_hash) DO UPDATE SET
         active_days = visitors.active_days + (CASE WHEN visitors.last_day <> excluded.last_day THEN 1 ELSE 0 END),
         last_seen = excluded.last_seen, last_day = excluded.last_day, views = visitors.views + 1`,
    ).bind(eventId, nonce, visitorHash, at, day));
  }
  stmts.push(db.prepare(
    `SELECT s.views, s.loves, s.comments, (${inserted}) AS counted FROM content_stats s JOIN content c ON c.id = s.content_id AND c.active = 1 WHERE s.content_id = ?3`,
  ).bind(eventId, nonce, contentId));
  const results = await db.batch(stmts);
  const row = results[results.length - 1].results[0] as (Stats & { counted: number }) | undefined;
  if (!row) throw new HttpError(404, 'unknown_content');
  return json({ counted: !!row.counted, stats: { views: row.views, loves: row.loves, comments: row.comments } }, row.counted ? 201 : 200);
}

// POST /v1/reactions/state  { contentId, browserId }  -> { loved }
async function loveState(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const contentId = requireContentId(body.contentId);
  if (!isUuid(body.browserId)) return json({ loved: false });
  if (!(await rateLimit(env, req, LIMITS.read))) throw new HttpError(429, 'rate_limited');
  const hash = await browserHash(env, 'love', body.browserId.toLowerCase());
  const row = await env.DB.prepare('SELECT 1 AS ok FROM reactions WHERE content_id = ? AND visitor_hash = ?').bind(contentId, hash).first();
  return json({ loved: !!row });
}

// PUT /v1/reactions/love  { contentId, browserId, active }  — idempotent desired state: repeating a request has no
// further effect, and the public count is recomputed from the reactions table in the same transaction.
async function putLove(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const contentId = requireContentId(body.contentId);
  if (!isUuid(body.browserId)) throw new HttpError(400, 'invalid_browser_id');
  if (typeof body.active !== 'boolean') throw new HttpError(400, 'invalid_state');
  if (isAutomated(req)) throw new HttpError(403, 'automated');
  if (!(await activeContent(env, contentId))) throw new HttpError(404, 'unknown_content');
  if (!(await rateLimit(env, req, LIMITS.love))) throw new HttpError(429, 'rate_limited', 'Too many requests. Please try again later.');
  const hash = await browserHash(env, 'love', body.browserId.toLowerCase());
  const db = env.DB;
  const change = body.active
    ? db.prepare('INSERT OR IGNORE INTO reactions (content_id, visitor_hash, created_at) VALUES (?, ?, ?)').bind(contentId, hash, nowIso())
    : db.prepare('DELETE FROM reactions WHERE content_id = ? AND visitor_hash = ?').bind(contentId, hash);
  const results = await db.batch([
    change,
    db.prepare('UPDATE content_stats SET loves = (SELECT COUNT(*) FROM reactions WHERE content_id = ?1) WHERE content_id = ?1').bind(contentId),
    db.prepare('SELECT loves FROM content_stats WHERE content_id = ?').bind(contentId),
  ]);
  const loves = (results[2].results[0] as { loves: number } | undefined)?.loves ?? 0;
  return json({ loved: body.active, loves });
}

// GET /v1/comments?contentId=  -> approved comments only, threaded one level (replies under top-level comments)
async function getComments(req: Request, env: Env, url: URL): Promise<Response> {
  const contentId = requireContentId(url.searchParams.get('contentId'));
  if (!(await rateLimit(env, req, LIMITS.read))) throw new HttpError(429, 'rate_limited');
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.parent_id AS parentId, c.display_name AS name, c.body, c.is_author AS isAuthor, c.approved_at AS publishedAt
     FROM comments c JOIN content t ON t.id = c.content_id AND t.active = 1
     WHERE c.content_id = ?1 AND c.status = 'approved'
       AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM comments p WHERE p.id = c.parent_id AND p.status = 'approved'))
     ORDER BY c.created_at ASC LIMIT 500`,
  ).bind(contentId).all<{ id: string; parentId: string | null; name: string; body: string; isAuthor: number; publishedAt: string }>();
  const comments = results.map(r => ({ id: r.id, parentId: r.parentId, name: r.name, body: r.body, isAuthor: !!r.isAuthor, publishedAt: r.publishedAt }));
  return json({ contentId, count: comments.length, comments }, 200, { 'Cache-Control': 'public, max-age=15' });
}

// Names that could impersonate the site author or staff are reserved (checked after removing look-alike characters).
const CONFUSABLES: Record<string, string> = { 'а': 'a', 'е': 'e', 'о': 'o', 'с': 'c', 'р': 'p', 'х': 'x', 'ѕ': 's', 'і': 'i', 'ј': 'j', 'һ': 'h', 'ɑ': 'a', 'ⅿ': 'm', '0': 'o', '1': 'l', '3': 'e', '5': 's', '$': 's', '@': 'a' };
export function isReservedName(env: Env, name: string): boolean {
  const norm = (s: string) => [...s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')].map(ch => CONFUSABLES[ch] ?? ch).join('').replace(/[^a-z]/g, '');
  const n = norm(name);
  const author = norm(env.AUTHOR_NAME || '');
  const parts = (env.AUTHOR_NAME || '').split(/\s+/).map(norm).filter(p => p.length >= 4);
  if (author && n.includes(author)) return true;
  if (parts.some(p => n === p)) return true; // the author's first or last name on its own
  return /^(the)?(admin|administrator|moderator|mod|author|owner|siteowner|webmaster|staff|official|support)s?$/.test(n);
}

// POST /v1/comments  { contentId, parentId?, displayName, body, turnstileToken, submissionId, website? }
// Visitor comments are stored as 'pending' and the owner is emailed a link to the moderation queue.
async function postComment(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = await readJson(req);
  const contentId = requireContentId(body.contentId);
  if (!isUuid(body.submissionId)) throw new HttpError(400, 'invalid_submission_id');
  const submissionId = body.submissionId.toLowerCase();
  // Idempotency: a retried submission returns the original result without creating a second comment.
  const existing = await env.DB.prepare('SELECT id FROM comments WHERE idempotency_key = ?').bind(submissionId).first<{ id: string }>();
  if (existing) return json({ id: existing.id, status: 'pending' }, 202);

  const name = cleanText(body.displayName);
  const text = cleanText(body.body, { multiline: true });
  const errors: Record<string, string> = {};
  if (charLength(name) < NAME_MIN || charLength(name) > NAME_MAX) errors.displayName = `Enter a name between ${NAME_MIN} and ${NAME_MAX} characters.`;
  else if (isReservedName(env, name)) errors.displayName = 'This name is reserved. Please use a different name.';
  if (charLength(text) < BODY_MIN || charLength(text) > BODY_MAX) errors.body = `Enter a comment between ${BODY_MIN} and ${BODY_MAX} characters.`;
  if (Object.keys(errors).length) return json({ error: 'validation_failed', fields: errors }, 422);
  let parentId: string | null = null, parentName: string | null = null;
  if (body.parentId !== undefined && body.parentId !== null) {
    if (!isCommentId(body.parentId)) throw new HttpError(400, 'invalid_parent');
    parentId = body.parentId;
  }
  // Honeypot: a hidden field real visitors never fill in. Pretend success and store nothing.
  if (typeof body.website === 'string' && body.website.trim()) return json({ id: newCommentId(), status: 'pending' }, 202);
  if (isAutomated(req)) throw new HttpError(403, 'automated');
  if (!(await activeContent(env, contentId))) throw new HttpError(404, 'unknown_content');
  if (parentId) {
    const parent = await env.DB.prepare(`SELECT id, parent_id, display_name FROM comments WHERE id = ? AND content_id = ? AND status = 'approved'`)
      .bind(parentId, contentId).first<{ id: string; parent_id: string | null; display_name: string }>();
    if (!parent) throw new HttpError(400, 'invalid_parent', 'The comment you replied to is no longer available.');
    parentId = parent.parent_id ?? parent.id; // replies stay one level deep
    parentName = parent.display_name;
  }
  if (!(await rateLimit(env, req, LIMITS.comment)) || !(await rateLimit(env, req, LIMITS.commentDaily)))
    throw new HttpError(429, 'rate_limited', 'You have posted several comments recently. Please try again later.');
  await verifyTurnstile(env, req, body.turnstileToken, 'comment', submissionId);
  const id = newCommentId(), at = nowIso();
  const res = await env.DB.prepare(
    `INSERT OR IGNORE INTO comments (id, content_id, parent_id, display_name, body, status, is_author, idempotency_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`,
  ).bind(id, contentId, parentId, name, text, submissionId, at, at).run();
  if (!res.meta.changes) {
    const again = await env.DB.prepare('SELECT id FROM comments WHERE idempotency_key = ?').bind(submissionId).first<{ id: string }>();
    return json({ id: again?.id ?? id, status: 'pending' }, 202);
  }
  // Email the owner in the background: a failed or unconfigured notification never affects the submission.
  ctx.waitUntil((async () => {
    const content = await env.DB.prepare('SELECT title, path FROM content WHERE id = ?').bind(contentId).first<{ title: string; path: string }>().catch(() => null);
    await notifyNewComment(env, { id, contentId, title: content?.title ?? contentId, path: content?.path ?? '', parentId, parentName, name, body: text, at });
  })());
  return json({ id, status: 'pending' }, 202);
}

// POST /v1/comments/:id/report  { reason, browserId? }  — flags a published comment for review (does not hide it)
async function reportComment(req: Request, env: Env, commentId: string): Promise<Response> {
  const body = await readJson(req);
  const reason = REPORT_REASONS.includes(body.reason as never) ? (body.reason as string) : null;
  if (!reason) throw new HttpError(400, 'invalid_reason');
  if (isAutomated(req)) throw new HttpError(403, 'automated');
  if (!(await rateLimit(env, req, LIMITS.report))) throw new HttpError(429, 'rate_limited', 'Too many reports. Please try again later.');
  const comment = await env.DB.prepare(`SELECT id FROM comments WHERE id = ? AND status = 'approved'`).bind(commentId).first();
  if (!comment) throw new HttpError(404, 'not_found');
  const reporter = isUuid(body.browserId) ? await browserHash(env, 'report', body.browserId.toLowerCase()) : 'anon:' + crypto.randomUUID();
  const at = nowIso();
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO comment_reports (comment_id, reporter_hash, reason, created_at) VALUES (?, ?, ?, ?)').bind(commentId, reporter, reason, at),
    env.DB.prepare('UPDATE comments SET report_count = (SELECT COUNT(*) FROM comment_reports WHERE comment_id = ?1) WHERE id = ?1').bind(commentId),
  ]);
  return json({ reported: true }, 202);
}

// POST /v1/voila/feedback  { submissionId, rating, reason?, comment?, question, answer, intent?, page?, lang?, website? }
// One row per rated answer: the browser sends a random submissionId per answer, so changing the rating or adding a
// "not helpful" comment later updates the same row. No visitor identifier is stored.
export const FEEDBACK_REASONS = ['inaccurate', 'not_helpful', 'incomplete', 'off_topic', 'other'] as const;
export const FEEDBACK_LIMITS = { question: 800, answer: 4000, comment: 1000, intent: 40, path: 200 } as const;
const clip = (s: string, max: number) => ([...s].length > max ? [...s].slice(0, max - 1).join('') + '…' : s);

async function postFeedback(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  if (!isUuid(body.submissionId)) throw new HttpError(400, 'invalid_submission_id');
  const submissionId = body.submissionId.toLowerCase();
  const rating = body.rating === 'up' || body.rating === 'down' ? body.rating : null;
  if (!rating) throw new HttpError(400, 'invalid_rating');
  let reason: string | null = null;
  if (body.reason !== undefined && body.reason !== null && body.reason !== '') {
    if (!FEEDBACK_REASONS.includes(body.reason as never)) throw new HttpError(400, 'invalid_reason');
    reason = body.reason as string;
  }
  const comment = cleanText(body.comment, { multiline: true });
  if (charLength(comment) > FEEDBACK_LIMITS.comment) return json({ error: 'validation_failed', fields: { comment: `Keep the comment under ${FEEDBACK_LIMITS.comment} characters.` } }, 422);
  const question = clip(cleanText(body.question, { multiline: true }), FEEDBACK_LIMITS.question);
  const answer = clip(cleanText(body.answer, { multiline: true }), FEEDBACK_LIMITS.answer);
  if (!question || !answer) throw new HttpError(400, 'invalid_feedback', 'The question and answer are required.');
  const intent = /^[a-z][a-z0-9-]{0,39}$/.test(String(body.intent ?? '')) ? String(body.intent) : null;
  const pagePath = typeof body.page === 'string' && /^\/[A-Za-z0-9\-._~/%]*$/.test(body.page) && body.page.length <= FEEDBACK_LIMITS.path ? body.page : null;
  const lang = body.lang === 'ar' ? 'ar' : 'en';
  // Honeypot: a hidden field real visitors never fill in. Pretend success and store nothing.
  if (typeof body.website === 'string' && body.website.trim()) return json({ saved: true }, 202);
  if (isAutomated(req)) throw new HttpError(403, 'automated');
  if (!(await rateLimit(env, req, LIMITS.feedback)) || !(await rateLimit(env, req, LIMITS.feedbackDaily)))
    throw new HttpError(429, 'rate_limited', 'Too much feedback from this connection. Please try again later.');
  const at = nowIso();
  const id = 'f_' + newCommentId().slice(2);
  // A rating change keeps the reason/comment only for "not helpful"; switching to "helpful" clears them.
  await env.DB.prepare(
    `INSERT INTO voila_feedback (id, submission_id, rating, reason, comment, question, answer, intent, page_path, lang, status, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'new', ?11, ?11)
     ON CONFLICT(submission_id) DO UPDATE SET
       rating = excluded.rating,
       reason = CASE WHEN excluded.rating = 'down' THEN COALESCE(excluded.reason, voila_feedback.reason) ELSE NULL END,
       comment = CASE WHEN excluded.rating = 'down' THEN COALESCE(excluded.comment, voila_feedback.comment) ELSE NULL END,
       status = 'new', updated_at = excluded.updated_at`,
  ).bind(id, submissionId, rating, rating === 'down' ? reason : null, rating === 'down' && comment ? comment : null, question, answer, intent, pagePath, lang, at).run();
  return json({ saved: true }, 202);
}

export async function handlePublic(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const m = req.method;
  if (p === '/' && m === 'GET') return json({ service: 'essamshaaban-engagement', status: 'ok' });
  if (p === '/v1/stats' && m === 'GET') return getStats(req, env, ctx, url);
  if (p === '/v1/views' && m === 'POST') return postView(req, env);
  if (p === '/v1/reactions/state' && m === 'POST') return loveState(req, env);
  if (p === '/v1/reactions/love' && m === 'PUT') return putLove(req, env);
  if (p === '/v1/comments' && m === 'GET') return getComments(req, env, url);
  if (p === '/v1/comments' && m === 'POST') return postComment(req, env, ctx);
  const rep = p.match(/^\/v1\/comments\/([^/]+)\/report$/);
  if (rep && m === 'POST') {
    if (!isCommentId(rep[1])) throw new HttpError(404, 'not_found');
    return reportComment(req, env, rep[1]);
  }
  if (p === '/v1/voila/feedback' && m === 'POST') return postFeedback(req, env);
  if (p === '/v1/newsletter/subscribe' && m === 'POST') return (await import('./newsletter')).subscribe(req, env, ctx);
  if (p === '/v1/newsletter/confirm' && m === 'POST') return (await import('./newsletter')).confirm(req, env, ctx);
  if (p === '/v1/newsletter/unsubscribe' && m === 'POST') return (await import('./newsletter')).unsubscribe(req, env);
  const known = ['/v1/stats', '/v1/views', '/v1/reactions/state', '/v1/reactions/love', '/v1/comments', '/v1/voila/feedback', '/v1/newsletter/subscribe', '/v1/newsletter/confirm', '/v1/newsletter/unsubscribe'];
  if (known.includes(p) || rep) throw new HttpError(405, 'method_not_allowed');
  throw new HttpError(404, 'not_found');
}
