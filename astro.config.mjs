import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { soonPaths } from './src/data/nav.ts';

// Production lives at the root of the custom domain (GitHub Pages, custom domain set in the repository's Pages
// settings). Every internal link, asset, canonical URL, sitemap, RSS and robots.txt entry is built from these two
// values, so local development, preview and the GitHub Actions build all use the same configuration.
export default defineConfig({
  site: 'https://essamshaaban.com',
  base: '/',
  // Pages marked `soon` in src/data/nav.ts are not open yet: keep them out of the sitemap.
  integrations: [sitemap({ filter: (page) => !soonPaths.some((p) => new URL(page).pathname.endsWith(p)) })],
  // The Certifications page is now Credentials; keep the old URL working (static meta-refresh page on GitHub Pages).
  // Expertise is now a section of the About page; keep the old URL working the same way.
  redirects: {
    '/certifications': '/credentials/',
    '/expertise': '/about/#expertise',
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
