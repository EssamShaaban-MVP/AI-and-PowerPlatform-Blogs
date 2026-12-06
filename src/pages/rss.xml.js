// RSS feed for technical articles: <base>/rss.xml
import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';

// Stable item IDs across the move to https://essamshaaban.com: articles published before the domain migration keep
// the <guid> they had on the old GitHub Pages address, so feed readers don't show them again as new. Only the ID is
// kept; every link points to the new domain. Articles published after the migration use their new URL as the ID.
const LEGACY_GUID_BASE = 'https://essamshaaban-mvp.github.io/AI-and-PowerPlatform-Blogs/blog/';
const MIGRATED_ON = new Date('2026-12-07T00:00:00Z');
const legacyGuid = (post) => (post.data.date < MIGRATED_ON ? `<guid isPermaLink="false">${LEGACY_GUID_BASE}${post.id}/</guid>` : undefined);

export async function GET(context) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const home = new URL(`${base}/`, context.site).href;
  const posts = (await getCollection('blog', ({ data }) => !data.draft))
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  return rss({
    title: 'Essam Shaaban — Technical Blog',
    description: 'Hands-on notes on Microsoft Foundry, agentic AI, Power Platform, and secure integration.',
    site: home,
    trailingSlash: true,
    xmlns: { atom: 'http://www.w3.org/2005/Atom' },
    customData: `<language>en-us</language><atom:link href="${new URL(`${base}/rss.xml`, context.site).href}" rel="self" type="application/rss+xml"/>`,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      link: new URL(`${base}/blog/${post.id}/`, context.site).href,
      customData: legacyGuid(post),
      categories: [post.data.category, ...post.data.tags],
      author: 'Essam Shaaban',
    })),
  });
}
