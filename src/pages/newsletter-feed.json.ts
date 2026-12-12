// Feed of published articles for the newsletter's new-article announcements (read by the engagement Worker after a
// production deployment). Articles only: tools, drafts and other pages are never included, so they can never trigger
// an email. Each article keeps its stable id ('article:<slug>', the same id the engagement system uses).
// `build` is the commit this site was built from, so the deployment workflow can wait until this exact build is live.
import fs from 'node:fs';
import path from 'node:path';
import { getCollection } from 'astro:content';
import { articleContentId } from '../data/engagement';
import { abs } from '../lib/seo';

export async function GET() {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  const items = posts.map(p => {
    // Email clients need JPEG/PNG (many cannot show WebP): use the article's generated 1200x630 JPEG share image.
    const og = `/og/blog/${p.id}.jpg`;
    return {
      id: articleContentId(p.id),
      title: p.data.title,
      summary: p.data.description,
      url: abs(`/blog/${p.id}/`),
      cover: fs.existsSync(path.join(process.cwd(), 'public', og)) ? abs(og) : null,
      category: p.data.category,
      date: p.data.date.toISOString().slice(0, 10),
      readingMinutes: p.data.readingMinutes ?? 5,
    };
  });
  return new Response(JSON.stringify({ version: 1, build: process.env.GITHUB_SHA ?? null, items }, null, 1), { headers: { 'Content-Type': 'application/json' } });
}
