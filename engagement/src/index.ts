// Entry point: routes by host name.
//   API_HOST   (api.essamshaaban.com)   -> public REST API with strict CORS
//   ADMIN_HOST (admin.essamshaaban.com) -> admin portal (static UI + /api/*), Access-protected
// In local development (ENVIRONMENT = "development", localhost) the admin portal is served under /admin/.
import { handlePublic } from './public';
import { handleAdminApi } from './admin';
import { requireAdmin } from './access';
import { syncContent } from './sync';
import { publishHook, processPublish, newsletterCleanup } from './newsletter-publish';
import { newsletterEnabled } from './newsletter';
import { type Env, HttpError, errorResponse, isDev, splitList, dayOf } from './util';
import adminHtml from './admin-ui/index.html';
import adminCss from './admin-ui/admin.css';
import adminJs from './admin-ui/admin.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function allowedOrigin(env: Env, origin: string | null): string | null {
  if (!origin) return null;
  if (splitList(env.SITE_ORIGINS).includes(origin)) return origin;
  if (isDev(env) && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(origin)) return origin;
  return null;
}

function withCors(res: Response, origin: string | null): Response {
  const out = new Response(res.body, res);
  out.headers.append('Vary', 'Origin');
  if (origin) {
    out.headers.set('Access-Control-Allow-Origin', origin);
    out.headers.set('Access-Control-Max-Age', '86400');
  }
  return out;
}

async function publicApi(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  // Server-to-server webhook from GitHub Actions (no browser, no CORS): authenticated by its own HMAC signature.
  if (url.pathname === '/v1/newsletter/publish') {
    try { return await publishHook(req, env); } catch (e) { return toErrorResponse(e); }
  }
  const origin = allowedOrigin(env, req.headers.get('Origin'));
  if (req.method === 'OPTIONS') {
    if (!origin) return errorResponse(403, 'origin_not_allowed');
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }
  // State-changing requests must come from the website (browsers always send Origin on these).
  if (req.method !== 'GET' && req.method !== 'HEAD' && !origin) return withCors(errorResponse(403, 'origin_not_allowed'), null);
  try {
    return withCors(await handlePublic(req, env, ctx, url), origin);
  } catch (e) {
    return withCors(toErrorResponse(e), origin);
  }
}

const ADMIN_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const ADMIN_HEADERS = {
  'Content-Security-Policy': ADMIN_CSP,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// The newsletter email preview (an admin-only document of email HTML) needs inline styles; it gets its own policy that
// is otherwise stricter than the portal's: sandboxed, no scripts, no connections, images only as embedded data.
const PREVIEW_PATH = '/api/newsletter/preview.html';
const PREVIEW_HEADERS = { ...ADMIN_HEADERS, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox" };

async function adminPortal(req: Request, env: Env, url: URL, path: string): Promise<Response> {
  const adminOrigin = url.origin;
  try {
    if (path.startsWith('/api/')) {
      const res = await handleAdminApi(req, env, path, url, adminOrigin);
      const out = new Response(res.body, res);
      const headers = path === PREVIEW_PATH && res.ok ? PREVIEW_HEADERS : ADMIN_HEADERS;
      for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
      return out;
    }
    // Only the three portal files exist on the admin host (plus /api/*); every other path is 404 for any method,
    // so nothing from the public API is reachable here.
    const asset = path === '/' ? ['text/html; charset=utf-8', adminHtml] : path === '/admin.css' ? ['text/css; charset=utf-8', adminCss] : path === '/admin.js' ? ['text/javascript; charset=utf-8', adminJs] : null;
    if (!asset) throw new HttpError(404, 'not_found');
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed');
    // Defense in depth: the portal files contain no data, but they are only served to a verified administrator
    // too, so the portal stays closed even if the Access application were ever misconfigured.
    await requireAdmin(req, env);
    return new Response(asset[1], { headers: { 'Content-Type': asset[0], ...ADMIN_HEADERS } });
  } catch (e) {
    const res = toErrorResponse(e);
    for (const [k, v] of Object.entries(ADMIN_HEADERS)) res.headers.set(k, v);
    return res;
  }
}

function toErrorResponse(e: unknown): Response {
  if (e instanceof HttpError) return errorResponse(e.status, e.code, e.message !== e.code ? e.message : undefined);
  // Never leak internals; log without request data.
  console.error('engagement: unhandled error', e instanceof Error ? e.message : String(e));
  return errorResponse(503, 'unavailable', 'The service is temporarily unavailable.');
}

export async function cleanup(env: Env): Promise<Record<string, number>> {
  const retention = Math.max(30, Number(env.RETENTION_DAYS) || 395);
  const cutoffDay = dayOf(new Date(Date.now() - retention * 864e5));
  const purgeBefore = new Date(Date.now() - 90 * 864e5).toISOString();
  const rateBefore = Date.now() - 2 * 864e5;
  const db = env.DB;
  const res = await db.batch([
    db.prepare('DELETE FROM view_events WHERE day < ?').bind(cutoffDay),
    db.prepare('DELETE FROM visitors WHERE last_day < ?').bind(cutoffDay),
    db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(rateBefore),
    // Rejected, spam and deleted comments are purged after 90 days (replies first, then their reports).
    db.prepare(`DELETE FROM comment_reports WHERE comment_id IN (SELECT id FROM comments WHERE status IN ('rejected','spam','deleted') AND updated_at < ?)`).bind(purgeBefore),
    db.prepare(`UPDATE comments SET parent_id = NULL WHERE parent_id IN (SELECT id FROM comments WHERE status IN ('rejected','spam','deleted') AND updated_at < ?) AND status IN ('rejected','spam','deleted')`).bind(purgeBefore),
    db.prepare(`DELETE FROM comments WHERE status IN ('rejected','spam','deleted') AND updated_at < ? AND id NOT IN (SELECT parent_id FROM comments WHERE parent_id IS NOT NULL)`).bind(purgeBefore),
    // Voilà answer feedback follows the same retention as individual view events.
    db.prepare('DELETE FROM voila_feedback WHERE substr(updated_at, 1, 10) < ?').bind(cutoffDay),
  ]);
  return { viewEvents: res[0].meta.changes ?? 0, visitors: res[1].meta.changes ?? 0, rateLimits: res[2].meta.changes ?? 0, comments: res[5].meta.changes ?? 0, feedback: res[6].meta.changes ?? 0 };
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const host = url.hostname;
    if (host === env.ADMIN_HOST) return adminPortal(req, env, url, url.pathname);
    if (host === env.API_HOST) return publicApi(req, env, ctx, url);
    if (isDev(env) && LOCAL_HOSTS.has(host)) {
      if (url.pathname === '/admin') return Response.redirect(url.origin + '/admin/', 302);
      if (url.pathname.startsWith('/admin/')) return adminPortal(req, env, url, url.pathname.slice('/admin'.length));
      return publicApi(req, env, ctx, url);
    }
    return errorResponse(404, 'not_found');
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      try {
        const removed = await cleanup(env);
        console.log('engagement: retention cleanup', JSON.stringify(removed));
      } catch (e) { console.error('engagement: cleanup failed', e instanceof Error ? e.message : String(e)); }
      try {
        const sync = await syncContent(env);
        console.log('engagement: content sync', JSON.stringify(sync));
      } catch (e) { console.error('engagement: content sync skipped', e instanceof Error ? e.message : String(e)); }
      // Newsletter: purge expired throttles/nonces; announce articles a deployment webhook missed; retry failures.
      try { await newsletterCleanup(env); } catch (e) { console.error('newsletter: cleanup failed', e instanceof Error ? e.message : String(e)); }
      if (newsletterEnabled(env)) {
        try { console.log('newsletter: daily check', JSON.stringify(await processPublish(env, 'cron'))); }
        catch (e) { console.error('newsletter: daily check failed', e instanceof Error ? e.message : String(e)); }
      }
    })());
  },
} satisfies ExportedHandler<Env>;
