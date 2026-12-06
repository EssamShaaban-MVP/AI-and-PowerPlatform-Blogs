// Pattern filters for the Agentic AI Pattern Explorer (src/components/AboutRobot.astro, tool page). Every group and
// every value is derived from the central dataset (src/data/agentic-patterns.ts): families, ratings, human involvement,
// parallel execution and business areas. Nothing here is typed in by hand except the group labels and help text.
// Matching: values inside a group are alternatives (OR); groups combine (AND).
import { PATTERN_FAMILIES, patternCatalog, specById, PARALLEL_PATTERNS, USE_CASE_AREAS, useCaseAreasById } from '../data/agentic-patterns';

export type FilterOption = { value: string; label: string; count: number };
export type FilterGroup = { id: string; label: string; hint?: string; rated?: boolean; options: FilterOption[] };

const LEVELS = ['Low', 'Medium', 'High'] as const;
const HUMAN = ['Optional', 'Recommended', 'Required'] as const;

/** The value(s) a pattern has for each group (by pattern id). */
export function valuesOf(id: string): Record<string, string[]> {
  const s = specById.get(id)!, p = patternCatalog.find(x => x.id === id)!;
  return {
    family: [String(p.group)],
    complexity: [s.complexity],
    latency: [s.latency.level],
    predict: [s.predictability.level],
    human: [s.human.level],
    parallel: [PARALLEL_PATTERNS.has(id) ? 'yes' : 'no'],
    area: [...(useCaseAreasById[id] ?? [])],
  };
}

const RATED = 'A qualitative rating relative to the other patterns, not a measured benchmark: real results depend on models, tools, data and design.';
const count = (group: string, value: string) => patternCatalog.filter(p => valuesOf(p.id)[group].includes(value)).length;
const opts = (group: string, values: readonly string[], label: (v: string) => string = v => v) =>
  values.map(v => ({ value: v, label: label(v), count: count(group, v) })).filter(o => o.count > 0);

/** The filter groups, in display order. */
export const FILTER_GROUPS: FilterGroup[] = [
  { id: 'family', label: 'Category', options: opts('family', PATTERN_FAMILIES.map((_, i) => String(i)), v => PATTERN_FAMILIES[Number(v)].label) },
  { id: 'complexity', label: 'Implementation complexity', rated: true, hint: RATED, options: opts('complexity', LEVELS) },
  { id: 'latency', label: 'Relative latency', rated: true, hint: `${RATED} Low means fewer sequential model calls before an answer.`, options: opts('latency', LEVELS) },
  { id: 'predict', label: 'Predictability', rated: true, hint: `${RATED} High means the path through the workflow is mostly fixed.`, options: opts('predict', LEVELS) },
  { id: 'human', label: 'Human oversight', hint: 'How much a person must be involved while the pattern runs. Oversight can be added to any pattern.', options: opts('human', HUMAN) },
  { id: 'parallel', label: 'Parallel execution', options: opts('parallel', ['yes', 'no'], v => (v === 'yes' ? 'Runs agents in parallel' : 'One step at a time')) },
  { id: 'area', label: 'Business use case', hint: 'Business areas drawn from each pattern’s example use cases.', options: opts('area', USE_CASE_AREAS) },
];

/** Does pattern `id` match the selection? `sel` maps group id to the chosen values (empty or missing = any). */
export function matches(id: string, sel: Record<string, Set<string>>): boolean {
  const v = valuesOf(id);
  return Object.entries(sel).every(([g, set]) => set.size === 0 || v[g].some(x => set.has(x)));
}
