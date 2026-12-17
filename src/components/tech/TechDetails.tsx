// Contextual side panel for the selected technology. Only verified site content is listed (articles matched by tag,
// tools from the tool registry); sections without content are left out rather than filled.
import { useEffect, useRef } from 'react';
import type { Architecture, TechView } from '../../lib/tech-ecosystem';

type Props = {
  tech: TechView; techs: Record<string, TechView>;
  onClose: () => void; onSelect: (techId: string) => void;
  architecture?: Architecture; onArchitecture: (id: string) => void;   // the full diagram this technology belongs to
};

export default function TechDetails({ tech, techs, onClose, onSelect, architecture, onArchitecture }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [tech.id]);
  const related = tech.relatedTechnologies.map(id => techs[id]).filter(Boolean);
  return (
    <aside className="td" aria-labelledby="td-title" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className="td-head">
        {tech.iconPath && <span className={'td-tile' + (tech.iconConcept ? ' td-tile--concept' : '')}><img src={tech.iconPath} alt="" width="44" height="44" decoding="async" /></span>}
        <div className="td-titles">
          <h3 id="td-title" ref={heading} tabIndex={-1}>{tech.name}</h3>
          <p className="td-cat">{tech.parentName ? `${tech.parentName} · ` : ''}{tech.category}{tech.status && <> <span className={'tn-status tn-status--' + tech.status.split(' ')[0].toLowerCase()}>{tech.status}</span></>}</p>
        </div>
        <button type="button" className="td-close" onClick={onClose} aria-label="Close details"><span aria-hidden="true">×</span></button>
      </div>
      <div className="td-body">
        <p>{tech.description}</p>
        {architecture && <button type="button" className="td-arch" onClick={() => onArchitecture(architecture.id)}>
          Open the full {architecture.title} architecture <span className="td-arch-n">{architecture.count} components</span><span aria-hidden="true"> →</span>
        </button>}
        <h4>Primary capabilities</h4>
        <ul>{tech.capabilities.map(c => <li key={c}>{c}</li>)}</ul>
        <h4>Common enterprise use cases</h4>
        <ul>{tech.useCases.map(c => <li key={c}>{c}</li>)}</ul>
        {related.length > 0 && <>
          <h4>Related technologies</h4>
          <ul className="td-chips">{related.map(r => <li key={r.id}><button type="button" onClick={() => onSelect(r.id)}>{r.name}</button></li>)}</ul>
        </>}
        {tech.relatedArticles.length > 0 && <>
          <h4>Articles on this site</h4>
          <ul className="td-links">{tech.relatedArticles.map(a => <li key={a.url}><a href={a.url}>{a.title}</a></li>)}</ul>
        </>}
        {tech.relatedTools.length > 0 && <>
          <h4>Developer tools on this site</h4>
          <ul className="td-links">{tech.relatedTools.map(a => <li key={a.url}><a href={a.url}>{a.name}</a></li>)}</ul>
        </>}
        <p className="td-doc"><a href={tech.documentationUrl} target="_blank" rel="noopener">Official documentation<span className="ext-ico" aria-hidden="true"></span><span className="sr-only"> for {tech.name} (opens in a new tab)</span></a></p>
        {tech.iconSource && <p className="td-src">{tech.iconSource.startsWith('GitHub Octicons')
          ? <>Icon: {tech.iconSource.split(' — ')[0]}, published by GitHub under the MIT License.</>
          : tech.iconConcept
          ? <>Concept icon from {tech.iconSource.split(' — ')[0]} (MIT License). It illustrates the feature and is not a product logo.</>
          : <>Icon: {tech.iconSource.split(' — ')[0]}, used under Microsoft’s icon terms.</>}</p>}
      </div>
    </aside>
  );
}
