// Website Engagement System configuration (views, Love, comments). The backend is the Cloudflare Worker in
// /engagement. While `enabled` is false nothing is rendered and no request is made, so the site works exactly as
// before. Everything here is public: the Turnstile *site* key is meant for the browser; secrets live only in the Worker.
//
// Local testing: PUBLIC_ENGAGEMENT_ENABLED=true PUBLIC_ENGAGEMENT_API=http://localhost:8787 npm run build
const env = import.meta.env;

export const engagement = {
  // Activated 2026-12-07. Set to false (or build with PUBLIC_ENGAGEMENT_ENABLED=false) to remove every engagement
  // element, script and style from the site again.
  enabled: env.PUBLIC_ENGAGEMENT_ENABLED ? env.PUBLIC_ENGAGEMENT_ENABLED === 'true' : true,
  // `npm run dev` reads the live numbers through the read-only dev proxy in astro.config.mjs; builds use the real API.
  apiBase: (env.PUBLIC_ENGAGEMENT_API || (env.DEV ? '/__eng' : 'https://api.essamshaaban.com')).replace(/\/+$/, ''),
  // Production Cloudflare Turnstile site key (public by design) of the existing widget "Essam Website Engagement"
  // (hostname essamshaaban.com, Managed mode). Local test builds override it with PUBLIC_TURNSTILE_SITE_KEY
  // (1x00000000000000000000AA = Cloudflare's always-pass test key); the matching secret lives only in the Worker.
  turnstileSiteKey: env.PUBLIC_TURNSTILE_SITE_KEY || '0x4AAAAAAGjYmZormIfKDgHU',
  privacyPath: '/privacy/',
};

/** Stable content ids. Never change an id once published: counters and comments are attached to it. */
export const articleContentId = (slug: string) => `article:${slug}`;
export const toolContentId = (toolId: string) => `tool:${toolId}`;
