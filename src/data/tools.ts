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
//   href        – optional: the tool lives at another path on the site (e.g. a section of another page). It has no
//                 tool page of its own (no ToolLayout, share image or engagement counters); its card links there.
//   name        – tool name; tagline – one-line promise (Home section and cards)
//   intro       – optional: the description under the title on the tool page (what the tool is for)
//   description – concise card text (one or two sentences)
//   audience    – who it is for / what it helps with (one short line on the card)
//   tags        – technology tags (3–6 short labels, e.g. platform or language names)
//   highlights  – optional: 3–5 short "what you get" points, shown in the card details ("{name}" placeholders are
//                 replaced with live counts, see TOOL_COUNTS in src/pages/tools/index.astro)
//   icon        – name of an icon in src/components/Icon.astro (keeps tool icons consistent)
//   cardImage   – optional: a preview of the tool (light and dark, 640x492 webp in /public) across the top of its card
//                 in the home page's Developer Tools & AI Labs section and on /tools/
//   category    – one of TOOL_CATEGORIES (drives the landing page filters)
//   status      – 'available'   : listed with an "Open tool" action; its page is built and indexed
//                 'coming-soon' : listed as a disabled card (only when deliberately enabled); no page
//                 'planned'     : roadmap only, never displayed and no page
//   featured    – listed first on the landing page
//   fillsLabArea– optional, default true: when false, this tool does not retire its category's "In the Lab" area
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
  id: string; slug: string; href?: string; fillsLabArea?: boolean; name: string; tagline: string; intro?: string; description: string;
  audience?: string; tags?: string[]; highlights?: string[];
  icon: string; cardImage?: { light: string; dark: string }; category: ToolCategory; status: ToolStatus; featured?: boolean; order: number;
  seo: { title: string; description: string; ogImage: string; ogAlt: string; ogSubtitle?: string };
  showcase?: { summary: string; action: string; capabilities: string[]; also?: { label: string; href: string }; shot?: { light: string; dark: string; alt: string } };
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
    icon: 'agents', category: 'Agentic AI', status: 'available', featured: true, order: 1,
    cardImage: { light: '/editorial/tool-card-patterns-light.webp', dark: '/editorial/tool-card-patterns.webp' },
    showcase: {
      summary: 'Explore and compare agentic AI architecture patterns through interactive workflow simulations, technical guidance, and implementation examples.',
      action: 'Open Pattern Explorer',
      capabilities: ['{count} patterns as step-by-step workflow simulations', 'Side-by-side comparison of any two patterns', 'A written reference page for every pattern: when to use it, trade-offs and oversight', 'Implementation guidance for Python, C#, Microsoft Foundry and Copilot Studio', 'Downloadable PDF reports'],
      // A second way into the same tool, shown in the card details on /tools/.
      also: { label: 'Browse the pattern reference pages', href: '/tools/agent-orchestration/' },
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
  {
    id: 'technology-ecosystem', slug: 'technology-ecosystem',
    name: 'Technology Ecosystem Explorer',
    tagline: 'Interactive architecture diagrams of the Microsoft cloud and AI ecosystem, from Foundry and Copilot Studio to Power Platform, Fabric and security.',
    intro: 'Explore the technologies I use to design enterprise applications, build intelligent agents, automate business processes, and connect data across the Microsoft ecosystem. Select a technology to see how it connects, what it is for, and related articles and tools on this site.',
    description: 'Explore how Microsoft AI, Power Platform, Azure and Microsoft 365 fit together, down to features such as the Foundry Toolbox and Copilot Studio harnesses, skills and memory.',
    audience: 'Architects and technical leads mapping how Microsoft AI, Power Platform and Azure services work together.',
    tags: ['Microsoft Foundry', 'Copilot Studio', 'Power Platform', 'Azure', 'Microsoft Fabric', 'Microsoft 365'],
    highlights: ['{diagrams} architecture diagrams with {techs} technologies and features', 'Details for every component, with its Microsoft Learn documentation', 'Related articles and tools from this site', 'Official Microsoft product icons, search, zoom and fullscreen'],
    // An architecture reference, not the agent and MCP design tools the "Architecture" lab area is about.
    icon: 'ecosystem', category: 'Architecture', fillsLabArea: false, status: 'available', order: 2,
    cardImage: { light: '/editorial/tool-card-ecosystem-light.webp', dark: '/editorial/tool-card-ecosystem.webp' },
    seo: {
      title: 'Technology Ecosystem Explorer | Tools | Essam Shaaban',
      description: 'Interactive architecture diagrams of the Microsoft cloud and AI ecosystem: how Foundry, Copilot Studio, Power Platform, Azure, Fabric and Microsoft 365 fit together.',
      ogSubtitle: 'Architecture diagrams · Official Microsoft icons · Learn docs',
      ogImage: '/og/tools/technology-ecosystem.jpg',
      ogAlt: 'Technology Ecosystem Explorer — interactive tool by Essam Shaaban',
    },
  },

  // ---- Roadmap (status 'planned': not displayed, no page) ----
  { id: 'ai-architecture-advisor', slug: 'ai-architecture-advisor', name: 'AI Architecture Advisor', tagline: '', description: 'Guidance for choosing an AI solution architecture.', icon: 'compass', category: 'Architecture', status: 'planned', order: 10, seo: { title: 'AI Architecture Advisor | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Architecture Advisor' } },
  { id: 'agent-evaluation-designer', slug: 'agent-evaluation-designer', name: 'Agent Evaluation Designer', tagline: '', description: 'Design evaluation plans for AI agents.', icon: 'evaluate', category: 'Evaluation', status: 'planned', order: 20, seo: { title: 'Agent Evaluation Designer | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'Agent Evaluation Designer' } },
  { id: 'power-platform-solution-advisor', slug: 'power-platform-solution-advisor', name: 'Power Platform Solution Advisor', tagline: '', description: 'Guidance for Power Platform solution design.', icon: 'low-code', category: 'Power Platform', status: 'planned', order: 30, seo: { title: 'Power Platform Solution Advisor | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'Power Platform Solution Advisor' } },
  { id: 'ai-security-governance-assessment', slug: 'ai-security-governance-assessment', name: 'AI Security & Governance Assessment', tagline: '', description: 'Assess AI security and governance readiness.', icon: 'govern', category: 'Security & Governance', status: 'planned', order: 40, seo: { title: 'AI Security & Governance Assessment | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Security & Governance Assessment' } },
  { id: 'ai-cost-estimator', slug: 'ai-cost-estimator', name: 'AI Cost Estimator', tagline: '', description: 'Estimate the running cost of AI workloads.', icon: 'calculator', category: 'Cost & Operations', status: 'planned', order: 50, seo: { title: 'AI Cost Estimator | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Cost Estimator' } },
  { id: 'agent-architecture-builder', slug: 'agent-architecture-builder', name: 'Agent Architecture Builder', tagline: '', description: 'Sketch multi-agent architectures.', icon: 'build', category: 'Architecture', status: 'planned', order: 60, seo: { title: 'Agent Architecture Builder | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'Agent Architecture Builder' } },
  { id: 'mcp-architecture-builder', slug: 'mcp-architecture-builder', name: 'MCP Architecture Builder', tagline: '', description: 'Design Model Context Protocol integrations.', icon: 'plug', category: 'Architecture', status: 'planned', order: 70, seo: { title: 'MCP Architecture Builder | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'MCP Architecture Builder' } },
  { id: 'ai-production-readiness-assessment', slug: 'ai-production-readiness-assessment', name: 'AI Production Readiness Assessment', tagline: '', description: 'Check AI solutions against production readiness criteria.', icon: 'rocket', category: 'Evaluation', status: 'planned', order: 80, seo: { title: 'AI Production Readiness Assessment | Tools | Essam Shaaban', description: '', ogImage: '/og/tools.jpg', ogAlt: 'AI Production Readiness Assessment' } },
];

// ---- Views ----
export const toolPath = (t: Pick<Tool, 'slug' | 'href'>) => t.href ?? `/tools/${t.slug}/`;
/** A tool with its own page under /tools/ (ToolLayout, share image, engagement counters); see `href`. */
export const hasOwnPage = (t: Pick<Tool, 'href'>) => !t.href;
const byOrder = (a: Tool, b: Tool) => Number(!!b.featured) - Number(!!a.featured) || a.order - b.order;
/** Tools shown on the landing page: available ones, plus any deliberately marked coming-soon. */
export const listedTools = tools.filter(t => t.status !== 'planned').sort(byOrder);
export const availableTools = listedTools.filter(t => t.status === 'available');
/** Categories whose "In the Lab" area has been replaced by an available tool. */
export const labFilledCategories = new Set(availableTools.filter(t => t.fillsLabArea !== false).map(t => t.category));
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
  { category: 'Architecture', summary: 'Agent and MCP solution design.', icon: 'compass' },
  { category: 'Evaluation', summary: 'Agent quality, reliability, and readiness.', icon: 'evaluate' },
  { category: 'Power Platform', summary: 'Application design and automation utilities.', icon: 'low-code' },
  { category: 'Security & Governance', summary: 'Responsible AI and enterprise security controls.', icon: 'govern' },
  { category: 'Cost & Operations', summary: 'Resource, performance, and operational optimization.', icon: 'calculator' },
];
/** The landing page (/tools/). The main navigation keeps the short label "Tools" (src/data/nav.ts). */
export const TOOLS_PAGE = {
  title: 'Developer Tools & AI Labs',
  subtitle: 'Interactive tools, architecture simulations, and experimental utilities for developers and architects building solutions with Microsoft Power Platform, agentic AI, and enterprise technologies.',
  seoTitle: 'Developer Tools & AI Labs | Essam Shaaban',
  /** Search-result description (the subtitle is too long for one). */
  seoDescription: 'Interactive tools and architecture simulations for developers and architects building with Microsoft Power Platform, agentic AI and enterprise technologies.',
  ogImage: '/og/tools.jpg',
  ogSubtitle: 'Interactive tools for AI agents and enterprise solutions',
  /** Short facts shown under the heading (true of every listed tool). */
  promises: ['Free to Use', 'Browser-Based', 'No Sign-In Required', 'Documentation-Grounded'],
  ogAlt: 'Developer Tools & AI Labs — Essam Shaaban',
};
