import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import { soonPaths } from './src/data/nav.ts';
import { patternCatalog, specById } from './src/data/agentic-patterns.ts';
import { patternPath } from './src/lib/pattern-pages.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { satteri } from '@astrojs/markdown-satteri';
import { markdownImageSize } from './scripts/markdown-image-size.mjs';

// Sitemap <lastmod> from genuine, hand-maintained dates only (never the build time):
//   articles      frontmatter `updated:` when the content was really changed, otherwise the publication `date:`
//   pattern pages the date their technical content was last reviewed (freshness.reviewed in agentic-patterns.ts)
// Other pages get no lastmod rather than a guessed one.
const lastmod = new Map();
for (const file of readdirSync('./src/content/blog').filter(f => f.endsWith('.md'))) {
  const fm = readFileSync(`./src/content/blog/${file}`, 'utf8').split('---')[1] ?? '';
  if (/^draft:\s*true/m.test(fm)) continue;
  const field = name => fm.match(new RegExp(`^${name}:\\s*['"]?(\\d{4}-\\d{2}-\\d{2})`, 'm'))?.[1];
  const day = field('updated') ?? field('date');
  if (day) lastmod.set(`/blog/${file.replace(/\.md$/, '')}/`, day);
}
for (const p of patternCatalog) {
  const reviewed = specById.get(p.id)?.freshness?.reviewed;
  if (reviewed) lastmod.set(patternPath(p), reviewed);
}

// Production lives at the root of the custom domain (GitHub Pages, custom domain set in the repository's Pages
// settings). Every internal link, asset, canonical URL, sitemap, RSS and robots.txt entry is built from these two
// values, so local development, preview and the GitHub Actions build all use the same configuration.
export default defineConfig({
  site: 'https://essamshaaban.com',
  base: '/',
  // Pages marked `soon` in src/data/nav.ts are not open yet: keep them out of the sitemap. The newsletter confirm /
  // unsubscribe pages (noindex, opened only from email links) are never listed either.
  integrations: [react(), sitemap({
    filter: (page) => !soonPaths.some((p) => new URL(page).pathname.endsWith(p)) && !new URL(page).pathname.startsWith('/newsletter/'),
    serialize: (item) => {
      const day = lastmod.get(new URL(item.url).pathname);
      return day ? { ...item, lastmod: day } : item;
    },
  })],
  // The Certifications page is now Credentials; keep the old URL working (static meta-refresh page on GitHub Pages).
  // Expertise is now a section of the About page; keep the old URL working the same way.
  // The Technology Ecosystem explorer moved from the About section to its own tool page.
  redirects: {
    '/certifications': '/credentials/',
    '/expertise': '/about/#expertise',
    '/about/technology-ecosystem': '/tools/technology-ecosystem/',
  },
  // three.js (~185 KB gzip) is only loaded on demand by the About-section robot (dynamic import),
  // so its large chunk never blocks page load; raise the warning threshold accordingly.
  vite: {
    build: { chunkSizeWarningLimit: 800 },
    // Dev only: the production engagement API answers browsers on essamshaaban.com only, so on localhost the Home
    // "Content reach" would stay at the build-time baseline. The dev server forwards read requests (GET) to it, so
    // local pages show the same live numbers as production. Anything that writes (a view, Love, a comment) is
    // refused here, so testing locally never changes the real counts. See src/data/engagement.ts (apiBase).
    server: {
      proxy: {
        '/__eng': {
          target: 'https://api.essamshaaban.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/__eng/, ''),
          bypass: (req, res) => {
            if (req.method === 'GET' || req.method === 'HEAD') return undefined;
            res.statusCode = 403;
            res.setHeader('content-type', 'application/json');
            res.end('{"error":"read_only_in_dev"}');
            return false;
          },
        },
      },
    },
  },
  markdown: {
    // Article images get their real width/height (no layout shift) and lazy loading.
    processor: satteri({ hastPlugins: [await markdownImageSize()] }),
    // Dual syntax themes: dark is applied inline (unchanged default); light colours are exposed
    // as --shiki-light variables and switched on by [data-theme="light"] in global.css.
    shikiConfig: { themes: { dark: 'github-dark', light: 'github-light' }, defaultColor: 'dark' },
  },
});
