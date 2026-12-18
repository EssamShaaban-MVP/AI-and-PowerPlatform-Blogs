// Markdown plugin (Sätteri hast visitor) for article images written as ![alt](src).
//  - Images served from public/ get their real width and height, so the browser reserves their space before they
//    load and the article does not jump while the reader scrolls (Cumulative Layout Shift).
//  - Every article image loads lazily and decodes off the main thread: none of them is the page's largest paint
//    (the cover above the article is, and it is rendered separately with fetchpriority="high").
// Images hosted elsewhere keep their natural size; they still load lazily.
// Visitors run synchronously, so the sizes of the public images are read once, before the build starts.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const IMAGE = /\.(png|jpe?g|webp|gif|avif)$/i;

async function readSizes(publicDir, folders) {
  const sizes = new Map();
  const files = folders.flatMap(folder => {
    const dir = path.join(publicDir, folder);
    return fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter(f => IMAGE.test(f)).map(f => path.join(folder, f)) : [];
  });
  await Promise.all(files.map(async rel => {
    const m = await sharp(path.join(publicDir, rel)).metadata().catch(() => null);
    if (m?.width && m?.height) sizes.set('/' + rel.split(path.sep).join('/'), { width: m.width, height: m.pageHeight ?? m.height });
  }));
  return sizes;
}

/** @param {{ publicDir?: string, folders?: string[] }} [opts] folders under public/ that articles take images from */
export async function markdownImageSize({ publicDir = 'public', folders = ['blog-images'] } = {}) {
  const sizes = await readSizes(path.resolve(publicDir), folders);
  return {
    name: 'image-size',
    element: {
      filter: ['img'],
      visit(node, ctx) {
        const props = node.properties ?? {};
        if (!('loading' in props)) ctx.setProperty(node, 'loading', 'lazy');
        if (!('decoding' in props)) ctx.setProperty(node, 'decoding', 'async');
        if ('width' in props || 'height' in props || typeof props.src !== 'string') return;
        const size = sizes.get(decodeURI(props.src.split(/[?#]/)[0]));
        if (size) {
          ctx.setProperty(node, 'width', size.width);
          ctx.setProperty(node, 'height', size.height);
        }
      },
    },
  };
}
