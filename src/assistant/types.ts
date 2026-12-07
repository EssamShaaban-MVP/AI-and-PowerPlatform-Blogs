// Shared types for the website assistant (browser side).
import type { ArchitectureCard, PageContext, Source } from './protocol';

export interface Article {
  id: string; title: string; description: string; category: string; tags: string[];
  /** ISO date */ date: string; minutes: number; /** Base-path-aware URL */ url: string;
}

export interface PatternInfo { id: string; slug: string; title: string; tab: string; kind: string; desc: string; use: string; url: string; explorerUrl: string }
export interface ToolInfo { id: string; name: string; tagline: string; url: string }

/** The small index generated at build time by src/pages/assistant-index.json.ts (loaded when the assistant opens). */
export interface Index {
  base: string;
  profile: { name: string; role: string; headline: string; intro: string; mvp: { category: string; since: number; award: string } };
  stats: { articles: number; articleViews?: number; speakingSessions?: number; eventsOrganized?: number; extra: { label: string; value: number; note?: string }[] };
  articles: Article[];
  pages: { name: string; url: string; summary: string; keywords: string[] }[];
  expertise: { title: string; summary: string; items: string[] }[];
  technologies: string[];
  projects: { title: string; type: string; description: string; tags: string[] }[];
  certifications: { code: string; title: string; prefix: string; issuer: string; level: string; status: string; earned: string; expires: string | null; retired: string | null }[];
  patterns: PatternInfo[];
  tools: ToolInfo[];
  /** Full website knowledge base (passages), loaded only when a question needs passage-level search. */
  knowledgeUrl: string;
  links: { linkedin?: string; email?: string; mvp?: string; transcript?: string; github?: string; rss: string; newsletter?: string };
}

export interface ReplyLink { label: string; url: string; external?: boolean }

/** A passage found by local full-text search (website content only). */
export interface Passage { title: string; section?: string; snippet: string; url: string; kind: string }

/** What a provider returns. The chat UI renders it with createElement/textContent only (never innerHTML). */
export interface Reply {
  /** Plain text; "\n" starts a new paragraph. Ignored when `markdown` is set. */
  text: string;
  /** Answer in Markdown (rendered safely by markdown.ts). */
  markdown?: string;
  articles?: Article[];
  passages?: Passage[];
  links?: ReplyLink[];
  sources?: Source[];
  card?: ArchitectureCard;
  /** Short notice shown above the answer (e.g. "Microsoft Learn is unavailable"). */
  notice?: string;
  /** Follow-up questions shown as chips. */
  suggestions?: string[];
  /** Short label of what was understood, for anonymous analytics (never the visitor's text). */
  intent: string;
  /** Number of results found, for anonymous analytics. */
  matched: number;
  /** True when the answer is final and can be offered as a retry target / copied. */
  lang?: 'ar' | 'en';
}

export interface Context {
  index: Index;
  /** Current page path without the site base, e.g. "/about/". */
  path: string;
  /** The article being read, when the visitor is on an article page. */
  current?: Article;
  /** Validated page context (type, id, title) for suggestions and the AI Worker. */
  page: PageContext;
}

/**
 * A response provider turns a visitor's question into a reply. The default LocalProvider answers from the site's
 * own content in the browser; the Voilà AI Worker (remote.ts) is used for generative answers when configured.
 */
export interface ResponseProvider {
  readonly id: string;
  respond(question: string, ctx: Context): Promise<Reply> | Reply;
}
