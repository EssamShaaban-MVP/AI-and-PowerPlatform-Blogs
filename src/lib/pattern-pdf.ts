// PDF reports for the Agentic AI Pattern Explorer, generated entirely in the browser with jsPDF (MIT licence; loaded
// only when a visitor asks for a PDF). Two reports:
//   downloadPatternPdf(id)        – everything about one pattern: summary and ratings at a glance, workflow diagram, agent
//                                   roles, technical specification, trade-offs, governance, implementation technologies,
//                                   look-alikes, documentation links, and an appendix with the developer implementation guide
//   downloadComparisonPdf(a, b)   – the side-by-side comparison: ratings, key differences, both diagrams and every aspect
// Layout: a cover band, numbered sections (also PDF bookmarks), a running header and a footer with page numbers.
// The text is real PDF text (selectable, searchable) and documentation links stay clickable. Content comes from the
// same central data as the page (src/data/*, src/lib/pattern-compare.ts), so the PDF always matches the explorer.
import { jsPDF } from 'jspdf';
import { SUPPORT_LABEL, PATTERN_FAMILIES, patternCatalog, type PatternSpec, type Support } from '../data/agentic-patterns';
import { diagramPng, type ExportInfo } from './diagram-export';
import { COMPARE_GROUPS, ROW_LABEL, RATED, RATED_WORDS, SIDES, differences, extremes, pairOf, kindLabel, type Pair } from './pattern-compare';

export type PdfSite = { siteName: string; toolUrl: string; implBase: string };   // toolUrl: absolute tool page URL

// ---- Text: the built-in PDF fonts cover Windows-1252, so map the few other characters the content uses ----
const WINANSI = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const SUBST: Record<string, string> = { '→': '->', '←': '<-', '⇄': '<->', '≥': '>=', '≤': '<=', '✓': '', ' ': ' ', ' ': ' ', ' ': ' ' };
const clean = (t: string) => [...t].map(c => SUBST[c] ?? (c.charCodeAt(0) < 256 || WINANSI.includes(c) ? c : '?')).join('');

// ---- Page geometry and styles (A4 portrait, points) ----
const W = 595.28, H = 841.89, M = 50, CW = W - M * 2, TOP = 62, BOTTOM = 62;
type RGB = [number, number, number];
const C = { ink: [24, 32, 48] as RGB, muted: [92, 106, 128] as RGB, accent: [24, 112, 196] as RGB, violet: [110, 86, 210] as RGB,
  navy: [11, 24, 48] as RGB, rule: [214, 222, 233] as RGB, soft: [238, 245, 252] as RGB, zebra: [247, 249, 252] as RGB, code: [245, 247, 250] as RGB,
  green: [22, 128, 86] as RGB, red: [184, 58, 58] as RGB, amber: [170, 104, 8] as RGB, grey: [96, 108, 126] as RGB };
/** A light background version of a colour. */
const tint = (c: RGB, k = 0.88): RGB => c.map(v => Math.round(v + (255 - v) * k)) as RGB;
type Style = { size: number; bold?: boolean; italic?: boolean; mono?: boolean; color: RGB };
const BODY: Style = { size: 9.8, color: C.ink };
const SMALL: Style = { size: 8.4, color: C.muted };
const LABEL: Style = { size: 7.6, bold: true, color: C.accent };
const MONO: Style = { size: 7.4, mono: true, color: C.ink };
const SUPPORT_COLOR: Record<Support, RGB> = { native: C.green, feature: C.accent, 'building-blocks': C.amber, custom: C.grey };
const VERIFY_COLOR: Record<string, RGB> = { tested: C.accent, verified: C.green, illustrative: C.amber, conceptual: C.grey };
const LEVEL_N: Record<string, number> = { Low: 1, Medium: 2, High: 3, Optional: 1, Recommended: 2, Required: 3 };

// A laid-out line of text: drawn at the writer's cursor, with optional bullet, link or code background.
type Line = { text: string; st: Style; indent: number; bullet?: string; bulletColor?: RGB; url?: string; code?: boolean; gap?: number; grp?: number; lbl?: boolean };
// Content blocks, laid out into lines for a given width.
type Block =
  | { t: 'p'; text: string; st?: Style; indent?: number }
  | { t: 'li'; text: string; marker?: string; st?: Style; color?: RGB }
  | { t: 'label'; text: string; color?: RGB }
  | { t: 'link'; text: string; url: string }
  | { t: 'code'; text: string }
  | { t: 'gap'; h?: number };
type Tile = { label: string; value: string; n?: number; color?: RGB };

class Writer {
  doc: jsPDF; y = TOP; section = 0;
  constructor(doc: jsPDF) { this.doc = doc; }
  font(st: Style) {
    this.doc.setFont(st.mono ? 'courier' : 'helvetica', st.bold ? (st.italic ? 'bolditalic' : 'bold') : st.italic ? 'italic' : 'normal');
    this.doc.setFontSize(st.size); this.doc.setTextColor(...st.color);
  }
  split(text: string, width: number, st: Style): string[] { this.font(st); return this.doc.splitTextToSize(clean(text), width) as string[]; }
  lh = (st: Style) => st.size * (st.mono ? 1.32 : 1.45);
  newPage() { this.doc.addPage(); this.y = TOP; }
  ensure(h: number) { if (this.y + h > H - BOTTOM) this.newPage(); }
  room = () => H - BOTTOM - this.y;
  bookmark(title: string) { this.doc.outline.add(null, clean(title), { pageNumber: this.doc.getCurrentPageInfo().pageNumber }); }

  /** Lay out blocks for a column width. */
  layout(blocks: Block[], width: number): Line[] {
    const out: Line[] = [];
    let grp = 0;
    for (const b of blocks) {
      const start = out.length; grp++;
      if (b.t === 'gap') { out.push({ text: '', st: BODY, indent: 0, gap: b.h ?? 5 }); continue; }
      if (b.t === 'label') { out.push({ text: '', st: BODY, indent: 0, gap: 4 }); const st = { ...LABEL, color: b.color ?? LABEL.color }; this.split(b.text.toUpperCase(), width, st).forEach(t => out.push({ text: t, st, indent: 0, grp, lbl: true })); out.push({ text: '', st: BODY, indent: 0, gap: 2, grp }); continue; }
      if (b.t === 'link') { const st = { ...BODY, color: C.accent }; this.split(b.text, width - 14, st).forEach((t, k) => out.push({ text: t, st, indent: 14, bullet: k ? undefined : '>', bulletColor: C.accent, url: b.url, grp })); continue; }
      if (b.t === 'code') {
        const cw = width - 20;
        b.text.split('\n').forEach(raw => {
          const lines = raw.trim() === '' ? [''] : this.split(raw.replace(/\t/g, '    '), cw, MONO);
          lines.forEach((t, k) => out.push({ text: (k ? '  ' : '') + t, st: MONO, indent: 10, code: true }));
        });
        continue;
      }
      const st = b.st ?? BODY;
      if (b.t === 'li') {
        const ind = b.marker ? 16 : 13;
        this.split(b.text, width - ind, st).forEach((t, k) => out.push({ text: t, st, indent: ind, bullet: k ? undefined : (b.marker ?? '•'), bulletColor: b.color, grp }));
        out.push({ text: '', st: BODY, indent: 0, gap: 1.5, grp });
        continue;
      }
      this.split(b.text, width - (b.indent ?? 0), st).forEach(t => out.push({ text: t, st, indent: b.indent ?? 0 }));
      for (let k = start; k < out.length; k++) out[k].grp = grp;
    }
    return out;
  }
  height = (l: Line) => (l.gap !== undefined ? l.gap : this.lh(l.st));
  drawLine(l: Line, x: number) {
    if (l.gap !== undefined) return;
    this.font(l.st);
    const base = this.y + l.st.size * (l.st.mono ? 1.0 : 1.05);
    if (l.bullet) {
      const bold = l.bullet !== '•';
      this.font({ ...l.st, bold: bold || l.st.bold, color: l.bulletColor ?? (bold ? C.accent : C.muted) });
      this.doc.text(clean(l.bullet), x + l.indent - (bold ? 15 : 10), base); this.font(l.st);
    }
    if (l.url) this.doc.textWithLink(l.text, x + l.indent, base, { url: l.url });
    else this.doc.text(l.text, x + l.indent, base);
  }
  /** Render one column of blocks across pages. */
  blocks(blocks: Block[], x = M, width = CW) {
    const lines = this.layout(blocks, width);
    for (let i = 0; i < lines.length;) {
      const l = lines[i];
      if (l.code) {
        // A code run: paint one framed background per page, then the text on top.
        let j = i; while (j < lines.length && lines[j].code) j++;
        for (let k = i; k < j;) {
          this.ensure(this.lh(lines[k].st) * 3 + 12);
          let n = 0, hs = 0;
          while (k + n < j && this.y + hs + this.lh(lines[k + n].st) <= H - BOTTOM - 8) { hs += this.lh(lines[k + n].st); n++; }
          this.doc.setFillColor(...C.code); this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.5);
          this.doc.rect(x, this.y, width, hs + 12, 'FD');
          this.doc.setFillColor(...C.accent); this.doc.rect(x, this.y, 2, hs + 12, 'F');
          this.y += 6;
          for (let q = 0; q < n; q++) { this.drawLine(lines[k + q], x); this.y += this.lh(lines[k + q].st); }
          this.y += 10; k += n;
        }
        i = j; continue;
      }
      // Keep a short item or paragraph together on one page (long ones may still break); keep labels with what follows.
      if (l.grp !== undefined && (i === 0 || lines[i - 1].grp !== l.grp)) {
        let gh = 0, k = i; for (; k < lines.length && lines[k].grp === l.grp; k++) gh += this.height(lines[k]);
        const next = lines[k]?.grp;                                                  // a label also keeps its first item
        if (l.lbl && next !== undefined) for (; k < lines.length && lines[k].grp === next; k++) gh += this.height(lines[k]);
        if (gh <= 150) this.ensure(gh);
      }
      const h = this.height(l); if (l.gap === undefined) this.ensure(h);
      this.drawLine(l, x); this.y += h; i++;
    }
  }
  /** Render several columns side by side, line by line, so page breaks keep the columns in step. */
  columns(cols: Block[][], xs: number[], width: number) {
    const laid = cols.map(c => this.layout(c, width));
    // Usually: each column flows on its own from the same top (items stay aligned to their own column), kept on one page.
    const hs = laid.map(l => l.reduce((s, x) => s + this.height(x), 0)), tall = Math.max(...hs);
    if (tall <= H - TOP - BOTTOM - 20) {
      this.ensure(tall);
      const y0 = this.y;
      laid.forEach((l, k) => { this.y = y0; l.forEach(x => { this.drawLine(x, xs[k]); this.y += this.height(x); }); });
      this.y = y0 + tall; return;
    }
    // Longer than a page: line by line, so page breaks keep the columns in step.
    const n = Math.max(...laid.map(l => l.length));
    for (let i = 0; i < n; i++) {
      const row = laid.map(l => l[i]).filter(Boolean) as Line[];
      const h = Math.max(...row.map(l => this.height(l)));
      if (row.some(l => l.gap === undefined)) this.ensure(h);
      laid.forEach((l, k) => { if (l[i]) this.drawLine(l[i], xs[k]); });
      this.y += h;
    }
  }
  /** Numbered section heading (also a PDF bookmark). */
  heading(text: string, opts: { numbered?: boolean; minAfter?: number } = {}) {
    const numbered = opts.numbered ?? true;
    this.ensure(46 + (opts.minAfter ?? 40)); this.y += 16;
    let x = M;
    if (numbered) {
      this.section++;
      const num = String(this.section).padStart(2, '0');
      this.font({ size: 10, bold: true, color: C.accent }); this.doc.text(num, M, this.y + 12);
      x = M + this.doc.getTextWidth(num) + 9;
    }
    this.font({ size: 13.5, bold: true, color: C.navy }); this.doc.text(clean(text), x, this.y + 12);
    this.bookmark(numbered ? `${this.section}. ${text}` : text);
    this.y += 19; this.doc.setDrawColor(...C.accent); this.doc.setLineWidth(1.2); this.doc.line(M, this.y, M + 36, this.y);
    this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.6); this.doc.line(M + 36, this.y, W - M, this.y); this.y += 10;
  }
  subheading(text: string, minAfter = 40) { this.ensure(26 + minAfter); this.y += 8; this.font({ size: 10.8, bold: true, color: C.ink }); this.doc.text(clean(text), M, this.y + 10); this.y += 17; }
  /** A small rounded label (badge) at baseline `y`; returns its width. */
  pill(text: string, x: number, y: number, color: RGB, size = 7.2, align: 'left' | 'right' = 'left') {
    this.font({ size, bold: true, color }); const t = clean(text), tw = this.doc.getTextWidth(t), pw = tw + 10, ph = size + 5.5;
    const px = align === 'right' ? x - pw : x;
    this.doc.setFillColor(...tint(color)); this.doc.setDrawColor(...tint(color, 0.6)); this.doc.setLineWidth(0.5);
    this.doc.roundedRect(px, y - size - 1.6, pw, ph, ph / 2, ph / 2, 'FD');
    this.doc.text(t, px + 5, y); return pw;
  }
  /** Three-segment rating meter (Low / Medium / High). */
  meter(x: number, y: number, n: number, color: RGB) {
    for (let k = 0; k < 3; k++) { this.doc.setFillColor(...(k < n ? color : tint(color, 0.8))); this.doc.roundedRect(x + k * 17, y, 14, 4, 2, 2, 'F'); }
  }
  /** Row of tiles: label, value and an optional rating meter. */
  scorecard(tiles: Tile[]) {
    const gap = 8, tw = (CW - gap * (tiles.length - 1)) / tiles.length;
    const vals = tiles.map(t => this.split(t.value, tw - 18, { size: 10.5, bold: true, color: C.ink }).slice(0, 2));
    const th = 24 + Math.max(...vals.map(v => v.length)) * 13 + (tiles.some(t => t.n) ? 12 : 2) + 8;
    this.ensure(th + 6);
    tiles.forEach((t, k) => {
      const x = M + k * (tw + gap), col = t.color ?? C.accent;
      this.doc.setFillColor(255, 255, 255); this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.6); this.doc.roundedRect(x, this.y, tw, th, 5, 5, 'FD');
      this.doc.setFillColor(...col); this.doc.rect(x + 0.3, this.y + 5, 2.2, th - 10, 'F');
      this.font({ size: 7, bold: true, color: C.muted }); this.doc.text(clean(t.label.toUpperCase()), x + 10, this.y + 15);
      this.font({ size: 10.5, bold: true, color: C.ink }); vals[k].forEach((v, i) => this.doc.text(v, x + 10, this.y + 30 + i * 13));
      if (t.n) this.meter(x + 10, this.y + th - 14, t.n, col);
    });
    this.y += th + 10;
  }
  /** Highlighted box (plain-language summary). */
  callout(label: string, text: string, color = C.accent) {
    const lines = this.split(text, CW - 28, { size: 11, color: C.ink }), lh = 11 * 1.45, h = 26 + lines.length * lh + 8;
    this.ensure(h);
    this.doc.setFillColor(...tint(color, 0.93)); this.doc.setDrawColor(...tint(color, 0.7)); this.doc.setLineWidth(0.6); this.doc.roundedRect(M, this.y, CW, h, 5, 5, 'FD');
    this.doc.setFillColor(...color); this.doc.rect(M + 0.3, this.y + 5, 2.6, h - 10, 'F');
    this.font({ ...LABEL, color }); this.doc.text(clean(label.toUpperCase()), M + 15, this.y + 15);
    this.font({ size: 11, color: C.ink }); lines.forEach((t, k) => this.doc.text(t, M + 15, this.y + 32 + k * lh));
    this.y += h + 12;
  }
  /** Small grey information box. */
  note(title: string, text: string) {
    const lines = this.split(text, CW - 24, { ...SMALL }), lh = this.lh(SMALL), h = 28 + lines.length * lh;
    this.ensure(h + 8); this.y += 6;
    this.doc.setFillColor(...C.zebra); this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.5); this.doc.roundedRect(M, this.y, CW, h, 5, 5, 'FD');
    this.font({ size: 7.6, bold: true, color: C.muted }); this.doc.text(clean(title.toUpperCase()), M + 12, this.y + 15);
    this.font(SMALL); lines.forEach((t, k) => this.doc.text(t, M + 12, this.y + 27 + k * lh));
    this.y += h + 8;
  }
  /** Key / value table with alternating row shading; a value can carry a rating meter. */
  facts(rows: { k: string; v: string; n?: number }[]) {
    const kw = 120, vw = CW - kw - 24, pad = 6;
    this.ensure(96);
    rows.forEach((r, i) => {
      const vl = this.split(r.v, vw - (r.n ? 64 : 0), BODY), h = Math.max(1, vl.length) * this.lh(BODY) + pad * 2;
      this.ensure(h);
      if (i % 2 === 0) { this.doc.setFillColor(...C.zebra); this.doc.rect(M, this.y, CW, h, 'F'); }
      this.font({ size: 8.2, bold: true, color: C.muted }); this.doc.text(clean(r.k), M + 10, this.y + pad + 9);
      const vx = M + kw + 14;
      if (r.n) this.meter(vx, this.y + pad + 4.5, r.n, C.accent);
      this.font(BODY); vl.forEach((t, k) => this.doc.text(t, vx + (r.n ? 64 : 0), this.y + pad + 9 + k * this.lh(BODY)));
      this.y += h;
    });
    this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.5); this.doc.line(M, this.y, W - M, this.y); this.y += 8;
  }
  /** Two side-by-side cards with a coloured title; falls back to plain columns when they don't fit on one page. */
  cards(cards: { title: string; color: RGB; items: string[] }[]) {
    const gap = 12, cw = (CW - gap) / 2, inner = cw - 24;
    const laid = cards.map(c => this.layout(c.items.map(x => ({ t: 'li' as const, text: x, color: c.color })), inner));
    const bodyH = Math.max(...laid.map(l => l.reduce((s, x) => s + this.height(x), 0)));
    const h = bodyH + 40;
    if (h > H - TOP - BOTTOM) { this.columns(cards.map(c => [{ t: 'label' as const, text: c.title, color: c.color }, ...c.items.map(x => ({ t: 'li' as const, text: x }))]), [M, M + cw + gap], cw); return; }
    this.ensure(h + 4);
    const y0 = this.y;
    cards.forEach((c, k) => {
      const x = M + k * (cw + gap);
      this.doc.setFillColor(255, 255, 255); this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.6); this.doc.roundedRect(x, y0, cw, h, 5, 5, 'FD');
      this.doc.setFillColor(...tint(c.color, 0.9)); this.doc.roundedRect(x, y0, cw, 24, 5, 5, 'F'); this.doc.rect(x, y0 + 14, cw, 10, 'F');
      this.doc.setFillColor(...c.color); this.doc.rect(x, y0 + 22.5, cw, 1.5, 'F');
      this.font({ size: 8, bold: true, color: c.color }); this.doc.text(clean(c.title.toUpperCase()), x + 12, y0 + 15.5);
      this.y = y0 + 32; laid[k].forEach(l => { this.drawLine(l, x + 12); this.y += this.height(l); });
    });
    this.y = y0 + h + 8;
  }
  /** Table with a header row: technology, support badge, note. */
  supportTable(rows: { tech: string; support: Support; note: string }[]) {
    const c1 = 118, c2 = 118, c3 = CW - c1 - c2, pad = 6;
    const headRow = () => {
      this.doc.setFillColor(...C.navy); this.doc.rect(M, this.y, CW, 18, 'F');
      this.font({ size: 7.4, bold: true, color: [255, 255, 255] });
      ['TECHNOLOGY', 'PLATFORM SUPPORT', 'HOW'].forEach((t, k) => this.doc.text(t, M + 10 + [0, c1, c1 + c2][k], this.y + 12));
      this.y += 18;
    };
    this.ensure(60); headRow();
    rows.forEach((r, i) => {
      const tl = this.split(r.tech, c1 - 16, { ...BODY, bold: true }), nl = this.split(r.note, c3 - 16, BODY);
      const h = Math.max(tl.length, nl.length, 1) * this.lh(BODY) + pad * 2;
      if (this.y + h > H - BOTTOM) { this.newPage(); headRow(); }
      if (i % 2 === 1) { this.doc.setFillColor(...C.zebra); this.doc.rect(M, this.y, CW, h, 'F'); }
      this.font({ ...BODY, bold: true }); tl.forEach((t, k) => this.doc.text(t, M + 10, this.y + pad + 9 + k * this.lh(BODY)));
      this.pill(SUPPORT_LABEL[r.support], M + c1 + 10, this.y + pad + 9, SUPPORT_COLOR[r.support]);
      this.font(BODY); nl.forEach((t, k) => this.doc.text(t, M + c1 + c2 + 10, this.y + pad + 9 + k * this.lh(BODY)));
      this.y += h;
    });
    this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.5); this.doc.line(M, this.y, W - M, this.y); this.y += 8;
  }
  /** An image with its small label above it, kept together on one page. */
  labeledImage(label: string, dataUrl: string, w: number, h: number) {
    const dh = h * Math.min(CW / w, (H - TOP - BOTTOM - 30) / h);
    this.ensure(dh + 30);
    this.blocks([{ t: 'label', text: label }]);
    this.image(dataUrl, w, h);
  }
  image(dataUrl: string, w: number, h: number, x = M, width = CW) {
    const s = Math.min(width / w, (H - TOP - BOTTOM) / h), dw = w * s, dh = h * s;
    this.ensure(dh + 6); this.doc.addImage(dataUrl, 'PNG', x, this.y, dw, dh); this.y += dh + 8;
  }
}

// ---- Shared pieces ----
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
function cover(w: Writer, eyebrow: string, title: string, sub: string, meta: string, link: { text: string; url: string }) {
  const doc = w.doc, titleLines = w.split(title, CW, { size: 24, bold: true, color: [255, 255, 255] }), bandH = 82 + titleLines.length * 29 + 46;
  doc.setFillColor(...C.navy); doc.rect(0, 0, W, bandH, 'F');
  doc.setFillColor(...C.accent); doc.rect(0, bandH - 4, W * 0.55, 4, 'F'); doc.setFillColor(...C.violet); doc.rect(W * 0.55, bandH - 4, W * 0.45, 4, 'F');
  w.font({ size: 8.2, bold: true, color: [127, 220, 255] }); doc.text(clean(eyebrow.toUpperCase()), M, 46);
  w.font({ size: 8.2, color: [160, 182, 208] }); doc.text(clean(meta), W - M, 46, { align: 'right' });
  w.font({ size: 24, bold: true, color: [255, 255, 255] }); titleLines.forEach((t, k) => doc.text(t, M, 82 + k * 29));
  w.font({ size: 10.5, color: [201, 216, 234] }); doc.text(clean(sub), M, 82 + titleLines.length * 29 + 2);
  w.font({ size: 9, bold: true, color: [127, 220, 255] }); doc.textWithLink(clean(link.text), M, bandH - 20, { url: link.url });
  w.y = bandH + 22;
}
/** Running header (from page 2) and footer with page numbers on every page. */
function chrome(doc: jsPDF, site: PdfSite, label: string) {
  const n = doc.getNumberOfPages(), host = site.toolUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...C.accent); doc.text('AGENTIC AI PATTERN EXPLORER', M, 34);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.muted); doc.text(clean(label), W - M, 34, { align: 'right' });
      doc.setDrawColor(...C.rule); doc.setLineWidth(0.5); doc.line(M, 40, W - M, 40);
    }
    doc.setDrawColor(...C.rule); doc.setLineWidth(0.5); doc.line(M, H - 40, W - M, H - 40);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...C.muted);
    doc.textWithLink(clean(`${site.siteName} · ${host}`), M, H - 27, { url: site.toolUrl });
    doc.setFont('helvetica', 'bold'); doc.text(`${i} / ${n}`, W - M, H - 27, { align: 'right' });
  }
}
const info = (p: Pair, site: PdfSite): ExportInfo => ({ title: p.p.title, kind: kindLabel(p.p), flow: p.p.flow, slug: p.p.slug, siteName: site.siteName, siteUrl: site.toolUrl.replace(/^https?:\/\//, '') });
// "High - note"; when the note already starts with the level ("Required by design…"), show the note alone.
const levelText = (l: string, note?: string) => (!note ? l : note.toLowerCase().startsWith(l.toLowerCase()) ? note : `${l} - ${note}`);
const facts = (s: PatternSpec) => [
  { k: 'Category', v: s.category }, { k: 'Execution model', v: s.execution }, { k: 'Coordination', v: s.coordination },
  { k: 'Complexity', v: s.complexity, n: LEVEL_N[s.complexity] },
  { k: 'Relative latency', v: levelText(s.latency.level, s.latency.note), n: LEVEL_N[s.latency.level] },
  { k: 'Predictability', v: levelText(s.predictability.level, s.predictability.note), n: LEVEL_N[s.predictability.level] },
  { k: 'Relative operational cost', v: levelText(s.cost.level, s.cost.note), n: LEVEL_N[s.cost.level] },
  { k: 'Scalability', v: s.scalability },
  { k: 'Human intervention', v: levelText(s.human.level, s.human.note), n: LEVEL_N[s.human.level] },
];
const tiles = (s: PatternSpec): Tile[] => [
  { label: 'Platform support', value: SUPPORT_LABEL[s.support], color: SUPPORT_COLOR[s.support] },
  { label: 'Complexity', value: s.complexity, n: LEVEL_N[s.complexity] },
  { label: 'Latency', value: s.latency.level, n: LEVEL_N[s.latency.level] },
  { label: 'Predictability', value: s.predictability.level, n: LEVEL_N[s.predictability.level] },
  { label: 'Human role', value: s.human.level, n: LEVEL_N[s.human.level], color: C.amber },
];
const familyOf = (group: number) => PATTERN_FAMILIES[group]?.label ?? '';
const ROLE_NAMES = ['Bolt', 'Nova', 'Pixel'];
const ROLE_COLORS: RGB[] = [[30, 150, 200], [118, 96, 214], [24, 160, 140]];

type ImplTab = { label: string; verification: string; verificationLabel: string; verificationNote: string; source?: string; samples?: { label: string; url: string }[]; dependencies: string[]; steps?: string[];
  flow: string[]; config: string[]; security: string[]; docs: { label: string; url: string; kind?: string }[]; code?: { lang: string; source: string } };

/** One pattern: every detail shown in the explorer, plus the developer implementation guide. */
export async function downloadPatternPdf(id: string, site: PdfSite): Promise<string> {
  const p = pairOf(id), s = p.s, t = p.p;
  const [png, impl] = await Promise.all([
    diagramPng(p.i, info(p, site), 2),
    fetch(`${site.implBase}/${id}.json`).then(r => (r.ok ? r.json() : null)).then(d => (d?.tabs ?? []) as ImplTab[]).catch(() => [] as ImplTab[]),
  ]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  doc.setProperties({ title: `${t.title} - Agentic AI Pattern Explorer`, subject: t.desc, author: site.siteName, creator: 'Agentic AI Pattern Explorer',
    keywords: `agentic AI, multi-agent, orchestration, ${t.tab}, Microsoft Agent Framework, Microsoft Foundry, Copilot Studio` });
  const w = new Writer(doc), url = `${site.toolUrl}?pattern=${t.slug}`;
  cover(w, 'Pattern report', t.title, kindLabel(t), `Pattern ${p.i + 1} of ${patternCatalog.length} · ${familyOf(t.group)} · ${today()}`,
    { text: 'Open this pattern in the interactive explorer  ->', url });

  // 1. Overview: the summary a reader needs in 30 seconds.
  w.heading('Overview');
  w.blocks([{ t: 'p', text: t.desc, st: { ...BODY, size: 10.5 } }, { t: 'gap', h: 8 }]);
  w.callout('In plain terms', t.analogy);
  w.blocks([{ t: 'label', text: 'Good for' }, { t: 'p', text: t.use }, { t: 'gap', h: 10 }]);
  w.scorecard(tiles(s));

  // 2. Workflow
  w.heading('Workflow', { minAfter: png.h * Math.min(CW / png.w, 1) + 10 });   // never leave the heading without its diagram
  w.image(png.dataUrl, png.w, png.h);
  w.blocks([{ t: 'p', text: t.flow, st: { ...SMALL, italic: true } }]);
  const roles = t.roles.map((r, k) => (r ? { t: 'li' as const, text: `${ROLE_NAMES[k]} · ${r[0]} - ${r[1]}`, color: ROLE_COLORS[k] } : null)).filter(Boolean) as Block[];
  if (roles.length) { w.blocks([{ t: 'label', text: 'Agent roles in the simulation' }, ...roles]); }

  // 3. Technical specification
  w.heading('Technical specification', { minAfter: 120 });
  w.blocks([{ t: 'p', text: s.technical }, { t: 'gap', h: 8 }]);
  w.facts(facts(s));
  // Content freshness: review date, what was checked, and lifecycle notes as stated in Microsoft documentation.
  const fr = s.freshness, reviewed = new Date(`${fr.reviewed}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  w.blocks([{ t: 'label', text: 'Content freshness' },
    { t: 'p', text: `Last reviewed ${reviewed}. Checked against ${fr.checkedAgainst.map(x => (x.version ? `${x.name} (${x.version})` : x.name)).join(', ')}.`, st: { ...BODY, color: C.muted } },
    ...fr.availability.map(av => ({ t: 'li' as const, text: `${av.tech} - ${av.status}: ${av.note}` }))]);

  // 4–5. Decision support
  w.heading('When to use it', { minAfter: 90 });
  w.cards([{ title: 'Use when', color: C.green, items: s.whenToUse }, { title: 'Avoid when', color: C.red, items: s.whenToAvoid }]);
  w.heading('Strengths and trade-offs', { minAfter: 90 });
  w.cards([{ title: 'Advantages', color: C.green, items: s.advantages }, { title: 'Limitations and trade-offs', color: C.red, items: s.limitations }]);

  // 6–8. Operating it
  w.heading('Enterprise use cases'); w.blocks(s.useCases.map(x => ({ t: 'li', text: x })));
  w.heading('Security and governance'); w.blocks(s.security.map(x => ({ t: 'li', text: x })));
  w.heading('Failure handling and recovery'); w.blocks(s.failure.map(x => ({ t: 'li', text: x })));
  w.heading('Implementation considerations'); w.blocks(s.considerations.map(x => ({ t: 'li', text: x })));

  // 9. Platforms
  w.heading('Implementation technologies', { minAfter: 70 });
  w.blocks([{ t: 'p', text: s.supportNote, st: { ...BODY, color: C.muted } }, { t: 'gap', h: 6 }]);
  w.supportTable(s.implementations.map(im => ({ tech: im.tech, support: im.support, note: im.note })));

  // 10. Look-alikes
  w.heading('Often confused with');
  t.confusedWith.forEach(c => w.blocks([{ t: 'p', text: pairOf(c.id).p.title, st: { ...BODY, bold: true } }, { t: 'p', text: c.text, st: { ...BODY, color: C.muted } }, { t: 'gap', h: 6 }]));

  // 11. Sources
  w.heading('Official documentation');
  w.blocks(s.docs.map(d => ({ t: 'link', text: d.kind === 'research' ? `${d.label} (research paper)` : d.label, url: d.url })));
  w.note('About this report', `Generated on ${today()} from ${site.toolUrl}. The explorer's workflows are interactive simulations with illustrative agents and sample data; no live AI agents or models are called. Ratings are relative judgements for comparing patterns, not measured benchmarks. Technical content was checked against Microsoft Learn; Microsoft Agent Framework, Foundry and Copilot Studio change often, so confirm details in the linked documentation.`);

  // Appendix: developer implementation, one block per platform.
  if (impl.length) {
    w.newPage();
    w.heading('Appendix · Developer implementation', { numbered: false });
    w.blocks([{ t: 'p', text: 'How to build this pattern on each Microsoft platform. Every section is labelled by how far it can be trusted. Tested runnable implementations are run end to end by this site; none is published yet.', st: { ...BODY, color: C.muted } }, { t: 'gap', h: 6 }]);
    let x = M; const legend: [string, string][] = [['verified', 'Official sample: adapted, not run here'], ['illustrative', 'Illustrative: documented APIs, untested'], ['conceptual', 'Conceptual: approach only']];
    w.ensure(20); legend.forEach(([k, l]) => { x += w.pill(l, x, w.y + 9, VERIFY_COLOR[k]) + 8; }); w.y += 20;
    for (const tab of impl) {
      // Title bar: platform name and verification badge.
      w.ensure(140); w.y += 12;
      doc.setFillColor(...C.soft); doc.setDrawColor(...C.rule); doc.setLineWidth(0.5); doc.roundedRect(M, w.y, CW, 26, 4, 4, 'FD');
      w.font({ size: 11.5, bold: true, color: C.navy }); doc.text(clean(tab.label), M + 12, w.y + 17);
      w.bookmark(`Appendix · ${tab.label}`);
      w.pill(tab.verificationLabel, W - M - 10, w.y + 16.5, VERIFY_COLOR[tab.verification] ?? C.grey, 7.2, 'right');
      w.y += 32;
      w.blocks([{ t: 'p', text: tab.source ? `${tab.verificationNote} Based on: ${tab.source}.` : tab.verificationNote, st: { ...SMALL, italic: true } }]);
      w.blocks([{ t: 'label', text: 'What you need' }, ...tab.dependencies.map(x => ({ t: 'li' as const, text: x }))]);
      if (tab.code) w.blocks([{ t: 'label', text: tab.code.lang === 'csharp' ? 'The code · C#' : 'The code · Python' }, { t: 'gap', h: 2 }, { t: 'code', text: tab.code.source }]);
      if (tab.samples?.length) w.blocks([{ t: 'label', text: 'Official samples on GitHub (Microsoft’s code, not run here)' }, ...tab.samples.map(sm => ({ t: 'link' as const, text: `${sm.label} - github.com/microsoft/agent-framework`, url: sm.url }))]);
      if (tab.steps?.length) w.blocks([{ t: 'label', text: 'How to build it' }, ...tab.steps.map((x, k) => ({ t: 'li' as const, text: x, marker: `${k + 1}.` }))]);
      w.blocks([{ t: 'label', text: 'How it runs' }, ...tab.flow.map((x, k) => ({ t: 'li' as const, text: x, marker: `${k + 1}.` }))]);
      w.blocks([{ t: 'label', text: 'Configure' }, ...tab.config.map(x => ({ t: 'li' as const, text: x }))]);
      w.blocks([{ t: 'label', text: 'Secure it' }, ...tab.security.map(x => ({ t: 'li' as const, text: x }))]);
      w.blocks([{ t: 'label', text: 'Documentation' }, ...tab.docs.map(d => ({ t: 'link' as const, text: d.label, url: d.url })), { t: 'gap', h: 6 }]);
    }
  }
  chrome(doc, site, t.title);
  const name = `agentic-ai-pattern-${t.slug}.pdf`;
  doc.save(name);
  return name;
}

/** Two or three patterns side by side: ratings, key differences, every diagram and every compared aspect. */
export async function downloadComparisonPdf(ids: string[], site: PdfSite): Promise<string> {
  const pats = ids.slice(0, 3).map(pairOf), n = pats.length;
  const imgs = await Promise.all(pats.map(p => diagramPng(p.i, info(p, site), 2)));
  const tabs = pats.map(p => p.p.tab), vs = tabs.join(' vs ');
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  doc.setProperties({ title: `${vs} - Pattern comparison`, subject: `${pats.map(p => p.p.title).join(', ')} compared`, author: site.siteName, creator: 'Agentic AI Pattern Explorer' });
  const w = new Writer(doc), url = `${site.toolUrl}?compare=${pats.map(p => p.p.slug).join(',')}#compare`;
  cover(w, 'Pattern comparison', vs, 'None of these patterns is better in general: the right choice depends on your task, risk and constraints.',
    today(), { text: 'Open this comparison in the interactive explorer  ->', url });

  // Columns: one per pattern, marked by letter (A, B, C) as well as colour.
  const gap = n === 3 ? 10 : 12, colW = (CW - gap * (n - 1)) / n, xs = pats.map((_, k) => M + k * (colW + gap));
  const SIDE: RGB[] = [C.accent, C.violet, C.green];
  // Pattern cards: name, type and platform support, side by side.
  const cardsTop = w.y, titleSize = n === 3 ? 10.5 : 12;
  const heads = pats.map(p => w.split(p.p.title, colW - 24, { size: titleSize, bold: true, color: C.ink }));
  const kinds = pats.map(p => w.split(kindLabel(p.p), colW - 24, SMALL));
  const ch = 30 + Math.max(...heads.map(h => h.length)) * 14 + Math.max(...kinds.map(k => k.length)) * 12 + 24;
  pats.forEach((p, k) => {
    const x = xs[k];
    doc.setFillColor(255, 255, 255); doc.setDrawColor(...C.rule); doc.setLineWidth(0.6); doc.roundedRect(x, cardsTop, colW, ch, 5, 5, 'FD');
    doc.setFillColor(...SIDE[k]); doc.rect(x + 0.3, cardsTop + 5, 2.6, ch - 10, 'F');
    w.font({ ...LABEL, color: SIDE[k] }); doc.text(`PATTERN ${SIDES[k]}`, x + 14, cardsTop + 16);
    w.font({ size: titleSize, bold: true, color: C.ink }); heads[k].forEach((t, i) => doc.text(t, x + 14, cardsTop + 32 + i * 14));
    const ky = cardsTop + 32 + heads[k].length * 14;
    w.font(SMALL); kinds[k].forEach((t, i) => doc.text(t, x + 14, ky + i * 12));
    w.pill(SUPPORT_LABEL[p.s.support], x + 14, ky + kinds[k].length * 12 + 10, SUPPORT_COLOR[p.s.support]);
  });
  w.y = cardsTop + ch + 10;

  // 1. Ratings at a glance: one row per qualitative rating, a meter and the level in words for each pattern.
  w.heading('Ratings at a glance', { minAfter: 140 });
  const ratingKeys = ['complexity', 'latency', 'cost', 'predict', 'human'];
  const rk = n === 3 ? 118 : 140, rc = (CW - rk) / n;
  doc.setFillColor(...C.navy); doc.rect(M, w.y, CW, 18, 'F');
  w.font({ size: 7.4, bold: true, color: [255, 255, 255] }); doc.text('RATING', M + 10, w.y + 12);
  pats.forEach((p, k) => doc.text(clean(`${SIDES[k]} · ${p.p.tab}`.toUpperCase()).slice(0, 26), M + rk + k * rc + 10, w.y + 12));
  w.y += 18;
  ratingKeys.forEach((key, i) => {
    const marks = extremes(key, pats);
    if (i % 2 === 1) { doc.setFillColor(...C.zebra); doc.rect(M, w.y, CW, 30, 'F'); }
    const short: Record<string, string> = { complexity: 'Complexity', latency: 'Latency', cost: 'Operational cost', predict: 'Predictability', human: 'Human oversight' };
    w.font({ size: 8.2, bold: true, color: C.muted }); doc.text(short[key], M + 10, w.y + 14, { maxWidth: rk - 14 });
    pats.forEach((p, k) => {
      const x = M + rk + k * rc + 10, r = RATED[key];
      w.meter(x, w.y + 9, r.n(p), SIDE[k]); w.font(BODY); doc.text(r.level(p), x + 56, w.y + 14);
      if (marks[k]) { w.font({ size: 7.4, bold: true, color: C.muted }); doc.text(clean(RATED_WORDS[key][marks[k] === 'high' ? 0 : 1]), x, w.y + 25); }
    });
    w.y += 30;
  });
  doc.setDrawColor(...C.rule); doc.setLineWidth(0.5); doc.line(M, w.y, W - M, w.y); w.y += 4;
  w.blocks([{ t: 'p', text: 'Qualitative ratings compare these patterns with each other; they are not measured benchmarks or prices.', st: { ...SMALL, italic: true } }]);

  // 2. Key differences
  w.heading('Key differences');
  w.blocks(differences(pats).map(x => ({ t: 'li', text: x })));

  const cell = (key: string, p: Pair): Block[] => {
    const s = p.s, li = (xs: string[]) => xs.map(x => ({ t: 'li' as const, text: x }));
    switch (key) {
      case 'plain': return [{ t: 'p', text: p.p.analogy, st: { ...BODY, italic: true } }];
      case 'desc': return [{ t: 'p', text: p.p.desc }, { t: 'gap', h: 3 }, { t: 'p', text: `Good for: ${p.p.use}`, st: { ...BODY, color: C.muted } }];
      case 'exec': return [{ t: 'p', text: s.execution }];
      case 'coord': return [{ t: 'p', text: s.coordination }];
      case 'complexity': return [{ t: 'p', text: s.complexity }];
      case 'latency': return [{ t: 'p', text: levelText(s.latency.level, s.latency.note) }];
      case 'cost': return [{ t: 'p', text: levelText(s.cost.level, s.cost.note) }];
      case 'scale': return [{ t: 'p', text: s.scalability }];
      case 'predict': return [{ t: 'p', text: levelText(s.predictability.level, s.predictability.note) }];
      case 'human': return [{ t: 'p', text: levelText(s.human.level, s.human.note) }];
      case 'adv': return li(s.advantages);
      case 'lim': return [...li(s.limitations), { t: 'label', text: 'Avoid when' }, ...li(s.whenToAvoid)];
      case 'failure': return li(s.failure);
      case 'use': return [...li(s.useCases), { t: 'label', text: 'Best when' }, ...li(s.whenToUse)];
      case 'sec': return li(s.security);
      case 'consider': return li(s.considerations);
      case 'impl': return li(s.implementations.map(im => `${im.tech} - ${SUPPORT_LABEL[im.support]}: ${im.note}`));
      case 'docs': return s.docs.map(d => ({ t: 'link' as const, text: d.label, url: d.url }));
      default: return [];
    }
  };
  // Column headers (letter and name), repeated at the top of each group so long groups stay readable.
  const abHeader = () => {
    w.ensure(60);
    pats.forEach((p, k) => {
      doc.setFillColor(...tint(SIDE[k], 0.9)); doc.rect(xs[k], w.y, colW, 18, 'F'); doc.setFillColor(...SIDE[k]); doc.rect(xs[k], w.y + 16.5, colW, 1.5, 'F');
      w.font({ size: 7.6, bold: true, color: SIDE[k] }); doc.text(clean(`${SIDES[k]} · ${p.p.tab}`.toUpperCase()), xs[k] + 8, w.y + 12, { maxWidth: colW - 12 });
    });
    w.y += 22;
  };

  for (const g of COMPARE_GROUPS) {
    // Keep the group heading, the column headers and the group's first row together on one page.
    const firstKey = g.keys.find(k => k !== 'diagram');
    const firstH = firstKey ? Math.max(...pats.map(p => w.layout(cell(firstKey, p), colW).reduce((h, l) => h + w.height(l), 0))) : 0;
    w.heading(g.label, { minAfter: Math.min(firstH, 320) + 70 });
    if (g.keys.some(k => k !== 'diagram')) abHeader();
    for (const key of g.keys) {
      if (key === 'diagram') {
        w.ensure(imgs[0].h * Math.min(CW / imgs[0].w, 1) + 64);   // keep the heading with the first diagram
        w.subheading(ROW_LABEL.diagram, 0);
        pats.forEach((p, k) => w.labeledImage(`Pattern ${SIDES[k]} · ${p.p.tab}`, imgs[k].dataUrl, imgs[k].w, imgs[k].h));
        continue;
      }
      // Keep the row label with its content (when the row fits on a page).
      const rowH = Math.max(...pats.map(p => w.layout(cell(key, p), colW).reduce((h, l) => h + w.height(l), 0)));
      w.ensure(rowH <= H - TOP - BOTTOM - 40 ? rowH + 24 : 44);
      w.blocks([{ t: 'label', text: ROW_LABEL[key], color: C.navy }]);
      w.columns(pats.map(p => cell(key, p)), xs, colW);
      w.y += 5; doc.setDrawColor(...C.rule); doc.setLineWidth(0.4); doc.line(M, w.y, W - M, w.y); w.y += 2;
    }
  }
  w.note('About this report', `Generated on ${today()} from ${site.toolUrl}. Ratings are relative judgements for comparing patterns, not measured benchmarks. The explorer's workflows are illustrative simulations. Confirm platform details in the linked Microsoft Learn documentation.`);
  chrome(doc, site, vs);
  const name = `agentic-ai-patterns-${pats.map(p => p.p.slug).join('-vs-')}.pdf`;
  doc.save(name);
  return name;
}
