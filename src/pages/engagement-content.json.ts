// Content manifest for the engagement backend's controlled sync: every published article and available tool with its
// stable id, title and path. Built with the site; the Worker reads it (daily, or on demand from the admin portal).
import { getCollection } from 'astro:content';
import { availableTools, hasOwnPage, toolPath } from '../data/tools';
import { articleContentId, toolContentId } from '../data/engagement';

export async function GET() {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  const items = [
    ...posts.map(p => ({ id: articleContentId(p.id), kind: 'article', title: p.data.title, path: `/blog/${p.id}/` })),
    ...availableTools.filter(hasOwnPage).map(t => ({ id: toolContentId(t.id), kind: 'tool', title: t.name, path: toolPath(t) })),
  ];
  return new Response(JSON.stringify({ version: 1, items }, null, 1), { headers: { 'Content-Type': 'application/json' } });
}
