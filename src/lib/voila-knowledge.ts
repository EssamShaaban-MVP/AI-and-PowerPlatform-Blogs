// Voilà website knowledge layer, generated at build time (served as /voila/knowledge.json).
//
// Sources: every published (non-draft) article, the 20 orchestration pattern reference pages, the Pattern Explorer
// and other *available* tools, and the public profile, experience, expertise and credentials data — the same
// sources the pages render, so the knowledge base updates on every deploy with no manual maintenance. Unpublished
// drafts, planned tools, hidden/"soon" pages, engagement data and comments are never read here.
//
// Chunking: articles are split by their own headings (H2/H3), keeping the heading path and the exact anchor
// Astro generates for that heading, then packed into passages of about CHUNK_TARGET characters on paragraph
// boundaries. A fenced code block is never split, so an explanation stays next to its code. Pattern pages use
// their page sections (how it works, when to use, trade-offs, governance, implementation) so each passage links
// to the matching section anchor.
import { getCollection, render } from 'astro:content';
import { site, experience } from '../data/site';
import { certifications, recognitions, achievementBadges, mvp, statusLabel } from '../data/credentials';
import { areas, tech } from '../data/expertise';
import { patternCatalog, specById, SUPPORT_LABEL, catalogById } from '../data/agentic-patterns';
import { GOALS } from '../data/pattern-goals';
import { availableTools, toolPath } from '../data/tools';
import { patternPath, explorerPath, PATTERN_HUB } from './pattern-pages';
import type { Knowledge, KnowledgeDoc, KnowledgeChunk, DocType } from '../assistant/knowledge-types';

const CHUNK_TARGET = 1100;   // characters per passage (≈ 250–300 tokens)
const CHUNK_MAX = 2400;      // hard cap; only a single very long code block can reach it

/** Technology classifications: a doc gets every label whose terms appear in its title, tags or text. */
const TECH: [string, RegExp][] = [
  ['Microsoft Foundry', /\b(foundry|azure ai studio|agent service)\b/i],
  ['Copilot Studio', /\bcopilot studio\b/i],
  ['Power Apps', /\bpower ?apps?\b|\bcanvas app|\bcode apps?\b/i],
  ['Power Automate', /\bpower automate\b|\bcloud flows?\b|\bdesktop flows?\b/i],
  ['Dataverse', /\bdataverse\b/i],
  ['Power BI', /\bpower bi\b/i],
  ['SharePoint', /\bsharepoint\b/i],
  ['Microsoft Agent Framework', /\bagent framework\b/i],
  ['Model Context Protocol', /\bmcp\b|model context protocol/i],
  ['Azure', /\bazure\b/i],
  ['Agentic AI', /\bagentic\b|\bmulti-agent\b|\borchestrat/i],
  ['Generative AI', /\bgpt\b|\bllm\b|\bgenerative\b|\bprompt\b|\btext generation\b/i],
  ['Microsoft Teams', /\bteams\b/i],
  ['Certifications', /\bcertif|\bexam\b|\blearning path/i],
];
const techOf = (...text: string[]) => { const s = text.join(' '); return TECH.filter(([, rx]) => rx.test(s)).map(([n]) => n); };

const clean = (s: string) => s.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** Markdown → plain passage text: keeps code fences, list markers and table rows; drops images, HTML and link URLs. */
function plain(md: string): string {
  const out: string[] = [];
  let inFence = false;
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; out.push(line.trim()); continue; }
    if (inFence) { out.push(line); continue; }
    out.push(line
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => (alt ? `[Image: ${alt}]` : ''))
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/^\s*>\s?/, ''));
  }
  return clean(out.join('\n'));
}

/** Split text into paragraphs, keeping each fenced code block as one unit. */
function blocks(text: string): string[] {
  const res: string[] = [];
  let cur: string[] = [], inFence = false;
  const flush = () => { const b = cur.join('\n').trim(); if (b) res.push(b); cur = []; };
  for (const line of text.split('\n')) {
    const fence = /^\s*(```|~~~)/.test(line);
    if (fence && !inFence) { flush(); inFence = true; cur.push(line); continue; }
    if (fence && inFence) { cur.push(line); inFence = false; flush(); continue; }
    if (!inFence && !line.trim()) { flush(); continue; }
    cur.push(line);
  }
  flush();
  return res;
}

/** Pack paragraphs into passages of about CHUNK_TARGET characters. */
function pack(text: string): string[] {
  const parts: string[] = [];
  let cur = '';
  for (const b0 of blocks(text)) {
    const b = b0.length > CHUNK_MAX ? b0.slice(0, CHUNK_MAX - 20) + '\n… (truncated)' + (b0.startsWith('```') ? '\n```' : '') : b0;
    if (cur && cur.length + b.length + 2 > CHUNK_TARGET) { parts.push(cur); cur = ''; }
    cur = cur ? `${cur}\n\n${b}` : b;
  }
  if (cur) parts.push(cur);
  return parts;
}

class Builder {
  docs: KnowledgeDoc[] = [];
  chunks: KnowledgeChunk[] = [];
  doc(d: Omit<KnowledgeDoc, 'tech'> & { tech?: string[] }, text = ''): number {
    this.docs.push({ ...d, tech: d.tech ?? techOf(d.title, (d.tags ?? []).join(' '), d.category ?? '', text) });
    return this.docs.length - 1;
  }
  private ids = new Set<string>();
  add(doc: number, heading: string, anchor: string, text: string) {
    const key = anchor || heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'top';
    for (const [i, part] of pack(text).entries()) {
      if (part.length < 40 && !/\d/.test(part)) continue; // drop empty fragments
      let id = `${this.docs[doc].id}#${key}${i ? `~${i}` : ''}`;
      for (let n = 2; this.ids.has(id); n++) id = `${this.docs[doc].id}#${key}~${i}-${n}`;
      this.ids.add(id);
      this.chunks.push({ id, d: doc, h: heading, a: anchor, x: part });
    }
  }
}

const list = (items: string[]) => items.map(i => `- ${i}`).join('\n');

export async function buildKnowledge(): Promise<Knowledge> {
  const b = new Builder();

  // ---- Articles ----
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort((a, c) => c.data.date.valueOf() - a.data.date.valueOf());
  for (const post of posts) {
    const d = post.data;
    const { headings } = await render(post);
    const body = post.body ?? '';
    const di = b.doc({ id: `article:${post.id}`, type: 'article', title: d.title, url: `/blog/${post.id}/`, description: d.description,
      category: d.category, tags: d.tags, date: d.date.toISOString().slice(0, 10), updated: d.updated?.toISOString().slice(0, 10) }, body);
    // Walk the markdown, matching each H2–H4 line to Astro's generated heading (same order) for its anchor.
    const queue = headings.filter(h => h.depth >= 2 && h.depth <= 4);
    let path: string[] = [], anchor = '', buf: string[] = [];
    const flush = () => {
      const text = plain(buf.join('\n'));
      if (text) b.add(di, path.length ? path.join(' › ') : 'Introduction', anchor, path.length ? text : `${d.description}\n\n${text}`);
      buf = [];
    };
    let inFence = false;
    for (const line of body.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      const m = !inFence && line.match(/^(#{2,4})\s+(.+?)\s*#*\s*$/);
      if (m) {
        flush();
        const depth = m[1].length;
        const h = queue.shift();
        const title = h?.text ?? m[2].replace(/[*_`]/g, '');
        path = [...path.slice(0, depth - 2), title];
        anchor = h?.slug ?? '';
        continue;
      }
      buf.push(line);
    }
    flush();
  }

  // ---- Pattern reference pages (20) ----
  for (const p of patternCatalog) {
    const s = specById.get(p.id);
    const roles = p.roles.filter((r): r is [string, string] => !!r).map(([n, t]) => `${n}: ${t}`);
    const goals = GOALS.filter(g => g.picks.some(x => x.id === p.id)).map(g => `${g.need} (${g.picks.find(x => x.id === p.id)!.when})`);
    const di = b.doc({ id: `pattern:${p.slug}`, type: 'pattern', title: p.title, url: patternPath(p), description: p.desc, category: p.kind,
      tags: [p.tab, 'orchestration pattern', 'agentic AI'], patternId: p.id, explorerUrl: explorerPath(p), updated: s?.freshness.reviewed });
    b.add(di, 'How it works', 'how-it-works', [
      `${p.title} (${p.kind}). ${p.desc}`, `Good for: ${p.use}`, `Flow: ${p.flow}`, `In plain language: ${p.analogy}`,
      roles.length ? `Example roles:\n${list(roles)}` : '',
      s ? `Technical view: ${s.technical}\nExecution: ${s.execution}. Coordination: ${s.coordination}. Complexity: ${s.complexity}. Latency: ${s.latency.level} (${s.latency.note}). Predictability: ${s.predictability.level} (${s.predictability.note}). Human involvement: ${s.human.level} (${s.human.note}). Relative cost: ${s.cost.level}${s.cost.note ? ` (${s.cost.note})` : ''}.` : '',
    ].filter(Boolean).join('\n\n'));
    if (s) {
      b.add(di, 'When to use it', 'when-to-use', [
        `Use ${p.title} when:\n${list(s.whenToUse)}`, `Avoid it when:\n${list(s.whenToAvoid)}`, `Typical use cases:\n${list(s.useCases)}`,
        goals.length ? `Matches these needs in the Pattern Explorer: ${goals.join('; ')}.` : '',
        p.confusedWith.length ? `Often confused with:\n${list(p.confusedWith.map(c => `${catalogById.get(c.id)?.title ?? c.id}: ${c.text}`))}` : '',
      ].filter(Boolean).join('\n\n'));
      b.add(di, 'Trade-offs', 'trade-offs', [`Advantages:\n${list(s.advantages)}`, `Limitations:\n${list(s.limitations)}`, `Scalability: ${s.scalability}`,
        s.considerations.length ? `Design decisions to settle before building:\n${list(s.considerations)}` : ''].filter(Boolean).join('\n\n'));
      b.add(di, 'Security, governance and failure handling', 'governance', [`Security and governance:\n${list(s.security)}`, `Failure handling:\n${list(s.failure)}`].join('\n\n'));
      b.add(di, 'Implementation with Microsoft technologies', 'implementation', [
        `Support level on the website's scale (${Object.values(SUPPORT_LABEL).join(', ')}): ${SUPPORT_LABEL[s.support]}. ${s.supportNote}`,
        `Implementation options:\n${list(s.implementations.map(i => `${i.tech} — ${SUPPORT_LABEL[i.support]}: ${i.note}`))}`,
        s.freshness.availability.length ? `Availability recorded from Microsoft documentation (reviewed ${s.freshness.reviewed}):\n${list(s.freshness.availability.map(a => `${a.tech}: ${a.status} — ${a.note}`))}` : `Content last reviewed ${s.freshness.reviewed}.`,
        `Documentation referenced by this page:\n${list(s.docs.map(x => `${x.label}${x.kind === 'research' ? ' (research paper)' : ''}: ${x.url}`))}`,
      ].join('\n\n'));
    }
  }

  // ---- Pattern hub and tools (available tools only) ----
  const hub = b.doc({ id: 'page:pattern-hub', type: 'page', title: 'Agentic AI orchestration patterns', url: PATTERN_HUB, description: 'Reference pages for 20 agentic AI orchestration patterns.', tags: ['patterns', 'orchestration'] });
  b.add(hub, 'All orchestration patterns', '', `The website documents ${patternCatalog.length} agentic AI orchestration patterns, each with a reference page:\n${list(patternCatalog.map(p => `${p.title} (${p.kind}): ${p.desc}`))}`);
  b.add(hub, 'Choosing a pattern by goal', '', `Starting points by goal, from the Pattern Explorer (neutral, not rankings):\n${list(GOALS.map(g => `${g.need}: ${g.picks.map(x => `${catalogById.get(x.id)?.title} when ${x.when}`).join('; ')}`))}`);
  for (const t of availableTools) {
    const ti = b.doc({ id: `tool:${t.id}`, type: 'tool', title: t.name, url: toolPath(t), description: t.description, category: t.category, tags: t.tags ?? [], toolId: t.id });
    b.add(ti, t.name, '', [t.tagline, t.intro ?? '', t.description, t.audience ? `Audience: ${t.audience}` : '', t.highlights?.length ? `What you get:\n${list(t.highlights)}` : ''].filter(Boolean).join('\n\n'));
  }

  // ---- Profile, experience, expertise ----
  const about = b.doc({ id: 'page:about', type: 'profile', title: `About ${site.name}`, url: '/about/', description: site.intro, tags: ['profile', 'experience', 'expertise'] });
  b.add(about, 'Profile', '', `${site.name}: ${site.positioning.replace(/\s*·\s*/g, ', ')}. Official title: ${site.role.replace(/\s*•\s*/g, ', ')}.\n${site.headline}\n${site.intro}`);
  b.add(about, 'Professional experience', '', `Public work history (company and dates only; responsibilities are not published on this website):\n${list(experience.map(j => `${j.company}: ${j.start} to ${j.end ?? 'present'}`))}`);
  b.add(about, 'Expertise', 'expertise', [...areas.map(a => `${a.title}: ${a.summary} Capabilities: ${a.capabilities.map(c => c[0]).join(', ')}.`), `Technologies: ${tech.map(t => t[0]).join(', ')}.`].join('\n\n'));

  // ---- Credentials ----
  const cred = b.doc({ id: 'page:credentials', type: 'credentials', title: 'Credentials and certifications', url: '/credentials/', description: 'Certifications, professional recognitions and achievement badges, each with a verification link.', tags: ['certifications', 'credentials', 'MVP'] });
  const certLine = (c: typeof certifications[number]) => `${c.code ?? c.short}: ${c.name}${c.level ? ` (${c.level})` : ''}, issued by ${c.issuer}. Earned ${c.issued}${c.expires ? `, expires ${c.expires}` : ''}${c.retired ? `, certification retired by the issuer ${c.retired}` : ''}. Status: ${statusLabel[c.status]}.${c.summary ? ` ${c.summary}` : ''}${c.prerequisites?.length ? ` Prerequisites: ${c.prerequisites.join(', ')}.` : ''}`;
  b.add(cred, 'Certifications', 'certifications', list(certifications.map(certLine)));
  b.add(cred, 'Microsoft MVP', '', `Microsoft Most Valuable Professional (MVP), ${mvp.category}, first awarded ${mvp.firstAwarded}; current award period ${mvp.currentAward}. ${mvp.summary}`);
  b.add(cred, 'Recognitions and achievement badges', '', list([...recognitions.filter(r => r.id !== 'mvp'), ...achievementBadges].map(c => `${c.name}${c.level ? ` (${c.level})` : ''}, ${c.issuer}, ${c.issued}.${c.summary ? ` ${c.summary}` : ''}`)));

  const kinds = b.docs.reduce<Record<string, number>>((m, d) => ((m[d.type] = (m[d.type] ?? 0) + 1), m), {});
  return { v: 1, counts: kinds as Record<DocType, number>, docs: b.docs, chunks: b.chunks };
}
