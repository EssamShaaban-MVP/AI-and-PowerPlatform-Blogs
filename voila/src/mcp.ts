// Minimal, standards-compliant MCP client (Streamable HTTP, JSON-RPC 2.0) for the Microsoft Learn MCP Server only.
//
// Why not an SDK: the Learn server is stateless (no session is required for tools/list or tools/call, verified
// 2026-12-07), so a ~150-line client covers it without Durable Objects, extra dependencies or bundle weight.
//
// Safety rules enforced here (not in the prompt):
//   - one fixed endpoint (ENDPOINT); visitors can never supply a server or URL
//   - tools are discovered with tools/list, and only the read-only documentation tools in ALLOWED are callable, and
//     only when the server still advertises them (dynamic discovery, as Microsoft's best practices ask)
//   - arguments are validated against the tool's advertised JSON schema before every call
//   - bounded time (TIMEOUT_MS), one retry for network/5xx errors only, bounded response size
//   - every returned URL must be https on an approved Microsoft host; results are treated as untrusted data
//   - nothing from the conversation is sent except the search query built for this request
export const ENDPOINT = 'https://learn.microsoft.com/api/mcp';
export const ALLOWED = ['microsoft_docs_search', 'microsoft_code_sample_search', 'microsoft_docs_fetch'] as const;
export type ToolName = (typeof ALLOWED)[number];
const TIMEOUT_MS = 6000;
const MAX_RESPONSE = 400_000;
const TOOLS_TTL = 60 * 60_000;
const PROTOCOL_VERSION = '2025-06-18';
const CLIENT = { name: 'voila-website-assistant', version: '1.0.0' };

/** Hosts accepted as official Microsoft sources. */
export function isOfficialMicrosoftUrl(u: string): boolean {
  try {
    const url = new URL(u);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    return url.hostname === 'learn.microsoft.com' || url.hostname === 'docs.microsoft.com' || url.hostname === 'techcommunity.microsoft.com' || url.hostname === 'azure.microsoft.com' || url.hostname === 'devblogs.microsoft.com';
  } catch { return false; }
}

export interface ToolDef { name: string; inputSchema?: { type?: string; properties?: Record<string, { type?: string; description?: string }>; required?: string[] }; annotations?: { readOnlyHint?: boolean } }
export interface DocResult { title: string; url: string; content: string; kind: 'learn' | 'code'; language?: string }

export class McpError extends Error { code: string; constructor(code: string, msg?: string) { super(msg ?? code); this.code = code; } }

let toolCache: { at: number; tools: Map<string, ToolDef> } | null = null;
export const resetMcpCache = () => { toolCache = null; };

/** Parse a Streamable HTTP response: either application/json or an SSE stream of `data:` JSON-RPC messages. */
export function parseRpc(body: string, contentType: string, id: number): { result?: unknown; error?: { code: number; message: string } } {
  const msgs: unknown[] = [];
  if (/text\/event-stream/i.test(contentType)) {
    for (const block of body.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
      if (data) { try { msgs.push(JSON.parse(data)); } catch { /* ignore malformed event */ } }
    }
  } else {
    try { const j = JSON.parse(body); Array.isArray(j) ? msgs.push(...j) : msgs.push(j); } catch { throw new McpError('invalid_response'); }
  }
  const m = msgs.find(x => (x as { id?: unknown })?.id === id) as { result?: unknown; error?: { code: number; message: string } } | undefined;
  if (!m) throw new McpError('invalid_response');
  return m;
}

export class LearnMcp {
  private seq = 0;
  private fetcher: typeof fetch;
  private budgetTokens: number;
  // Wrapped so the platform fetch is never called with the client object as `this` (Illegal invocation in Workers).
  constructor(fetcher: typeof fetch = (i, o) => fetch(i, o), budgetTokens = 1800) { this.fetcher = fetcher; this.budgetTokens = budgetTokens; }

  private async rpc(method: string, params: unknown, query = ''): Promise<unknown> {
    const id = ++this.seq;
    const body = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        const res = await this.fetcher(ENDPOINT + query, {
          // Workers support only 'follow' and 'manual'; redirects are refused below (no hop to another host).
          method: 'POST', signal: ctl.signal, redirect: 'manual',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTOCOL_VERSION, 'User-Agent': `${CLIENT.name}/${CLIENT.version}` },
          body,
        });
        if (res.status >= 300 && res.status < 400) throw new McpError('redirect_refused');
        if (res.status === 429) throw new McpError('rate_limited');
        if (res.status >= 500) { if (attempt === 0) continue; throw new McpError('unavailable', `status ${res.status}`); }
        if (!res.ok) throw new McpError('http_' + res.status);
        const text = await res.text();
        if (text.length > MAX_RESPONSE) throw new McpError('too_large');
        const msg = parseRpc(text, res.headers.get('Content-Type') ?? '', id);
        if (msg.error) throw new McpError('rpc_error', msg.error.message);
        return msg.result;
      } catch (e) {
        if (e instanceof McpError) throw e;
        if (attempt === 0) continue; // one retry for network errors and timeouts
        throw new McpError((e as Error)?.name === 'AbortError' ? 'timeout' : 'network');
      } finally { clearTimeout(timer); }
    }
    throw new McpError('unavailable');
  }

  /** Approved tools that the server currently advertises (tools/list, cached for an hour). */
  async tools(force = false): Promise<Map<string, ToolDef>> {
    if (!force && toolCache && Date.now() - toolCache.at < TOOLS_TTL) return toolCache.tools;
    // Worker instances are short-lived, so the discovered tool list is also kept in the edge cache for an hour
    // (production CPU measurement: repeating initialize + tools/list on most requests was a measurable cost).
    const edge = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
    const key = new Request('https://voila-cache.invalid/mcp/tools-v1');
    let list: ToolDef[] | undefined;
    if (!force && edge) list = await edge.match(key).then(r => (r ? (r.json() as Promise<ToolDef[]>) : undefined)).catch(() => undefined);
    if (!list) {
      // The Learn server answers tools/list without a prior initialize (stateless); initialize is still sent first so
      // the client stays correct if the server ever requires a session handshake.
      await this.rpc('initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT }).catch(() => undefined);
      const r = (await this.rpc('tools/list', {})) as { tools?: ToolDef[] };
      list = (r?.tools ?? []).filter(t => (ALLOWED as readonly string[]).includes(t.name) && t.annotations?.readOnlyHint !== false);
      if (edge && list.length) await edge.put(key, new Response(JSON.stringify(list), { headers: { 'Cache-Control': `max-age=${TOOLS_TTL / 1000}` } })).catch(() => undefined);
    }
    const tools = new Map<string, ToolDef>();
    // Re-applied to cached lists too: only the approved read-only tools are ever callable.
    for (const t of list) if ((ALLOWED as readonly string[]).includes(t.name) && t.annotations?.readOnlyHint !== false) tools.set(t.name, t);
    toolCache = { at: Date.now(), tools };
    return tools;
  }

  /** Validate arguments against the advertised schema: known properties only, string types, required present. */
  static validateArgs(def: ToolDef, args: Record<string, string>): Record<string, string> {
    const props = def.inputSchema?.properties ?? {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(args)) {
      if (v == null || v === '') continue;
      const p = props[k];
      if (!p) throw new McpError('invalid_args', `unknown argument ${k}`);
      if (p.type && p.type !== 'string') throw new McpError('invalid_args', `unexpected type for ${k}`);
      if (typeof v !== 'string' || v.length > 400) throw new McpError('invalid_args', `bad value for ${k}`);
      out[k] = v;
    }
    for (const r of def.inputSchema?.required ?? []) if (!(r in out)) throw new McpError('invalid_args', `missing ${r}`);
    return out;
  }

  async call(name: ToolName, args: Record<string, string>): Promise<DocResult[]> {
    let tools = await this.tools();
    if (!tools.has(name)) tools = await this.tools(true);
    const def = tools.get(name);
    if (!def) throw new McpError('tool_unavailable', name);
    if (name === 'microsoft_docs_fetch' && !isOfficialMicrosoftUrl(args.url ?? '')) throw new McpError('invalid_args', 'fetch url');
    const valid = LearnMcp.validateArgs(def, args);
    const query = name === 'microsoft_docs_search' ? `?maxTokenBudget=${this.budgetTokens}` : '';
    let result: unknown;
    try { result = await this.rpc('tools/call', { name, arguments: valid }, query); }
    catch (e) {
      // Best practice from Microsoft: a 400/404 may mean the cached tool list is stale; refresh once.
      if (e instanceof McpError && /^http_(400|404)$/.test(e.code)) { await this.tools(true); result = await this.rpc('tools/call', { name, arguments: valid }, query); }
      else throw e;
    }
    return normalise(name, result);
  }
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + ' …' : s);

/** Convert a tool result into bounded, validated DocResults (invalid or non-Microsoft URLs are dropped). */
export function normalise(name: ToolName, result: unknown): DocResult[] {
  const r = result as { structuredContent?: { results?: unknown[] }; content?: { type: string; text?: string }[]; isError?: boolean };
  if (!r || r.isError) throw new McpError('tool_error');
  if (name === 'microsoft_docs_fetch') {
    const text = r.content?.find(c => c.type === 'text')?.text ?? '';
    return text ? [{ title: (text.match(/^#\s+(.+)$/m)?.[1] ?? 'Microsoft Learn').slice(0, 160), url: '', content: cut(text, 6000), kind: 'learn' }] : [];
  }
  let items = r.structuredContent?.results;
  if (!Array.isArray(items)) {
    try { items = JSON.parse(r.content?.find(c => c.type === 'text')?.text ?? '{}').results; } catch { items = []; }
  }
  const out: DocResult[] = [];
  for (const it of (items ?? []) as Record<string, unknown>[]) {
    if (name === 'microsoft_docs_search') {
      const url = String(it.contentUrl ?? ''), content = typeof it.content === 'string' ? it.content : '';
      if (!isOfficialMicrosoftUrl(url) || !content) continue; // results truncated by maxTokenBudget have no content
      out.push({ title: String(it.title ?? 'Microsoft Learn').slice(0, 160), url, content: cut(content, 1800), kind: 'learn' });
    } else {
      const url = String(it.link ?? ''), code = typeof it.codeSnippet === 'string' ? it.codeSnippet : '';
      if (!isOfficialMicrosoftUrl(url) || !code) continue;
      const desc = String(it.description ?? '').replace(/^description:\s*/i, '').split('\n')[0];
      out.push({ title: cut(desc || 'Official code sample', 140), url, content: cut(code.replace(/ /g, ' '), 1800), kind: 'code', language: typeof it.language === 'string' ? it.language : undefined });
    }
  }
  return out;
}

/** Microsoft Learn now hosts "classic" pages alongside current ones; prefer current pages when both are returned. */
export function preferCurrent(results: DocResult[]): DocResult[] {
  const current = results.filter(r => !/-classic\//.test(r.url));
  return [...current, ...results.filter(r => /-classic\//.test(r.url))];
}
