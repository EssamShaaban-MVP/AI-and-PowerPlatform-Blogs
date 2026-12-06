// Shared comparison logic for two or three patterns: the on-page comparison (src/components/ComparePatterns.astro) and
// the comparison PDF (src/lib/pattern-pdf.ts) use the same groups, the same neutral "key differences" and the same
// qualitative ratings, so they always agree. No pattern is ranked as better; ratings are relative, not benchmarks.
import { patternCatalog, specById, catalogById, SUPPORT_LABEL, PARALLEL_PATTERNS, type PatternSpec, type PatternText } from '../data/agentic-patterns';
import { diagramTraits } from './pattern-diagrams';

export type Pair = { s: PatternSpec; p: PatternText; i: number };
export const pairOf = (id: string): Pair => ({ s: specById.get(id)!, p: catalogById.get(id)!, i: patternCatalog.findIndex(p => p.id === id) });
export const kindLabel = (p: PatternText) => (p.group === 0 ? p.kind : `Agentic AI pattern · ${p.kind}`);
/** Column letters: the same letter marks a pattern's column, card and PDF section (never colour alone). */
export const SIDES = ['A', 'B', 'C'] as const;
export const MAX_COMPARE = 3;

/** Reading order of the comparison: essentials first. */
export const COMPARE_GROUPS = [
  { id: 'glance', label: 'At a glance', keys: ['plain', 'desc', 'diagram'] },
  { id: 'runs', label: 'How it runs', keys: ['exec', 'coord', 'complexity', 'latency', 'cost', 'scale', 'predict', 'human'] },
  { id: 'tradeoffs', label: 'Fit, trade-offs and failure handling', keys: ['use', 'adv', 'lim', 'failure'] },
  { id: 'build', label: 'Security, technology and documentation', keys: ['sec', 'consider', 'impl', 'docs'] },
] as const;

export const ROW_LABEL: Record<string, string> = {
  plain: 'In plain terms', desc: 'Pattern description', diagram: 'Architecture workflow', exec: 'Execution model', coord: 'Coordination mechanism',
  complexity: 'Implementation complexity', latency: 'Relative latency', cost: 'Relative operational cost', scale: 'Scalability',
  predict: 'Predictability', human: 'Human oversight', adv: 'Advantages', lim: 'Important limitations and trade-offs',
  use: 'Best-fit business scenarios', failure: 'Failure handling and recovery',
  sec: 'Security and governance', consider: 'Implementation considerations', impl: 'Implementation technologies', docs: 'Official documentation',
};

/** Rated rows: a qualitative level (1–3) per pattern, used for meters, "differs" tags and the highest/lowest markers. */
const LEVEL: Record<string, number> = { Low: 1, Medium: 2, High: 3 }, HUMAN: Record<string, number> = { Optional: 1, Recommended: 2, Required: 3 };
export const RATED: Record<string, { level: (x: Pair) => string; note: (x: Pair) => string; n: (x: Pair) => number }> = {
  complexity: { level: x => x.s.complexity, note: () => '', n: x => LEVEL[x.s.complexity] },
  latency: { level: x => x.s.latency.level, note: x => x.s.latency.note, n: x => LEVEL[x.s.latency.level] },
  cost: { level: x => x.s.cost.level, note: x => x.s.cost.note, n: x => LEVEL[x.s.cost.level] },
  predict: { level: x => x.s.predictability.level, note: x => x.s.predictability.note, n: x => LEVEL[x.s.predictability.level] },
  human: { level: x => x.s.human.level, note: x => x.s.human.note, n: x => HUMAN[x.s.human.level] },
};
/** The plain words for the top and bottom of each rated row (shown next to the rating, so meaning never depends on colour). */
export const RATED_WORDS: Record<string, [high: string, low: string]> = {
  complexity: ['Most complex', 'Least complex'], latency: ['Slowest', 'Fastest'], cost: ['Most costly', 'Least costly'],
  predict: ['Most predictable', 'Least predictable'], human: ['Most human oversight', 'Least human oversight'],
};
/** For a rated row, 'high' / 'low' / '' per pattern when the selected patterns' levels differ. */
export function extremes(key: string, list: Pair[]): ('high' | 'low' | '')[] {
  const r = RATED[key]; if (!r) return list.map(() => '');
  const ns = list.map(r.n), max = Math.max(...ns), min = Math.min(...ns);
  return ns.map(n => (max === min ? '' : n === max ? 'high' : n === min ? 'low' : ''));
}
const allSame = (xs: unknown[]) => xs.every(v => v === xs[0]);
/** Rows whose rated value differs across the selected patterns. */
export const ROW_DIFFERS: Record<string, (xs: Pair[]) => boolean> = {
  ...Object.fromEntries(Object.entries(RATED).map(([k, r]) => [k, (xs: Pair[]) => !allSame(xs.map(r.n))])),
  impl: xs => !allSame(xs.map(x => x.s.support)),
};

/** Neutral statements about what is structurally or operationally different (no pattern is ranked). */
export function differences(list: Pair[]): string[] {
  return list.length === 2 ? pairDifferences(list[0], list[1]) : manyDifferences(list);
}

function pairDifferences(a: Pair, b: Pair): string[] {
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
  ([['Implementation complexity', (x: Pair) => x.s.complexity], ['Relative latency', (x: Pair) => x.s.latency.level],
    ['Relative operational cost', (x: Pair) => x.s.cost.level], ['Predictability', (x: Pair) => x.s.predictability.level]] as const)
    .forEach(([label, get]) => { if (get(a) !== get(b)) out.push(`${label}: ${A} ${get(a).toLowerCase()}, ${B} ${get(b).toLowerCase()}.`); });
  if (!out.length) out.push(`${A} and ${B} share the same structural traits and ratings; they differ in how agents coordinate. ${A}: ${a.s.coordination} ${B}: ${b.s.coordination}`);
  return out;
}

// Three patterns: one statement per topic that differs, naming each pattern's value (grouped when patterns share one).
function manyDifferences(list: Pair[]): string[] {
  const out: string[] = [], names = (xs: Pair[]) => xs.map(x => x.p.tab).join(' and ');
  const values = (label: string, get: (x: Pair) => string, fmt: (v: string, many: boolean) => string = v => v.toLowerCase()) => {
    const m = new Map<string, Pair[]>(); list.forEach(x => m.set(get(x), [...(m.get(get(x)) ?? []), x]));
    if (m.size > 1) out.push(`${label}: ${[...m].map(([v, xs]) => `${names(xs)} ${fmt(v, xs.length > 1)}`).join('; ')}.`);
  };
  // [singular, plural] verb phrases, so "Router has" / "Sequential and Concurrent have" both read correctly.
  const yesNo = (label: string, test: (x: Pair) => boolean, yes: [string, string], no: [string, string]) => {
    const y = list.filter(test), n = list.filter(x => !test(x));
    if (y.length && n.length) out.push(`${label}: ${names(y)} ${yes[y.length > 1 ? 1 : 0]}; ${names(n)} ${no[n.length > 1 ? 1 : 0]}.`);
  };
  const t = (x: Pair) => diagramTraits(x.p.id);
  if (!allSame(list.map(x => x.s.coordination))) out.push(`Coordination: ${list.map(x => `${x.p.tab}: ${x.s.coordination}`).join(' · ')}.`);
  values('Platform support', x => x.s.support, (v, many) => `${many ? 'are' : 'is'} “${SUPPORT_LABEL[v as PatternSpec['support']]}”`);
  yesNo('Concurrency', x => PARALLEL_PATTERNS.has(x.p.id), ['runs agents at the same time', 'run agents at the same time'], ['works one step at a time', 'work one step at a time']);
  values('Agents involved in this example', x => String(t(x).agents), (v, many) => `${many ? 'use' : 'uses'} ${v}`);
  yesNo('Iteration', x => t(x).loop, ['has a feedback loop', 'have a feedback loop'], ['runs through once', 'run through once']);
  yesNo('Control flow', x => t(x).decision, ['branches on an explicit decision', 'branch on an explicit decision'], ['follows a fixed structure', 'follow a fixed structure']);
  yesNo('Triggering', x => t(x).async, ['reacts to events asynchronously', 'react to events asynchronously'], ['is started by a request', 'are started by a request']);
  yesNo('Tools', x => t(x).tools, ['includes explicit tool calls', 'include explicit tool calls'], ['shows no tool calls', 'show no tool calls']);
  yesNo('Outcomes', x => t(x).terminate, ['has an explicit reject-and-terminate path', 'have an explicit reject-and-terminate path'], ['has none', 'have none']);
  values('Human involvement', x => x.s.human.level);
  values('Implementation complexity', x => x.s.complexity);
  values('Relative latency', x => x.s.latency.level);
  values('Relative operational cost', x => x.s.cost.level);
  values('Predictability', x => x.s.predictability.level);
  if (!out.length) out.push(`${names(list)} share the same structural traits and ratings.`);
  return out;
}
