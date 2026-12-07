// Local response provider: answers from the website's own content, entirely in the browser (no AI service, no
// network calls except loading the site's own index files). Every answer is composed from build-time data, so it never
// states a number, title, credential or pattern that is not on the site.
//
// Used (1) for quick deterministic answers (greetings, navigation, profile, certifications, latest articles) even when
// the AI Worker is available, so those never consume AI resources, and (2) as the complete fallback when AI is off,
// over budget or unavailable. Passage-level search and the architecture advisor load the full knowledge base
// (/voila/knowledge.json) on first use only.
import type { Article, Context, Index, Passage, Reply, ReplyLink, ResponseProvider } from './types';
import type { Index as KIndex } from './retrieval';
import { search as kSearch, hasArabic } from './retrieval';
import { recommend } from './advisor';
import { keywords, rank, similar, topicLabel } from './search';

const fmtNum = (n: number) => n.toLocaleString('en-US');
const pageLink = (idx: Index, name: string): ReplyLink | undefined => {
  const p = idx.pages.find(x => x.name === name);
  return p && { label: p.name, url: p.url };
};
const ext = (label: string, url?: string): ReplyLink[] => (url ? [{ label, url, external: true }] : []);
const list = (items: string[]) => (items.length <= 1 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]);

export const RX = {
  greet: /^\s*(hi|hello|hey|hola|yo|greetings|good\s+(morning|afternoon|evening)|مرحبا|السلام عليكم|اهلا|أهلا)\b/i,
  thanks: /\b(thanks|thank you|thx|appreciate)\b|شكرا|شكرًا/i,
  bye: /^\s*(bye|goodbye|see you|that'?s all)\b/i,
  help: /\b(what can you (do|help( me)? with)|how (do|can) (i|you) use (this|you|the assistant)|who are you|what are you)\b|^\s*(help( me)?|\?)\s*[.!?]?\s*$/i,
  latest: /\b(latest|newest|most recent|recent(ly)?|new(est)?|just (published|posted))\b/i,
  articleWord: /\b(article|articles|post|posts|blog|writing|published|publish|read|content|guides?|tutorials?)\b|what'?s new/i,
  similar: /\b(similar|related|like this|more like|same topic|more on this|more about this)\b/i,
  newsletter: /\b(newsletter|subscribe|subscription|follow|rss|feed|notif\w*|stay (updated|in touch)|updates)\b/i,
  contact: /\b(contact|reach|email|e-mail|hire|hiring|linkedin|connect with|get in touch|message him|collaborat\w*|invite|book)\b/i,
  stats: /\b(how many|number of|total|views?|readers?|stats|statistics|numbers|kpis?|impact|metrics?)\b/i,
  speaking: /\b(speak(er|ers|ing)?|spoke|sessions?|talks?|conferences?|events?|meetups?|user groups?|webinars?|presentations?|organi[sz]\w*)\b/i,
  mvp: /\b(mvp|most valuable)\b/i,
  cert: /\b(certif\w*|credentials?|badges?|transcript|qualifications?)\b/i,
  certCode: /\b(ab|ai|pl|az|dp|sc|md|ms|gh)-?(\d{3})\b/i,
  profile: /\b(who is|who's|about (essam|him|the author|the owner)|bio|biography|background|experience|career|what (does|do) (he|essam) do|introduc\w*|job|position|role)\b/i,
  expertise: /\b(expertise|skills?|specialt\w*|specializ\w*|specialis\w*|technolog\w*|tech stack|stack|capabilit\w*|good at|strengths?|focus(es)? on|work with)\b/i,
  projects: /\b(projects?|portfolio|case stud\w*|solution themes?)\b/i,
  nav: /\b(where|navigate|navigation|go to|take me|open|page|section|menu|site ?map|find the)\b/i,
  tools: /\b(tools?|pattern explorer|explorer|simulator|simulation|developer tools|ai labs)\b/i,
  arch: /\b(architect\w*|design (an?|my|the)|recommend\w* (an?|the)? ?(architecture|pattern|approach|design)|which (orchestration )?pattern|what pattern|multi-?agent|agents? (that|which|to)|orchestrat\w* (for|of)|workflow (for|with|where))\b/i,
  learning: /\b(learning (path|plan|roadmap)|roadmap|study|prepare for|which certification|what certification|certification should|career path|where (do|should) i start|beginner)\b/i,
  explain: /\b(explain|what is|what's|describe|tell me about|how does|when (should|to) (i )?use|limitations? of|pros and cons)\b/i,
};

const GENERIC = ['Show me the latest articles', 'Design an AI architecture', 'Which certification should I pursue?', 'Tell me about Essam’s expertise'];

/** Primary actions on the welcome screen (home and generic pages). */
export const PRIMARY_ACTIONS = [
  { label: 'Explore technical articles', q: 'Show me the latest articles' },
  { label: 'Design an AI architecture', q: 'Help me design a multi-agent architecture with independent validation and human approval' },
  { label: 'Ask a Microsoft question', q: 'How do I create an agent in Microsoft Foundry?' },
  { label: 'Compare Microsoft technologies', q: 'Compare Microsoft Foundry and Copilot Studio for building agents' },
  { label: 'Build a learning roadmap', q: 'Build me a learning roadmap for agentic AI on Microsoft' },
  { label: 'Discover Essam’s work', q: 'Tell me about Essam’s expertise' },
];

/** Suggestions derived from the page the visitor is on and the site's actual content. */
export function contextualSuggestions(ctx: Context): string[] {
  const { index, page, current } = ctx;
  const pattern = page.type === 'pattern' || page.type === 'explorer' ? index.patterns.find(p => p.slug === page.id) : undefined;
  if (current) return ['Summarize this article', 'What are the key steps in this article?', 'Find related articles', 'Show relevant Microsoft documentation'];
  if (pattern) return [`Explain the ${pattern.title.replace(/ orchestration| pattern/i, '')} pattern`, `When should I use ${pattern.tab}?`, `What are the limitations of ${pattern.tab}?`, `Compare ${pattern.tab} with alternatives`];
  if (page.type === 'explorer' || page.type === 'tools' || (page.type === 'tool')) return ['Which orchestration pattern should I use?', 'Help me design an AI agent architecture', 'Compare sequential and concurrent orchestration', 'Explain the maker-checker pattern'];
  if (page.type === 'credentials') return ['Which Microsoft certification should I pursue?', 'What learning path is relevant to AI architecture?', 'Which certifications has Essam achieved?', 'Is Essam a Microsoft MVP?'];
  if (page.type === 'about') return ['Tell me about Essam’s experience', 'What technologies does Essam specialize in?', 'Which certifications has Essam achieved?', 'How can I contact Essam?'];
  if (page.type === 'blog') {
    const top = Object.entries(index.articles.reduce<Record<string, number>>((m, a) => ((m[a.category] = (m[a.category] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => `Find ${c} articles`);
    return ['Show me the latest articles', ...top, 'Recommend a technical resource'];
  }
  return GENERIC;
}

type Loader = () => Promise<KIndex>;

export class LocalProvider implements ResponseProvider {
  readonly id = 'local';
  private knowledge?: Loader;
  constructor(knowledge?: Loader) { this.knowledge = knowledge; }

  /** Quick answers that never need AI (navigation, profile, credentials, lists). Null when the question needs search. */
  quick(question: string, ctx: Context): Reply | null {
    const q = question.trim().slice(0, 240);
    const idx = ctx.index;
    const make = (r: Omit<Reply, 'suggestions'> & { suggestions?: string[] }): Reply => ({ suggestions: contextualSuggestions(ctx), ...r });
    const words = q.split(/\s+/).length;
    if (RX.greet.test(q) && words <= 4) return make({ intent: 'greeting', matched: 0, text: `Hi! I can help you explore technical articles, Microsoft technologies, agentic AI architectures and learning resources. What would you like to explore?` });
    if (RX.bye.test(q)) return make({ intent: 'bye', matched: 0, text: 'Thanks for stopping by! I’m here if you have more questions.' });
    if (RX.thanks.test(q) && words <= 6) return make({ intent: 'thanks', matched: 0, text: 'You’re welcome! Anything else I can help you find?' });
    if (RX.help.test(q)) return this.help(ctx);
    if (ctx.current && RX.similar.test(q)) {
      const rel = similar(idx.articles, ctx.current);
      if (rel.length) return make({ intent: 'similar', matched: rel.length, text: `Articles related to “${ctx.current.title}”:`, articles: rel });
    }
    if (RX.latest.test(q) && (RX.articleWord.test(q) || /what'?s new/i.test(q) || keywords(q).length <= 1)) return this.latest(q, ctx);
    const code = q.match(RX.certCode);
    if (code && !RX.learning.test(q)) { const r = this.certByCode(`${code[1]}-${code[2]}`, ctx); if (r) return r; }
    if (/\bpattern explorer\b|\b(developer )?tools page\b/i.test(q) || (RX.nav.test(q) && RX.tools.test(q))) return this.tools(ctx);
    if (RX.nav.test(q) && !RX.explain.test(q)) { const r = this.navigate(q, ctx); if (r) return r; }
    if (RX.newsletter.test(q) && !/\bfollow\b.*\b(linkedin)\b/i.test(q)) return this.newsletter(ctx);
    if (RX.contact.test(q) && /\b(essam|him|his|you|contact|hire|hiring|get in touch|invite|reach)\b/i.test(q)) return this.contact(ctx);
    if ((RX.stats.test(q) || RX.speaking.test(q)) && /\b(essam|he|his|you|site|articles?)\b/i.test(q)) return this.stats(q, ctx);
    if (RX.mvp.test(q) && !RX.learning.test(q)) return this.mvp(ctx);
    if (RX.cert.test(q) && !RX.learning.test(q) && /\b(essam|he|his|has|hold|earned|achieved|active|verify)\b/i.test(q)) return this.certifications(q, ctx);
    if (RX.projects.test(q) && /\b(essam|his|he|your)\b/i.test(q)) return this.projects(ctx);
    if (RX.expertise.test(q) && /\b(essam|he|his|you)\b/i.test(q)) return this.expertise(ctx);
    if (RX.profile.test(q) && /\b(essam|he|his|him|author)\b/i.test(q)) return this.profile(ctx);
    return null;
  }

  async respond(question: string, ctx: Context): Promise<Reply> {
    const q = question.trim().slice(0, 240);
    const quick = this.quick(q, ctx);
    if (quick) return quick;
    const idx = ctx.index;
    const make = (r: Omit<Reply, 'suggestions'> & { suggestions?: string[] }): Reply => ({ suggestions: contextualSuggestions(ctx), ...r });
    const ar = hasArabic(q);
    const arNote = ar ? 'Local answers are composed in English from the website content. ' : '';

    // A named pattern from the catalog ("explain maker-checker", "when to use sequential").
    const pattern = this.findPattern(q, ctx);
    if (pattern && !RX.arch.test(q)) {
      return make({ intent: 'pattern', matched: 1, lang: ar ? 'ar' : 'en', markdown: `${arNote}**${pattern.title}** (${pattern.kind})\n\n${pattern.desc}\n\n**Good for:** ${pattern.use}\n\nThe reference page covers how it works, when to use it, trade-offs, governance and implementation with Microsoft technologies.`, text: '',
        links: [{ label: `${pattern.tab} reference page`, url: pattern.url }, { label: 'Open in Pattern Explorer', url: pattern.explorerUrl }] });
    }

    let k: KIndex | null = null;
    try { k = this.knowledge ? await this.knowledge() : null; } catch { k = null; }

    // Architecture advisor (deterministic, from the website's pattern catalog).
    if (k && RX.arch.test(q)) {
      const card = recommend(k, q);
      if (card) {
        return make({ intent: 'architecture', matched: card.patterns.length, card, lang: ar ? 'ar' : 'en',
          markdown: `${arNote}Based on your requirements, these patterns from the website’s catalog fit best:\n\n${card.patterns.map(p => `- **${p.title}**: ${p.why}.`).join('\n')}${card.alternatives.length ? `\n\n**Alternatives to consider:** ${card.alternatives.map(a => a.title).join(', ')}.` : ''}\n\nOpen each reference page for trade-offs, security and governance, and implementation options with Microsoft technologies.`, text: '',
          suggestions: [`What are the limitations of ${card.patterns[0].title}?`, 'How do I add human approval to an agent workflow?', 'Compare maker-checker and evaluator-optimizer'] });
      }
    }

    // Learning roadmap (local): the site's learning-path article sections and the credentials page.
    if (k && RX.learning.test(q)) {
      const hits = kSearch(k, `${q} learning path certification`, { limit: 4, perDoc: 3, boostTypes: ['article', 'credentials'] });
      if (hits.length) return make({ intent: 'learning', matched: hits.length, lang: ar ? 'ar' : 'en', text: `${arNote}These website resources cover Microsoft learning paths and certifications. For current exam details, check Microsoft Learn.`, passages: hits.map(passage), links: [pageLink(idx, 'Credentials'), { label: 'Microsoft Learn credentials', url: 'https://learn.microsoft.com/credentials/', external: true }].filter((l): l is ReplyLink => !!l) });
    }

    // Passage-level full-text search over the whole site.
    if (k) {
      const pageDoc = ctx.page.id ? `${ctx.page.type}:${ctx.page.id}` : undefined;
      const hits = kSearch(k, q, { limit: 4, perDoc: 1, boostDoc: pageDoc }).filter((h, _i, all) => h.score >= all[0].score * 0.45 && h.coverage >= 0.5);
      if (hits.length && hits[0].score >= 4) {
        return make({ intent: 'passage-search', matched: hits.length, lang: ar ? 'ar' : 'en', text: `${arNote}${hits.length === 1 ? 'This part of the website answers that best:' : 'These parts of the website are the most relevant:'}`, passages: hits.map(passage) });
      }
    }

    // Article title/tag search (works without the knowledge base).
    const hits = rank(idx.articles, q);
    if (hits.length) {
      const top = hits.slice(0, 4).map(h => h.article);
      const label = topicLabel(q).slice(0, 60) || q.slice(0, 60);
      return make({ intent: 'article-search', matched: hits.length, text: hits.length === 1 ? `I found one article about “${label}”:` : `Here are the ${top.length === hits.length ? '' : 'best '}${top.length} article${top.length > 1 ? 's' : ''} about “${label}”:`, articles: top, links: hits.length > top.length ? [this.articlesLink(idx)] : [] });
    }
    if (!keywords(q).length && !ar) return this.latest(q, ctx);
    return this.fallback(ctx);
  }

  private findPattern(q: string, ctx: Context) {
    const s = q.toLowerCase().replace(/[‐-―]/g, '-');
    const named = ctx.index.patterns.find(p => [p.tab, p.title.replace(/ (orchestration|pattern)$/i, ''), p.slug.replace(/-/g, ' ')].some(n => n.length > 3 && new RegExp(`\\b${n.toLowerCase().replace(/[‐-―]/g, '-').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]/g, '[- ]?')}\\b`).test(s)));
    if (named) return named;
    if (/\b(this|current) pattern\b/i.test(q) || (ctx.page.type === 'pattern' && RX.explain.test(q) && !/\b(article|power|copilot|foundry)\b/i.test(q))) return ctx.index.patterns.find(p => p.slug === ctx.page.id);
    return undefined;
  }

  private articlesLink(idx: Index): ReplyLink { return pageLink(idx, 'Articles') ?? { label: 'All articles', url: idx.base + '/blog/' }; }

  private help(ctx: Context): Reply {
    return { intent: 'help', matched: 0, suggestions: contextualSuggestions(ctx), text: 'I’m Voilà, the website’s AI architecture and technical knowledge assistant. I can find articles and passages across the site, explain the 20 agentic AI orchestration patterns, suggest an architecture for your requirements, point you to learning resources and answer questions about Essam’s public work.' };
  }

  private tools(ctx: Context): Reply {
    const idx = ctx.index;
    return { intent: 'tools', matched: idx.tools.length, suggestions: ['Which orchestration pattern should I use?', 'Explain the maker-checker pattern', 'Help me design an AI agent architecture'],
      text: idx.tools.map(t => `${t.name}: ${t.tagline}`).join('\n') || 'Developer tools are listed on the Tools page.',
      links: [...idx.tools.map(t => ({ label: t.name, url: t.url })), { label: 'All 20 pattern reference pages', url: idx.base + '/tools/agent-orchestration/' }] };
  }

  private latest(q: string, ctx: Context): Reply {
    const idx = ctx.index;
    const n = Math.min(8, Math.max(1, parseInt(q.match(/\b(\d{1,2})\b/)?.[1] ?? '3', 10)));
    const topic = keywords(q.replace(RX.latest, ' ').replace(/\b\d+\b/g, ' ')).filter(k => !RX.articleWord.test(k));
    let pool: Article[] = idx.articles;
    let label = 'Latest articles';
    if (topic.length) {
      const found = rank(idx.articles, topic.join(' ')).map(h => h.article).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      if (found.length) { pool = found; label = `Latest articles about ${topicLabel(q.replace(RX.latest, ' ').replace(/\b\d+\b/g, ' '))}`; }
    }
    const items = pool.slice(0, n);
    return { intent: 'latest', matched: items.length, suggestions: contextualSuggestions(ctx), text: `${label}:`, articles: items, links: [this.articlesLink(idx)] };
  }

  private newsletter(ctx: Context): Reply {
    const l = ctx.index.links;
    const text = l.newsletter
      ? 'You can subscribe to the newsletter from the link below. New articles are also available through the RSS feed.'
      : 'There is no email newsletter on this site at the moment. To follow new articles, add the RSS feed to your feed reader, or connect on LinkedIn.';
    return { intent: 'newsletter', matched: 1, suggestions: contextualSuggestions(ctx), text, links: [...ext('Subscribe to the newsletter', l.newsletter), { label: 'RSS feed', url: l.rss, external: true }, ...ext('Connect on LinkedIn', l.linkedin)] };
  }

  private contact(ctx: Context): Reply {
    const l = ctx.index.links;
    return { intent: 'contact', matched: 1, suggestions: contextualSuggestions(ctx), text: `You can reach ${ctx.index.profile.name} through the links below. LinkedIn is the best place for professional enquiries and speaking invitations.`, links: [...ext('Connect on LinkedIn', l.linkedin), ...(l.email ? [{ label: 'Send an email', url: `mailto:${l.email}`, external: true }] : []), ...ext('Microsoft MVP profile', l.mvp)] };
  }

  private stats(q: string, ctx: Context): Reply {
    const idx = ctx.index, s = idx.stats;
    const lines: string[] = [];
    const wantViews = /\b(views?|reads?|readers?)\b/i.test(q);
    const wantOrg = /organi[sz]|host|\bled\b|\blead\b|\bevents?\b.*\b(run|ran)\b/i.test(q);
    const wantSpeak = /speak|talk|session|present|webinar|conference/i.test(q);
    const wantArticles = /\barticles?\b|\bposts?\b|\bblogs?\b|published/i.test(q);
    const any = wantViews || wantOrg || wantSpeak || wantArticles;
    if (wantArticles || !any) lines.push(`${fmtNum(s.articles)} published technical articles.`);
    if (s.articleViews != null && (wantViews || !any)) lines.push(`${fmtNum(s.articleViews)} article views.`);
    if (s.speakingSessions != null && (wantSpeak || !any)) lines.push(`${fmtNum(s.speakingSessions)} speaking sessions as a speaker.`);
    if (s.eventsOrganized != null && (wantOrg || !any)) lines.push(`${fmtNum(s.eventsOrganized)} events organized.`);
    if (!any) s.extra.forEach(e => lines.push(`${fmtNum(e.value)} ${e.label.toLowerCase()}.`));
    if (!lines.length) lines.push('I don’t have a published figure for that.');
    if (wantOrg || wantSpeak) lines.push('The site shares these totals only. It does not list individual sessions or events, so for details please see LinkedIn or get in touch.');
    return { intent: 'stats', matched: lines.length, suggestions: contextualSuggestions(ctx), text: lines.join('\n'), links: ext('LinkedIn', idx.links.linkedin) };
  }

  private mvp(ctx: Context): Reply {
    const idx = ctx.index, m = idx.profile.mvp;
    return { intent: 'mvp', matched: 1, suggestions: contextualSuggestions(ctx), text: `${idx.profile.name} is a Microsoft Most Valuable Professional (MVP) in ${m.category}, recognized since ${m.since}. The current award period is ${m.award}.`, links: [pageLink(idx, 'Credentials'), ...ext('Microsoft MVP profile', idx.links.mvp)].filter((l): l is ReplyLink => !!l) };
  }

  private certByCode(code: string, ctx: Context): Reply | undefined {
    const idx = ctx.index;
    const c = idx.certifications.find(x => x.code.toLowerCase().replace('-', '') === code.toLowerCase().replace('-', ''));
    if (!c) return undefined;
    const status = c.status === 'active' ? 'This certification is currently active.'
      : c.status === 'retired' ? `It expired${c.expires ? ` on ${c.expires}` : ''}, and ${c.issuer} has since retired this certification${c.retired ? ` (${c.retired})` : ''}.`
      : `It expired${c.expires ? ` on ${c.expires}` : ''}.`;
    return { intent: 'certification', matched: 1, suggestions: contextualSuggestions(ctx), text: `${c.code}: ${c.title}, issued by ${c.issuer}${c.level ? ` (${c.level})` : ''}. Earned ${c.earned}${c.status === 'active' && c.expires ? `, valid until ${c.expires}` : ''}. ${status}`, links: [pageLink(idx, 'Credentials')!, ...ext('Verify on Microsoft Learn', idx.links.transcript)] };
  }

  private certifications(q: string, ctx: Context): Reply {
    const idx = ctx.index, certs = idx.certifications;
    const active = certs.filter(c => c.status === 'active');
    const onlyActive = /\bactive|current|valid\b/i.test(q);
    const shown = onlyActive ? active : certs;
    const byIssuer = [...new Set(certs.map(c => c.issuer))].map(i => `${certs.filter(c => c.issuer === i).length} ${i}`).join(', ');
    const text = `${idx.profile.name} has earned ${certs.length} certification${certs.length === 1 ? '' : 's'} (${byIssuer}), ${active.length} currently active.\n${shown.map(c => `${c.code}: ${c.title}${c.status === 'active' ? '' : ` (${c.status})`}`).join('\n')}`;
    return { intent: 'certifications', matched: shown.length, suggestions: contextualSuggestions(ctx), text, links: [pageLink(idx, 'Credentials')!, ...ext('Verify on Microsoft Learn', idx.links.transcript)] };
  }

  private projects(ctx: Context): Reply {
    const idx = ctx.index;
    const link = pageLink(idx, 'Projects');
    if (!link) return { intent: 'projects', matched: 0, suggestions: contextualSuggestions(ctx), text: 'Project case studies are not published on this site yet. The technical articles and the Pattern Explorer show how Essam approaches real solutions.', links: [this.articlesLink(idx), ...idx.tools.map(t => ({ label: t.name, url: t.url }))] };
    return { intent: 'projects', matched: idx.projects.length, suggestions: contextualSuggestions(ctx), text: `Representative solution themes (internal details are intentionally omitted):\n${idx.projects.map(p => `${p.title}: ${p.description}`).join('\n')}`, links: [link] };
  }

  private expertise(ctx: Context): Reply {
    const idx = ctx.index;
    const text = `${idx.profile.name} focuses on ${list(idx.expertise.map(a => a.title))}.\n${idx.expertise.map(a => `${a.title}: ${a.items.slice(0, 4).join(', ')}`).join('\n')}\nTechnologies: ${idx.technologies.join(', ')}.`;
    return { intent: 'expertise', matched: idx.expertise.length, suggestions: contextualSuggestions(ctx), text, links: [{ label: 'Expertise', url: idx.base + '/about/#expertise' }] };
  }

  private profile(ctx: Context): Reply {
    const idx = ctx.index, p = idx.profile;
    return { intent: 'profile', matched: 1, suggestions: contextualSuggestions(ctx), text: `${p.name} is a ${p.role.replace(/\s*•\s*/g, ' and ')}.\n${p.intro}\nThis site shares his public work. For a full employment history, please see his LinkedIn profile.`, links: [pageLink(idx, 'About')!, ...ext('LinkedIn', idx.links.linkedin)] };
  }

  private navigate(q: string, ctx: Context): Reply | undefined {
    const idx = ctx.index;
    const terms = keywords(q);
    const found = idx.pages.filter(p => p.keywords.some(k => terms.includes(k) || terms.includes(k.replace(/s$/, ''))) || terms.includes(p.name.toLowerCase()));
    if (!found.length) return undefined;
    return { intent: 'navigate', matched: found.length, suggestions: contextualSuggestions(ctx), text: found.map(p => `${p.name}: ${p.summary}`).join('\n'), links: found.map(p => ({ label: p.name, url: p.url })) };
  }

  private fallback(ctx: Context): Reply {
    const idx = ctx.index;
    return { intent: 'fallback', matched: 0, suggestions: contextualSuggestions(ctx), text: 'I couldn’t find anything about that on this website. I can search the technical articles and pattern pages, explain agentic AI orchestration patterns, suggest an architecture, or answer questions about Essam’s public work. You can also browse the pages below.', links: idx.pages.filter(p => p.name !== 'Home').map(p => ({ label: p.name, url: p.url })) };
  }
}

function passage(h: ReturnType<typeof kSearch>[number]): Passage {
  const text = h.chunk.x.replace(/```[\s\S]*?```/g, ' [code] ').replace(/\s+/g, ' ').trim();
  return { title: h.doc.title, section: h.chunk.h !== 'Introduction' ? h.chunk.h : undefined, snippet: text.length > 220 ? text.slice(0, 220).replace(/\s+\S*$/, '') + ' …' : text, url: h.doc.url + (h.chunk.a ? `#${h.chunk.a}` : ''), kind: h.doc.type };
}
