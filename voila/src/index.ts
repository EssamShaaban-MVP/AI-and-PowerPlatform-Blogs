// Voilà AI Worker — a dedicated, isolated backend for the website assistant (separate from the engagement Worker).
//
//   POST /v1/chat    one visitor message → NDJSON event stream (see types.ts ChatEvent)
//   GET  /v1/health  feature flags and aggregate budget usage (no visitor data, no configuration secrets)
//
// Bindings: Workers AI, two rate limiters and one Durable Object (daily budget). No D1, KV, secrets, engagement
// database, Access configuration or admin API. A failure here cannot affect views, Love reactions, comments or the
// admin portal, which run in a different Worker.
import { getIndex, knowledgeVersion } from './knowledge.ts';
import { LearnMcp, type DocResult, type ToolName } from './mcp.ts';
import { runChat, type Deps } from './pipeline.ts';
import { BadRequest, readChatRequest } from './validate.ts';
import { generate, mockGenerate } from './model.ts';
import { flag, isDev, mockAi, num, type Env } from './env.ts';
import type { ChatEvent } from './types.ts';
export { BudgetGuard } from './budget.ts';

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/;
const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" };

function allowedOrigin(env: Env, origin: string | null): string | null {
  if (!origin) return null;
  if (env.SITE_ORIGINS.split(',').map(s => s.trim()).includes(origin)) return origin;
  if (isDev(env) && LOCAL_ORIGIN.test(origin)) return origin;
  return null;
}

function json(status: number, body: unknown, origin: string | null, extra: Record<string, string> = {}): Response {
  const h: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, Vary: 'Origin', ...extra };
  if (origin) h['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers: h });
}

/**
 * Visitor key for rate limits and the per-visitor daily cap: HMAC-SHA-256(secret, IP + UTC day), truncated. The IP is
 * never stored or logged, and without the secret (VISITOR_KEY, a Worker secret) the key cannot be reversed by trying
 * every IPv4 address. It changes every day, so visitors cannot be followed across days.
 */
async function visitorKey(req: Request, secret: string): Promise<string> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${ip}|${new Date().toISOString().slice(0, 10)}`));
  return [...new Uint8Array(sig).slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const mcp = new LearnMcp();
const cache = (): Cache | null => (typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null);

/** Microsoft Learn results are cached for 6 hours per (tool, arguments): fewer calls, same public content. */
async function learnCached(tool: ToolName, args: Record<string, string>, ctx: ExecutionContext): Promise<DocResult[]> {
  const c = cache();
  const key = new Request(`https://voila-cache.invalid/learn/${tool}/${encodeURIComponent(JSON.stringify(args))}`);
  const hit = c ? await c.match(key).catch(() => undefined) : undefined;
  if (hit) return (await hit.json()) as DocResult[];
  const res = await mcp.call(tool, args).catch(e => { console.error('voila: learn call failed', tool, e?.code ?? 'error'); throw e; });
  if (c && res.length) ctx.waitUntil(c.put(key, new Response(JSON.stringify(res), { headers: { 'Cache-Control': 'max-age=21600' } })).catch(() => undefined));
  return res;
}

async function chat(req: Request, env: Env, ctx: ExecutionContext, origin: string): Promise<Response> {
  let body;
  try { body = await readChatRequest(req); }
  catch (e) { return json(e instanceof BadRequest && e.code === 'upgrade_required' ? 426 : 400, { error: e instanceof BadRequest ? e.code : 'bad_request' }, origin); }

  // Production must have its own secret; local development uses a fixed development key.
  const secret = env.VISITOR_KEY || (isDev(env) ? 'development-only-key' : '');
  if (!secret) { console.error('voila: VISITOR_KEY secret is not configured'); return json(503, { error: 'unavailable' }, origin); }
  const key = await visitorKey(req, secret);
  // 1) Approximate, per-location limiter (cheap first filter). 2) Strict per-visitor limit in the Durable Object.
  const [burst, minute] = await Promise.all([env.RL_BURST.limit({ key }), env.RL_MINUTE.limit({ key })]);
  if (!burst.success || !minute.success) return json(429, { error: 'rate_limited' }, origin, { 'Retry-After': '30' });
  const budget = env.BUDGET.get(env.BUDGET.idFromName('global'));
  if (!(await budget.admit(key, num(env.VISITOR_PER_MINUTE, 6)))) return json(429, { error: 'rate_limited' }, origin, { 'Retry-After': '60' });

  const limits = { neurons: num(env.DAILY_NEURON_BUDGET, 8000), answers: num(env.DAILY_AI_ANSWERS, 250), concurrent: num(env.MAX_CONCURRENT, 4), perVisitor: num(env.VISITOR_DAILY_ANSWERS, 20) };
  const useMock = mockAi(env) || (!env.AI && isDev(env));
  const deps: Deps = {
    flags: { ai: flag(env.AI_ENABLED) && (!!env.AI || useMock), mcp: flag(env.MCP_ENABLED), advisor: flag(env.ADVISOR_ENABLED) },
    siteOrigin: env.SITE_URL,
    model: env.MODEL,
    maxOutputTokens: num(env.MAX_OUTPUT_TOKENS, 700),
    index: () => getIndex(env.KNOWLEDGE_URL),
    learn: (tool, args) => learnCached(tool, args, ctx),
    reserve: estimate => budget.reserve(estimate, limits, key),
    settle: async (r, estimate, actual) => { if (r.id && r.day) await budget.commit(r.id, r.day, estimate, actual ?? estimate); },
    generate: (messages, evidence, lang, maxTokens) => useMock ? mockGenerate(body.message, evidence, lang) : generate(env.AI!, env.MODEL, messages, maxTokens, env.STREAM_MODEL !== 'false'),
  };

  // Identical first questions (no conversation history, no page-specific context) are answered from cache for 12 h.
  const cacheable = !body.history.length && !['article', 'pattern', 'tool'].includes(body.page.type);
  const cacheKey = cacheable ? new Request(`https://voila-cache.invalid/answer/v2/${await sha(`${env.MODEL}|${knowledgeVersion()}|${body.lang}|${body.message.toLowerCase().replace(/\s+/g, ' ')}`)}`) : null;
  const c = cache();
  if (cacheKey && c) {
    const hit = await c.match(cacheKey).catch(() => undefined);
    if (hit) return ndjson(hit.body!, origin, { 'X-Voila-Cache': 'hit' });
  }

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const events: ChatEvent[] = [];
  let failed = false;
  // Degraded answers (fallbacks, errors, Microsoft Learn outage notices) are never cached.
  const emit = (e: ChatEvent) => { events.push(e); if (e.t === 'error' || e.t === 'fallback' || e.t === 'notice') failed = true; writer.write(enc.encode(JSON.stringify(e) + '\n')).catch(() => undefined); };
  ctx.waitUntil((async () => {
    try {
      const { plan } = await runChat(body, deps, emit);
      console.log('voila: answered', JSON.stringify({ route: plan.route, mode: plan.mode, failed })); // labels only, never text
      // Cache only complete, sourced answers produced with the website knowledge available.
      const sourced = events.some(e => e.t === 'sources' && e.items.length > 0);
      if (cacheKey && c && !failed && sourced && knowledgeVersion() && plan.route !== 'blocked') {
        const replay = events.map(e => (e.t === 'done' ? { ...e, cached: true } : e)).map(e => JSON.stringify(e)).join('\n') + '\n';
        await c.put(cacheKey, new Response(replay, { headers: { 'Cache-Control': 'max-age=43200' } })).catch(() => undefined);
      }
    } catch (e) {
      console.error('voila: pipeline error', e instanceof Error ? e.message : String(e));
      emit({ t: 'error', code: 'unavailable', text: 'Voilà is temporarily unavailable.' });
    } finally { await writer.close().catch(() => undefined); }
  })());
  return ndjson(readable, origin);
}

function ndjson(body: ReadableStream, origin: string, extra: Record<string, string> = {}): Response {
  return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SECURITY_HEADERS, 'Access-Control-Allow-Origin': origin, Vary: 'Origin', ...extra } });
}

async function sha(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const origin = allowedOrigin(env, req.headers.get('Origin'));
    if (req.method === 'OPTIONS') {
      if (!origin || url.pathname !== '/v1/chat') return new Response(null, { status: 403, headers: SECURITY_HEADERS });
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', ...SECURITY_HEADERS } });
    }
    try {
      if (url.pathname === '/v1/chat') {
        if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, origin);
        // Browsers always send Origin on cross-origin POSTs. This is not authentication (any client can forge it);
        // rate limits, the daily budget and the read-only design are what protect the service.
        if (!origin) return json(403, { error: 'origin_not_allowed' }, null);
        return await chat(req, env, ctx, origin);
      }
      if (url.pathname === '/v1/health' && req.method === 'GET') {
        const usage = await env.BUDGET.get(env.BUDGET.idFromName('global')).today().catch(() => null);
        const k = await getIndex(env.KNOWLEDGE_URL).then(() => ({ available: true, version: knowledgeVersion() }), () => ({ available: false, version: null }));
        return json(200, {
          ok: true, ai: flag(env.AI_ENABLED), mcp: flag(env.MCP_ENABLED), advisor: flag(env.ADVISOR_ENABLED), model: env.MODEL,
          knowledge: k,
          budget: usage ? { day: usage.day, usedNeurons: usage.neurons, limit: num(env.DAILY_NEURON_BUDGET, 8000), answers: usage.answers, answerLimit: num(env.DAILY_AI_ANSWERS, 250), refused: usage.refused } : null,
        }, origin);
      }
      return json(404, { error: 'not_found' }, origin);
    } catch (e) {
      console.error('voila: unhandled', e instanceof Error ? e.message : String(e));
      return json(503, { error: 'unavailable' }, origin);
    }
  },
} satisfies ExportedHandler<Env>;
