// Renders an ArchitectureCard workflow as an inline SVG from structured data (never from model-generated markup).
// The structure is validated again here; labels are set with textContent. Layout: one column of steps, forward
// arrows between consecutive steps, and loop arrows (revise / reject) drawn on the right.
import type { ArchitectureCard } from './protocol';

const NS = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

export function validWorkflow(w: ArchitectureCard['workflow']): boolean {
  if (!w || !Array.isArray(w.nodes) || !Array.isArray(w.edges) || w.nodes.length < 2 || w.nodes.length > 10 || w.edges.length > 16) return false;
  const ids = new Set(w.nodes.map(n => n.id));
  if (ids.size !== w.nodes.length) return false;
  if (!w.nodes.every(n => typeof n.label === 'string' && n.label.length <= 48 && ['input', 'agent', 'human', 'router', 'output', 'parallel'].includes(n.kind))) return false;
  return w.edges.every(e => ids.has(e.from) && ids.has(e.to) && (!e.label || e.label.length <= 40));
}

export function workflowSvg(w: ArchitectureCard['workflow'], title: string): SVGSVGElement | null {
  if (!validWorkflow(w)) return null;
  const W = 300, boxW = 196, boxH = 34, gap = 22, x = 16;
  const loops = w.edges.filter(e => e.loop);
  const H = w.nodes.length * (boxH + gap) - gap + 16;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', class: 'as-flow' });
  const t = svg('title'); t.textContent = title; root.append(t);
  const defs = svg('defs');
  const marker = svg('marker', { id: 'as-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  marker.append(svg('path', { d: 'M0 0L10 5L0 10z', class: 'as-flow-head' }));
  defs.append(marker); root.append(defs);
  const pos = new Map(w.nodes.map((n, i) => [n.id, { y: 8 + i * (boxH + gap), i }]));
  // forward edges
  for (const e of w.edges.filter(e => !e.loop)) {
    const a = pos.get(e.from)!, b = pos.get(e.to)!;
    root.append(svg('line', { x1: x + boxW / 2, y1: a.y + boxH, x2: x + boxW / 2, y2: b.y - 2, class: 'as-flow-edge', 'marker-end': 'url(#as-arrow)' }));
  }
  // loop edges, stacked to the right
  loops.forEach((e, k) => {
    const a = pos.get(e.from)!, b = pos.get(e.to)!;
    const x0 = x + boxW, xr = x0 + 18 + k * 14, ya = a.y + boxH / 2, yb = b.y + boxH / 2 + (a.i === b.i ? -8 : 0);
    const d = a.i === b.i ? `M${x0} ${ya}C${xr + 10} ${ya - 2},${xr + 10} ${yb - 14},${x0} ${yb - 6}` : `M${x0} ${ya}H${xr}V${yb}H${x0 + 2}`;
    root.append(svg('path', { d, class: 'as-flow-loop', fill: 'none', 'marker-end': 'url(#as-arrow)' }));
    if (e.label) {
      const lbl = svg('text', { x: xr + 4, y: (ya + yb) / 2 + 3, class: 'as-flow-loop-label' });
      lbl.textContent = e.label.split(' → ')[0];
      root.append(lbl);
    }
  });
  for (const n of w.nodes) {
    const { y } = pos.get(n.id)!;
    const g = svg('g', { class: `as-flow-node is-${n.kind}` });
    g.append(svg('rect', { x, y, width: boxW, height: boxH, rx: n.kind === 'input' || n.kind === 'output' ? 17 : 8 }));
    const tx = svg('text', { x: x + boxW / 2, y: y + boxH / 2 + 4, 'text-anchor': 'middle' });
    tx.textContent = n.label;
    g.append(tx);
    root.append(g);
  }
  return root;
}
