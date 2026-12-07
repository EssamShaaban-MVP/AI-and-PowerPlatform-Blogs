// Voilà website assistant: identity, greeting and feature flags. The launcher bubble and the chat panel use it.
//
// Feature flags (build-time, like src/data/engagement.ts):
//   PUBLIC_VOILA_ENABLED=false   removes the assistant from every page (the rest of the site is unaffected)
//   PUBLIC_VOILA_API=https://ai.essamshaaban.com
//                                enables generative answers through the Voilà AI Worker (voila/). Empty (the default)
//                                = local website search only: no AI service is contacted and nothing leaves the browser.
// Server-side switches for AI, Microsoft Learn MCP and the Architecture Advisor live in voila/wrangler.toml.
const env = import.meta.env;

export const assistant = {
  name: 'Voilà',
  greeting: 'Hey, I’m Voilà!',
  tagline: 'Ask me about Microsoft AI, architectures and articles.',
  enabled: env.PUBLIC_VOILA_ENABLED ? env.PUBLIC_VOILA_ENABLED === 'true' : true,
  apiBase: (env.PUBLIC_VOILA_API || '').replace(/\/+$/, ''),
};
