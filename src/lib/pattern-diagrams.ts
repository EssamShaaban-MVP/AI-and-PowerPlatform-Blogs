// Workflow diagrams for the Agentic AI Pattern Explorer: data and renderer, shared by the explorer
// (src/components/AboutRobot.astro) and the comparison view (src/components/ComparePatterns.astro).
// Inline SVG in the site's diagram language. Node kinds: io (input/output), a0/a1/a2 (Bolt/Nova/Pixel), agent (other
// agents), tool, hub (bus, ledger, aggregator, conversation), dec (decision), human, end (terminate), event. Edge kinds:
// flow (one-way), bi (information exchanged both ways), cond (conditional route), async (subscription), fb (feedback
// loop), yes (pass/approved exit), stop (reject/terminate). DIAGRAMS follows the pattern order of patternCatalog.
import { patternCatalog } from '../data/agentic-patterns';
import { NODE_NOTES } from '../data/pattern-notes';

export type NK = 'io' | 'a0' | 'a1' | 'a2' | 'agent' | 'tool' | 'hub' | 'dec' | 'human' | 'end' | 'event';
export type EK = 'flow' | 'bi' | 'cond' | 'async' | 'fb' | 'yes' | 'stop';
export type DN = { id: string; x: number; y: number; t: string; k: NK };
export type DE = { id: string; a: string; b: string; k: EK; label?: string; bend: number };
export type DG = { w: number; h: number; nodes: DN[]; edges: DE[]; box?: [number, number, number, number, string] };
const N = (id: string, x: number, y: number, t: string, k: NK): DN => ({ id, x, y, t, k });
const E = (id: string, a: string, b: string, k: EK = 'flow', label?: string, bend = 0): DE => ({ id, a, b, k, label, bend });
export const DIAGRAMS: DG[] = [
  { w: 700, h: 130, nodes: [N('in', 55, 65, 'Input', 'io'), N('b', 200, 65, 'Bolt · Ingest', 'a0'), N('n', 355, 65, 'Nova · Clean', 'a1'), N('p', 510, 65, 'Pixel · Format', 'a2'), N('out', 645, 65, 'Output', 'io')],
    edges: [E('e1', 'in', 'b'), E('e2', 'b', 'n'), E('e3', 'n', 'p'), E('e4', 'p', 'out')] },
  { w: 700, h: 190, nodes: [N('in', 55, 95, 'Input', 'io'), N('b', 260, 35, 'Bolt · Quality check', 'a0'), N('n', 260, 95, 'Nova · Anomaly scan', 'a1'), N('p', 260, 155, 'Pixel · Trend analysis', 'a2'), N('agg', 470, 95, 'Aggregate results', 'hub'), N('out', 630, 95, 'Output', 'io')],
    edges: [E('s0', 'in', 'b'), E('s1', 'in', 'n'), E('s2', 'in', 'p'), E('m0', 'b', 'agg'), E('m1', 'n', 'agg'), E('m2', 'p', 'agg'), E('o', 'agg', 'out')] },
  { w: 700, h: 185, nodes: [N('in', 55, 140, 'Input', 'io'), N('chat', 350, 140, 'Shared conversation', 'hub'), N('b', 185, 40, 'Bolt · Reviewer', 'a0'), N('n', 350, 40, 'Nova · Chat manager', 'a1'), N('p', 520, 40, 'Pixel · Contributor', 'a2'), N('out', 630, 140, 'Final response', 'io')],
    edges: [E('i', 'in', 'chat'), E('cb', 'chat', 'b', 'bi'), E('cn', 'chat', 'n', 'bi', 'moderates'), E('cp', 'chat', 'p', 'bi'), E('o', 'chat', 'out')] },
  { w: 700, h: 200, nodes: [N('in', 55, 100, 'Input', 'io'), N('b', 195, 100, 'Bolt · Triage', 'a0'), N('n', 420, 40, 'Nova · Data specialist', 'a1'), N('p', 420, 160, 'Pixel · Reporting specialist', 'a2'), N('out', 640, 100, 'Output', 'io')],
    edges: [E('e0', 'in', 'b'), E('h1', 'b', 'n', 'flow', 'hand off'), E('h2', 'b', 'p', 'flow', 'hand off'), E('h3', 'n', 'p', 'flow', 'hand off again'), E('o1', 'n', 'out'), E('o2', 'p', 'out')] },
  { w: 700, h: 215, nodes: [N('obj', 55, 120, 'Objective', 'io'), N('mgr', 200, 120, 'Nova · Manager', 'a1'), N('led', 200, 35, 'Task ledger', 'hub'), N('b', 395, 60, 'Bolt · Research', 'a0'), N('p', 395, 180, 'Pixel · Build', 'a2'), N('dec', 540, 120, 'Goal met?', 'dec'), N('out', 662, 120, 'Output', 'io')],
    edges: [E('o0', 'obj', 'mgr'), E('pl', 'mgr', 'led', 'bi', 'plan'), E('db', 'mgr', 'b', 'bi', 'delegate'), E('dp', 'mgr', 'p', 'bi', 'delegate'), E('ev', 'mgr', 'dec', 'flow', 'evaluate'), E('rp', 'dec', 'led', 'fb', 'no · re-plan', 110), E('ok', 'dec', 'out', 'yes', 'yes')] },

  { w: 700, h: 205, nodes: [N('in', 55, 110, 'Input', 'io'), N('ag', 300, 110, 'Nova · AI agent', 'a1'), N('t1', 175, 32, 'Web search', 'tool'), N('t2', 430, 32, 'Knowledge base', 'tool'), N('t3', 300, 185, 'CRM API', 'tool'), N('out', 640, 110, 'Output', 'io')],
    edges: [E('i', 'in', 'ag'), E('k1', 'ag', 't1', 'bi'), E('k2', 'ag', 't2', 'bi'), E('k3', 'ag', 't3', 'bi'), E('o', 'ag', 'out')] },
  { w: 700, h: 200, nodes: [N('in', 55, 100, 'Input', 'io'), N('sup', 225, 100, 'Nova · Supervisor', 'a1'), N('w1', 470, 40, 'Bolt · Research worker', 'a0'), N('w2', 470, 160, 'Pixel · Writing worker', 'a2'), N('out', 655, 100, 'Output', 'io')],
    edges: [E('i', 'in', 'sup'), E('d1', 'sup', 'w1', 'bi', 'task ⇄ result'), E('d2', 'sup', 'w2', 'bi', 'task ⇄ result'), E('o', 'sup', 'out')] },
  { w: 700, h: 215, nodes: [N('in', 60, 32, 'Input', 'io'), N('root', 300, 32, 'Nova · Root supervisor', 'a1'), N('out', 560, 32, 'Output', 'io'), N('l1', 175, 108, 'Bolt · Data lead', 'a0'), N('l2', 440, 108, 'Pixel · Reporting lead', 'a2'), N('w1', 80, 185, 'Ingest worker', 'agent'), N('w2', 235, 185, 'Quality worker', 'agent'), N('w3', 380, 185, 'Chart worker', 'agent'), N('w4', 530, 185, 'Writer worker', 'agent')],
    edges: [E('i', 'in', 'root'), E('r1', 'root', 'l1', 'bi'), E('r2', 'root', 'l2', 'bi'), E('a1', 'l1', 'w1', 'bi'), E('a2', 'l1', 'w2', 'bi'), E('a3', 'l2', 'w3', 'bi'), E('a4', 'l2', 'w4', 'bi'), E('o', 'root', 'out')] },
  { w: 700, h: 200, nodes: [N('in', 55, 100, 'Input', 'io'), N('rt', 200, 100, 'Router', 'dec'), N('b', 425, 40, 'Bolt · Billing agent', 'a0'), N('n', 425, 100, 'Nova · Tech support', 'a1'), N('p', 425, 160, 'Pixel · Sales agent', 'a2'), N('out', 640, 100, 'Output', 'io')],
    edges: [E('i', 'in', 'rt'), E('rb', 'rt', 'b', 'cond', 'billing'), E('rn', 'rt', 'n', 'cond', 'technical'), E('rp', 'rt', 'p', 'cond', 'sales'), E('ob', 'b', 'out'), E('on', 'n', 'out'), E('op', 'p', 'out')] },
  { w: 700, h: 205, nodes: [N('in', 55, 105, 'Input', 'io'), N('b', 215, 45, 'Bolt · Research peer', 'a0'), N('n', 480, 45, 'Nova · Analyst peer', 'a1'), N('p', 345, 165, 'Pixel · Writer peer', 'a2'), N('out', 640, 140, 'Output', 'io')],
    edges: [E('i', 'in', 'b'), E('bn', 'b', 'n', 'bi'), E('bp', 'b', 'p', 'bi'), E('np', 'n', 'p', 'bi'), E('on', 'n', 'out'), E('op', 'p', 'out')] },
  { w: 700, h: 170, nodes: [N('in', 55, 70, 'Input', 'io'), N('pl', 195, 70, 'Nova · Planner', 'a1'), N('plan', 355, 70, 'Execution plan', 'hub'), N('ex', 515, 70, 'Pixel · Executor', 'a2'), N('out', 645, 70, 'Output', 'io')],
    edges: [E('i', 'in', 'pl'), E('mk', 'pl', 'plan', 'flow', 'writes'), E('rd', 'plan', 'ex', 'flow', 'runs'), E('o', 'ex', 'out'), E('fb', 'ex', 'pl', 'fb', 're-plan request', -75)] },

  { w: 720, h: 175, nodes: [N('in', 55, 70, 'Input', 'io'), N('gen', 182, 70, 'Nova · Generator', 'a1'), N('ev', 345, 70, 'Pixel · Evaluator', 'a2'), N('dec', 505, 70, 'Quality OK?', 'dec'), N('out', 662, 70, 'Final output', 'io')],
    edges: [E('i', 'in', 'gen'), E('g', 'gen', 'ev'), E('c', 'ev', 'dec', 'flow', 'score'), E('pass', 'dec', 'out', 'yes', 'pass'), E('fail', 'dec', 'gen', 'fb', 'fail · feedback', -80)] },
  { w: 710, h: 205, nodes: [N('in', 55, 70, 'Input', 'io'), N('mk', 185, 70, 'Bolt · Maker', 'a0'), N('ck', 345, 70, 'Pixel · Checker', 'a2'), N('dec', 495, 70, 'Meets rules?', 'dec'), N('out', 660, 70, 'Output', 'io'), N('end', 495, 175, 'Terminate', 'end')],
    edges: [E('i', 'in', 'mk'), E('sub', 'mk', 'ck', 'flow', 'submits'), E('v', 'ck', 'dec'), E('ok', 'dec', 'out', 'yes', 'approved'), E('rw', 'dec', 'mk', 'fb', 'rework', 70), E('rj', 'dec', 'end', 'stop', 'rejected')] },
  { w: 720, h: 205, box: [118, 22, 452, 175, 'Nova · one agent'], nodes: [N('in', 52, 70, 'Input', 'io'), N('gen', 185, 70, 'Generate', 'a1'), N('rev', 330, 70, 'Self-review', 'a1'), N('dec', 485, 70, 'Good enough?', 'dec'), N('ref', 405, 160, 'Refine', 'a1'), N('out', 655, 70, 'Output', 'io')],
    edges: [E('i', 'in', 'gen'), E('g1', 'gen', 'rev'), E('c', 'rev', 'dec', 'flow', 'critique'), E('ok', 'dec', 'out', 'yes', 'yes'), E('no', 'dec', 'ref', 'fb', 'no'), E('rr', 'ref', 'rev', 'fb', 're-review')] },
  { w: 720, h: 225, nodes: [N('in', 50, 120, 'Input', 'io'), N('rs', 170, 120, 'Reason', 'a1'), N('act', 320, 120, 'Act · use tool', 'a1'), N('tool', 320, 35, 'Analytics API', 'tool'), N('obs', 470, 120, 'Observe', 'a1'), N('dec', 605, 120, 'Done?', 'dec'), N('out', 605, 200, 'Output', 'io')],
    edges: [E('i', 'in', 'rs'), E('ra', 'rs', 'act'), E('at', 'act', 'tool', 'bi'), E('ao', 'act', 'obs'), E('od', 'obs', 'dec'), E('no', 'dec', 'rs', 'fb', 'no · reason again', -90), E('yes', 'dec', 'out', 'yes', 'yes')] },

  { w: 700, h: 195, nodes: [N('in', 55, 97, 'Input', 'io'), N('b', 255, 35, 'Bolt · Voter', 'a0'), N('n', 255, 97, 'Nova · Voter', 'a1'), N('p', 255, 160, 'Pixel · Voter', 'a2'), N('vote', 460, 97, 'Majority vote', 'hub'), N('out', 630, 97, 'Final decision', 'io')],
    edges: [E('s0', 'in', 'b'), E('s1', 'in', 'n'), E('s2', 'in', 'p'), E('v0', 'b', 'vote', 'flow', 'A'), E('v1', 'n', 'vote', 'flow', 'B'), E('v2', 'p', 'vote', 'flow', 'A'), E('o', 'vote', 'out')] },
  { w: 700, h: 200, nodes: [N('in', 55, 50, 'Input', 'io'), N('b', 205, 50, 'Bolt · For', 'a0'), N('p', 495, 50, 'Pixel · Against', 'a2'), N('jd', 350, 150, 'Nova · Judge', 'a1'), N('out', 560, 150, 'Final decision', 'io')],
    edges: [E('i', 'in', 'b'), E('ab', 'b', 'p', 'bi', 'argue ⇄ rebut'), E('jb', 'b', 'jd'), E('jp', 'p', 'jd'), E('o', 'jd', 'out')] },

  { w: 710, h: 215, nodes: [N('ev1', 85, 45, 'Order created', 'event'), N('ev2', 85, 170, 'Nightly schedule', 'event'), N('bus', 265, 107, 'Event bus', 'hub'), N('b', 460, 40, 'Bolt · Order agent', 'a0'), N('n', 460, 107, 'Nova · Report agent', 'a1'), N('p', 460, 175, 'Pixel · Notify agent', 'a2'), N('out', 640, 107, 'Actions & results', 'io')],
    edges: [E('e1', 'ev1', 'bus'), E('e2', 'ev2', 'bus'), E('sb', 'bus', 'b', 'async', 'orders'), E('sn', 'bus', 'n', 'async', 'schedule'), E('sp', 'bus', 'p', 'async', 'orders'), E('ob', 'b', 'out'), E('on', 'n', 'out'), E('op', 'p', 'out')] },
  { w: 720, h: 205, nodes: [N('in', 50, 75, 'Input', 'io'), N('ag', 178, 75, 'Nova · AI agent', 'a1'), N('hr', 340, 75, 'Human review', 'human'), N('ex', 528, 75, 'Pixel · Execute action', 'a2'), N('out', 680, 75, 'Output', 'io'), N('end', 340, 175, 'Terminate', 'end')],
    edges: [E('i', 'in', 'ag'), E('sub', 'ag', 'hr', 'flow', 'proposes'), E('ok', 'hr', 'ex', 'yes', 'approved'), E('rv', 'hr', 'ag', 'fb', 'revise', 55), E('rj', 'hr', 'end', 'stop', 'rejected'), E('o', 'ex', 'out')] },
  { w: 820, h: 215, nodes: [N('in', 40, 105, 'Input', 'io'), N('sup', 165, 105, 'Nova · Supervisor', 'a1'), N('b', 320, 45, 'Bolt · Research', 'a0'), N('p', 320, 165, 'Pixel · Analysis', 'a2'), N('agg', 455, 105, 'Aggregate', 'hub'), N('ev', 590, 105, 'Nova · Evaluator', 'a1'), N('hr', 755, 105, 'Human approval', 'human'), N('out', 755, 190, 'Output', 'io')],
    edges: [E('i', 'in', 'sup'), E('d1', 'sup', 'b'), E('d2', 'sup', 'p'), E('m1', 'b', 'agg'), E('m2', 'p', 'agg'), E('e', 'agg', 'ev'), E('pass', 'ev', 'hr', 'yes', 'pass'), E('rw', 'hr', 'ev', 'fb', 'changes', -62), E('o', 'hr', 'out', 'yes', 'approved')] },
];

/** The diagram of a pattern, by pattern id. */
export const diagramFor = (id: string) => DIAGRAMS[patternCatalog.findIndex(p => p.id === id)];

// Phones: the same diagram laid out top to bottom. Steps (clusters of x) become rows and parallel branches
// (clusters of y) become up to three columns; long names wrap; curved loops get extra room to clear the nodes.
const VW = 350, VSTEP = 100, VPAD = 42, VFIX_STEP = 84;   // hand-tuned positions below use an 84px step; they are scaled to VSTEP
const clusterOf = (vals: number[], gap: number) => {
  const groups: number[][] = [];
  [...new Set(vals)].sort((a, b) => a - b).forEach(v => { const g = groups[groups.length - 1]; if (g && v - g[0] <= gap) g.push(v); else groups.push([v]); });
  return (v: number) => groups.findIndex(g => g.includes(v));
};
// Hand-tuned phone layouts where the automatic grid can't route a loop cleanly (index = pattern number - 1).
const VFIX: Record<number, { pos?: Record<string, [number, number]>; bend?: Record<string, number> }> = {
  4: { pos: { obj: [140, 42], mgr: [140, 126], led: [285, 126], b: [55, 210], p: [220, 210], dec: [140, 294], out: [140, 378] }, bend: { rp: 150 } },
  2: { pos: { in: [175, 42], chat: [175, 126], out: [298, 126], b: [58, 226], n: [175, 226], p: [292, 226] } },
  7: { pos: { in: [175, 42], root: [175, 126], out: [298, 126], l1: [92, 214], l2: [258, 214], w1: [44, 302], w2: [132, 302], w3: [218, 302], w4: [306, 302] } },
  9: { pos: { in: [175, 42], b: [175, 126], n: [68, 212], p: [282, 212], out: [175, 298] } },
  13: { pos: { in: [140, 42], gen: [140, 126], rev: [140, 210], dec: [140, 294], ref: [282, 252], out: [140, 378] } },
  16: { pos: { in: [68, 42], b: [68, 126], p: [282, 126], jd: [175, 212], out: [175, 298] } },
  18: { bend: { rv: 150 } },
};
export const toVertical = (D: DG, idx: number): DG => {
  const fix = VFIX[idx] ?? {};
  const col = clusterOf(D.nodes.map(n => n.y), 30), row = clusterOf(D.nodes.map(n => n.x), 40);
  const C = Math.max(...D.nodes.map(n => col(n.y))) + 1, R = Math.max(...D.nodes.map(n => row(n.x))) + 1;
  const cx = (c: number) => (C === 1 ? VW / 2 : 58 + ((VW - 116) * c) / (C - 1));
  const fy = (y: number) => VPAD + ((y - VPAD) * VSTEP) / VFIX_STEP;
  const nodes = D.nodes.map(n => { const f = fix.pos?.[n.id]; return { ...n, x: f ? f[0] : cx(col(n.y)), y: f ? fy(f[1]) : VPAD + row(n.x) * VSTEP }; });
  let box: DG['box'];
  if (D.box) {
    const [bx, by, bw, bh, t] = D.box;
    const inBox = nodes.filter((_, k) => { const o = D.nodes[k]; return o.x >= bx && o.x <= bx + bw && o.y >= by && o.y <= by + bh; });
    const ys = inBox.map(n => n.y), xs = inBox.map(n => n.x);
    const x0 = Math.max(4, Math.min(...xs) - 92), x1 = Math.min(VW - 4, Math.max(...xs) + 92);
    box = [x0, Math.min(...ys) - 48, x1 - x0, Math.max(...ys) - Math.min(...ys) + 80, t];
  }
  const h = Math.max(VPAD * 2 + (R - 1) * VSTEP, ...nodes.map(n => n.y + VPAD));
  return { w: VW, h, nodes, edges: D.edges.map(e => ({ ...e, bend: fix.bend?.[e.id] ?? e.bend * 1.5 })), box };
};
// Split a node name for the vertical layout: at " · " first, then at the space nearest the middle of long lines.
const wrapName = (t: string) => t.split(' · ').flatMap(line => {
  if (line.length <= 11 || !line.includes(' ')) return [line];
  const mid = line.length / 2; let at = -1;
  [...line].forEach((ch, k) => { if (ch === ' ' && (at < 0 || Math.abs(k - mid) < Math.abs(at - mid))) at = k; });
  return [line.slice(0, at), line.slice(at + 1)];
});
// Notes under a box name: one line, or two when longer than about 18 characters (split at the middle space).
const wrapNote = (t: string) => {
  if (t.length <= 18 || !t.includes(' ')) return [t];
  const mid = t.length / 2; let at = -1;
  [...t].forEach((ch, k) => { if (ch === ' ' && (at < 0 || Math.abs(k - mid) < Math.abs(at - mid))) at = k; });
  return [t.slice(0, at), t.slice(at + 1)];
};
// Wide layout: rows spread out a little to make room for the notes.
const SPREAD = 1.3;
const spread = (D: DG): DG => ({ ...D, h: Math.round(D.h * SPREAD), nodes: D.nodes.map(n => ({ ...n, y: Math.round(n.y * SPREAD) })),
  box: D.box ? [D.box[0], Math.round(D.box[1] * SPREAD), D.box[2], Math.round(D.box[3] * SPREAD), D.box[4]] : undefined });
const nodeSize = (n: DN) => (n.k === 'dec' ? { w: n.t.length * 6.6 + 44, h: 44, dec: true } : { w: Math.max(56, n.t.length * 6.4 + 24), h: 30, dec: false });

const SVGNS = 'http://www.w3.org/2000/svg';
export const svgEl = (tag: string, attrs: Record<string, string | number>, parent?: Element) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs) el.setAttribute(k, String(attrs[k]));
  parent?.appendChild(el);
  return el as SVGGraphicsElement;
};
export type DEdge = { el: SVGPathElement; len: number; g: SVGGElement; a: string; b: string; k: EK };
export type Drawn = { edges: Map<string, DEdge>; nodes: Map<string, SVGGElement>; tokenLayer: SVGGElement; w: number; h: number };
let uid = 0;
/** Draw a diagram into an <svg> (replacing its content). `vertical` uses the phone layout of pattern `idx`.
 *  Arrow markers get ids unique to this svg, so several diagrams can share a page. */
export function drawDiagram(svg: SVGSVGElement, idx: number, vertical: boolean, label: string): Drawn {
  const mk = svgEl;
  const D = vertical ? toVertical(DIAGRAMS[idx], idx) : spread(DIAGRAMS[idx]);
  const notes = NODE_NOTES[patternCatalog[idx]?.id] ?? {};
  const mid = `ag-m${++uid}`;
  const edgesOut = new Map<string, DEdge>(), nodesOut = new Map<string, SVGGElement>();
  svg.classList.toggle('is-v', vertical);
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${D.w} ${D.h}`);
  svg.style.setProperty('--dw', `${D.w}px`);
  svg.setAttribute('aria-label', label);
  const defs = mk('defs', {}, svg);
  ([['flow', '#5cc4ff'], ['fb', '#ffc857'], ['yes', '#3ddc97'], ['stop', '#ff6b6b']] as const).forEach(([id, col]) => {
    const m = mk('marker', { id: `${mid}-${id}`, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
    mk('path', { d: 'M1 1 L9 5 L1 9 z', fill: col }, m);
  });
  if (D.box) {
    const [x, y, w, h, t] = D.box;
    mk('rect', { x, y, width: w, height: h, rx: 14, class: 'ag-d-box' }, svg);
    mk('text', { x: x + 14, y: y + 17, class: 'ag-d-boxlabel' }, svg).textContent = t;
  }
  const edgeLayer = mk('g', { class: 'ag-d-edges' }, svg), nodeLayer = mk('g', { class: 'ag-d-nodes' }, svg), labelLayer = mk('g', { class: 'ag-d-elabels' }, svg);
  const tokenLayer = mk('g', { class: 'ag-d-tokens' }, svg) as SVGGElement;
  const size = new Map<string, { w: number; h: number; dec: boolean }>();
  D.nodes.forEach(n => {
    const g = mk('g', { class: `ag-d-node k-${n.k}`, transform: `translate(${n.x} ${n.y})` }, nodeLayer) as SVGGElement;
    const lines = vertical && n.k !== 'dec' ? wrapName(n.t) : [n.t];
    // Phones: rows of 'other agent' boxes (hierarchical workers) are too narrow for a note; their names say what they do.
    const note = n.k === 'dec' || (vertical && n.k === 'agent') ? [] : notes[n.id] ? wrapNote(notes[n.id]) : [];
    const blockH = lines.length * 13 + (note.length ? note.length * 12 + 3 : 0), top = -blockH / 2;
    const text = mk('text', { y: (top + 10.5).toFixed(1) }, g) as SVGTextElement;
    if (lines.length === 1) text.textContent = n.t;
    else lines.forEach((ln, k) => { const ts = mk('tspan', { x: 0, dy: k ? 13 : 0 }, text); ts.textContent = ln; });
    const sub = note.length ? mk('text', { y: (top + lines.length * 13 + 12).toFixed(1), class: 'ag-d-note' }, g) as SVGTextElement : null;
    note.forEach((ln, k) => { const ts = mk('tspan', { x: 0, dy: k ? 12 : 0 }, sub!); ts.textContent = ln; });
    const est = nodeSize(n);
    const widths = [...(lines.length === 1 ? [text] : text.querySelectorAll('tspan')), ...(sub ? sub.querySelectorAll('tspan') : [])]
      .map(t => (t as SVGTextContentElement).getComputedTextLength());
    const measured = Math.max(0, ...widths);
    const base = lines.length > 1 || note.length ? { ...est, h: blockH + 13 } : est;
    const s = measured ? (base.dec ? { ...base, w: measured + 46 } : { ...base, w: Math.max(56, measured + 24) }) : base;
    size.set(n.id, s);
    g.insertBefore(s.dec ? mk('polygon', { points: `0 ${-s.h / 2} ${s.w / 2} 0 0 ${s.h / 2} ${-s.w / 2} 0` }) : mk('rect', { x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, rx: ['io', 'hub', 'end', 'event'].includes(n.k) ? s.h / 2 : 8 }), text);
    nodesOut.set(n.id, g);
  });
  const byId = new Map(D.nodes.map(n => [n.id, n]));
  const inside = (n: DN, x: number, y: number) => {
    const s = size.get(n.id)!, dx = Math.abs(x - n.x), dy = Math.abs(y - n.y);
    return s.dec ? dx / (s.w / 2 + 4) + dy / (s.h / 2 + 4) <= 1 : dx <= s.w / 2 + 4 && dy <= s.h / 2 + 4;
  };
  D.edges.forEach(e => {
    const A = byId.get(e.a)!, B = byId.get(e.b)!;
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
    const cx = (A.x + B.x) / 2 - (dy / L) * e.bend, cy = (A.y + B.y) / 2 + (dx / L) * e.bend;     // quadratic control point
    const bez = (t: number): [number, number] => { const u = 1 - t; return [u * u * A.x + 2 * u * t * cx + t * t * B.x, u * u * A.y + 2 * u * t * cy + t * t * B.y]; };
    const exit = (n: DN, lo: number, hi: number) => {                       // bisect where the curve crosses the node outline
      for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (inside(n, ...bez(m))) lo = m; else hi = m; }
      return hi;
    };
    const t0 = exit(A, 0, 0.5), t1 = exit(B, 1, 0.5);
    const seg = Array.from({ length: 41 }, (_, k) => bez(t0 + (t1 - t0) * (k / 40)));
    const g = mk('g', { class: `ag-d-edge k-${e.k}` }, edgeLayer) as SVGGElement;
    const marker = e.k === 'fb' || e.k === 'yes' || e.k === 'stop' ? e.k : 'flow';
    const attrs: Record<string, string> = { d: 'M' + seg.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L'), 'marker-end': `url(#${mid}-${marker})` };
    if (e.k === 'bi') attrs['marker-start'] = `url(#${mid}-${marker})`;
    const path = mk('path', attrs, g) as SVGPathElement;
    if (e.label) {
      const m = seg[20];
      const lbl = mk('text', { x: m[0].toFixed(1), y: (m[1] - 7).toFixed(1), class: `ag-d-elabel k-${e.k}` }, labelLayer) as SVGTextElement;
      lbl.textContent = e.label;
      // Vertical layout: labels of up/down arrows sit beside the arrow (outside a curve), never across it.
      if (vertical && (e.bend || Math.abs(dy) > Math.abs(dx))) {
        const chordX = (A.x + B.x) / 2, len = lbl.getComputedTextLength();
        let right = e.bend ? m[0] >= chordX : true;
        if (right && m[0] + 8 + len > D.w - 2) right = false;
        if (!right && m[0] - 8 - len < 2) right = true;
        lbl.setAttribute('x', (m[0] + (right ? 8 : -8)).toFixed(1)); lbl.setAttribute('y', (m[1] + 4).toFixed(1));
        lbl.style.textAnchor = right ? 'start' : 'end';
      }
    }
    edgesOut.set(e.id, { el: path, len: path.getTotalLength(), g, a: e.a, b: e.b, k: e.k });
  });
  // Taller boxes can reach past the bottom edge: grow the drawing to fit.
  const h = Math.ceil(Math.max(D.h, ...D.nodes.map(n => n.y + size.get(n.id)!.h / 2 + 8)));
  if (h !== D.h) svg.setAttribute('viewBox', `0 0 ${D.w} ${h}`);
  return { edges: edgesOut, nodes: nodesOut, tokenLayer, w: D.w, h };
}

/** Structural traits read from a diagram (used to point out architectural differences in comparisons). */
export function diagramTraits(id: string) {
  const D = diagramFor(id);
  // An agent is identified by its robot (a0/a1/a2 = Bolt/Nova/Pixel), so one agent's several steps (ReAct's reason, act
  // and observe; Reflection's generate, review and refine) count once. Other agents ('agent') count by name.
  const agents = new Set(D.nodes.filter(n => n.k === 'a0' || n.k === 'a1' || n.k === 'a2' || n.k === 'agent').map(n => (n.k === 'agent' ? n.t : n.k)));
  return {
    agents: agents.size,                                                       // distinct agents (one agent's stages count once)
    loop: D.edges.some(e => e.k === 'fb'),                                     // feedback / retry loop
    decision: D.nodes.some(n => n.k === 'dec' || n.k === 'human') || D.edges.some(e => e.k === 'cond'),   // a person's approve / reject counts
    human: D.nodes.some(n => n.k === 'human'),                                 // explicit human gate
    async: D.edges.some(e => e.k === 'async'),                                 // event subscriptions
    tools: D.nodes.some(n => n.k === 'tool'),
    terminate: D.nodes.some(n => n.k === 'end'),                               // explicit reject / terminate path
  };
}
