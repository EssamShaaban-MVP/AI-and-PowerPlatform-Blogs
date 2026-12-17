// Build-time preparation of the Technology Ecosystem: lays out every diagram with ELK (elkjs runs in the build only,
// visitors download positions, not the layout engine) and resolves each technology's icon, related site content
// and related technologies. The result is plain JSON passed to the React island (src/components/tech/).
import ELK from 'elkjs/lib/elk.bundled.js';
import { DIAGRAMS, ECOSYSTEMS, TECH, ICON_TERMS, iconFor, iconPacks, techById, type DiagramDef } from '../data/tech-ecosystem';
import { availableTools } from '../data/tools';

export const NODE_SIZE = { primary: { w: 128, h: 112 }, secondary: { w: 112, h: 92 }, capability: { w: 204, h: 60 } } as const;
const GROUP_PAD = { top: 44, side: 16, bottom: 16 };
export const COL_HEAD = 56;   // column layout: room for a two-line layer title

export type TechView = {
  id: string; name: string; category: string; ecosystem: string; ecosystemName: string;
  iconPath: string | null; iconSource: string | null; iconUsageTerms: string | null; iconConcept: boolean;
  parentName: string | null; status: string | null;
  description: string; capabilities: string[]; useCases: string[]; documentationUrl: string;
  relatedTechnologies: string[];
  relatedArticles: { title: string; url: string }[];
  relatedTools: { name: string; url: string }[];
  experienceStatus: 'articles' | 'tools' | 'articles-and-tools' | 'none';
};
export type FlowNode = {
  id: string; kind: 'group' | 'tech'; techId?: string; title?: string; size?: 'primary' | 'secondary' | 'capability';
  parentId?: string; x: number; y: number; w: number; h: number; layer: string;
};
export type FlowLayout = { width: number; height: number; nodes: FlowNode[] };
export type FlowDiagram = { id: string; title: string; summary: string; layouts: { rows: FlowLayout; cols: FlowLayout }; edges: { id: string; source: string; target: string; label?: string }[] };

type Post = { id: string; data: { title: string; tags: string[]; date: Date } };

export function buildTechViews(posts: Post[], base: string): Record<string, TechView> {
  const neighbours = new Map<string, Set<string>>();
  for (const d of DIAGRAMS) for (const [a, b] of d.edges) {
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    if (!neighbours.has(b)) neighbours.set(b, new Set());
    neighbours.get(a)!.add(b); neighbours.get(b)!.add(a);
  }
  const ecoName = (id: string) => ECOSYSTEMS.find(e => e.id === id)?.name ?? id;
  const out: Record<string, TechView> = {};
  for (const t of TECH) {
    const icon = iconFor(t.id);
    const tags = new Set(t.articleTags ?? []);
    const articles = posts.filter(p => p.data.tags.some(tag => tags.has(tag)))
      .sort((a, b) => +b.data.date - +a.data.date).slice(0, 6)
      .map(p => ({ title: p.data.title, url: `${base}/blog/${p.id}/` }));
    const tools = (t.relatedTools ?? []).map(id => availableTools.find(x => x.id === id)).filter(Boolean)
      .map(x => ({ name: x!.name, url: `${base}/tools/${x!.slug}/` }));
    const related = [...new Set([...(neighbours.get(t.id) ?? []), ...(t.related ?? [])])].filter(id => id !== t.id && techById.has(id));
    out[t.id] = {
      id: t.id, name: t.name, category: t.category, ecosystem: t.ecosystem, ecosystemName: ecoName(t.ecosystem),
      iconPath: icon ? base + icon.path : null,
      iconSource: icon ? `${iconPacks[icon.pack].name} — ${iconPacks[icon.pack].page}` : null,
      iconUsageTerms: icon ? ICON_TERMS[iconPacks[icon.pack].terms] : null,
      iconConcept: !!(icon && iconPacks[icon.pack].concept),
      parentName: t.parent ? capName(techById.get(t.parent)?.name) : null, status: t.status ?? null,
      description: t.description, capabilities: t.capabilities, useCases: t.useCases, documentationUrl: t.documentationUrl,
      relatedTechnologies: related, relatedArticles: articles, relatedTools: tools,
      experienceStatus: articles.length && tools.length ? 'articles-and-tools' : articles.length ? 'articles' : tools.length ? 'tools' : 'none',
    };
  }
  return out;
}

// The product a feature belongs to, as its card caption: "Microsoft " is dropped so it fits ("Copilot Studio · Skills").
const capName = (name?: string) => name ? name.replace(/^Microsoft (?=[A-Za-z])/, '') : null;

const elk = new ELK();
// A feature of another technology (Skills, Hooks, Toolbox tools...) is drawn as a compact "Product · Feature" card.
const sizeOf = (techId: string, secondary: boolean): 'primary' | 'secondary' | 'capability' =>
  techById.get(techId)?.parent ? 'capability' : secondary ? 'secondary' : 'primary';

// ELK orders the technologies inside each layer to reduce crossings: every node gets its layer as a partition and
// only connections between different layers are given to ELK, so a layer never splits. Two arrangements are built:
// layers as columns (left to right, for wide screens) and layers as rows (top to bottom, for phones).
async function orderWithinLayers(d: DiagramDef, direction: 'RIGHT' | 'DOWN', layerOf: Map<string, number>, sizeById: Map<string, keyof typeof NODE_SIZE>) {
  const children = [...layerOf.keys()].map(id => ({
    id, width: NODE_SIZE[sizeById.get(id)!].w, height: NODE_SIZE[sizeById.get(id)!].h,
    layoutOptions: { 'elk.partitioning.partition': String(layerOf.get(id)) },
  }));
  const edges = d.edges.filter(([a, b]) => layerOf.get(a) !== layerOf.get(b))
    .map(([a, b], i) => (layerOf.get(a)! < layerOf.get(b)! ? { id: `l${i}`, sources: [a], targets: [b] } : { id: `l${i}`, sources: [b], targets: [a] }));
  const g = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': direction, 'elk.partitioning.activate': 'true',
      'elk.spacing.nodeNode': '20', 'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children, edges,
  });
  const pos = new Map(g.children!.map(c => [c.id, direction === 'DOWN' ? c.x ?? 0 : c.y ?? 0]));
  return d.layers.map((l, i) => {
    const ids = [...layerOf.keys()].filter(id => layerOf.get(id) === i).sort((a, b) => pos.get(a)! - pos.get(b)!);
    if (!l.lead) return ids;
    const pinned = l.nodes.slice(0, l.lead === true ? 1 : l.lead).map(n => (Array.isArray(n) ? n[0] : n));
    return [...pinned, ...ids.filter(id => !pinned.includes(id))];
  });
}

export async function layoutDiagram(d: DiagramDef): Promise<FlowDiagram> {
  const layerOf = new Map<string, number>();
  const sizeById = new Map<string, keyof typeof NODE_SIZE>();
  d.layers.forEach((l, i) => l.nodes.forEach(n => {
    const [techId, sec] = Array.isArray(n) ? [n[0], true] : [n, false];
    layerOf.set(techId, i); sizeById.set(techId, sizeOf(techId, sec));
  }));
  const S = (id: string) => NODE_SIZE[sizeById.get(id)!];
  const GAP = 20;

  // Rows: each layer a full-width band, its technologies side by side.
  const rowOrder = await orderWithinLayers(d, 'DOWN', layerOf, sizeById);
  const rowW = rowOrder.map(ids => ids.reduce((s, id) => s + S(id).w, 0) + (ids.length - 1) * GAP);
  const inner = Math.max(...rowW), rowsWidth = inner + GROUP_PAD.side * 2;
  const rows: FlowNode[] = [];
  let y = 0;
  rowOrder.forEach((ids, i) => {
    const l = d.layers[i], gid = `g__${l.id}`, h = Math.max(...ids.map(id => S(id).h)), gh = GROUP_PAD.top + h + GROUP_PAD.bottom;
    rows.push({ id: gid, kind: 'group', title: l.title, layer: l.id, x: 0, y, w: rowsWidth, h: gh });
    let x = GROUP_PAD.side + (inner - rowW[i]) / 2;
    for (const id of ids) {
      rows.push({ id: `${l.id}__${id}`, kind: 'tech', techId: id, size: sizeById.get(id)!, parentId: gid, layer: l.id, x, y: GROUP_PAD.top + (h - S(id).h) / 2, w: S(id).w, h: S(id).h });
      x += S(id).w + GAP;
    }
    y += gh + 36;
  });

  // Columns: each layer a column, its technologies stacked; all columns share the tallest column's height.
  const colOrder = await orderWithinLayers(d, 'RIGHT', layerOf, sizeById);
  const colH = colOrder.map(ids => ids.reduce((s, id) => s + S(id).h, 0) + (ids.length - 1) * GAP);
  const innerH = Math.max(...colH), colsHeight = COL_HEAD + innerH + GROUP_PAD.bottom;
  const cols: FlowNode[] = [];
  let x = 0;
  colOrder.forEach((ids, i) => {
    const l = d.layers[i], gid = `g__${l.id}`, w = Math.max(...ids.map(id => S(id).w)), gw = Math.max(w + GROUP_PAD.side * 2, 168); // wide enough for its title
    cols.push({ id: gid, kind: 'group', title: l.title, layer: l.id, x, y: 0, w: gw, h: colsHeight });
    let cy = COL_HEAD + (innerH - colH[i]) / 2;
    for (const id of ids) {
      cols.push({ id: `${l.id}__${id}`, kind: 'tech', techId: id, size: sizeById.get(id)!, parentId: gid, layer: l.id, x: (gw - S(id).w) / 2, y: cy, w: S(id).w, h: S(id).h });
      cy += S(id).h + GAP;
    }
    x += gw + 44;
  });

  const edges = d.edges.map(([a, b, label], i) => ({ id: `e${i}`, source: `${d.layers[layerOf.get(a)!].id}__${a}`, target: `${d.layers[layerOf.get(b)!].id}__${b}`, label }));
  return { id: d.id, title: d.title, summary: d.summary, edges,
    layouts: { rows: { width: rowsWidth, height: y - 36, nodes: rows }, cols: { width: x - 44, height: colsHeight, nodes: cols } } };
}

// Every architecture by id, title and number of technologies: the explorer's "Show architecture" list.
export type Architecture = { id: string; title: string; count: number };
export const ARCHITECTURES: Architecture[] = DIAGRAMS.map(d => ({ id: d.id, title: d.title,
  count: new Set(d.layers.flatMap(l => l.nodes.map(n => (Array.isArray(n) ? n[0] : n)))).size }));

export const layoutAll = () => Promise.all(DIAGRAMS.map(layoutDiagram));
