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

// Right-sized variants for images that are displayed much smaller than their files (pages pick them up only when the
// file exists, via src/lib/images.ts):
//   - raster credential badges: 48px (hero chips, shown at 22px) and 240px (credentials page, shown at up to 120px)
//   - the hero portrait: an 800px step between the existing 600px and 1040px files (phones need about 770px)
const variants = [];
for (const f of fs.readdirSync(path.join(pub, 'badges')).filter(n => /\.(png|jpe?g|webp)$/i.test(n))) {
  for (const size of [48, 240]) variants.push([`badges/${f}`, `thumbs/badges/${f.replace(/\.[a-z0-9]+$/i, '')}-${size}.webp`, { width: size, height: size, fit: 'inside' }]);
}
variants.push(['essam-shaaban-cutout.webp', 'thumbs/essam-shaaban-cutout-800.webp', { width: 800 }]);
let vMade = 0, vSkipped = 0;
for (const [from, to, resize] of variants) {
  const src = path.join(pub, from), out = path.join(pub, to);
  if (!fs.existsSync(src)) continue;
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) { vSkipped++; continue; }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(src).resize({ ...resize, withoutEnlargement: true }).webp({ quality: 82, effort: 6, alphaQuality: 90 }).toFile(out);
  vMade++;
}
console.log(`image variants: ${vMade} written, ${vSkipped} up to date`);
