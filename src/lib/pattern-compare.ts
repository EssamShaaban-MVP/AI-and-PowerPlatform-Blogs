// Shared comparison logic for two patterns: the on-page comparison (src/components/ComparePatterns.astro) and the
// comparison PDF (src/lib/pattern-pdf.ts) use the same groups and the same neutral "key differences", so they always agree.
import { patternCatalog, specById, catalogById, SUPPORT_LABEL, PARALLEL_PATTERNS, type PatternSpec, type PatternText } from '../data/agentic-patterns';
import { diagramTraits } from './pattern-diagrams';

export type Pair = { s: PatternSpec; p: PatternText; i: number };
export const pairOf = (id: string): Pair => ({ s: specById.get(id)!, p: catalogById.get(id)!, i: patternCatalog.findIndex(p => p.id === id) });
export const kindLabel = (p: PatternText) => (p.group === 0 ? p.kind : `Agentic AI pattern · ${p.kind}`);

/** Reading order of the comparison: essentials first. */
export const COMPARE_GROUPS = [
  { id: 'glance', label: 'At a glance', keys: ['plain', 'desc', 'diagram'] },
  { id: 'runs', label: 'How it runs', keys: ['exec', 'coord', 'complexity', 'latency', 'scale', 'predict', 'human'] },
  { id: 'tradeoffs', label: 'Strengths and trade-offs', keys: ['adv', 'lim', 'use'] },
  { id: 'build', label: 'Security, technology and documentation', keys: ['sec', 'impl', 'docs'] },
] as const;

export const ROW_LABEL: Record<string, string> = {
  plain: 'In plain terms', desc: 'Pattern description', diagram: 'Architecture workflow', exec: 'Execution model', coord: 'Coordination mechanism',
  complexity: 'Implementation complexity', latency: 'Relative latency', scale: 'Scalability', predict: 'Predictability',
  human: 'Human intervention', adv: 'Advantages', lim: 'Limitations and trade-offs', use: 'Recommended use cases',
  sec: 'Security and governance', impl: 'Implementation technologies', docs: 'Official documentation',
};

/** Rows whose rated value differs between the two patterns. */
export const ROW_DIFFERS: Record<string, (a: Pair, b: Pair) => boolean> = {
  complexity: (a, b) => a.s.complexity !== b.s.complexity,
  latency: (a, b) => a.s.latency.level !== b.s.latency.level,
  predict: (a, b) => a.s.predictability.level !== b.s.predictability.level,
  human: (a, b) => a.s.human.level !== b.s.human.level,
  impl: (a, b) => a.s.support !== b.s.support,
};

/** Neutral statements about what is structurally or operationally different (no pattern is ranked). */
export function differences(a: Pair, b: Pair): string[] {
  const out: string[] = [], A = a.p.tab, B = b.p.tab, ta = diagramTraits(a.p.id), tb = diagramTraits(b.p.id);
  const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  if (a.s.coordination !== b.s.coordination) out.push(`Coordination: in ${A}, ${lc(a.s.coordination)}. In ${B}, ${lc(b.s.coordination)}.`);
  if (a.s.support !== b.s.support) out.push(`Platform support: ${A} is “${SUPPORT_LABEL[a.s.support]}”, ${B} is “${SUPPORT_LABEL[b.s.support]}” (see Implementation technologies).`);
  const pa = PARALLEL_PATTERNS.has(a.p.id), pb = PARALLEL_PATTERNS.has(b.p.id);
  if (pa !== pb) out.push(`Concurrency: ${pa ? A : B} runs agents at the same time; ${pa ? B : A} works one step at a time.`);
  if (ta.agents !== tb.agents) out.push(`Agents involved in this example: ${A} uses ${ta.agents}, ${B} uses ${tb.agents}.`);
  if (ta.loop !== tb.loop) out.push(`Iteration: ${ta.loop ? A : B} has a feedback loop that repeats until a condition is met; ${ta.loop ? B : A} runs through once.`);
  if (ta.decision !== tb.decision) out.push(`Control flow: ${ta.decision ? A : B} branches on an explicit decision; ${ta.decision ? B : A} follows a fixed structure with no decision point.`);
  if (ta.async !== tb.async) out.push(`Triggering: ${ta.async ? A : B} reacts to events asynchronously; ${ta.async ? B : A} is started by a request.`);
  if (ta.tools !== tb.tools) out.push(`Tools: ${ta.tools ? A : B} includes explicit tool calls in its workflow; ${ta.tools ? B : A} does not show any.`);
  if (ta.terminate !== tb.terminate) out.push(`Outcomes: ${ta.terminate ? A : B} has an explicit reject-and-terminate path; ${ta.terminate ? B : A} has none.`);
  if (a.s.human.level !== b.s.human.level) out.push(`Human involvement: ${A} ${a.s.human.level.toLowerCase()}, ${B} ${b.s.human.level.toLowerCase()}.`);
  ([['Implementation complexity', (x: Pair) => x.s.complexity], ['Relative latency', (x: Pair) => x.s.latency.level], ['Predictability', (x: Pair) => x.s.predictability.level]] as const)
    .forEach(([label, get]) => { if (get(a) !== get(b)) out.push(`${label}: ${A} ${get(a).toLowerCase()}, ${B} ${get(b).toLowerCase()}.`); });
  if (!out.length) out.push(`${A} and ${B} share the same structural traits and ratings; they differ in how agents coordinate. ${A}: ${a.s.coordination} ${B}: ${b.s.coordination}`);
  return out;
}
