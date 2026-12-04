import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { soonPaths } from './src/data/nav.ts';

// For username.github.io repository use BASE_PATH=/.
// For a project repository use BASE_PATH=/repository-name.
export default defineConfig({
  site: process.env.SITE_URL || 'https://example.github.io',
  base: process.env.BASE_PATH || '/',
  // Pages marked `soon` in src/data/nav.ts are not open yet: keep them out of the sitemap.
  integrations: [sitemap({ filter: (page) => !soonPaths.some((p) => new URL(page).pathname.endsWith(p)) })],
  // The Certifications page is now Credentials; keep the old URL working (static meta-refresh page on GitHub Pages).
  // Expertise is now a section of the About page; keep the old URL working the same way.
  redirects: {
    '/certifications': `${(process.env.BASE_PATH || '/').replace(/\/$/, '')}/credentials/`,
    '/expertise': `${(process.env.BASE_PATH || '/').replace(/\/$/, '')}/about/#expertise`,
  },
  // three.js (~185 KB gzip) is only loaded on demand by the About-section robot (dynamic import),
  // so its large chunk never blocks page load; raise the warning threshold accordingly.
  vite: { build: { chunkSizeWarningLimit: 800 } },
  markdown: {
    // Dual syntax themes: dark is applied inline (unchanged default); light colours are exposed
    // as --shiki-light variables and switched on by [data-theme="light"] in global.css.
    shikiConfig: { themes: { dark: 'github-dark', light: 'github-light' }, defaultColor: 'dark' },
  },
});
