// Wire protocol shared by the browser (src/assistant) and the Voilà Worker (voila/).
// Shared types for the Voilà AI Worker and its browser client. The wire protocol is versioned (PROTOCOL): the Worker
// rejects other versions with `upgrade_required`, and the client then falls back to local search.
export const PROTOCOL = 2;

export type PageType = 'home' | 'article' | 'pattern' | 'explorer' | 'tool' | 'credentials' | 'about' | 'blog' | 'tools' | 'other';

/** Limited, validated page context sent by the browser (never the DOM, storage or visitor data). */
export interface PageContext {
  /** Site-relative path, e.g. "/blog/power-apps-patch-function/". */
  path: string;
  type: PageType;
  /** Article slug, pattern slug or tool id, when the page is one. */
  id?: string;
  title?: string;
}

export interface Turn { role: 'user' | 'assistant'; text: string }

export interface ChatRequest {
  v: number;
  message: string;
  /** Recent turns only (bounded by the client and re-bounded by the Worker). */
  history: Turn[];
  page: PageContext;
  /** 'ar' | 'en' (detected in the browser; the Worker re-detects). */
  lang?: string;
}

export type SourceKind = 'website' | 'learn' | 'code';

export interface Source {
  /** Citation label used in the answer, e.g. "W1" (website) or "M1" (Microsoft). */
  id: string;
  kind: SourceKind;
  title: string;
  /** Absolute https URL (validated). */
  url: string;
  publisher: string;
  /** Section heading, when known. */
  section?: string;
  /** Short relevance note shown on the source card. */
  note?: string;
}

export type Route = 'website' | 'learn' | 'both' | 'unsupported' | 'blocked';
export type Mode = 'answer' | 'architecture' | 'learning' | 'code' | 'summary' | 'compare';

export interface WorkflowNode { id: string; label: string; kind: 'input' | 'agent' | 'human' | 'router' | 'output' | 'parallel' }
export interface WorkflowEdge { from: string; to: string; label?: string; loop?: boolean }
export interface ArchitectureCard {
  patterns: { id: string; title: string; url: string; explorerUrl?: string; why: string }[];
  alternatives: { id: string; title: string; url: string; why: string }[];
  workflow: { nodes: WorkflowNode[]; edges: WorkflowEdge[] };
  /** Always shown: this is a conceptual workflow, not a live agent run. */
  note: string;
}

/** NDJSON events streamed by POST /v1/chat. */
export type ChatEvent =
  | { t: 'status'; s: 'website' | 'learn' | 'code' | 'patterns' | 'writing' }
  | { t: 'sources'; items: Source[] }
  | { t: 'advisor'; card: ArchitectureCard }
  | { t: 'delta'; text: string }
  | { t: 'notice'; code: 'learn_unavailable' | 'website_only' | 'cached'; text: string }
  | { t: 'done'; route: Route; mode: Mode; cited: string[]; lang: string; cached?: boolean }
  | { t: 'fallback'; reason: 'ai_disabled' | 'budget' | 'busy' | 'ai_error' | 'learn_unavailable' | 'knowledge_unavailable' | 'unsupported' | 'blocked'; text: string }
  | { t: 'error'; code: string; text: string };
