// Shape of /voila/knowledge.json (built by src/lib/voila-knowledge.ts). Shared by the browser and the Voilà Worker,
// so it has no imports.
export type DocType = 'article' | 'pattern' | 'tool' | 'page' | 'profile' | 'credentials';

export interface KnowledgeDoc {
  /** Stable identifier, e.g. "article:power-apps-patch-function" or "pattern:maker-checker". */
  id: string;
  type: DocType;
  title: string;
  /** Site-relative canonical path, e.g. "/blog/x/". */
  url: string;
  description?: string;
  category?: string;
  tags?: string[];
  /** Technology classifications derived from the content. */
  tech: string[];
  /** Publication date (articles), YYYY-MM-DD. */
  date?: string;
  /** Genuine last update: the article's `updated` date, or a pattern page's review date. */
  updated?: string;
  patternId?: string;
  /** Site-relative link that opens this pattern in the Pattern Explorer. */
  explorerUrl?: string;
  toolId?: string;
}

export interface KnowledgeChunk {
  /** Stable passage id: "<doc id>#<anchor>[~n]". */
  id: string;
  /** Index into Knowledge.docs. */
  d: number;
  /** Heading path. */
  h: string;
  /** Section anchor on the page ('' = top of page). */
  a: string;
  /** Passage text (plain text; fenced code blocks kept). */
  x: string;
}

export interface Knowledge {
  v: 1;
  /** Content hash of docs + chunks: changes only when published content changes. */
  version?: string;
  counts: Partial<Record<DocType, number>>;
  docs: KnowledgeDoc[];
  chunks: KnowledgeChunk[];
}
