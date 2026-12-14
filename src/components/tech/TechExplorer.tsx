// Technology Ecosystem explorer (React island). Positions come from the build (ELK); this component only renders the
// selected diagram, so only that diagram's icons are requested. Until it hydrates, and without JavaScript, the same
// content is shown as a static, accessible list of layers and technologies.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ReactFlow, ReactFlowProvider, MarkerType, useReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './tech-explorer.css';
import type { Architecture, FlowDiagram, TechView } from '../../lib/tech-ecosystem';
import { TechNode, LayerNode, FlowEdge, type TechNodeData, type LayerNodeData, type FlowEdgeData } from './nodes';
import TechDetails from './TechDetails';
import DiagramControls from './DiagramControls';

export type ExplorerProps = {
  diagrams: FlowDiagram[]; techs: Record<string, TechView>; architectures: Architecture[];
  initial: string; mode: 'overview' | 'full'; headingLevel?: 2 | 3;
  exploreUrl?: string;   // overview: where a technology outside this diagram opens
};

const HEAD = { rows: 44, cols: 56 };   // height of a collapsed layer (its title bar) in each arrangement
const WIDE = 760;                     // frames at least this wide show layers as columns, narrower ones as rows
const nodeTypes = { tech: TechNode, layer: LayerNode };
const edgeTypes = { flow: FlowEdge };

export default function TechExplorer(props: ExplorerProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <StaticDiagram {...props} />;
  return <ReactFlowProvider><Explorer {...props} /></ReactFlowProvider>;
}

function Heading({ level, children, id }: { level: 2 | 3; children: string; id: string }) {
  return level === 2 ? <h2 id={id} className="tx-title">{children}</h2> : <h3 id={id} className="tx-title">{children}</h3>;
}

// Server-rendered (and no-JavaScript) version: the same diagram as text, in the same reserved space.
function StaticDiagram({ diagrams, techs, initial, mode, headingLevel = 3 }: ExplorerProps) {
  const d = diagrams.find(x => x.id === initial) ?? diagrams[0];
  const nodes = d.layouts.rows.nodes;
  const groups = nodes.filter(n => n.kind === 'group');
  return (
    <div className={`tx tx--${mode}`}>
      <div className="tx-intro"><Heading level={headingLevel} id={`tx-h-${mode}`}>{d.title}</Heading><p className="tx-summary">{d.summary}</p></div>
      <div className="tx-shell"><div className="tx-stage tx-static">
        {groups.map(g => (
          <div key={g.id} className="tx-static-layer">
            <p className="tx-static-title">{g.title}</p>
            <ul>{nodes.filter(n => n.parentId === g.id).map(n => <li key={n.id}>{techs[n.techId!].name}</li>)}</ul>
          </div>
        ))}
      </div></div>
    </div>
  );
}

type Rect = { x: number; y: number; w: number; h: number };

function Explorer({ diagrams, techs, architectures, initial, mode, headingLevel = 3, exploreUrl }: ExplorerProps) {
  const rf = useReactFlow();
  const shell = useRef<HTMLDivElement>(null);
  const reduced = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [diagramId, setDiagramId] = useState(() => {
    if (mode !== 'full') return initial;
    const q = new URLSearchParams(location.search).get('d');
    return diagrams.some(d => d.id === q) ? q! : initial;
  });
  const [selected, setSelected] = useState<{ techId: string; nodeId: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [roving, setRoving] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [animate, setAnimate] = useState(false);
  const [fs, setFs] = useState(false);
  const [fsFallback, setFsFallback] = useState(false);
  const [announce, setAnnounce] = useState('');
  const pendingTech = useRef<string | null>(null);
  // Read before the address is rewritten below (the sync effect drops t= until something is selected).
  const initialTech = useRef(mode === 'full' ? new URLSearchParams(location.search).get('t') : null);
  const restoreFocus = useRef<string | null>(null);

  const [orient, setOrient] = useState<'rows' | 'cols'>('cols');
  useEffect(() => {
    const el = shell.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setOrient(e.contentRect.width >= WIDE ? 'cols' : 'rows'));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const d = diagrams.find(x => x.id === diagramId) ?? diagrams[0];
  const lay = d.layouts[orient];
  const groups = useMemo(() => lay.nodes.filter(n => n.kind === 'group').sort((a, b) => (orient === 'rows' ? a.y - b.y : a.x - b.x)), [lay, orient]);

  // Layout after collapsing: a collapsed layer shrinks to its title bar; in rows, the layers below move up.
  const layout = useMemo(() => {
    const abs = new Map<string, Rect>();
    const visible: typeof lay.nodes = [];
    let shift = 0;
    const groupY = new Map<string, number>();
    for (const g of groups) {
      const isCol = collapsed.has(g.id);
      const h = isCol ? HEAD[orient] : g.h;
      groupY.set(g.id, g.y - shift);
      abs.set(g.id, { x: g.x, y: g.y - shift, w: g.w, h });
      visible.push({ ...g, y: g.y - shift, h });
      if (orient === 'rows') shift += g.h - h;
    }
    for (const n of lay.nodes) {
      if (n.kind !== 'tech' || collapsed.has(n.parentId!)) continue;
      abs.set(n.id, { x: n.x, y: groupY.get(n.parentId!)! + n.y, w: n.w, h: n.h });
      visible.push(n);
    }
    const height = Math.max(...groups.map(g => abs.get(g.id)!.y + abs.get(g.id)!.h));
    return { abs, visible, height };
  }, [lay, groups, collapsed, orient]);

  // Connections, re-pointed to a collapsed layer when an end is hidden inside it.
  const links = useMemo(() => {
    const parentOf = new Map(lay.nodes.filter(n => n.kind === 'tech').map(n => [n.id, n.parentId!]));
    const end = (id: string) => (collapsed.has(parentOf.get(id)!) ? parentOf.get(id)! : id);
    const seen = new Set<string>();
    const out: { id: string; source: string; target: string; label?: string }[] = [];
    for (const e of d.edges) {
      const s = end(e.source), t = end(e.target);
      if (s === t || seen.has(s + '>' + t)) continue;
      seen.add(s + '>' + t);
      out.push({ id: e.id, source: s, target: t, label: s === e.source && t === e.target ? e.label : undefined });
    }
    return out;
  }, [d, lay, collapsed]);

  const focusId = selected?.nodeId ?? hover;
  const neighbours = useMemo(() => {
    const set = new Set<string>();
    if (focusId) for (const l of links) { if (l.source === focusId) set.add(l.target); if (l.target === focusId) set.add(l.source); }
    return set;
  }, [links, focusId]);

  const q = query.trim().toLowerCase();
  const results = useMemo(() => !q ? [] : Object.values(techs)
    .filter(t => t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
    .map(t => ({ t, in: diagrams.filter(x => x.layouts.rows.nodes.some(n => n.techId === t.id)) }))
    .filter(r => r.in.length).slice(0, 8), [q, techs, diagrams]);

  const firstTech = layout.visible.find(n => n.kind === 'tech')?.id ?? null;
  const tabStop = roving && layout.abs.has(roving) ? roving : firstTech;

  const openTech = useCallback((techId: string, nodeId: string) => {
    setSelected(cur => (cur?.nodeId === nodeId ? null : { techId, nodeId }));
    setRoving(nodeId);
    restoreFocus.current = nodeId;
  }, []);
  const closePanel = useCallback(() => {
    setSelected(null);
    const id = restoreFocus.current;
    // Return focus to the node only if it was lost with the panel; never steal it from a control the user moved to.
    if (id) requestAnimationFrame(() => {
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected && !a.closest('.td')) return;
      shell.current?.querySelector<HTMLButtonElement>(`[data-tn="${id}"]`)?.focus();
    });
  }, []);
  const toggleLayer = useCallback((id: string) => setCollapsed(cur => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);

  // Arrow keys move between technologies in the pressed direction; Home / End jump to the first / last.
  const onArrow = useCallback((nodeId: string, e: KeyboardEvent<HTMLButtonElement>) => {
    const techNodes = layout.visible.filter(n => n.kind === 'tech');
    const centre = (id: string) => { const r = layout.abs.get(id)!; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
    let next: string | undefined;
    if (e.key === 'Home') next = techNodes[0]?.id;
    else if (e.key === 'End') next = techNodes[techNodes.length - 1]?.id;
    else {
      const dir = ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] } as Record<string, number[]>)[e.key];
      if (!dir) return;
      const c = centre(nodeId);
      let best = Infinity;
      for (const n of techNodes) {
        if (n.id === nodeId) continue;
        const p = centre(n.id), dx = p.x - c.x, dy = p.y - c.y;
        const along = dx * dir[0] + dy * dir[1], across = Math.abs(dx * dir[1] - dy * dir[0]);
        if (along <= 4) continue;
        const score = along + across * 2.5;
        if (score < best) { best = score; next = n.id; }
      }
    }
    if (!next) return;
    e.preventDefault();
    setRoving(next);
    const target = next;
    requestAnimationFrame(() => {
      shell.current?.querySelector<HTMLButtonElement>(`[data-tn="${target}"]`)?.focus({ preventScroll: true });
      const r = layout.abs.get(target)!, vp = rf.getViewport(), box = shell.current?.querySelector('.tx-stage')?.getBoundingClientRect();
      if (!box) return;
      const sx = r.x * vp.zoom + vp.x, sy = r.y * vp.zoom + vp.y;
      if (sx < 0 || sy < 0 || sx + r.w * vp.zoom > box.width || sy + r.h * vp.zoom > box.height)
        rf.setCenter(r.x + r.w / 2, r.y + r.h / 2, { zoom: vp.zoom, duration: reduced ? 0 : 250 });
    });
  }, [layout, rf, reduced]);

  const nodes: Node[] = useMemo(() => layout.visible.map(n => {
    if (n.kind === 'group') {
      const data: LayerNodeData = { title: n.title!, count: lay.nodes.filter(c => c.parentId === n.id).length, collapsed: collapsed.has(n.id), onToggle: toggleLayer };
      return { id: n.id, type: 'layer', position: { x: n.x, y: n.y }, data, width: n.w, height: n.h, draggable: false, selectable: false, focusable: false, zIndex: 0 } as Node;
    }
    const tech = techs[n.techId!];
    const state: TechNodeData['state'] = focusId
      ? (n.id === focusId ? 'active' : neighbours.has(n.id) ? 'related' : 'dim')
      : 'idle';
    const data: TechNodeData = {
      tech, size: n.size!, state, selected: selected?.nodeId === n.id,
      match: !!q && (tech.name.toLowerCase().includes(q) || tech.category.toLowerCase().includes(q)),
      tabbable: n.id === tabStop, onOpen: openTech, onHover: setHover, onArrow,
    };
    return { id: n.id, type: 'tech', parentId: n.parentId, extent: 'parent', position: { x: n.x, y: n.y }, data, width: n.w, height: n.h, draggable: false, selectable: false, focusable: false, zIndex: 5 } as Node;
  }), [layout, lay, techs, collapsed, toggleLayer, focusId, neighbours, selected, q, tabStop, openTech, onArrow]);

  const edges: Edge[] = useMemo(() => links.map(l => {
    const s = layout.abs.get(l.source)!, t = layout.abs.get(l.target)!;
    let sh: string, th: string;
    if (t.y >= s.y + s.h - 1) { sh = 's-b'; th = 't-t'; }
    else if (t.y + t.h <= s.y + 1) { sh = 's-t'; th = 't-b'; }
    else if (t.x > s.x) { sh = 's-r'; th = 't-l'; }
    else { sh = 's-l'; th = 't-r'; }
    const incident = focusId && (l.source === focusId || l.target === focusId);
    const state: FlowEdgeData['state'] = focusId ? (incident ? 'active' : 'dim') : 'idle';
    return { id: l.id, type: 'flow', source: l.source, target: l.target, sourceHandle: sh, targetHandle: th, data: { label: l.label, state },
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 }, zIndex: incident ? 3 : 2, focusable: false, selectable: false } as Edge;
  }), [links, layout, focusId]);

  const fit = useCallback((duration = 300) => requestAnimationFrame(() => rf.fitView({ padding: 0.06, duration: reduced ? 0 : duration })), [rf, reduced]);
  useEffect(() => { fit(0); }, [diagramId, fit]);
  useEffect(() => { fit(); }, [collapsed, fs, orient, fit]);

  // Selecting a technology from search or "Related technologies" in another diagram: switch, then select it.
  useEffect(() => {
    const id = pendingTech.current;
    if (!id) return;
    pendingTech.current = null;
    const n = lay.nodes.find(x => x.techId === id);
    if (!n) return;
    setCollapsed(cur => { const c = new Set(cur); c.delete(n.parentId!); return c; });
    setSelected({ techId: id, nodeId: n.id }); setRoving(n.id); restoreFocus.current = n.id;
  }, [d]);
  const goToTech = useCallback((techId: string) => {
    const here = lay.nodes.find(x => x.techId === techId);
    if (here) {
      setCollapsed(cur => { const c = new Set(cur); c.delete(here.parentId!); return c; });
      setSelected({ techId, nodeId: here.id }); setRoving(here.id); restoreFocus.current = here.id;
      const r = layout.abs.get(here.id);
      if (r) rf.setCenter(r.x + r.w / 2, r.y + r.h / 2, { zoom: Math.max(rf.getZoom(), 0.8), duration: reduced ? 0 : 300 });
      return;
    }
    const other = diagrams.find(x => x.layouts.rows.nodes.some(n => n.techId === techId));
    if (other) { pendingTech.current = techId; setDiagramId(other.id); }
    else if (exploreUrl) location.href = `${exploreUrl}?t=${encodeURIComponent(techId)}`;
  }, [d, lay, diagrams, layout, rf, reduced, exploreUrl]);

  // Open a whole architecture (optionally with one technology selected); the overview opens it on the explorer page.
  const openArchitecture = useCallback((id: string, techId?: string) => {
    if (diagrams.some(x => x.id === id)) {
      setSelected(null); setHover(null); setCollapsed(new Set());
      if (techId) pendingTech.current = techId;
      setDiagramId(id);
    } else if (exploreUrl) location.href = `${exploreUrl}?d=${encodeURIComponent(id)}${techId ? `&t=${encodeURIComponent(techId)}` : ''}`;
  }, [diagrams, exploreUrl]);

  // Fullscreen: the Fullscreen API where available, otherwise a fixed overlay.
  useEffect(() => {
    const on = () => setFs(document.fullscreenElement === shell.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (fsFallback) { setFsFallback(false); setFs(false); return; }
    if (shell.current?.requestFullscreen) shell.current.requestFullscreen().catch(() => { setFsFallback(true); setFs(true); });
    else { setFsFallback(true); setFs(true); }
  }, [fsFallback]);

  // Full page: keep the chosen diagram and technology in the address so a view can be shared.
  useEffect(() => {
    if (mode !== 'full') return;
    const u = new URL(location.href);
    u.searchParams.set('d', d.id);
    if (selected) u.searchParams.set('t', selected.techId); else u.searchParams.delete('t');
    history.replaceState(null, '', u);
  }, [mode, d.id, selected]);
  useEffect(() => {
    if (mode !== 'full') return;
    const t = initialTech.current;
    if (t && techs[t]) goToTech(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { setAnnounce(`${d.title}: ${lay.nodes.filter(n => n.kind === 'tech').length} technologies in ${groups.length} layers.`); }, [d, lay, groups.length]);
  useEffect(() => { if (selected) setAnnounce(`${techs[selected.techId].name} selected. Details panel open.`); }, [selected, techs]);

  const tech = selected ? techs[selected.techId] : null;
  const allCollapsed = groups.every(g => collapsed.has(g.id));
  const headingId = `tx-h-${mode}`;

  return (
    <div className={`tx tx--${mode}${animate ? ' tx-animate' : ''}${fsFallback ? ' is-fs-fallback' : ''}`}>
      <div className="tx-intro"><Heading level={headingLevel} id={headingId}>{d.title}</Heading><p className="tx-summary">{d.summary}</p></div>
      {mode === 'full' && (
        <nav className="tx-tabs" aria-label="Architecture diagrams">
          <ul>{diagrams.map(x => <li key={x.id}><button type="button" aria-pressed={x.id === d.id} onClick={() => { setSelected(null); setHover(null); setCollapsed(new Set()); setDiagramId(x.id); }}>{x.title}</button></li>)}</ul>
        </nav>
      )}
      <div className={'tx-shell' + (fs ? ' is-fs' : '')} ref={shell} role="region" aria-labelledby={headingId}
        onKeyDown={e => { if (e.key === 'Escape' && fsFallback) toggleFs(); }}>
        <DiagramControls
          mode={mode} query={query} onQuery={setQuery} results={results.map(r => ({ id: r.t.id, name: r.t.name, where: r.in.map(x => x.title) }))}
          onPick={id => { setQuery(''); goToTech(id); }}
          diagramId={d.id} architectures={architectures} onArchitecture={id => openArchitecture(id)}
          onZoomIn={() => rf.zoomIn({ duration: reduced ? 0 : 200 })} onZoomOut={() => rf.zoomOut({ duration: reduced ? 0 : 200 })}
          onReset={() => { setSelected(null); setHover(null); setCollapsed(new Set()); fit(); }}
          fullscreen={fs} onFullscreen={toggleFs}
          animate={animate} onAnimate={() => setAnimate(a => !a)}
          allCollapsed={allCollapsed} onCollapseAll={() => setCollapsed(allCollapsed ? new Set() : new Set(groups.map(g => g.id)))}
        />
        <div className="tx-stage">
          <ReactFlow
            nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
            fitView fitViewOptions={{ padding: 0.06 }} minZoom={0.2} maxZoom={2.2}
            nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false} zIndexMode="manual"
            zoomOnScroll={fs} preventScrolling={fs} zoomOnPinch panOnDrag zoomOnDoubleClick={false}
            onPaneClick={() => setSelected(null)}
            ariaLabelConfig={{ 'node.a11yDescription.default': 'Use the arrow keys to move between technologies and Enter to open details.' }}
          />
          {tech && <TechDetails tech={tech} techs={techs} onClose={closePanel} onSelect={goToTech}
            architecture={architectures.find(a => a.id === tech.ecosystem && a.id !== d.id)} onArchitecture={id => openArchitecture(id, tech.id)} />}
        </div>
        <p className="tx-legend" aria-hidden="true"><span className="lg-p">Product</span><span className="lg-s">Supporting service</span><span className="lg-c">Feature of a product</span><span className="lg-k">Concept icon (no product logo)</span></p>
        <p className="sr-only" aria-live="polite">{announce}</p>
      </div>
    </div>
  );
}
