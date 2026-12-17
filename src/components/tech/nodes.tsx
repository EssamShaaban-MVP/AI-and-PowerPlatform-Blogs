// Reusable diagram parts: the technology node, the architecture layer band and the connection.
import { memo, type KeyboardEvent } from 'react';
import { BaseEdge, EdgeLabelRenderer, Handle, Position, getSmoothStepPath, type EdgeProps, type Node, type NodeProps, type Edge } from '@xyflow/react';
import type { TechView } from '../../lib/tech-ecosystem';

const SIDES = [['t', Position.Top], ['b', Position.Bottom], ['l', Position.Left], ['r', Position.Right]] as const;
// Invisible handles on every side: each connection picks the sides that face each other.
const Handles = () => <>{SIDES.map(([k, p]) => <Handle key={'s' + k} id={'s-' + k} type="source" position={p} isConnectable={false} className="tx-handle" />)}
  {SIDES.map(([k, p]) => <Handle key={'t' + k} id={'t-' + k} type="target" position={p} isConnectable={false} className="tx-handle" />)}</>;

export type TechNodeData = {
  tech: TechView; size: 'primary' | 'secondary' | 'capability';
  state: 'idle' | 'active' | 'related' | 'dim'; selected: boolean; match: boolean; tabbable: boolean;
  onOpen: (techId: string, nodeId: string) => void; onHover: (nodeId: string | null) => void;
  onArrow: (nodeId: string, e: KeyboardEvent<HTMLButtonElement>) => void;
};
export type TechNodeType = Node<TechNodeData, 'tech'>;

export const TechNode = memo(function TechNode({ id, data }: NodeProps<TechNodeType>) {
  const { tech, size, state, selected, match } = data;
  const cls = ['tn', 'tn--' + size, tech.iconConcept && 'tn--concept', 'is-' + state, selected && 'is-selected', match && 'is-match'].filter(Boolean).join(' ');
  const px = size === 'primary' ? 52 : size === 'secondary' ? 34 : 26;
  return (
    <>
      <Handles />
      <button type="button" className={cls} data-tn={id} tabIndex={data.tabbable ? 0 : -1}
        aria-label={`${tech.parentName ? tech.parentName + ' ' : ''}${tech.name}${tech.status ? ` (${tech.status})` : ''}. ${tech.category}. Open details`}
        aria-pressed={selected}
        onClick={() => data.onOpen(tech.id, id)}
        onMouseEnter={() => data.onHover(id)} onMouseLeave={() => data.onHover(null)}
        onFocus={() => data.onHover(id)} onBlur={() => data.onHover(null)}
        onKeyDown={e => data.onArrow(id, e)}>
        {tech.iconPath && <span className="tn-tile"><img src={tech.iconPath} alt="" width={px} height={px} loading="lazy" decoding="async" draggable={false} /></span>}
        <span className="tn-text">
          {tech.parentName && <span className="tn-cap">{tech.parentName}</span>}{' '}
          <span className="tn-name">{tech.name}</span>
          {tech.status && <span className={'tn-status tn-status--' + tech.status.split(' ')[0].toLowerCase()} aria-hidden="true">{tech.status}</span>}
        </span>
      </button>
    </>
  );
});

export type LayerNodeData = { title: string; count: number; collapsed: boolean; onToggle: (id: string) => void };
export type LayerNodeType = Node<LayerNodeData, 'layer'>;

export const LayerNode = memo(function LayerNode({ id, data }: NodeProps<LayerNodeType>) {
  return (
    <div className={'tl' + (data.collapsed ? ' is-collapsed' : '')}>
      <Handles />
      <button type="button" className="tl-head" aria-expanded={!data.collapsed} onClick={() => data.onToggle(id)}>
        <span className="tl-chev" aria-hidden="true" />
        <span className="tl-title">{data.title}</span>
        <span className="tl-count">{data.count}<span className="sr-only"> {data.count === 1 ? "technology" : "technologies"}</span></span>
      </button>
    </div>
  );
});

export type FlowEdgeData = { label?: string; state: 'idle' | 'active' | 'dim' };
export type FlowEdgeType = Edge<FlowEdgeData, 'flow'>;

export const FlowEdge = memo(function FlowEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, markerEnd }: EdgeProps<FlowEdgeType>) {
  const [path, lx, ly] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 10, offset: 16 });
  const state = data?.state ?? 'idle';
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} className={'tx-edge is-' + state} interactionWidth={0} />
      {state === 'active' && data?.label && (
        <EdgeLabelRenderer>
          <span className="tx-edge-label" style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}>{data.label}</span>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
