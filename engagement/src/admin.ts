// Administration API (admin host, under /api). Every request is authorized server-side (Access JWT + allowlist);
// every state-changing request also needs the CSRF token and the admin Origin. Reports never contain stored hashes:
// visitors appear as short pseudonymous labels (V-XXXXXXXX), and only when they allowed visitor statistics.
import { requireAdmin, requireCsrf, csrfToken, type Admin } from './access';
import { recomputeComments } from './public';
import { syncContent } from './sync';
import { newsletterEnabled } from './newsletter';
import { handleNewsletterAdmin } from './newsletter-admin';
import {
  type Env, HttpError, json, readJson, dateRange, nowIso, dayOf, isCommentId, isContentId, cleanText, charLength,
  newCommentId, visitorLabel, csv, csvResponse,
} from './util';

const STATUSES = ['pending', 'approved', 'rejected', 'spam', 'deleted'] as const;
const ACTIONS: Record<string, (typeof STATUSES)[number]> = { approve: 'approved', reject: 'rejected', spam: 'spam', delete: 'deleted', restore: 'pending' };
const KINDS = ['article', 'tool'];

const int = (v: string | null, def: number, min: number, max: number) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const likeEscape = (s: string) => '%' + s.replace(/[\\%_]/g, m => '\\' + m) + '%';

function audit(env: Env, admin: Admin, target: string, action: string, note?: string | null) {
  return env.DB.prepare('INSERT INTO audit_log (target, action, actor, note, at) VALUES (?, ?, ?, ?, ?)')
    .bind(target, action, admin.email, note ?? null, nowIso());
}

/** SQL expression for grouping a 'YYYY-MM-DD' column into day / week (Monday start) / month periods. */
function periodExpr(grain: string, col: string) {
  if (grain === 'week') return `date(${col}, '-6 days', 'weekday 1')`;
  if (grain === 'month') return `substr(${col}, 1, 7)`;
  return col;
}

// ---------- read endpoints ----------
async function overview(env: Env, url: URL) {
  const { from, to } = dateRange(url);
  const db = env.DB;
  const r = await db.batch([
    db.prepare('SELECT COALESCE(SUM(views), 0) AS n FROM daily_views WHERE day BETWEEN ? AND ?').bind(from, to),
    db.prepare('SELECT COUNT(DISTINCT visitor_hash) AS visitors, COUNT(visitor_hash) AS consentedViews FROM view_events WHERE day BETWEEN ? AND ? AND visitor_hash IS NOT NULL').bind(from, to),
    db.prepare('SELECT COUNT(*) AS n FROM visitors WHERE first_day BETWEEN ? AND ?').bind(from, to),
    db.prepare('SELECT COUNT(*) AS n FROM visitors WHERE first_day < ?1 AND last_day >= ?1 AND last_day <= ?2').bind(from, to),
    db.prepare('SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(loves), 0) AS loves, COALESCE(SUM(comments), 0) AS comments FROM content_stats'),
    db.prepare('SELECT COUNT(*) AS n FROM reactions WHERE substr(created_at, 1, 10) BETWEEN ? AND ?').bind(from, to),
    db.prepare(`SELECT status, COUNT(*) AS n FROM comments GROUP BY status`),
    db.prepare(`SELECT COUNT(*) AS n FROM comments WHERE status = 'approved' AND report_count > 0`),
    db.prepare(`SELECT COUNT(*) AS n FROM comments WHERE substr(created_at, 1, 10) BETWEEN ? AND ? AND is_author = 0`).bind(from, to),
    db.prepare('SELECT kind, COUNT(*) AS n FROM content WHERE active = 1 GROUP BY kind'),
    db.prepare(
      `SELECT c.id, c.kind, c.title, c.path, SUM(d.views) AS views FROM daily_views d JOIN content c ON c.id = d.content_id
       WHERE d.day BETWEEN ? AND ? GROUP BY c.id ORDER BY views DESC LIMIT 5`,
    ).bind(from, to),
    db.prepare('SELECT MIN(day) AS d FROM view_events'),
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(rating = 'up'), 0) AS up, COALESCE(SUM(rating = 'down'), 0) AS down,
         (SELECT COUNT(*) FROM voila_feedback WHERE rating = 'down' AND status = 'new') AS downNew
       FROM voila_feedback WHERE substr(created_at, 1, 10) BETWEEN ? AND ?`,
    ).bind(from, to),
  ]);
  const first = <T>(i: number) => r[i].results[0] as T;
  const uv = first<{ visitors: number; consentedViews: number }>(1);
  const statusCounts: Record<string, number> = Object.fromEntries(STATUSES.map(s => [s, 0]));
  for (const row of r[6].results as { status: string; n: number }[]) statusCounts[row.status] = row.n;
  const kinds: Record<string, number> = { article: 0, tool: 0 };
  for (const row of r[9].results as { kind: string; n: number }[]) kinds[row.kind] = row.n;
  return json({
    range: { from, to },
    views: first<{ n: number }>(0).n,
    uniqueVisitors: uv.visitors,
    consentedViews: uv.consentedViews,
    viewsPerVisitor: uv.visitors ? Math.round((uv.consentedViews / uv.visitors) * 100) / 100 : null,
    newVisitors: first<{ n: number }>(2).n,
    returningVisitors: first<{ n: number }>(3).n,
    lifetime: first<{ views: number; loves: number; comments: number }>(4),
    lovesInRange: first<{ n: number }>(5).n,
    comments: { ...statusCounts, reported: first<{ n: number }>(7).n, newInRange: first<{ n: number }>(8).n },
    content: kinds,
    top: r[10].results,
    eventsRetainedSince: first<{ d: string | null }>(11).d,
    feedback: first<{ total: number; up: number; down: number; downNew: number }>(12),
    retentionDays: Number(env.RETENTION_DAYS) || 395,
    newsletterEnabled: newsletterEnabled(env),
  });
}

async function trends(env: Env, url: URL) {
  const { from, to } = dateRange(url);
  const grain = ['day', 'week', 'month'].includes(url.searchParams.get('grain') ?? '') ? url.searchParams.get('grain')! : 'day';
  const contentId = url.searchParams.get('contentId');
  if (contentId && !isContentId(contentId)) throw new HttpError(400, 'invalid_content_id');
  const kind = KINDS.includes(url.searchParams.get('kind') ?? '') ? url.searchParams.get('kind') : null;
  const filter = `AND (?3 IS NULL OR x.content_id = ?3) AND (?4 IS NULL OR x.content_id LIKE ?4 || ':%')`;
  const db = env.DB;
  const [views, visitors] = await db.batch([
    db.prepare(`SELECT ${periodExpr(grain, 'x.day')} AS period, SUM(x.views) AS views FROM daily_views x WHERE x.day BETWEEN ?1 AND ?2 ${filter} GROUP BY period ORDER BY period`).bind(from, to, contentId, kind),
    db.prepare(`SELECT ${periodExpr(grain, 'x.day')} AS period, COUNT(DISTINCT x.visitor_hash) AS visitors FROM view_events x WHERE x.day BETWEEN ?1 AND ?2 AND x.visitor_hash IS NOT NULL ${filter} GROUP BY period ORDER BY period`).bind(from, to, contentId, kind),
  ]);
  const map = new Map<string, { period: string; views: number; visitors: number }>();
  // Fill every period in the range so charts show zero days.
  const d = new Date(from + 'T00:00:00Z'), end = new Date(to + 'T00:00:00Z');
  while (d <= end) {
    const day = dayOf(d);
    const key = grain === 'month' ? day.slice(0, 7) : grain === 'week' ? mondayOf(d) : day;
    if (!map.has(key)) map.set(key, { period: key, views: 0, visitors: 0 });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  for (const r of views.results as { period: string; views: number }[]) map.get(r.period) ? (map.get(r.period)!.views = r.views) : map.set(r.period, { period: r.period, views: r.views, visitors: 0 });
  for (const r of visitors.results as { period: string; visitors: number }[]) { const p = map.get(r.period); if (p) p.visitors = r.visitors; }
  return json({ range: { from, to }, grain, series: [...map.values()].sort((a, b) => a.period.localeCompare(b.period)) });
}
function mondayOf(d: Date) {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return dayOf(x);
}

const CONTENT_SORT: Record<string, string> = {
  rangeViews: 'rangeViews DESC', totalViews: 's.views DESC', loves: 's.loves DESC', comments: 's.comments DESC',
  visitors: 'visitors DESC', title: 'c.title COLLATE NOCASE ASC', updated: 'c.updated_at DESC',
};

function contentQuery(env: Env, url: URL, limit: number, offset: number) {
  const { from, to } = dateRange(url);
  const kind = KINDS.includes(url.searchParams.get('kind') ?? '') ? url.searchParams.get('kind') : null;
  const q = cleanText(url.searchParams.get('q') ?? '').slice(0, 100) || null;
  const status = url.searchParams.get('active');
  const active = status === '1' ? 1 : status === '0' ? 0 : null;
  const sort = CONTENT_SORT[url.searchParams.get('sort') ?? ''] ?? CONTENT_SORT.rangeViews;
  const where = `WHERE (?3 IS NULL OR c.kind = ?3) AND (?4 IS NULL OR c.title LIKE ?4 ESCAPE '\\' OR c.id LIKE ?4 ESCAPE '\\') AND (?5 IS NULL OR c.active = ?5)`;
  const args = [from, to, kind, q ? likeEscape(q) : null, active];
  const db = env.DB;
  return {
    range: { from, to },
    list: db.prepare(
      `SELECT c.id, c.kind, c.title, c.path, c.active, c.updated_at AS updatedAt, s.views AS totalViews, s.loves, s.comments,
         COALESCE(r.views, 0) AS rangeViews, COALESCE(v.visitors, 0) AS visitors,
         (SELECT COUNT(*) FROM comments p WHERE p.content_id = c.id AND p.status = 'pending') AS pending
       FROM content c JOIN content_stats s ON s.content_id = c.id
       LEFT JOIN (SELECT content_id, SUM(views) AS views FROM daily_views WHERE day BETWEEN ?1 AND ?2 GROUP BY content_id) r ON r.content_id = c.id
       LEFT JOIN (SELECT content_id, COUNT(DISTINCT visitor_hash) AS visitors FROM view_events WHERE day BETWEEN ?1 AND ?2 AND visitor_hash IS NOT NULL GROUP BY content_id) v ON v.content_id = c.id
       ${where} ORDER BY ${sort}, c.id LIMIT ${limit} OFFSET ${offset}`,
    ).bind(...args),
    count: db.prepare(`SELECT COUNT(*) AS n FROM content c ${where}`).bind(...args), // ?1/?2 unused here; numbered params allow that
  };
}

async function contentList(env: Env, url: URL) {
  const limit = int(url.searchParams.get('limit'), 50, 1, 200), offset = int(url.searchParams.get('offset'), 0, 0, 1e6);
  const q = contentQuery(env, url, limit, offset);
  const [list, count] = await env.DB.batch([q.list, q.count]);
  return json({ range: q.range, total: (count.results[0] as { n: number }).n, items: list.results });
}

async function events(env: Env, url: URL) {
  const { from, to } = dateRange(url);
  const contentId = url.searchParams.get('contentId');
  if (contentId && !isContentId(contentId)) throw new HttpError(400, 'invalid_content_id');
  const limit = int(url.searchParams.get('limit'), 100, 1, 200), offset = int(url.searchParams.get('offset'), 0, 0, 1e6);
  const db = env.DB;
  const where = `WHERE e.day BETWEEN ?1 AND ?2 AND (?3 IS NULL OR e.content_id = ?3)`;
  const [rows, count] = await db.batch([
    db.prepare(`SELECT e.occurred_at AS at, e.content_id AS contentId, c.title, e.visitor_hash AS vh FROM view_events e JOIN content c ON c.id = e.content_id ${where} ORDER BY e.occurred_at DESC LIMIT ${limit} OFFSET ${offset}`).bind(from, to, contentId),
    db.prepare(`SELECT COUNT(*) AS n FROM view_events e ${where}`).bind(from, to, contentId),
  ]);
  const labels = new Map<string, string>();
  const items = [];
  for (const r of rows.results as { at: string; contentId: string; title: string; vh: string | null }[]) {
    let visitor: string | null = null;
    if (r.vh) { visitor = labels.get(r.vh) ?? (await visitorLabel(env, r.vh)); labels.set(r.vh, visitor); }
    items.push({ at: r.at, contentId: r.contentId, title: r.title, visitor });
  }
  return json({ range: { from, to }, total: (count.results[0] as { n: number }).n, items });
}

function commentFilter(url: URL) {
  const status = url.searchParams.get('status') ?? 'pending';
  const contentId = url.searchParams.get('contentId');
  if (contentId && !isContentId(contentId)) throw new HttpError(400, 'invalid_content_id');
  const q = cleanText(url.searchParams.get('q') ?? '').slice(0, 100) || null;
  let statusSql = '1 = 1';
  if (status === 'reported') statusSql = `c.report_count > 0 AND c.status = 'approved'`;
  else if (STATUSES.includes(status as never)) statusSql = `c.status = '${status}'`; // value from a fixed list
  else if (status !== 'all') throw new HttpError(400, 'invalid_status');
  return {
    sql: `WHERE ${statusSql} AND (?1 IS NULL OR c.content_id = ?1) AND (?2 IS NULL OR c.body LIKE ?2 ESCAPE '\\' OR c.display_name LIKE ?2 ESCAPE '\\')`,
    args: [contentId, q ? likeEscape(q) : null],
  };
}

async function commentList(env: Env, url: URL) {
  const f = commentFilter(url);
  const limit = int(url.searchParams.get('limit'), 50, 1, 100), offset = int(url.searchParams.get('offset'), 0, 0, 1e6);
  const db = env.DB;
  const [rows, count] = await db.batch([
    db.prepare(
      `SELECT c.id, c.content_id AS contentId, t.title AS contentTitle, t.path AS contentPath, c.parent_id AS parentId,
         p.display_name AS parentName, substr(p.body, 1, 160) AS parentExcerpt, c.display_name AS name, c.body, c.status,
         c.is_author AS isAuthor, c.report_count AS reports,
         (SELECT group_concat(reason, ', ') FROM comment_reports r WHERE r.comment_id = c.id) AS reportReasons,
         c.created_at AS createdAt, c.updated_at AS updatedAt, c.approved_at AS approvedAt
       FROM comments c JOIN content t ON t.id = c.content_id LEFT JOIN comments p ON p.id = c.parent_id
       ${f.sql} ORDER BY c.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
    ).bind(...f.args),
    db.prepare(`SELECT COUNT(*) AS n FROM comments c ${f.sql}`).bind(...f.args),
  ]);
  return json({ total: (count.results[0] as { n: number }).n, items: (rows.results as Record<string, unknown>[]).map(r => ({ ...r, isAuthor: !!r.isAuthor })) });
}

async function auditList(env: Env, url: URL) {
  const limit = int(url.searchParams.get('limit'), 50, 1, 200), offset = int(url.searchParams.get('offset'), 0, 0, 1e6);
  const target = url.searchParams.get('target');
  const db = env.DB;
  const [rows, count] = await db.batch([
    db.prepare(
      `SELECT a.id, a.target, a.action, a.from_status AS fromStatus, a.to_status AS toStatus, a.actor, a.note, a.at,
         c.display_name AS commentName, substr(c.body, 1, 120) AS commentExcerpt
       FROM audit_log a LEFT JOIN comments c ON c.id = a.target WHERE (?1 IS NULL OR a.target = ?1) ORDER BY a.id DESC LIMIT ${limit} OFFSET ${offset}`,
    ).bind(target),
    db.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE (?1 IS NULL OR target = ?1)').bind(target),
  ]);
  return json({ total: (count.results[0] as { n: number }).n, items: rows.results });
}

// ---------- Voilà answer feedback ----------
const FEEDBACK_ID_RE = /^f_[0-9a-f]{24}$/;
function feedbackFilter(url: URL) {
  const { from, to } = dateRange(url);
  const rating = ['up', 'down'].includes(url.searchParams.get('rating') ?? '') ? url.searchParams.get('rating') : null;
  const status = ['new', 'reviewed'].includes(url.searchParams.get('status') ?? '') ? url.searchParams.get('status') : null;
  const q = cleanText(url.searchParams.get('q') ?? '').slice(0, 100) || null;
  return {
    range: { from, to },
    sql: `WHERE substr(f.created_at, 1, 10) BETWEEN ?1 AND ?2 AND (?3 IS NULL OR f.rating = ?3) AND (?4 IS NULL OR f.status = ?4)
          AND (?5 IS NULL OR f.question LIKE ?5 ESCAPE '\\' OR f.answer LIKE ?5 ESCAPE '\\' OR f.comment LIKE ?5 ESCAPE '\\')`,
    args: [from, to, rating, status, q ? likeEscape(q) : null],
  };
}

async function feedbackList(env: Env, url: URL) {
  const f = feedbackFilter(url);
  const limit = int(url.searchParams.get('limit'), 25, 1, 100), offset = int(url.searchParams.get('offset'), 0, 0, 1e6);
  const db = env.DB;
  const [rows, count, summary] = await db.batch([
    db.prepare(
      `SELECT f.id, f.rating, f.reason, f.comment, f.question, f.answer, f.intent, f.page_path AS pagePath, f.lang, f.status,
         f.created_at AS createdAt, f.updated_at AS updatedAt
       FROM voila_feedback f ${f.sql} ORDER BY f.updated_at DESC LIMIT ${limit} OFFSET ${offset}`,
    ).bind(...f.args),
    db.prepare(`SELECT COUNT(*) AS n FROM voila_feedback f ${f.sql}`).bind(...f.args),
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(rating = 'up'), 0) AS up, COALESCE(SUM(rating = 'down'), 0) AS down,
         COALESCE(SUM(rating = 'down' AND status = 'new'), 0) AS downNew, COALESCE(SUM(comment IS NOT NULL), 0) AS withComment
       FROM voila_feedback WHERE substr(created_at, 1, 10) BETWEEN ?1 AND ?2`,
    ).bind(f.range.from, f.range.to),
  ]);
  return json({ range: f.range, total: (count.results[0] as { n: number }).n, summary: summary.results[0], items: rows.results });
}

async function feedbackAction(req: Request, env: Env, admin: Admin) {
  const body = await readJson(req);
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids)] : [];
  if (!ids.length || ids.length > 100 || !ids.every(i => typeof i === 'string' && FEEDBACK_ID_RE.test(i))) throw new HttpError(400, 'invalid_ids', 'Select 1–100 feedback items.');
  const action = String(body.action);
  if (!['reviewed', 'new', 'delete'].includes(action)) throw new HttpError(400, 'invalid_action');
  const list = JSON.stringify(ids), at = nowIso(), db = env.DB;
  const inList = `id IN (SELECT value FROM json_each(?1))`;
  const log = db.prepare(`INSERT INTO audit_log (target, action, from_status, to_status, actor, at) SELECT id, ?2, status, ?3, ?4, ?5 FROM voila_feedback WHERE ${inList}`)
    .bind(list, action === 'delete' ? 'feedback_delete' : 'feedback_status', action === 'delete' ? 'deleted' : action, admin.email, at);
  const change = action === 'delete'
    ? db.prepare(`DELETE FROM voila_feedback WHERE ${inList}`).bind(list)
    : db.prepare(`UPDATE voila_feedback SET status = ?2 WHERE ${inList} AND status <> ?2`).bind(list, action);
  const res = await db.batch([log, change]);
  return json({ updated: res[1].meta.changes ?? 0, action });
}

// ---------- write endpoints ----------
async function moderate(req: Request, env: Env, admin: Admin) {
  const body = await readJson(req);
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids)] : [];
  if (!ids.length || ids.length > 100 || !ids.every(isCommentId)) throw new HttpError(400, 'invalid_ids', 'Select 1–100 comments.');
  const to = ACTIONS[String(body.action)];
  if (!to) throw new HttpError(400, 'invalid_action');
  const note = cleanText(body.note).slice(0, 500) || null;
  const at = nowIso(), list = JSON.stringify(ids), db = env.DB;
  const inList = `id IN (SELECT value FROM json_each(?1))`;
  const res = await db.batch([
    db.prepare(`INSERT INTO audit_log (target, action, from_status, to_status, actor, note, at) SELECT id, ?2, status, ?3, ?4, ?5, ?6 FROM comments WHERE ${inList} AND status <> ?3`)
      .bind(list, String(body.action), to, admin.email, note, at),
    db.prepare(`UPDATE comments SET status = ?2, updated_at = ?3, approved_at = CASE WHEN ?2 = 'approved' THEN COALESCE(approved_at, ?3) ELSE approved_at END WHERE ${inList} AND status <> ?2`)
      .bind(list, to, at),
    db.prepare(
      `UPDATE content_stats SET comments = (
         SELECT COUNT(*) FROM comments c WHERE c.content_id = content_stats.content_id AND c.status = 'approved'
           AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM comments p WHERE p.id = c.parent_id AND p.status = 'approved')))
       WHERE content_id IN (SELECT DISTINCT content_id FROM comments WHERE ${inList})`,
    ).bind(list),
  ]);
  return json({ updated: res[1].meta.changes ?? 0, status: to });
}

async function authorReply(req: Request, env: Env, admin: Admin, parentId: string) {
  const body = await readJson(req);
  const text = cleanText(body.body, { multiline: true });
  if (charLength(text) < 2 || charLength(text) > 4000) throw new HttpError(422, 'validation_failed', 'Enter a reply between 2 and 4000 characters.');
  const parent = await env.DB.prepare(`SELECT id, parent_id, content_id, status FROM comments WHERE id = ?`).bind(parentId)
    .first<{ id: string; parent_id: string | null; content_id: string; status: string }>();
  if (!parent) throw new HttpError(404, 'not_found');
  if (parent.status !== 'approved') throw new HttpError(409, 'parent_not_approved', 'Approve the comment before replying.');
  const id = newCommentId(), at = nowIso(), db = env.DB;
  await db.batch([
    db.prepare(
      `INSERT INTO comments (id, content_id, parent_id, display_name, body, status, is_author, created_at, updated_at, approved_at)
       VALUES (?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?)`,
    ).bind(id, parent.content_id, parent.parent_id ?? parent.id, env.AUTHOR_NAME, text, at, at, at),
    db.prepare(`INSERT INTO audit_log (target, action, to_status, actor, note, at) VALUES (?, 'author_reply', 'approved', ?, ?, ?)`).bind(id, admin.email, `Reply to ${parent.id}`, at),
    recomputeComments(db, parent.content_id),
  ]);
  return json({ id, status: 'approved' }, 201);
}

async function dismissReports(env: Env, admin: Admin, id: string) {
  const db = env.DB;
  const res = await db.batch([
    db.prepare('DELETE FROM comment_reports WHERE comment_id = ?').bind(id),
    db.prepare('UPDATE comments SET report_count = 0, updated_at = ? WHERE id = ?').bind(nowIso(), id),
    audit(env, admin, id, 'dismiss_reports'),
  ]);
  return json({ dismissed: res[0].meta.changes ?? 0 });
}

async function runSync(req: Request, env: Env, admin: Admin) {
  const body = await readJson(req);
  const result = await syncContent(env, { dryRun: body.dryRun === true, force: body.force === true });
  if (!result.dryRun) await audit(env, admin, 'content', 'content_sync', `+${result.added} ~${result.updated} -${result.deactivated}${body.force === true ? ' (forced)' : ''}`).run();
  return json(result);
}

// ---------- CSV exports (all cells quoted; formula-like cells neutralized; no stored hashes) ----------
async function exportCsv(env: Env, admin: Admin, url: URL, kind: string) {
  const stamp = dayOf();
  if (kind === 'content') {
    const q = contentQuery(env, url, 1000, 0);
    const rows = (await q.list.all<Record<string, unknown>>()).results;
    await audit(env, admin, 'export', 'export_content', `${q.range.from}..${q.range.to}`).run();
    return csvResponse(`content-${q.range.from}-to-${q.range.to}.csv`, csv(
      ['Content ID', 'Type', 'Title', 'Path', 'Active', `Views ${q.range.from} to ${q.range.to}`, 'Unique visitors (consented)', 'Lifetime views', 'Loves', 'Approved comments', 'Pending comments'],
      rows.map(r => [r.id, r.kind, r.title, r.path, r.active ? 'yes' : 'no', r.rangeViews, r.visitors, r.totalViews, r.loves, r.comments, r.pending]),
    ));
  }
  if (kind === 'daily') {
    const { from, to } = dateRange(url);
    const { results } = await env.DB.prepare(`SELECT d.day, d.content_id, c.title, d.views FROM daily_views d JOIN content c ON c.id = d.content_id WHERE d.day BETWEEN ? AND ? ORDER BY d.day, d.content_id LIMIT 50000`).bind(from, to).all<Record<string, unknown>>();
    await audit(env, admin, 'export', 'export_daily', `${from}..${to}`).run();
    return csvResponse(`daily-views-${from}-to-${to}.csv`, csv(['Day (UTC)', 'Content ID', 'Title', 'Views'], results.map(r => [r.day, r.content_id, r.title, r.views])));
  }
  if (kind === 'comments') {
    const f = commentFilter(url);
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.content_id, t.title, c.parent_id, c.display_name, c.body, c.status, c.is_author, c.report_count, c.created_at, c.approved_at
       FROM comments c JOIN content t ON t.id = c.content_id ${f.sql} ORDER BY c.created_at DESC LIMIT 5000`,
    ).bind(...f.args).all<Record<string, unknown>>();
    await audit(env, admin, 'export', 'export_comments', url.searchParams.get('status') ?? 'pending').run();
    return csvResponse(`comments-${stamp}.csv`, csv(
      ['Comment ID', 'Content ID', 'Content title', 'Reply to', 'Display name (self-reported)', 'Comment', 'Status', 'Author reply', 'Reports', 'Submitted (UTC)', 'Approved (UTC)'],
      results.map(r => [r.id, r.content_id, r.title, r.parent_id, r.display_name, r.body, r.status, r.is_author ? 'yes' : 'no', r.report_count, r.created_at, r.approved_at]),
    ));
  }
  if (kind === 'feedback') {
    const f = feedbackFilter(url);
    const { results } = await env.DB.prepare(
      `SELECT f.id, f.rating, f.reason, f.comment, f.question, f.answer, f.intent, f.page_path, f.lang, f.status, f.created_at, f.updated_at
       FROM voila_feedback f ${f.sql} ORDER BY f.updated_at DESC LIMIT 5000`,
    ).bind(...f.args).all<Record<string, unknown>>();
    await audit(env, admin, 'export', 'export_feedback', `${f.range.from}..${f.range.to} (${results.length} rows)`).run();
    return csvResponse(`voila-feedback-${f.range.from}-to-${f.range.to}.csv`, csv(
      ['Feedback ID', 'Rating', 'Reason', 'Comment', 'Question', 'Answer', 'Answer type', 'Page', 'Language', 'Status', 'Submitted (UTC)', 'Updated (UTC)'],
      results.map(r => [r.id, r.rating === 'up' ? 'helpful' : 'not helpful', r.reason, r.comment, r.question, r.answer, r.intent, r.page_path, r.lang, r.status, r.created_at, r.updated_at]),
    ));
  }
  if (kind === 'events') {
    const { from, to } = dateRange(url);
    const { results } = await env.DB.prepare(`SELECT e.occurred_at, e.content_id, c.title, e.visitor_hash FROM view_events e JOIN content c ON c.id = e.content_id WHERE e.day BETWEEN ? AND ? ORDER BY e.occurred_at LIMIT 20000`)
      .bind(from, to).all<{ occurred_at: string; content_id: string; title: string; visitor_hash: string | null }>();
    const labels = new Map<string, string>();
    const rows: unknown[][] = [];
    for (const r of results) {
      let label = '';
      if (r.visitor_hash) { label = labels.get(r.visitor_hash) ?? (await visitorLabel(env, r.visitor_hash)); labels.set(r.visitor_hash, label); }
      rows.push([r.occurred_at, r.content_id, r.title, label]);
    }
    await audit(env, admin, 'export', 'export_events', `${from}..${to} (${rows.length} rows)`).run();
    return csvResponse(`view-events-${from}-to-${to}.csv`, csv(['Time (UTC)', 'Content ID', 'Title', 'Visitor (pseudonymous label; blank = not consented)'], rows));
  }
  throw new HttpError(404, 'not_found');
}

export async function handleAdminApi(req: Request, env: Env, path: string, url: URL, adminOrigin: string): Promise<Response> {
  const admin = await requireAdmin(req, env);
  const m = req.method;
  if (m !== 'GET') await requireCsrf(req, env, admin, adminOrigin);
  if (path === '/api/session' && m === 'GET')
    return json({ email: admin.email, csrf: await csrfToken(env, admin), environment: env.ENVIRONMENT, author: env.AUTHOR_NAME, newsletterEnabled: newsletterEnabled(env), retentionDays: Number(env.RETENTION_DAYS) || 395 });
  if (m === 'GET') {
    if (path === '/api/overview') return overview(env, url);
    if (path === '/api/trends') return trends(env, url);
    if (path === '/api/content') return contentList(env, url);
    if (path === '/api/events') return events(env, url);
    if (path === '/api/comments') return commentList(env, url);
    if (path === '/api/audit') return auditList(env, url);
    if (path === '/api/feedback') return feedbackList(env, url);
    const ex = path.match(/^\/api\/export\/(content|daily|comments|events|feedback)\.csv$/);
    if (ex) return exportCsv(env, admin, url, ex[1]);
  }
  if (m === 'POST') {
    if (path === '/api/comments/moderate') return moderate(req, env, admin);
    if (path === '/api/content/sync') return runSync(req, env, admin);
    if (path === '/api/feedback/action') return feedbackAction(req, env, admin);
    const reply = path.match(/^\/api\/comments\/([^/]+)\/reply$/);
    if (reply && isCommentId(reply[1])) return authorReply(req, env, admin, reply[1]);
    const dismiss = path.match(/^\/api\/comments\/([^/]+)\/dismiss-reports$/);
    if (dismiss && isCommentId(dismiss[1])) return dismissReports(env, admin, dismiss[1]);
  }
  const nl = await handleNewsletterAdmin(req, env, admin, path, url);
  if (nl) return nl;
  throw new HttpError(404, 'not_found');
}
