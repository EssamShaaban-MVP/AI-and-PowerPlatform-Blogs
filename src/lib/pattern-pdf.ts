// PDF reports for the Agentic AI Pattern Explorer, generated entirely in the browser with jsPDF (MIT licence; loaded
// only when a visitor asks for a PDF). Two reports:
//   downloadPatternPdf(id)        – everything about one pattern: plain-language summary, workflow diagram, agent roles,
//                                   technical specification, trade-offs, governance, implementation technologies,
//                                   look-alikes, the developer implementation guide (with code) and documentation links
//   downloadComparisonPdf(a, b)   – the side-by-side comparison: key differences, both diagrams and every compared aspect
// The text is real PDF text (selectable, searchable) and documentation links stay clickable. Content comes from the
// same central data as the page (src/data/*, src/lib/pattern-compare.ts), so the PDF always matches the explorer.
import { jsPDF } from 'jspdf';
import { SUPPORT_LABEL, type PatternSpec } from '../data/agentic-patterns';
import { diagramPng, type ExportInfo } from './diagram-export';
import { COMPARE_GROUPS, ROW_LABEL, differences, pairOf, kindLabel, type Pair } from './pattern-compare';

export type PdfSite = { siteName: string; toolUrl: string; implBase: string };   // toolUrl: absolute tool page URL

// ---- Text: the built-in PDF fonts cover Windows-1252, so map the few other characters the content uses ----
const WINANSI = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const SUBST: Record<string, string> = { '→': '->', '←': '<-', '⇄': '<->', '≥': '>=', '≤': '<=', '✓': '', ' ': ' ', ' ': ' ', ' ': ' ' };
const clean = (t: string) => [...t].map(c => SUBST[c] ?? (c.charCodeAt(0) < 256 || WINANSI.includes(c) ? c : '?')).join('');

// ---- Page geometry and styles (A4 portrait, points) ----
const W = 595.28, H = 841.89, M = 50, CW = W - M * 2, TOP = 56, BOTTOM = 62;
type RGB = [number, number, number];
const C = { ink: [24, 32, 48] as RGB, muted: [92, 106, 128] as RGB, accent: [24, 112, 196] as RGB, violet: [110, 86, 210] as RGB,
  navy: [11, 24, 48] as RGB, rule: [214, 222, 233] as RGB, soft: [238, 245, 252] as RGB, code: [244, 246, 249] as RGB, green: [22, 138, 92] as RGB, red: [190, 62, 62] as RGB };
type Style = { size: number; bold?: boolean; italic?: boolean; mono?: boolean; color: RGB };
const BODY: Style = { size: 10, color: C.ink };
const SMALL: Style = { size: 8.5, color: C.muted };
const LABEL: Style = { size: 8, bold: true, color: C.accent };
const MONO: Style = { size: 7.6, mono: true, color: C.ink };

// A laid-out line of text: drawn at the writer's cursor, with optional bullet, link or code background.
type Line = { text: string; st: Style; indent: number; bullet?: string; url?: string; code?: boolean; gap?: number; grp?: number };
// Content blocks, laid out into lines for a given width.
type Block =
  | { t: 'p'; text: string; st?: Style }
  | { t: 'li'; text: string; marker?: string; st?: Style }
  | { t: 'label'; text: string }
  | { t: 'link'; text: string; url: string }
  | { t: 'code'; text: string }
  | { t: 'gap'; h?: number };

class Writer {
  doc: jsPDF; y = TOP;
  constructor(doc: jsPDF) { this.doc = doc; }
  font(st: Style) {
    this.doc.setFont(st.mono ? 'courier' : 'helvetica', st.bold ? (st.italic ? 'bolditalic' : 'bold') : st.italic ? 'italic' : 'normal');
    this.doc.setFontSize(st.size); this.doc.setTextColor(...st.color);
  }
  split(text: string, width: number, st: Style): string[] { this.font(st); return this.doc.splitTextToSize(clean(text), width) as string[]; }
  lh = (st: Style) => st.size * (st.mono ? 1.32 : 1.42);
  newPage() { this.doc.addPage(); this.y = TOP; }
  ensure(h: number) { if (this.y + h > H - BOTTOM) this.newPage(); }

  /** Lay out blocks for a column width. */
  layout(blocks: Block[], width: number): Line[] {
    const out: Line[] = [];
    let grp = 0;
    for (const b of blocks) {
      const start = out.length; grp++;
      if (b.t === 'gap') { out.push({ text: '', st: BODY, indent: 0, gap: b.h ?? 5 }); continue; }
      if (b.t === 'label') { out.push({ text: '', st: BODY, indent: 0, gap: 3 }); this.split(b.text.toUpperCase(), width, LABEL).forEach(t => out.push({ text: t, st: LABEL, indent: 0 })); continue; }
      if (b.t === 'link') { this.split(b.text, width - 12, { ...BODY, color: C.accent }).forEach((t, k) => out.push({ text: t, st: { ...BODY, color: C.accent }, indent: 12, bullet: k ? undefined : '•', url: b.url, grp })); continue; }
      if (b.t === 'code') {
        const cw = width - 16;
        b.text.split('\n').forEach(raw => {
          const lines = raw.trim() === '' ? [''] : this.split(raw.replace(/\t/g, '    '), cw, MONO);
          lines.forEach((t, k) => out.push({ text: (k ? '  ' : '') + t, st: MONO, indent: 8, code: true }));
        });
        continue;
      }
      const st = b.st ?? BODY;
      if (b.t === 'li') { this.split(b.text, width - 14, st).forEach((t, k) => out.push({ text: t, st, indent: 14, bullet: k ? undefined : (b.marker ?? '•'), grp })); continue; }
      this.split(b.text, width, st).forEach(t => out.push({ text: t, st, indent: 0 }));
      for (let k = start; k < out.length; k++) out[k].grp = grp;
    }
    return out;
  }
  height = (l: Line) => (l.gap !== undefined ? l.gap : this.lh(l.st));
  drawLine(l: Line, x: number) {
    if (l.gap !== undefined) return;
    this.font(l.st);
    const base = this.y + l.st.size * (l.st.mono ? 1.0 : 1.05);
    if (l.bullet) { this.font({ ...l.st, color: l.st.color === C.accent ? C.accent : C.muted }); this.doc.text(clean(l.bullet), x + l.indent - 10, base); this.font(l.st); }
    if (l.url) this.doc.textWithLink(l.text, x + l.indent, base, { url: l.url });
    else this.doc.text(l.text, x + l.indent, base);
  }
  /** Render one column of blocks across pages. */
  blocks(blocks: Block[], x = M, width = CW) {
    const lines = this.layout(blocks, width);
    for (let i = 0; i < lines.length;) {
      const l = lines[i];
      if (l.code) {
        // A code run: paint one background per page, then the text on top (so no line covers the one above it).
        let j = i; while (j < lines.length && lines[j].code) j++;
        for (let k = i; k < j;) {
          this.ensure(this.lh(lines[k].st) + 6);
          let n = 0, hs = 0;
          while (k + n < j && this.y + hs + this.lh(lines[k + n].st) <= H - BOTTOM - 4) { hs += this.lh(lines[k + n].st); n++; }
          this.doc.setFillColor(...C.code); this.doc.rect(x, this.y - 3, width, hs + 6, 'F');
          for (let q = 0; q < n; q++) { this.drawLine(lines[k + q], x); this.y += this.lh(lines[k + q].st); }
          this.y += 4; k += n;
        }
        i = j; continue;
      }
      // Keep a short item or paragraph together on one page (long ones may still break).
      if (l.grp !== undefined && (i === 0 || lines[i - 1].grp !== l.grp)) {
        let gh = 0; for (let k = i; k < lines.length && lines[k].grp === l.grp; k++) gh += this.height(lines[k]);
        if (gh <= 140) this.ensure(gh);
      }
      const h = this.height(l); if (l.gap === undefined) this.ensure(h);
      this.drawLine(l, x); this.y += h; i++;
    }
  }
  /** Render several columns side by side, line by line, so page breaks keep the columns in step. */
  columns(cols: Block[][], xs: number[], width: number) {
    const laid = cols.map(c => this.layout(c, width));
    const n = Math.max(...laid.map(l => l.length));
    for (let i = 0; i < n; i++) {
      const row = laid.map(l => l[i]).filter(Boolean) as Line[];
      const h = Math.max(...row.map(l => this.height(l)));
      if (row.some(l => l.gap === undefined)) this.ensure(h);
      laid.forEach((l, k) => { if (l[i]) this.drawLine(l[i], xs[k]); });
      this.y += h;
    }
  }
  heading(text: string, sub?: string) {
    this.ensure(52); this.y += 14;
    this.font({ size: 13.5, bold: true, color: C.navy }); this.doc.text(clean(text), M, this.y + 12);
    if (sub) { this.font(SMALL); this.doc.text(clean(sub), W - M, this.y + 12, { align: 'right' }); }
    this.y += 19; this.doc.setDrawColor(...C.accent); this.doc.setLineWidth(1.2); this.doc.line(M, this.y, M + 36, this.y);
    this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.6); this.doc.line(M + 36, this.y, W - M, this.y); this.y += 9;
  }
  subheading(text: string) { this.ensure(30); this.y += 8; this.font({ size: 11, bold: true, color: C.ink }); this.doc.text(clean(text), M, this.y + 10); this.y += 17; }
  /** Highlighted box (plain-language summary). */
  callout(label: string, text: string) {
    const lines = this.split(text, CW - 24, { size: 11, color: C.ink }), lh = 11 * 1.45, h = 22 + lines.length * lh + 10;
    this.ensure(h);
    this.doc.setFillColor(...C.soft); this.doc.setDrawColor(...C.rule); this.doc.roundedRect(M, this.y, CW, h, 6, 6, 'FD');
    this.doc.setFillColor(...C.accent); this.doc.rect(M, this.y, 3, h, 'F');
    this.font(LABEL); this.doc.text(clean(label.toUpperCase()), M + 14, this.y + 15);
    this.font({ size: 11, color: C.ink }); lines.forEach((t, k) => this.doc.text(t, M + 14, this.y + 28 + k * lh + 8));
    this.y += h + 10;
  }
  /** Two-column key facts table. */
  facts(rows: [string, string][]) {
    const kw = 128, vw = CW - kw - 12;
    this.ensure(92);
    rows.forEach(([k, v]) => {
      const vl = this.split(v, vw, BODY), h = Math.max(1, vl.length) * this.lh(BODY) + 8;
      this.ensure(h);
      this.doc.setDrawColor(...C.rule); this.doc.setLineWidth(0.5); this.doc.line(M, this.y, W - M, this.y);
      this.font({ ...SMALL, bold: true, color: C.muted }); this.doc.text(clean(k), M, this.y + 13);
      this.font(BODY); vl.forEach((t, i) => this.doc.text(t, M + kw + 12, this.y + 13 + i * this.lh(BODY)));
      this.y += h;
    });
    this.doc.setDrawColor(...C.rule); this.doc.line(M, this.y, W - M, this.y); this.y += 6;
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
function cover(w: Writer, eyebrow: string, title: string, sub: string, link: { text: string; url: string }) {
  const doc = w.doc, titleLines = w.split(title, CW, { size: 22, bold: true, color: [255, 255, 255] }), bandH = 74 + titleLines.length * 27 + 34;
  doc.setFillColor(...C.navy); doc.rect(0, 0, W, bandH, 'F');
  doc.setFillColor(...C.accent); doc.rect(0, bandH - 4, W * 0.55, 4, 'F'); doc.setFillColor(...C.violet); doc.rect(W * 0.55, bandH - 4, W * 0.45, 4, 'F');
  w.font({ size: 8.5, bold: true, color: [127, 220, 255] }); doc.text(clean(eyebrow.toUpperCase()), M, 44);
  w.font({ size: 22, bold: true, color: [255, 255, 255] }); titleLines.forEach((t, k) => doc.text(t, M, 74 + k * 27));
  w.font({ size: 10, color: [201, 216, 234] }); doc.text(clean(sub), M, 74 + titleLines.length * 27 + 4);
  w.font({ size: 9, color: [127, 220, 255] }); doc.textWithLink(clean(link.text), M, bandH - 16, { url: link.url });
  w.y = bandH + 18;
}
function footer(doc: jsPDF, site: PdfSite, label: string) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...C.rule); doc.setLineWidth(0.5); doc.line(M, H - 40, W - M, H - 40);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...C.muted);
    doc.textWithLink(clean(`${label} · ${site.siteName} · ${site.toolUrl.replace(/^https?:\/\//, '')}`), M, H - 27, { url: site.toolUrl });
    doc.text(`Page ${i} of ${n}`, W - M, H - 27, { align: 'right' });
  }
}
const info = (p: Pair, site: PdfSite): ExportInfo => ({ title: p.p.title, kind: kindLabel(p.p), flow: p.p.flow, slug: p.p.slug, siteName: site.siteName, siteUrl: site.toolUrl.replace(/^https?:\/\//, '') });
// "High - note"; when the note already starts with the level ("Required by design…"), show the note alone.
const levelText = (l: string, note?: string) => (!note ? l : note.toLowerCase().startsWith(l.toLowerCase()) ? note : `${l} - ${note}`);
const facts = (s: PatternSpec): [string, string][] => [
  ['Category', s.category], ['Execution model', s.execution], ['Coordination', s.coordination],
  ['Complexity', s.complexity], ['Relative latency', levelText(s.latency.level, s.latency.note)],
  ['Predictability', levelText(s.predictability.level, s.predictability.note)], ['Scalability', s.scalability],
  ['Human intervention', levelText(s.human.level, s.human.note)],
];
const ROLE_NAMES = ['Bolt', 'Nova', 'Pixel'];
const save = (doc: jsPDF, name: string) => doc.save(name);

type ImplTab = { label: string; verificationLabel: string; verificationNote: string; source?: string; dependencies: string[]; steps?: string[];
  flow: string[]; config: string[]; security: string[]; docs: { label: string; url: string; kind?: string }[]; code?: { lang: string; source: string } };

/** One pattern: every detail shown in the explorer, plus the developer implementation guide. */
export async function downloadPatternPdf(id: string, site: PdfSite): Promise<string> {
  const p = pairOf(id), s = p.s, t = p.p;
  const [png, impl] = await Promise.all([
    diagramPng(p.i, info(p, site), 2),
    fetch(`${site.implBase}/${id}.json`).then(r => (r.ok ? r.json() : null)).then(d => (d?.tabs ?? []) as ImplTab[]).catch(() => [] as ImplTab[]),
  ]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  doc.setProperties({ title: `${t.title} - Agentic AI Pattern Explorer`, subject: t.desc, author: site.siteName, creator: 'Agentic AI Pattern Explorer' });
  const w = new Writer(doc), url = `${site.toolUrl}?pattern=${t.slug}`;
  cover(w, 'Agentic AI Pattern Explorer · Pattern report', t.title, `${kindLabel(t)} · ${SUPPORT_LABEL[s.support]}`, { text: 'Open this pattern in the interactive explorer ->', url });

  w.callout('In plain terms', t.analogy);
  w.blocks([{ t: 'p', text: t.desc }, { t: 'gap', h: 4 }, { t: 'p', text: `Good for: ${t.use}`, st: { ...BODY, color: C.muted } }]);

  w.heading('Workflow');
  w.image(png.dataUrl, png.w, png.h);
  w.blocks([{ t: 'p', text: t.flow, st: { ...SMALL, italic: true } }]);
  const roles = t.roles.map((r, k) => (r ? { t: 'li' as const, text: `${ROLE_NAMES[k]} - ${r[0]}: ${r[1]}` } : null)).filter(Boolean) as Block[];
  if (roles.length) { w.subheading('Agent roles in the simulation'); w.blocks(roles); }

  w.heading('Technical specification');
  w.blocks([{ t: 'p', text: s.technical }, { t: 'gap', h: 4 }, { t: 'p', text: `Platform support: ${SUPPORT_LABEL[s.support]}. ${s.supportNote}`, st: { ...BODY, color: C.muted } }, { t: 'gap', h: 6 }]);
  w.facts(facts(s));

  w.heading('When to use it');
  w.columns([[{ t: 'label', text: 'Use when' }, ...s.whenToUse.map(x => ({ t: 'li' as const, text: x }))], [{ t: 'label', text: 'Avoid when' }, ...s.whenToAvoid.map(x => ({ t: 'li' as const, text: x }))]], [M, M + CW / 2 + 8], CW / 2 - 8);
  w.heading('Strengths and trade-offs');
  w.columns([[{ t: 'label', text: 'Advantages' }, ...s.advantages.map(x => ({ t: 'li' as const, text: x }))], [{ t: 'label', text: 'Limitations and trade-offs' }, ...s.limitations.map(x => ({ t: 'li' as const, text: x }))]], [M, M + CW / 2 + 8], CW / 2 - 8);
  w.heading('Enterprise use cases'); w.blocks(s.useCases.map(x => ({ t: 'li', text: x })));
  w.heading('Security and governance'); w.blocks(s.security.map(x => ({ t: 'li', text: x })));
  w.heading('Failure handling and recovery'); w.blocks(s.failure.map(x => ({ t: 'li', text: x })));
  w.heading('Implementation technologies');
  w.blocks(s.implementations.flatMap(im => [{ t: 'li' as const, text: `${im.tech} - ${SUPPORT_LABEL[im.support]}: ${im.note}` }]));
  w.heading('Often confused with');
  w.blocks(t.confusedWith.flatMap(c => [{ t: 'li' as const, text: `${pairOf(c.id).p.tab}: ${c.text}` }]));
  w.heading('Official documentation');
  w.blocks(s.docs.map(d => ({ t: 'link', text: d.kind === 'research' ? `${d.label} (research paper)` : d.label, url: d.url })));

  if (impl.length) {
    w.newPage();
    w.heading('Developer implementation');
    w.blocks([{ t: 'p', text: 'Verified = based on an official Microsoft Learn sample · Illustrative = documented APIs in an untested composition · Conceptual = implementation approach only.', st: SMALL }]);
    for (const tab of impl) {
      w.subheading(`${tab.label} · ${tab.verificationLabel}`);
      w.blocks([{ t: 'p', text: tab.source ? `${tab.verificationNote} Based on: ${tab.source}.` : tab.verificationNote, st: { ...SMALL, italic: true } }]);
      w.blocks([{ t: 'label', text: 'Required technologies' }, ...tab.dependencies.map(x => ({ t: 'li' as const, text: x }))]);
      if (tab.code) w.blocks([{ t: 'gap', h: 6 }, { t: 'code', text: tab.code.source }, { t: 'gap', h: 4 }]);
      if (tab.steps?.length) w.blocks([{ t: 'label', text: 'Implementation approach' }, ...tab.steps.map((x, k) => ({ t: 'li' as const, text: x, marker: `${k + 1}.` }))]);
      w.blocks([{ t: 'label', text: 'Execution flow' }, ...tab.flow.map((x, k) => ({ t: 'li' as const, text: x, marker: `${k + 1}.` }))]);
      w.blocks([{ t: 'label', text: 'Configuration' }, ...tab.config.map(x => ({ t: 'li' as const, text: x }))]);
      w.blocks([{ t: 'label', text: 'Authentication and security' }, ...tab.security.map(x => ({ t: 'li' as const, text: x }))]);
      w.blocks([{ t: 'label', text: 'Documentation' }, ...tab.docs.map(d => ({ t: 'link' as const, text: d.label, url: d.url })), { t: 'gap', h: 8 }]);
    }
  }
  w.blocks([{ t: 'gap', h: 10 }, { t: 'p', text: `Generated on ${today()} from ${site.toolUrl}. The explorer's workflows are interactive simulations with illustrative agents and sample data; no live AI agents or models are called. Technical content was checked against Microsoft Learn; Microsoft Agent Framework, Foundry and Copilot Studio change often, so confirm details in the linked documentation.`, st: { ...SMALL, italic: true } }]);
  footer(doc, site, `${t.title}`);
  const name = `agentic-ai-pattern-${t.slug}.pdf`;
  save(doc, name);
  return name;
}

/** Two patterns side by side: key differences, both diagrams and every compared aspect. */
export async function downloadComparisonPdf(idA: string, idB: string, site: PdfSite): Promise<string> {
  const a = pairOf(idA), b = pairOf(idB);
  const [pa, pb] = await Promise.all([diagramPng(a.i, info(a, site), 2), diagramPng(b.i, info(b, site), 2)]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  doc.setProperties({ title: `${a.p.tab} vs ${b.p.tab} - Pattern comparison`, author: site.siteName, creator: 'Agentic AI Pattern Explorer' });
  const w = new Writer(doc), url = `${site.toolUrl}?compare=${a.p.slug},${b.p.slug}#compare`;
  cover(w, 'Agentic AI Pattern Explorer · Pattern comparison', `${a.p.title} vs ${b.p.title}`, 'Neither pattern is better in general: the right choice depends on your task, risk and constraints.', { text: 'Open this comparison in the interactive explorer ->', url });

  w.heading('Key differences');
  w.blocks(differences(a, b).map(x => ({ t: 'li', text: x })));

  const colW = CW / 2 - 8, xs = [M, M + CW / 2 + 8];
  const head = (p: Pair, side: string): Block[] => [{ t: 'label', text: `Pattern ${side}` }, { t: 'p', text: p.p.title, st: { size: 11, bold: true, color: C.ink } }, { t: 'p', text: `${kindLabel(p.p)} · ${SUPPORT_LABEL[p.s.support]}`, st: SMALL }];
  const cell = (key: string, p: Pair): Block[] => {
    const s = p.s, li = (xs: string[]) => xs.map(x => ({ t: 'li' as const, text: x }));
    switch (key) {
      case 'desc': return [{ t: 'p', text: p.p.desc }, { t: 'p', text: `Good for: ${p.p.use}`, st: { ...BODY, color: C.muted } }];
      case 'exec': return [{ t: 'p', text: s.execution }];
      case 'coord': return [{ t: 'p', text: s.coordination }];
      case 'complexity': return [{ t: 'p', text: s.complexity }];
      case 'latency': return [{ t: 'p', text: levelText(s.latency.level, s.latency.note) }];
      case 'scale': return [{ t: 'p', text: s.scalability }];
      case 'predict': return [{ t: 'p', text: levelText(s.predictability.level, s.predictability.note) }];
      case 'human': return [{ t: 'p', text: levelText(s.human.level, s.human.note) }];
      case 'adv': return li(s.advantages);
      case 'lim': return li(s.limitations);
      case 'use': return [...li(s.useCases), { t: 'label', text: 'Best when' }, ...li(s.whenToUse)];
      case 'sec': return li(s.security);
      case 'impl': return li(s.implementations.map(im => `${im.tech} - ${SUPPORT_LABEL[im.support]}: ${im.note}`));
      case 'docs': return s.docs.map(d => ({ t: 'link' as const, text: d.label, url: d.url }));
      default: return [];
    }
  };

  for (const g of COMPARE_GROUPS) {
    w.heading(g.label);
    if (g.id === 'glance') { w.columns([head(a, 'A'), head(b, 'B')], xs, colW); w.y += 6; }
    for (const key of g.keys) {
      if (key === 'diagram') {
        w.ensure(pa.h * Math.min(CW / pa.w, 1) + 64);           // keep the heading with the first diagram
        w.subheading(ROW_LABEL.diagram);
        ([[a, pa, 'A'], [b, pb, 'B']] as const).forEach(([p, img, side]) => w.labeledImage(`Pattern ${side} · ${p.p.tab}`, img.dataUrl, img.w, img.h));
        continue;
      }
      w.ensure(40);
      w.blocks([{ t: 'label', text: ROW_LABEL[key] }]);
      w.columns([cell(key, a), cell(key, b)], xs, colW);
      w.y += 4; w.doc.setDrawColor(...C.rule); w.doc.setLineWidth(0.4); w.doc.line(M, w.y, W - M, w.y); w.y += 2;
    }
  }
  w.blocks([{ t: 'gap', h: 10 }, { t: 'p', text: `Generated on ${today()} from ${site.toolUrl}. Ratings are relative judgements for comparing patterns, not measured benchmarks. Confirm platform details in the linked Microsoft Learn documentation.`, st: { ...SMALL, italic: true } }]);
  footer(doc, site, `${a.p.tab} vs ${b.p.tab}`);
  const name = `agentic-ai-patterns-${a.p.slug}-vs-${b.p.slug}.pdf`;
  save(doc, name);
  return name;
}
