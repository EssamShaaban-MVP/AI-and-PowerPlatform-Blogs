// Toolbar: search, architecture picker, zoom, reset, expand/collapse layers, connection animation and fullscreen.
// Every control is a native button, input or select with a visible or accessible name.
import { useId, useState, type ReactNode } from 'react';

type Props = {
  mode: 'overview' | 'full';
  query: string; onQuery: (q: string) => void; results: { id: string; name: string; where: string[] }[]; onPick: (id: string) => void;
  diagramId: string; architectures: { id: string; title: string; count: number }[]; onArchitecture: (id: string) => void;
  onZoomIn: () => void; onZoomOut: () => void; onReset: () => void;
  fullscreen: boolean; onFullscreen: () => void;
  animate: boolean; onAnimate: () => void;
  allCollapsed: boolean; onCollapseAll: () => void;
};

const I = {
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  reset: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  expand: <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />,
  shrink: <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />,
  flow: <><path d="M4 12h12" /><path d="m13 8 4 4-4 4" /><circle cx="4" cy="12" r="1.5" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
};
const Ico = ({ d }: { d: ReactNode }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{d}</svg>;

export default function DiagramControls(p: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const showResults = open && p.query.trim().length > 0;
  return (
    <div className="tx-bar">
      <div className="tx-search">
        <label htmlFor={id + 's'} className="sr-only">Search technologies</label>
        <input id={id + 's'} type="search" placeholder="Search technologies" autoComplete="off" value={p.query}
          role="combobox" aria-expanded={showResults} aria-controls={id + 'r'} aria-autocomplete="list"
          aria-activedescendant={showResults && p.results[active] ? `${id}o${active}` : undefined}
          onChange={e => { p.onQuery(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, p.results.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
            else if (e.key === 'Enter' && p.results[active]) { e.preventDefault(); p.onPick(p.results[active].id); setOpen(false); }
            else if (e.key === 'Escape') { p.onQuery(''); setOpen(false); }
          }} />
        {showResults && (
          <ul id={id + 'r'} role="listbox" className="tx-results" aria-label="Matching technologies">
            {p.results.length === 0 && <li className="tx-noresult" role="option" aria-selected="false" aria-disabled="true">No matching technology</li>}
            {p.results.map((r, i) => (
              <li key={r.id} id={`${id}o${i}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : undefined}
                onMouseDown={e => { e.preventDefault(); p.onPick(r.id); setOpen(false); }}>
                <strong>{r.name}</strong><span>{r.where.slice(0, 2).join(' · ')}{r.where.length > 2 ? ` +${r.where.length - 2}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <label className="tx-eco">
        <span className="sr-only">Show architecture</span>
        <select value={p.diagramId} onChange={e => p.onArchitecture(e.target.value)}>
          {p.architectures.map(a => <option key={a.id} value={a.id}>{a.title} ({a.count})</option>)}
        </select>
      </label>
      <div className="tx-btns" role="group" aria-label="Diagram view">
        <button type="button" onClick={p.onZoomIn} aria-label="Zoom in" title="Zoom in"><Ico d={I.plus} /></button>
        <button type="button" onClick={p.onZoomOut} aria-label="Zoom out" title="Zoom out"><Ico d={I.minus} /></button>
        <button type="button" onClick={p.onReset} aria-label="Reset view" title="Reset view"><Ico d={I.reset} /></button>
        <button type="button" onClick={p.onCollapseAll} aria-label={p.allCollapsed ? 'Expand all layers' : 'Collapse all layers'} title={p.allCollapsed ? 'Expand all layers' : 'Collapse all layers'}><Ico d={I.layers} /></button>
        <button type="button" onClick={p.onAnimate} aria-pressed={p.animate} aria-label="Animate connections" title="Animate connections"><Ico d={I.flow} /></button>
        <button type="button" onClick={p.onFullscreen} aria-pressed={p.fullscreen} aria-label={p.fullscreen ? 'Exit full screen' : 'Full screen'} title={p.fullscreen ? 'Exit full screen' : 'Full screen'}><Ico d={p.fullscreen ? I.shrink : I.expand} /></button>
      </div>
    </div>
  );
}
