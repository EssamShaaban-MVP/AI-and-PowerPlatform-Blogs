// Site pages: single source for the header menu and the website assistant (src/pages/assistant-index.json.ts).
//   soon – shown greyed out and not clickable in the menu ("Soon"), left out of the assistant and the sitemap.
export const pages: readonly { name: string; path: string; summary: string; keywords: readonly string[]; soon?: boolean }[] = [
  { name: 'Home', path: '/', summary: 'Introduction, key contribution figures and the latest technical articles.', keywords: ['home', 'start', 'landing', 'main'] },
  { name: 'Articles', path: '/#writing', summary: 'Searchable, filterable list of all technical articles (grid or list view).', keywords: ['articles', 'blog', 'writing', 'posts', 'insights'] },
  { name: 'About', path: '/about/', summary: 'Who Essam is, his engineering philosophy, his expertise across agentic AI, Power Platform and cloud integration, and how he works.', keywords: ['about', 'bio', 'philosophy', 'story', 'expertise', 'skills', 'technologies', 'stack', 'capabilities'] },
  { name: 'Credentials', path: '/credentials/', summary: 'Microsoft certifications, verifiable on Microsoft Learn.', keywords: ['credentials', 'certifications', 'certificates', 'badges', 'exams'] },
  { name: 'Projects', path: '/projects/', summary: 'Representative solution themes (internal details are intentionally omitted).', keywords: ['projects', 'portfolio', 'work', 'solutions'], soon: true },
  { name: 'Community', path: '/community/', summary: 'Microsoft MVP recognition and community contributions.', keywords: ['community', 'mvp', 'recognition', 'contribute'], soon: true },
];
export const soonPaths = pages.filter(p => p.soon).map(p => p.path);
