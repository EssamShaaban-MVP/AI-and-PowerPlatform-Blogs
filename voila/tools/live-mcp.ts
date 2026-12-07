// Live Microsoft Learn MCP check (real network; no Cloudflare needed): discovers the tools, then runs the Microsoft
// Learn calls the router plans for the live evaluation questions, through the production client (mcp.ts).
//   node voila/tools/live-mcp.ts
import { readFileSync } from 'node:fs';
import { LearnMcp } from '../src/mcp.ts';
import { plan } from '../src/router.ts';

const cases = JSON.parse(readFileSync(new URL('../eval/dataset.json', import.meta.url), 'utf8')).cases as { id: string; q: string }[];
const client = new LearnMcp();
const t0 = performance.now();
const tools = await client.tools();
console.log(`tools/list: ${[...tools.keys()].join(', ')} (${(performance.now() - t0).toFixed(0)} ms)`);
for (const [name, def] of tools) console.log(`  ${name} schema: ${JSON.stringify(def.inputSchema?.properties ? Object.keys(def.inputSchema.properties) : [])} required=${JSON.stringify(def.inputSchema?.required ?? [])}`);

let calls = 0, failures = 0, empty = 0;
const lat: number[] = [];
for (const c of cases) {
  const p = plan({ v: 2, message: c.q, history: [], page: { path: '/', type: 'home' }, lang: 'en' }, { advisor: true, mcp: true });
  for (const l of p.learn) {
    calls++;
    const t = performance.now();
    try {
      const res = await client.call(l.tool, l.args);
      const ms = performance.now() - t; lat.push(ms);
      if (!res.length) empty++;
      console.log(`${c.id} ${l.tool} ${ms.toFixed(0)} ms, ${res.length} results${res[0] ? ` — top: ${res[0].title.slice(0, 70)} <${res[0].url}>` : ''}`);
    } catch (e) { failures++; console.log(`${c.id} ${l.tool} FAILED: ${(e as Error).message}`); }
  }
}
lat.sort((a, b) => a - b);
console.log(`\n${calls} calls, ${failures} failures, ${empty} empty; latency p50 ${lat[lat.length >> 1]?.toFixed(0)} ms, p95 ${lat[Math.floor(lat.length * 0.95)]?.toFixed(0)} ms`);
