// Generates small article-card thumbnails into public/thumbs/ (same path as the cover, as .webp).
// Cards show covers about 380px wide (760px on high-density screens), so the full-size covers (up to 1400px)
// are only used on the article page itself. Run after adding an article or changing a cover:  npm run thumbs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const posts = path.join(root, 'src', 'content', 'blog');
const WIDTH = 760;

// Same rule as coverSrc() in src/data/blog.ts: the frontmatter `cover`, otherwise the generated share image.
const covers = fs.readdirSync(posts).filter(f => /\.mdx?$/.test(f)).map(f => {
  const m = fs.readFileSync(path.join(posts, f), 'utf8').match(/^cover:\s*["']?([^"'\r\n]+)["']?\s*$/m);
  return m ? m[1].trim() : `/og/blog/${f.replace(/\.mdx?$/, '')}.jpg`;
});

let made = 0, skipped = 0;
for (const cover of new Set(covers)) {
  const src = path.join(pub, cover);
  if (!fs.existsSync(src)) { console.warn(`missing cover: ${cover}`); continue; }
  const out = path.join(pub, 'thumbs', cover.replace(/\.[a-z0-9]+$/i, '.webp'));
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) { skipped++; continue; }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(src).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 74, effort: 6 }).toFile(out);
  made++;
}
console.log(`thumbnails: ${made} written, ${skipped} up to date`);
