// Helpers shared by the blog pages and components.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Site-relative path -> URL that works under the GitHub Pages base path. */
export const withBase = (path: string) => base + path;

export const postUrl = (id: string) => `${base}/blog/${id}/`;

/**
 * Cover image for an article: the `cover` set in its frontmatter (a file under /public/blog-images),
 * otherwise the generated share image for that article (`npm run og`).
 */
export const coverSrc = (post: { id: string; data: { cover?: string } }) => withBase(post.data.cover ?? `/og/blog/${post.id}.jpg`);

/**
 * The article shown in the "Featured Article" section of /blog/, chosen by `featured: true` in an article's frontmatter.
 *   - Only published articles count: drafts are never featured (pass the already-filtered, published list).
 *   - None flagged: returns null and the section is not shown; the article library looks exactly as before.
 *   - More than one flagged: the most recent by `date` wins, and the build prints a warning naming the others.
 */
export function featuredPost<T extends { id: string; data: { featured?: boolean; draft?: boolean; date: Date } }>(posts: T[]): T | null {
  const flagged = posts.filter(p => p.data.featured && !p.data.draft).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  if (flagged.length > 1) console.warn(`[featured] ${flagged.length} articles have featured: true; showing "${flagged[0].id}". Also flagged: ${flagged.slice(1).map(p => p.id).join(', ')}`);
  return flagged[0] ?? null;
}
