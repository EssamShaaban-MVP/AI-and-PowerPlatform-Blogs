// Email newsletter (Sender.net, through the engagement Worker). The sign-up form is shown; whether it accepts sign-ups
// is decided by the "Public subscriptions" switch in the admin portal (off: the form answers "not available").
// PUBLIC_NEWSLETTER_ENABLED=false at build time removes the form, script and style from every page.
// `pagesEnabled`: the /newsletter/confirm/ and /newsletter/unsubscribe/ pages exist whenever the engagement system is
// on, even while the sign-up form is hidden, so links in emails already sent (and test emails) always work.
import { engagement } from './engagement';
const env = import.meta.env;

export const newsletter = {
  enabled: engagement.enabled && (env.PUBLIC_NEWSLETTER_ENABLED ? env.PUBLIC_NEWSLETTER_ENABLED === 'true' : true),
  pagesEnabled: engagement.enabled,
  apiBase: engagement.apiBase,
  turnstileSiteKey: engagement.turnstileSiteKey,
  privacyPath: '/privacy/#newsletter',
  heading: 'Stay ahead with AI & Power Platform',
  sectionHeading: 'Get the next guide first',   // the homepage band
  sectionAccent: 'first',   // the word of sectionHeading drawn in the accent gradient (.lit, pages.css)
  text: 'Subscribe to receive new articles, technical insights, and practical guides on Power Platform, Agentic AI, and modern solution architecture directly in your inbox.',
  fineprint: 'No spam. Unsubscribe anytime.',
  fromEmail: 'newsletter@essamshaaban.com',
};
