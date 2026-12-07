// Agentic AI Architecture Advisor: recommends patterns from the website's own catalog (the 20 pattern reference
// pages in the knowledge base) and builds a conceptual workflow as validated structured data.
//
// The recommendation is deterministic: requirement signals in the visitor's description map to pattern ids, using
// the needs → patterns table of the Pattern Explorer ("Start from your goal", src/data/pattern-goals.ts). The model
// only explains the result, so pattern names, links and workflow structure can never be invented. Patterns that are
// not in the published catalog are dropped.
import { GOALS } from '../data/pattern-goals.ts';
import type { Index } from './retrieval.ts';
import type { ArchitectureCard, WorkflowEdge, WorkflowNode } from './protocol.ts';

interface Signal { rx: RegExp; ids: string[]; why: string }
const SIGNALS: Signal[] = [
  { rx: /\b(step[- ]by[- ]step|in (a fixed )?order|sequen\w*|pipeline|stages?|then (an?|the)|after (that|which)|first\b.*\bthen\b)/i, ids: ['sequential'], why: 'the work runs in a known order, each step using the previous step’s output' },
  { rx: /\b(parallel|concurrent\w*|at the same time|simultaneous\w*|several (views|perspectives|analyses)|multiple (agents|reviewers) (analy|review))/i, ids: ['concurrent'], why: 'independent analyses can run at the same time and be merged' },
  { rx: /\b(independent(ly)? (validat|review|check|verif)\w*|validat\w*|verif\w*|second (agent|opinion)|checker|four[- ]eyes|cross[- ]check|quality (gate|check|bar))/i, ids: ['makerchecker', 'evaluator'], why: 'an independent agent must check the output before it is accepted' },
  { rx: /\b(human|person|manager|reviewer|approv\w*|sign[- ]off|human[- ]in[- ]the[- ]loop|hitl|before publishing|before (it is )?sent|consequential)/i, ids: ['human'], why: 'a person must approve before the result takes effect' },
  { rx: /\b(rout\w*|triage|classif\w*|right (agent|specialist|team)|depending on (the )?(type|topic|intent)|dispatch)/i, ids: ['router', 'handoff'], why: 'each request should reach the right specialist' },
  { rx: /\b(specialist|expert agents?|different (skills|domains|tasks)|sub-?tasks?|delegat\w*|manager agent|coordinator)/i, ids: ['supervisor', 'hierarchical'], why: 'a coordinator splits the job across specialist agents' },
  { rx: /\b(plan\w*|break (it |the goal )?down|decompos\w*|open[- ]ended|multi-?step goal|research task)/i, ids: ['planner', 'magentic'], why: 'the steps are not known in advance and must be planned at run time' },
  { rx: /\b(tools?|api calls?|look ?up|search (the|a)|act on|actions?|reason (and|then) act)/i, ids: ['react', 'single'], why: 'the agent must alternate reasoning with tool calls' },
  { rx: /\b(events?|trigger\w*|webhooks?|queues?|when a (new )?(record|file|email|ticket) (arrives|is created)|asynchronous|long[- ]running)/i, ids: ['event'], why: 'work starts from business events rather than a chat request' },
  { rx: /\b(vote|consensus|agree|majority|several models|reliab\w* decision)/i, ids: ['consensus'], why: 'several independent answers should agree on one decision' },
  { rx: /\b(debate|argue|both sides|challenge|adversarial)/i, ids: ['debate'], why: 'opposing positions should be argued before a judge decides' },
  { rx: /\b(improve|refine|iterat\w*|revis\w*|feedback loop|until (it )?(meets|passes))/i, ids: ['evaluator', 'reflection'], why: 'output should be revised until it meets a quality bar' },
  { rx: /\b(collaborat\w*|discuss|brainstorm|group chat|team of agents)/i, ids: ['groupchat'], why: 'agents should build on each other in one shared conversation' },
  { rx: /\b(simple|one agent|single agent|start small|mvp|prototype)/i, ids: ['single'], why: 'one well-tooled agent may be enough to start' },
];

const EXCLUSIVE: [string, string][] = [['makerchecker', 'evaluator'], ['router', 'handoff'], ['supervisor', 'hierarchical'], ['planner', 'magentic'], ['react', 'single']];

const label = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 48);

export function recommend(ix: Index, text: string): ArchitectureCard | null {
  const docs = ix.k.docs.filter(d => d.type === 'pattern' && d.patternId);
  const byId = new Map(docs.map(d => [d.patternId!, d]));
  const scores = new Map<string, { s: number; why: string }>();
  for (const sig of SIGNALS) {
    if (!sig.rx.test(text)) continue;
    sig.ids.forEach((id, i) => { const cur = scores.get(id); const s = (cur?.s ?? 0) + (i === 0 ? 2 : 1); scores.set(id, { s, why: cur?.why ?? sig.why }); });
  }
  if (!scores.size) return null;
  // Keep one of each look-alike pair (the higher-scoring, or the first listed) as primary; the other is an alternative.
  const ranked = [...scores.entries()].filter(([id]) => byId.has(id)).sort((a, b) => b[1].s - a[1].s);
  const primary: string[] = [], alternatives: string[] = [];
  for (const [id] of ranked) {
    const pair = EXCLUSIVE.find(p => p.includes(id));
    const twin = pair?.find(x => x !== id);
    if (twin && primary.includes(twin)) alternatives.push(id); else if (primary.length < 3) primary.push(id); else alternatives.push(id);
  }
  // More than one primary pattern combined is, by the catalog's own definition, a hybrid orchestration.
  if (primary.length >= 2 && byId.has('hybrid') && !alternatives.includes('hybrid')) alternatives.unshift('hybrid');
  const goalAlt = GOALS.flatMap(g => g.picks.filter(p => primary.includes(p.id)).length ? g.picks.filter(p => !primary.includes(p.id)) : []).map(p => p.id);
  for (const id of goalAlt) if (!alternatives.includes(id) && byId.has(id) && alternatives.length < 3) alternatives.push(id);

  const card: ArchitectureCard = {
    patterns: primary.map(id => ({ id, title: byId.get(id)!.title, url: byId.get(id)!.url, explorerUrl: byId.get(id)!.explorerUrl, why: scores.get(id)!.why })),
    alternatives: alternatives.slice(0, 3).map(id => ({ id, title: byId.get(id)!.title, url: byId.get(id)!.url, why: scores.get(id)?.why ?? 'a related pattern from the same goal in the Pattern Explorer' })),
    workflow: workflow(primary, text),
    note: 'Conceptual workflow composed from the website’s pattern catalog. It is not a live agent run and not official Microsoft guidance.',
  };
  return validateCard(card) ? card : null;
}

/** Compose a linear conceptual workflow from the primary patterns, with revision/rejection loops where they apply. */
function workflow(ids: string[], text: string): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
  const subject = /\bdocument|contract|invoice|report|file/i.test(text) ? 'Document' : /\bticket|request|email|case/i.test(text) ? 'Request' : 'Input';
  const nodes: WorkflowNode[] = [{ id: 'in', label: subject === 'Input' ? 'Input' : `${subject} input`, kind: 'input' }];
  const edges: WorkflowEdge[] = [];
  const push = (n: WorkflowNode) => { edges.push({ from: nodes[nodes.length - 1].id, to: n.id }); nodes.push(n); };
  if (ids.includes('router') || ids.includes('handoff')) push({ id: 'route', label: 'Router: pick specialist', kind: 'router' });
  if (ids.includes('planner') || ids.includes('magentic')) push({ id: 'plan', label: 'Planner: break down goal', kind: 'agent' });
  if (ids.includes('supervisor') || ids.includes('hierarchical')) push({ id: 'sup', label: 'Supervisor: delegate sub-tasks', kind: 'agent' });
  if (ids.includes('concurrent') || ids.includes('consensus')) push({ id: 'par', label: ids.includes('consensus') ? 'Parallel agents → vote' : 'Parallel analysis agents → merge', kind: 'parallel' });
  else push({ id: 'work', label: /analy/i.test(text) ? 'Analysis agent' : 'Worker agent', kind: 'agent' });
  const workId = nodes[nodes.length - 1].id;
  if (ids.includes('makerchecker') || ids.includes('evaluator')) { push({ id: 'check', label: 'Independent validation agent', kind: 'agent' }); edges.push({ from: 'check', to: workId, label: 'fails check → revise', loop: true }); }
  if (ids.includes('reflection')) edges.push({ from: workId, to: workId, label: 'self-review', loop: true });
  if (ids.includes('human')) { push({ id: 'human', label: 'Human approval', kind: 'human' }); edges.push({ from: 'human', to: workId, label: 'rejected → revise', loop: true }); }
  push({ id: 'out', label: ids.includes('human') ? 'Approved output' : 'Output', kind: 'output' });
  return { nodes: nodes.map(n => ({ ...n, label: label(n.label) })), edges };
}

/** Structural validation: ids unique, edges reference existing nodes, small bounded graph, safe labels. */
export function validateCard(c: ArchitectureCard): boolean {
  const ids = new Set(c.workflow.nodes.map(n => n.id));
  if (ids.size !== c.workflow.nodes.length || ids.size > 10 || c.workflow.edges.length > 16) return false;
  if (!c.workflow.edges.every(e => ids.has(e.from) && ids.has(e.to))) return false;
  if (!c.workflow.nodes.every(n => /^[\w .,:'’()→&/-]{1,48}$/.test(n.label))) return false;
  return [...c.patterns, ...c.alternatives].every(p => /^\/tools\/agent-orchestration\/[a-z0-9-]+\/$/.test(p.url));
}
