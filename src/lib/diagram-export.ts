// Client-side export of a pattern's workflow diagram as a standalone SVG or high-resolution PNG (no backend, no
// third-party service). The export is a clean, complete diagram, never a capture of the page or of an animation frame:
//   1. The diagram is drawn fresh, off-screen, with the shared renderer (no highlighted path, no moving tokens) in its
//      wide layout, whatever the screen size.
//   2. Every element gets the page's computed styles inlined, so the file looks exactly like the on-site diagram
//      without duplicating the CSS (src/styles/pages.css stays the single source of the visual design).
//   3. It is framed on its own dark background (readable in any viewer, independent of the site's light/dark theme)
//      with the pattern name and type, a legend of the connector and component types it uses, and a small attribution.
//   4. The site font (Urbanist) is embedded, so text renders and fits the same everywhere; system fonts are the fallback.
// PNG: the SVG is rasterised on a canvas at 3× scale (about 2,000–2,600 px wide).
import fontUrl from '@fontsource-variable/urbanist/files/urbanist-latin-wght-normal.woff2?url';
import { DIAGRAMS, drawDiagram, type EK, type NK } from './pattern-diagrams';

export type ExportInfo = { title: string; kind: string; flow: string; slug: string; siteName: string; siteUrl: string };
const SVGNS = 'http://www.w3.org/2000/svg';
const FONT = "'Urbanist Variable','Urbanist','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const STYLE_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'opacity',
  'paint-order', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-anchor'];
const EDGE_LEGEND: [EK, string][] = [['flow', 'Flow'], ['bi', 'Two-way exchange'], ['cond', 'Conditional route'], ['async', 'Event subscription'],
  ['fb', 'Feedback / retry loop'], ['yes', 'Pass / approved'], ['stop', 'Reject / terminate']];
const NODE_LEGEND: [NK, string][] = [['dec', 'Decision point'], ['human', 'Human approval'], ['tool', 'Tool'], ['event', 'Event'], ['hub', 'Shared component'], ['agent', 'Worker agent']];

// The site font as a data URI (fetched once, from this site). Without it the export falls back to system fonts.
let fontFace: Promise<string> | null = null;
const embeddedFont = () => (fontFace ??= fetch(fontUrl)
  .then(r => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
  .then(b => new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); }))
  .then(uri => `@font-face{font-family:'Urbanist Variable';font-style:normal;font-weight:100 900;src:url(${uri}) format('woff2')}`)
  .catch(() => ''));

const el = (tag: string, attrs: Record<string, string | number> = {}, parent?: Element, text?: string) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  parent?.append(e);
  return e;
};
// Copy computed styles from a rendered tree onto its clone (same structure, walked in parallel).
const inlineStyles = (src: Element, dst: Element) => {
  const a = [src, ...src.querySelectorAll('*')], b = [dst, ...dst.querySelectorAll('*')];
  a.forEach((s, i) => {
    const cs = getComputedStyle(s), d = b[i] as SVGElement;
    d.removeAttribute('class');
    // 'none' is kept on purpose: an unfilled path must stay unfilled (SVG's default fill is black).
    STYLE_PROPS.forEach(p => { const v = cs.getPropertyValue(p); if (v && v !== 'normal' && v !== 'auto') d.style.setProperty(p, v); });
    if (cs.textTransform === 'uppercase' && s.childElementCount === 0) d.textContent = (s.textContent ?? '').toUpperCase();
  });
};
const textWidth = (() => {
  const ctx = document.createElement('canvas').getContext('2d');
  return (t: string, font: string) => { if (!ctx) return t.length * 6.5; ctx.font = font; return ctx.measureText(t).width; };
})();

/** Build the standalone SVG markup and its size for pattern `idx`. */
export async function buildDiagramSvg(idx: number, info: ExportInfo): Promise<{ svg: string; w: number; h: number }> {
  const fontCss = await embeddedFont();
  await document.fonts?.ready;
  // 1. Fresh off-screen render (needs to be in the document for text measurement and computed styles).
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;pointer-events:none;visibility:hidden';
  const live = document.createElementNS(SVGNS, 'svg') as SVGSVGElement;
  live.setAttribute('class', 'ag-diagram');
  host.append(live); document.body.append(host);
  try {
    const drawn = drawDiagram(live, idx, false, info.flow);
    const D = DIAGRAMS[idx];
    const usedEdges = new Set(D.edges.map(e => e.k)), usedNodes = new Set(D.nodes.map(n => n.k));
    const sampleEdge = (k: EK) => [...drawn.edges.values()].find(e => e.k === k)?.g;
    const sampleNode = (k: NK) => { const id = D.nodes.find(n => n.k === k)?.id; return id ? drawn.nodes.get(id) : undefined; };

    // 2. Frame layout.
    const PAD = 36, W = Math.max(D.w + PAD * 2, 720), TOP = 96;
    const legendFont = `600 11.5px ${FONT}`;
    type Item = { w: number; draw: (g: Element) => void };
    const items: Item[] = [];
    EDGE_LEGEND.filter(([k]) => usedEdges.has(k)).forEach(([k, label]) => {
      const src = sampleEdge(k); if (!src) return;
      items.push({ w: 34 + textWidth(label, legendFont), draw: g => {
        const path = src.querySelector('path')!.cloneNode() as SVGPathElement;
        path.setAttribute('d', 'M0 0 L24 0'); inlineStyles(src.querySelector('path')!, path); g.append(path);
        el('text', { x: 32, y: 4 }, g, label);
      } });
    });
    NODE_LEGEND.filter(([k]) => usedNodes.has(k)).forEach(([k, label]) => {
      const src = sampleNode(k)?.firstElementChild; if (!src) return;
      items.push({ w: 34 + textWidth(label, legendFont), draw: g => {
        const shape = k === 'dec' ? el('polygon', { points: '12 -7 24 0 12 7 0 0' }) : el('rect', { x: 2, y: -6, width: 20, height: 12, rx: ['hub', 'event'].includes(k) ? 6 : 3 });
        inlineStyles(src, shape); g.append(shape);
        el('text', { x: 32, y: 4 }, g, label);
      } });
    });
    const rows: Item[][] = [[]]; let x = 0;
    items.forEach(it => { if (x + it.w > W - PAD * 2 && rows[rows.length - 1].length) { rows.push([]); x = 0; } rows[rows.length - 1].push(it); x += it.w + 22; });
    const legendH = items.length ? rows.length * 22 + 16 : 0;
    const H = TOP + D.h + 12 + legendH + 46;

    // 3. Compose the standalone document.
    const out = el('svg', { xmlns: SVGNS, width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': 'ag-x-title ag-x-desc' });
    el('title', { id: 'ag-x-title' }, out, `${info.title} — workflow diagram`);
    el('desc', { id: 'ag-x-desc' }, out, `${info.flow} Source: ${info.siteName}, ${info.siteUrl}`);
    const defs = el('defs', {}, out);
    el('style', {}, defs, `${fontCss}text{font-family:${FONT}}`);
    const bg = el('linearGradient', { id: 'ag-x-bg', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#0b1830' }, bg); el('stop', { offset: 1, 'stop-color': '#081120' }, bg);
    el('rect', { width: W, height: H, fill: 'url(#ag-x-bg)' }, out);
    el('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1, fill: 'none', stroke: '#1d3250' }, out);
    el('text', { x: PAD, y: 34, fill: '#7fbde3', 'font-size': 11, 'font-weight': 800, 'letter-spacing': 1.3 }, out, info.kind.toUpperCase());
    el('text', { x: PAD, y: 62, fill: '#eef4fc', 'font-size': 22, 'font-weight': 700, 'letter-spacing': -0.3 }, out, info.title);
    el('line', { x1: PAD, y1: 80, x2: W - PAD, y2: 80, stroke: '#1d3250' }, out);
    // the diagram itself: clone of the live render with its computed styles inlined (markers keep their unique ids)
    const clone = live.cloneNode(true) as SVGSVGElement;
    inlineStyles(live, clone);
    const g = el('g', { transform: `translate(${((W - D.w) / 2).toFixed(1)} ${TOP})` }, out);
    [...clone.childNodes].forEach(n => g.append(n));
    // legend
    if (items.length) {
      const ly = TOP + D.h + 16;
      el('line', { x1: PAD, y1: ly - 6, x2: W - PAD, y2: ly - 6, stroke: '#1d3250' }, out);
      rows.forEach((row, r) => {
        let lx = PAD;
        row.forEach(it => {
          const lg = el('g', { transform: `translate(${lx.toFixed(1)} ${ly + 14 + r * 22})`, fill: '#a9bace', 'font-size': 11.5, 'font-weight': 600 }, out);
          it.draw(lg); lx += it.w + 22;
        });
      });
    }
    // attribution: small and unobtrusive, bottom edge
    const fy = H - 18;
    el('text', { x: PAD, y: fy, fill: '#7f97b1', 'font-size': 11, 'font-weight': 600 }, out, 'Agentic AI Pattern Explorer · illustrative workflow');
    el('text', { x: W - PAD, y: fy, fill: '#7f97b1', 'font-size': 11, 'font-weight': 600, 'text-anchor': 'end' }, out, `${info.siteName} · ${info.siteUrl}`);
    return { svg: '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(out), w: W, h: H };
  } finally {
    host.remove();
  }
}

const save = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

/** Export pattern `idx` as an SVG or PNG file download. Resolves with the file name; rejects if the browser can't. */
export async function exportDiagram(idx: number, info: ExportInfo, format: 'svg' | 'png', scale = 3): Promise<string> {
  const { svg, w, h } = await buildDiagramSvg(idx, info);
  const base = `agentic-ai-pattern-${info.slug}-workflow`;
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  if (format === 'svg') { save(svgBlob, `${base}.svg`); return `${base}.svg`; }
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.decoding = 'sync';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob>((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('PNG encoding failed'))), 'image/png'));
    save(png, `${base}.png`);
    return `${base}.png`;
  } finally {
    URL.revokeObjectURL(url);
  }
}
