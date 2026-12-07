// Mocked-service tests for the Microsoft Learn MCP client: protocol parsing, tool allowlist and schema validation,
// URL validation, bounded retries and timeouts. (Live MCP checks: voila/tools/live-mcp.mjs.)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { LearnMcp, McpError, isOfficialMicrosoftUrl, normalise, parseRpc, preferCurrent, resetMcpCache, ENDPOINT } from '../src/mcp.ts';

const TOOLS = [
  { name: 'microsoft_docs_search', inputSchema: { type: 'object', properties: { query: { type: 'string' } } }, annotations: { readOnlyHint: true } },
  { name: 'microsoft_code_sample_search', inputSchema: { type: 'object', properties: { query: { type: 'string' }, language: { type: 'string' } }, required: ['query'] }, annotations: { readOnlyHint: true } },
  { name: 'microsoft_docs_fetch', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] }, annotations: { readOnlyHint: true } },
  { name: 'some_write_tool', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: false } },
];
const sse = (obj: unknown) => new Response(`event: message\ndata: ${JSON.stringify(obj)}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });

function server(handler: (method: string, params: any, url: string) => unknown) {
  const calls: { method: string; params: any; url: string }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    assert.ok(String(url).startsWith(ENDPOINT), 'only the fixed endpoint is ever called');
    const body = JSON.parse(String(init.body));
    calls.push({ method: body.method, params: body.params, url: String(url) });
    const out = handler(body.method, body.params, String(url));
    if (out instanceof Response) return out;
    return sse({ jsonrpc: '2.0', id: body.id, result: out });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}
const defaultHandler = (method: string, params: any) => {
  if (method === 'initialize') return { protocolVersion: '2025-06-18', capabilities: {} };
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') return { structuredContent: { results: [
    { title: 'Agents overview', content: 'Agents in Foundry…', contentUrl: 'https://learn.microsoft.com/azure/foundry/agents/overview' },
    { title: 'Evil', content: 'x', contentUrl: 'javascript:alert(1)' },
    { title: 'Phish', content: 'x', contentUrl: 'https://learn.microsoft.com.evil.example/x' },
    { title: 'Truncated by budget', contentUrl: 'https://learn.microsoft.com/a' },
  ] }, content: [{ type: 'text', text: '{}' }] };
  return {};
};

beforeEach(() => resetMcpCache());

test('URL allowlist accepts only https Microsoft documentation hosts', () => {
  assert.ok(isOfficialMicrosoftUrl('https://learn.microsoft.com/en-us/azure/'));
  for (const u of ['http://learn.microsoft.com/x', 'https://learn.microsoft.com.evil.example/', 'https://evil.example/?learn.microsoft.com', 'javascript:alert(1)', 'https://user:pw@learn.microsoft.com/', 'https://learn.microsoft.com:8443/', 'data:text/html,x']) assert.ok(!isOfficialMicrosoftUrl(u), u);
});

test('parses SSE and JSON JSON-RPC responses and matches ids', () => {
  assert.deepEqual(parseRpc('event: message\ndata: {"jsonrpc":"2.0","id":3,"result":{"a":1}}\n\n', 'text/event-stream', 3).result, { a: 1 });
  assert.deepEqual(parseRpc('{"jsonrpc":"2.0","id":4,"result":{"b":2}}', 'application/json', 4).result, { b: 2 });
  assert.throws(() => parseRpc('data: {"jsonrpc":"2.0","id":9,"result":{}}\n\n', 'text/event-stream', 3), McpError);
});

test('search results: invalid URLs and empty (budget-truncated) results are dropped', async () => {
  const { fetcher } = server(defaultHandler);
  const res = await new LearnMcp(fetcher).call('microsoft_docs_search', { query: 'foundry agents' });
  assert.deepEqual(res.map(r => r.url), ['https://learn.microsoft.com/azure/foundry/agents/overview']);
});

test('search requests carry the token budget; tools are discovered before calling', async () => {
  const { fetcher, calls } = server(defaultHandler);
  await new LearnMcp(fetcher, 1500).call('microsoft_docs_search', { query: 'x' });
  assert.deepEqual(calls.map(c => c.method), ['initialize', 'tools/list', 'tools/call']);
  assert.match(calls[2].url, /maxTokenBudget=1500/);
});

test('write tools advertised by the server are never callable; unknown arguments are rejected', async () => {
  const { fetcher } = server(defaultHandler);
  const c = new LearnMcp(fetcher);
  const tools = await c.tools();
  assert.ok(!tools.has('some_write_tool'));
  await assert.rejects(c.call('microsoft_docs_search', { query: 'x', evil: 'y' }), /unknown argument/);
  await assert.rejects(c.call('microsoft_code_sample_search', {}), /missing query/);
  await assert.rejects(c.call('microsoft_docs_fetch', { url: 'https://evil.example/' }), /fetch url/);
});

test('a tool the server stops advertising becomes unavailable', async () => {
  const { fetcher } = server((m, p) => (m === 'tools/list' ? { tools: TOOLS.filter(t => t.name !== 'microsoft_code_sample_search') } : defaultHandler(m, p)));
  await assert.rejects(new LearnMcp(fetcher).call('microsoft_code_sample_search', { query: 'x' }), (e: McpError) => e.code === 'tool_unavailable');
});

test('one retry on 5xx, then a clean failure; 429 is not retried', async () => {
  let n = 0;
  const { fetcher } = server((m, p) => { if (m === 'tools/call') { n++; return new Response('busy', { status: 503 }); } return defaultHandler(m, p); });
  await assert.rejects(new LearnMcp(fetcher).call('microsoft_docs_search', { query: 'x' }), (e: McpError) => e.code === 'unavailable');
  assert.equal(n, 2);
  n = 0;
  const s2 = server((m, p) => { if (m === 'tools/call') { n++; return new Response('', { status: 429 }); } return defaultHandler(m, p); });
  resetMcpCache();
  await assert.rejects(new LearnMcp(s2.fetcher).call('microsoft_docs_search', { query: 'x' }), (e: McpError) => e.code === 'rate_limited');
  assert.equal(n, 1);
});

test('tool errors and malformed results fail safely', () => {
  assert.throws(() => normalise('microsoft_docs_search', { isError: true }), McpError);
  assert.deepEqual(normalise('microsoft_docs_search', { content: [{ type: 'text', text: 'not json' }] }), []);
});

test('current Microsoft Learn pages are preferred over "classic" pages', () => {
  const r = preferCurrent([{ title: 'a', url: 'https://learn.microsoft.com/azure/foundry-classic/x', content: 'c', kind: 'learn' }, { title: 'b', url: 'https://learn.microsoft.com/azure/foundry/y', content: 'c', kind: 'learn' }]);
  assert.equal(r[0].title, 'b');
});
