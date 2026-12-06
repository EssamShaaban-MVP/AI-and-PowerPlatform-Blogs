// Article categories: the single list every article's primary `category` must come from (enforced by the content
// schema in src/content.config.ts). The order here is the order of the category filters. A category appears as a
// filter only when at least one published article uses it, and its counter is calculated from article metadata.
export const ARTICLE_CATEGORIES = [
  'Agentic AI & Architecture',
  'Microsoft Foundry',
  'Copilot Studio',
  'MCP & Integration',
  'AI Security & Governance',
  'Power Apps',
  'Power Automate',
  'Power BI',
  'Power Platform',
  'GitHub & AI Development',
] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

/** Categories that have at least one of the given articles, in the defined order, with their counts. */
export const usedCategories = (posts: { data: { category: string } }[]) =>
  ARTICLE_CATEGORIES.map(name => ({ name, count: posts.filter(p => p.data.category === name).length })).filter(c => c.count > 0);
