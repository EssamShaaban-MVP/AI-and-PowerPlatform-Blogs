// Site pages: single source for the header menu and the website assistant (src/pages/assistant-index.json.ts).
//   soon   – shown greyed out and not clickable in the menu ("Soon"), left out of the assistant and the sitemap.
//   icon   – menu icon: a name from src/components/Icon.astro (nav-*)
//   hidden – left out of the menu entirely (the page, its components and data stay in place). To bring an item
//            back, delete `hidden: true`; also delete `soon: true` once its page is ready to be linked.
export const pages: readonly { name: string; path: string; summary: string; keywords: readonly string[]; icon: string; soon?: boolean; hidden?: boolean }[] = [
  { name: 'Home', icon: 'nav-home', path: '/', summary: 'Introduction, verified impact figures and a gateway to the technical articles, developer tools, credentials and About page.', keywords: ['home', 'start', 'landing', 'main'] },
  { name: 'Articles', icon: 'nav-articles', path: '/blog/', summary: 'Searchable, filterable list of all technical articles (grid or list view).', keywords: ['articles', 'blog', 'writing', 'posts', 'insights'] },
  { name: 'Tools', icon: 'nav-tools', path: '/tools/', summary: 'Developer Tools & AI Labs: interactive tools for designing, evaluating and building intelligent enterprise solutions, starting with the Agentic AI Pattern Explorer (20 agentic AI design patterns as interactive workflow simulations).', keywords: ['tools', 'developer tools', 'ai labs', 'toolkit', 'interactive', 'resources', 'pattern explorer', 'agentic ai patterns', 'orchestration', 'simulator'] },
  { name: 'Credentials', icon: 'nav-credentials', path: '/credentials/', summary: 'Microsoft and GitHub certifications, professional recognitions (including Microsoft MVP) and achievement badges, each with a verification link.', keywords: ['credentials', 'certifications', 'certificates', 'badges', 'exams'] },
  { name: 'About', icon: 'nav-about', path: '/about/', summary: 'Who Essam is, his engineering philosophy, his expertise across agentic AI, Power Platform and cloud integration, and how he works.', keywords: ['about', 'bio', 'philosophy', 'story', 'expertise', 'skills', 'technologies', 'stack', 'capabilities'] },
  { name: 'Projects', icon: 'nav-projects', path: '/projects/', summary: 'Representative solution themes (internal details are intentionally omitted).', keywords: ['projects', 'portfolio', 'work', 'solutions'], soon: true, hidden: true },
  { name: 'Community', icon: 'nav-community', path: '/community/', summary: 'Microsoft MVP recognition and community contributions.', keywords: ['community', 'mvp', 'recognition', 'contribute'], soon: true, hidden: true },
];
export const soonPaths = pages.filter(p => p.soon).map(p => p.path);
