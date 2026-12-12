// Email newsletter (Sender.net, through the engagement Worker). While `enabled` is false no sign-up form, script or
// style is rendered on the site's pages. Enable it only after the Worker side is configured (engagement/README.md,
// "Newsletter"). Local testing: PUBLIC_NEWSLETTER_ENABLED=true npm run build
// `pagesEnabled`: the /newsletter/confirm/ and /newsletter/unsubscribe/ pages exist whenever the engagement system is
// on, even while the sign-up form is hidden, so links in emails already sent (and test emails) always work.
import { engagement } from './engagement';
const env = import.meta.env;

export const newsletter = {
  enabled: engagement.enabled && (env.PUBLIC_NEWSLETTER_ENABLED ? env.PUBLIC_NEWSLETTER_ENABLED === 'true' : false),
  pagesEnabled: engagement.enabled,
  apiBase: engagement.apiBase,
  turnstileSiteKey: engagement.turnstileSiteKey,
  privacyPath: '/privacy/#newsletter',
  heading: 'Stay ahead with AI & Power Platform',
  text: 'Subscribe to receive new articles, technical insights, and practical guides on Power Platform, Agentic AI, and modern solution architecture directly in your inbox.',
  fineprint: 'No spam. Unsubscribe anytime.',
  fromEmail: 'newsletter@essamshaaban.com',
};
