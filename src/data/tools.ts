// Tool registry: the single, configuration-driven list behind the Tools section (/tools/, "Developer Tools & AI Labs").
// The landing page renders every card from this list with one reusable component (src/components/ToolCard.astro),
// so a new tool needs a data entry and its page, never a redesign.
//
// Adding a tool
//   1. Add an entry below (unique id + slug).
//   2. Build its page at src/pages/tools/<slug>/index.astro, wrapped in <ToolLayout id="<id>"> (breadcrumbs,
//      header, SEO and Open Graph come from this entry).
//   3. Set status 'available' (or 'coming-soon') and run `npm run og -- tools` for its share image.
// The main navigation never changes: every tool lives under the single "Tools" item.
//
// Fields
//   id / slug   – unique identifier and URL segment (/tools/<slug>/)
//   name        – tool name; tagline – one-line promise (Home section and cards)
//   intro       – optional: the description under the title on the tool page (what the tool is for)
//   description – concise card text (one or two sentences)
//   audience    – who it is for / what it helps with (one short line on the card)
//   tags        – technology tags (3–6 short labels, e.g. platform or language names)
//   highlights  – optional: 3–5 short "what you get" points, shown when the tool is featured
//   icon        – name of an icon in src/components/Icon.astro (keeps tool icons consistent)
//   category    – one of TOOL_CATEGORIES (drives the landing page filters)
//   status      – 'available'   : listed with an "Open tool" action; its page is built and indexed
//                 'coming-soon' : listed as a disabled card (only when deliberately enabled); no page
//                 'planned'     : roadmap only, never displayed and no page
//   featured    – highlighted first on the landing page
//   showcase    – optional: how an available tool is presented in "Available Tools" on /tools/
//                   summary     – the description on the landing page
//                   action      – the button label (e.g. "Open Pattern Explorer")
//                   capabilities– 3–5 short points; "{count}" is replaced with the tool's live item count
//                                 (TOOL_COUNTS in src/pages/tools/index.astro, e.g. the number of patterns)
//                   shot        – authentic screenshots in /public (light and dark, 800/1200/1600 px wide) and alt text
//   order       – display order (lower first)
//   seo         – page title, meta description, Open Graph image (site-relative, 1200x630), its alt text and an
//                 optional ogSubtitle (the line under the title on the share image; defaults to the category)
//
// Pure data, no imports: also read by scripts/generate-og.mjs.

export const TOOL_CATEGORIES = ['Agentic AI', 'Architecture', 'Evaluation', 'Power Platform', 'Security & Governance', 'Cost & Operations'] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];
export type ToolStatus = 'available' | 'coming-soon' | 'planned';
export interface Tool {
  id: string; slug: string; name: string; tagline: string; intro?: string; description: string;
  audience?: string; tags?: string[]; highlights?: string[];
  icon: string; category: ToolCategory; status: ToolStatus; featured?: boolean; order: number;
  seo: { title: string; description: string; ogImage: string; ogAlt: string; ogSubtitle?: string };
  showcase?: { summary: string; action: string; capabilities: string[]; shot?: { light: string; dark: string; alt: string } };
}

export const tools: Tool[] = [
  {
    id: 'agentic-ai-patterns', slug: 'agentic-ai-patterns',
    name: 'Agentic AI Pattern Explorer',
    tagline: 'Explore, visualize, and understand 20 agentic AI design patterns through interactive workflow simulations.',
    intro: 'Learn how AI agents work together. Explore 20 agentic AI patterns with step-by-step simulations, side-by-side comparisons and implementation guidance for Microsoft Agent Framework, Foundry and Copilot Studio.',
    description: 'Run 20 agentic AI design patterns, from Microsoft Agent Framework orchestrations to broader architectures, with animated agents and interactive workflow diagrams.',
    audience: 'Architects, developers and technical leads deciding how AI agents should work together.',
    tags: ['Microsoft Agent Framework', 'Microsoft Foundry', 'Copilot Studio', 'Multi-agent', 'Python', 'C#'],
    highlights: ['20 patterns as step-by-step workflow simulations', 'Side-by-side comparison of any two patterns', 'Implementation guidance in Python, C#, Foundry and Copilot Studio', 'Downloadable PDF reports'],
    icon: 'agentic', category: 'Agentic AI', status: 'available', featured: true, order: 1,
    showcase: {
      summary: 'Explore and compare agentic AI architecture patterns through interactive workflow simulations, technical guidance, and implementation examples.',
      action: 'Open Pattern Explorer',
      capabilities: ['{count} patterns as step-by-step workflow simulations', 'Side-by-side comparison of any two patterns', 'Implementation guidance for Python, C#, Microsoft Foundry and Copilot Studio', 'Downloadable PDF reports'],
      // Captured from /tools/agentic-ai-patterns/ (sequential orchestration simulation). '{w}' = 800 | 1200 | 1600.
      shot: { light: '/editorial/tools-light-{w}.webp', dark: '/editorial/tools-{w}.webp', alt: 'Screenshot of the Agentic AI Pattern Explorer running the sequential orchestration simulation' },
    },
    seo: {
      title: 'Agentic AI Pattern Explorer | Tools | Essam Shaaban',
      description: 'Learn how AI agents work together: explore 20 agentic AI patterns with step-by-step simulations, side-by-side comparisons and implementation guidance.',
      ogSubtitle: '20 patterns · Simulations · Comparisons · Code guidance',
      ogImage: '/og/tools/agentic-ai-patterns.jpg',
      ogAlt: 'Agentic AI Pattern Explorer — interactive tool by Essam Shaaban',
    },
  },

  // ---- Roadmap (status 'planned': not displayed, no page) ----
  { id: 'ai-architecture-advisor', slug: 'ai-architecture-advisor', name: 'AI Architecture Advisor', tagline: '', description: 'Guidance for choosing an AI solution architecture.', icon: 'discover', category: 'Architecture', status: 'planned', order: 10, seo: { title: 'AI Architecture Advisor | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Architecture Advisor' } },
  { id: 'agent-evaluation-designer', slug: 'agent-evaluation-designer', name: 'Agent Evaluation Designer', tagline: '', description: 'Design evaluation plans for AI agents.', icon: 'layers', category: 'Evaluation', status: 'planned', order: 20, seo: { title: 'Agent Evaluation Designer | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'Agent Evaluation Designer' } },
  { id: 'power-platform-solution-advisor', slug: 'power-platform-solution-advisor', name: 'Power Platform Solution Advisor', tagline: '', description: 'Guidance for Power Platform solution design.', icon: 'workflow', category: 'Power Platform', status: 'planned', order: 30, seo: { title: 'Power Platform Solution Advisor | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'Power Platform Solution Advisor' } },
  { id: 'ai-security-governance-assessment', slug: 'ai-security-governance-assessment', name: 'AI Security & Governance Assessment', tagline: '', description: 'Assess AI security and governance readiness.', icon: 'govern', category: 'Security & Governance', status: 'planned', order: 40, seo: { title: 'AI Security & Governance Assessment | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Security & Governance Assessment' } },
  { id: 'ai-cost-estimator', slug: 'ai-cost-estimator', name: 'AI Cost Estimator', tagline: '', description: 'Estimate the running cost of AI workloads.', icon: 'layers', category: 'Cost & Operations', status: 'planned', order: 50, seo: { title: 'AI Cost Estimator | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Cost Estimator' } },
  { id: 'agent-architecture-builder', slug: 'agent-architecture-builder', name: 'Agent Architecture Builder', tagline: '', description: 'Sketch multi-agent architectures.', icon: 'build', category: 'Architecture', status: 'planned', order: 60, seo: { title: 'Agent Architecture Builder | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'Agent Architecture Builder' } },
  { id: 'mcp-architecture-builder', slug: 'mcp-architecture-builder', name: 'MCP Architecture Builder', tagline: '', description: 'Design Model Context Protocol integrations.', icon: 'network', category: 'Architecture', status: 'planned', order: 70, seo: { title: 'MCP Architecture Builder | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'MCP Architecture Builder' } },
  { id: 'ai-production-readiness-assessment', slug: 'ai-production-readiness-assessment', name: 'AI Production Readiness Assessment', tagline: '', description: 'Check AI solutions against production readiness criteria.', icon: 'evolve', category: 'Evaluation', status: 'planned', order: 80, seo: { title: 'AI Production Readiness Assessment | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Production Readiness Assessment' } },
];

// ---- Views ----
export const toolPath = (t: Pick<Tool, 'slug'>) => `/tools/${t.slug}/`;
const byOrder = (a: Tool, b: Tool) => Number(!!b.featured) - Number(!!a.featured) || a.order - b.order;
/** Tools shown on the landing page: available ones, plus any deliberately marked coming-soon. */
export const listedTools = tools.filter(t => t.status !== 'planned').sort(byOrder);
export const availableTools = listedTools.filter(t => t.status === 'available');
export const getTool = (id: string) => {
  const t = tools.find(x => x.id === id);
  if (!t) throw new Error(`Unknown tool id "${id}" (see src/data/tools.ts)`);
  return t;
};
/** Landing page category filters: only categories that have a listed tool, in TOOL_CATEGORIES order. */
export const toolCategories = TOOL_CATEGORIES.map(name => ({ name, count: listedTools.filter(t => t.category === name).length })).filter(c => c.count > 0);
/**
 * "In the Lab" on /tools/: areas being explored for future tools. They are not products: no page, no link, no dates.
 * An area is hidden automatically once a tool in its category is available (it then appears under Available Tools).
 */
export const LAB_AREAS: { category: ToolCategory; summary: string; icon: string }[] = [
  { category: 'Architecture', summary: 'Agent and MCP solution design.', icon: 'network' },
  { category: 'Evaluation', summary: 'Agent quality, reliability, and readiness.', icon: 'evolve' },
  { category: 'Power Platform', summary: 'Application design and automation utilities.', icon: 'workflow' },
  { category: 'Security & Governance', summary: 'Responsible AI and enterprise security controls.', icon: 'govern' },
  { category: 'Cost & Operations', summary: 'Resource, performance, and operational optimization.', icon: 'layers' },
];
/** The landing page (/tools/). The main navigation keeps the short label "Tools" (src/data/nav.ts). */
export const TOOLS_PAGE = {
  title: 'Developer Tools & AI Labs',
  subtitle: 'Interactive tools, architecture simulations, and experimental utilities for developers and architects building solutions with Microsoft Power Platform, agentic AI, and enterprise technologies.',
  seoTitle: 'Developer Tools & AI Labs | Essam Shaaban',
  ogImage: '/og/tools.jpg',
  ogSubtitle: 'Interactive tools for AI agents and enterprise solutions',
  /** Short facts shown under the heading (true of every listed tool). */
  promises: ['Free to Use', 'Browser-Based', 'No Sign-In Required', 'Documentation-Grounded'],
  ogAlt: 'Developer Tools & AI Labs — Essam Shaaban',
};
