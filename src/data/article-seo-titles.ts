// Shorter search titles (<title>, og:title) for articles whose headline is too long for search results. Keyed by the
// article's slug; the on-page heading (H1) and the article itself keep the full title. Approved list, Dec 2026.
export const articleSeoTitles: Record<string, string> = {
  'converting-email-files-in-sharepoint': 'Convert SharePoint Email Files to PDF with Attachments',
  'how-to-set-up-instant-microsoft-teams': 'Instant Teams Alerts for Negative Emails with Power Automate',
  'microsoft-agentic-ai-learning-paths': 'Microsoft AI & Agentic AI Learning Paths and Credentials',
  'reference-guide-to-workflow-expression': 'Workflow Expression Functions: Power Automate & Logic Apps',
  'tips-and-tricks-enhance-your-power': 'Power Automate Development Tips and Tricks',
  'unlocking-business-potential': 'Introduction to Microsoft Power Platform',
  'configuration-and-development-of': 'Multilingual Chatbots in Copilot Studio: Setup Guide',
  'are-you-power-apps-maker-looking-to': 'Planning Your Next Power Apps Project',
  'add-video-avatar-foundry-agent-power-apps-code-app': 'Foundry Agent Video Avatar in a Power Apps Code App',
};

const SUFFIX = ' | Essam Shaaban';
const MAX = 65;
/** The article's <title>: its search title (or headline), plus the site name only when the whole fits in 65 characters. */
export function articleTitleTag(slug: string, headline: string): string {
  const t = articleSeoTitles[slug] ?? headline;
  return (t + SUFFIX).length <= MAX ? t + SUFFIX : t;
}
