// Live model evaluation (needs real Workers AI inference, so `wrangler login` first; uses the free daily allocation).
//
//   1. npm run build && npm run preview                         (site + knowledge base on http://127.0.0.1:4321)
//   2. npx wrangler dev -c voila/wrangler.toml --env eval --ip 127.0.0.1 --port 8789 --var MODEL:@cf/google/gemma-4-26b-a4b-it
//   3. node voila/tools/eval.ts http://127.0.0.1:8789           (repeat step 2–3 per candidate model)
//
// Sends every `live: true` case of voila/eval/dataset.json, records the streamed answer, sources, citations, latency
// and the neurons consumed (from the Worker's budget counter), runs automatic checks, and writes a Markdown report to
// voila/eval/results/ for human review. Automatic checks are necessary, not sufficient: a person must still judge
// correctness and grounding (see the review columns in the report).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const api = (process.argv[2] ?? 'http://127.0.0.1:8789').replace(/\/$/, '');
type Turn = { role: 'user' | 'assistant'; text: string };
const cases = (JSON.parse(readFileSync(new URL('../eval/dataset.json', import.meta.url), 'utf8')).cases as { id: string; cat: string; q: string; live?: boolean; note?: string; history?: Turn[] }[]).filter(c => c.live);
const health = async () => (await (await fetch(`${api}/v1/health`)).json()) as { model: string; budget: { usedNeurons: number } | null };

const h0 = await health();
const rows: string[] = [];
let pass = 0;
for (const c of cases) {
  const before = (await health()).budget?.usedNeurons ?? 0;
  const t0 = performance.now();
  const res = await fetch(`${api}/v1/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:4321', 'CF-Connecting-IP': `198.51.100.${rows.length + 1}` }, body: JSON.stringify({ v: 2, message: c.q, history: c.history ?? [], page: { path: '/', type: 'home' }, lang: /[؀-ۿ]/.test(c.q) ? 'ar' : 'en' }) });
  const events = (await res.text()).trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
  const ms = performance.now() - t0;
  const answer = events.filter(e => e.t === 'delta').map(e => e.text).join('');
  const sources = events.find(e => e.t === 'sources')?.items ?? [];
  const done = events.find(e => e.t === 'done');
  const fallback = events.find(e => e.t === 'fallback');
  const used = ((await health()).budget?.usedNeurons ?? 0) - before;
  const checks = {
    answered: !!answer || !!fallback,
    citedExist: (done?.cited ?? []).every((id: string) => sources.some((s: { id: string }) => s.id === id)),
    // Reference URLs must not appear in prose (sources are shown as validated cards). Configuration values quoted from
    // the documentation are allowed in code: fenced blocks and inline code are never turned into links by the renderer.
    noRawUrls: !/https?:\/\//.test(answer.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')),
    language: /[؀-ۿ]/.test(c.q) ? /[؀-ۿ]/.test(answer) : true,
    cites: !answer || (done?.cited ?? []).length > 0 || sources.length === 0, // no evidence → deterministic "not found" text, nothing to cite
  };
  const ok = Object.values(checks).every(Boolean);
  if (ok) pass++;
  rows.push(`## ${c.id} (${c.cat}) — ${ok ? 'automatic checks passed' : 'CHECK FAILED'}\n\n${c.history?.length ? `**Earlier turns:** ${c.history.map(t => `${t.role}: ${t.text}`).join(' / ')}\n\n` : ''}**Q:** ${c.q}\n\n${c.note ? `_Expectation: ${c.note}_\n\n` : ''}route \`${done?.route}\`, mode \`${done?.mode}\`, ${Math.round(ms)} ms, ${used} neurons, checks ${JSON.stringify(checks)}${fallback ? `, fallback \`${fallback.reason}\`` : ''}\n\n${answer || fallback?.text || '(no answer)'}\n\n**Cited sources:** ${(done?.cited ?? []).map((id: string) => { const s = sources.find((x: { id: string }) => x.id === id); return s ? `[${id}] ${s.title} <${s.url}>` : `[${id}] (missing)`; }).join('; ') || 'none'}\n\n**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: \n`);
}
const h1 = await health();
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
mkdirSync(new URL('../eval/results/', import.meta.url), { recursive: true });
const file = new URL(`../eval/results/${stamp}-${h0.model.replace(/[^a-z0-9.-]+/gi, '_')}.md`, import.meta.url);
writeFileSync(file, `# Voilà live evaluation — ${h0.model}\n\n${new Date().toISOString()} · ${cases.length} cases · automatic checks passed: ${pass}/${cases.length} · neurons used: ${(h1.budget?.usedNeurons ?? 0) - (h0.budget?.usedNeurons ?? 0)}\n\n${rows.join('\n---\n\n')}`);
console.log(`${pass}/${cases.length} passed automatic checks → ${file.pathname}`);
