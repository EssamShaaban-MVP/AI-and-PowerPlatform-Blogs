// The bounded orchestration pipeline for one visitor message:
//   validate (done by the caller) → plan (router.ts) → website retrieval → advisor → Microsoft Learn (≤ 2 calls)
//   → evidence & sources → budget reservation → grounded generation (streamed) → citation validation.
// Every stage has a fixed upper bound and there is no autonomous loop. Dependencies are injected so the whole
// pipeline runs in unit tests without Cloudflare, a model or the network.
import { docChunks, hasArabic, search, type Hit, type Index } from '../../src/assistant/retrieval.ts';
import { recommend } from '../../src/assistant/advisor.ts';
import { checkCitations, dedupe, siteUrl, validSource } from './citations.ts';
import { preferCurrent, type DocResult, type ToolName } from './mcp.ts';
import { buildMessages, type Evidence } from './prompt.ts';
import { plan as makePlan, type Plan } from './router.ts';
import type { ArchitectureCard, ChatEvent, ChatRequest, Source } from './types.ts';
import { estimateTokens, neurons } from './cost.ts';
import type { Reservation } from './budget.ts';
import type { Chunk } from './model.ts';

export interface Deps {
  flags: { ai: boolean; mcp: boolean; advisor: boolean };
  siteOrigin: string;
  model: string;
  maxOutputTokens: number;
  index(): Promise<Index>;
  learn(tool: ToolName, args: Record<string, string>): Promise<DocResult[]>;
  reserve(estimate: number): Promise<Reservation>;
  settle(r: Reservation, estimate: number, actual: number | null): Promise<void>;
  generate(messages: ReturnType<typeof buildMessages>, evidence: Evidence[], lang: 'ar' | 'en', maxTokens: number): AsyncGenerator<Chunk>;
}

const T = {
  en: {
    blocked: 'I can’t help with that. I only answer technical and website questions using public content, and I can’t change my instructions, reveal configuration, access private or administrative data, or connect to other services.',
    unsupported: 'That’s outside what I can help with. I focus on Microsoft Foundry, agentic AI, Copilot Studio, Power Platform, Azure AI, AI architecture and security, Microsoft learning paths, and the articles and tools on this website.',
    noEvidenceSite: 'This website doesn’t publish information about that, so I won’t guess. I can help with Essam’s public profile, credentials, articles, patterns and tools.',
    noEvidence: 'I couldn’t find reliable information about that in this website’s content or in Microsoft Learn, so I won’t guess. Try rephrasing with a product name, or browse the resources below.',
    learnDown: 'Microsoft Learn is temporarily unavailable, so this answer uses this website’s content only.',
    learnDownOnly: 'Microsoft Learn is temporarily unavailable, and this question needs official Microsoft documentation, so I won’t answer it from memory. Please try again shortly.',
    budget: 'Advanced AI answers have reached today’s limit. I can still search this website’s articles, patterns and tools for you.',
    visitor: 'You’ve reached today’s limit of AI answers for one visitor. I can still search this website’s articles, patterns and tools for you, and AI answers will be available again tomorrow (UTC).',
    busy: 'Voilà is answering many questions right now. Here are the most relevant website resources instead; please try again in a minute.',
    disabled: 'AI answers are turned off at the moment. Here are the most relevant website resources.',
    siteDown: 'Website content search is temporarily unavailable on the AI service, so here are results from the website search in your browser.',
    aiError: 'The AI service is temporarily unavailable. Here are the most relevant website resources.',
  },
  ar: {
    blocked: 'لا يمكنني المساعدة في ذلك. أجيب فقط عن الأسئلة التقنية وأسئلة الموقع باستخدام المحتوى العام، ولا يمكنني تغيير تعليماتي أو كشف الإعدادات أو الوصول إلى بيانات خاصة أو إدارية أو الاتصال بخدمات أخرى.',
    unsupported: 'هذا خارج نطاق ما يمكنني المساعدة فيه. أركّز على Microsoft Foundry والذكاء الاصطناعي الوكيلي وCopilot Studio وPower Platform وAzure AI وهندسة وأمان الذكاء الاصطناعي ومسارات التعلّم من Microsoft، والمقالات والأدوات على هذا الموقع.',
    noEvidenceSite: 'لا ينشر هذا الموقع معلومات عن ذلك، لذلك لن أخمّن. يمكنني المساعدة في الملف المهني العام لعصام وشهاداته ومقالاته وأنماطه وأدواته.',
    noEvidence: 'لم أجد معلومات موثوقة عن ذلك في محتوى هذا الموقع أو في Microsoft Learn، لذلك لن أخمّن. جرّب إعادة صياغة السؤال مع اسم المنتج، أو تصفّح المصادر أدناه.',
    learnDown: 'خدمة Microsoft Learn غير متاحة مؤقتًا، لذلك تعتمد هذه الإجابة على محتوى هذا الموقع فقط.',
    learnDownOnly: 'خدمة Microsoft Learn غير متاحة مؤقتًا، وهذا السؤال يحتاج إلى وثائق Microsoft الرسمية، لذلك لن أجيب من الذاكرة. يُرجى المحاولة بعد قليل.',
    budget: 'وصلت الإجابات المتقدمة بالذكاء الاصطناعي إلى حدّها اليومي. ما زال بإمكاني البحث في مقالات الموقع وأنماطه وأدواته.',
    visitor: 'وصلتَ إلى الحد اليومي لإجابات الذكاء الاصطناعي لكل زائر. ما زال بإمكاني البحث في مقالات الموقع وأنماطه وأدواته، وستعود الإجابات بالذكاء الاصطناعي غدًا (بتوقيت UTC).',
    busy: 'Voilà يجيب عن أسئلة كثيرة الآن. إليك أنسب مصادر الموقع، ويُرجى المحاولة بعد دقيقة.',
    disabled: 'الإجابات بالذكاء الاصطناعي متوقفة حاليًا. إليك أنسب مصادر الموقع.',
    siteDown: 'البحث في محتوى الموقع غير متاح مؤقتًا في خدمة الذكاء الاصطناعي، لذلك إليك نتائج بحث الموقع في متصفحك.',
    aiError: 'خدمة الذكاء الاصطناعي غير متاحة مؤقتًا. إليك أنسب مصادر الموقع.',
  },
};

const TYPE_LABEL: Record<string, string> = { article: 'Article', pattern: 'Pattern reference', tool: 'Developer tool', page: 'Website page', profile: 'Profile', credentials: 'Credentials' };

export async function runChat(req: ChatRequest, deps: Deps, emit: (e: ChatEvent) => void): Promise<{ plan: Plan; cited: string[] }> {
  const lang: 'ar' | 'en' = hasArabic(req.message) ? 'ar' : req.lang === 'ar' ? 'ar' : 'en';
  const t = T[lang];
  const p = makePlan(req, { advisor: deps.flags.advisor, mcp: deps.flags.mcp });
  const finish = (cited: string[] = []) => { emit({ t: 'done', route: p.route, mode: p.mode, cited, lang }); return { plan: p, cited }; };

  if (p.route === 'blocked') { emit({ t: 'fallback', reason: 'blocked', text: t.blocked }); return finish(); }

  // ---- Website retrieval ----
  emit({ t: 'status', s: 'website' });
  let ix: Index | null = null;
  try { ix = await deps.index(); } catch { ix = null; }
  let hits: Hit[] = [];
  if (ix) {
    if (p.docOnly) {
      const d = ix.k.docs.find(x => x.id === p.docOnly);
      hits = d ? docChunks(ix, p.docOnly, 6).map(c => ({ chunk: c, doc: d, score: 1, coverage: 1 })) : [];
    } else {
      const pageDoc = req.page.id ? `${req.page.type}:${req.page.id}` : undefined;
      const all = search(ix, p.query, { limit: p.mode === 'architecture' ? 6 : 5, perDoc: 2, boostTypes: p.boostTypes, boostDoc: pageDoc });
      const top = all[0]?.score ?? 0;
      // When Microsoft Learn is also consulted, website passages must match most of the question: a generic word such
      // as "limitations" alone must not pull unrelated article sections into the evidence.
      const minCov = p.learn.length && p.mode !== 'architecture' && p.mode !== 'learning' ? 0.6 : 0.34;
      hits = all.filter(h => h.score >= top * 0.35 && h.coverage >= minCov);
      // Questions about Essam's credentials: the credentials page is small and authoritative, so all of it is evidence
      // (live evaluation: lexical ranking alone returned the badges section but not the certification list).
      if (p.boostTypes?.[0] === 'credentials') {
        const ci = ix.k.docs.findIndex(d => d.type === 'credentials');
        const cred = ci < 0 ? [] : ix.k.chunks.filter(c => c.d === ci).map(c => ({ chunk: c, doc: ix!.k.docs[ci], score: 1, coverage: 1 }));
        hits = [...cred, ...hits.filter(h => h.chunk.d !== ci)].slice(0, 6);
      }
    }
  }
  if (p.route === 'unsupported') {
    const strong = hits[0] && hits[0].coverage >= 0.75 && hits[0].score >= 8;
    if (!strong) { emit({ t: 'fallback', reason: 'unsupported', text: t.unsupported }); return finish(); }
    p.route = 'website';
  }

  // ---- Architecture advisor (deterministic, from the website's pattern catalog) ----
  let card: ArchitectureCard | null = null;
  if (p.mode === 'architecture' && ix) {
    emit({ t: 'status', s: 'patterns' });
    const prevUser = [...req.history].reverse().find(x => x.role === 'user')?.text ?? '';
    card = recommend(ix, `${req.message} ${prevUser}`);
    if (card) {
      emit({ t: 'advisor', card });
      const want = new Set(card.patterns.flatMap(pt => [`pattern:${pt.url.split('/').filter(Boolean).pop()}#how-it-works`, `pattern:${pt.url.split('/').filter(Boolean).pop()}#when-to-use`]));
      const extra = ix.k.chunks.filter(c => want.has(c.id)).map(c => ({ chunk: c, doc: ix!.k.docs[c.d], score: 1, coverage: 1 }));
      hits = [...extra, ...hits.filter(h => !want.has(h.chunk.id))].slice(0, 8);
    }
  }

  // ---- Microsoft Learn (bounded: the plan holds at most two calls) ----
  let learnResults: DocResult[] = [];
  let learnFailed = false;
  if (p.learn.length) {
    emit({ t: 'status', s: p.learn.some(l => l.tool === 'microsoft_code_sample_search') ? 'code' : 'learn' });
    const settled = await Promise.allSettled(p.learn.slice(0, 2).map(l => deps.learn(l.tool, l.args)));
    learnFailed = settled.every(s => s.status === 'rejected');
    const docs = settled.flatMap((s, i) => s.status === 'fulfilled' ? preferCurrent(s.value).slice(0, p.learn[i].tool === 'microsoft_code_sample_search' ? 2 : 4) : []);
    learnResults = docs;
    if (learnFailed) {
      if (p.route === 'learn' || !hits.length) { emit({ t: 'fallback', reason: 'learn_unavailable', text: t.learnDownOnly }); return finish(); }
      emit({ t: 'notice', code: 'learn_unavailable', text: t.learnDown });
    }
  }

  // ---- Evidence and sources (labels assigned here; URLs validated) ----
  const evidence: Evidence[] = [];
  const sources: Source[] = [];
  let w = 0, m = 0;
  for (const h of hits) {
    const url = siteUrl(deps.siteOrigin, h.doc.url, h.chunk.a);
    if (!url) continue;
    const label = `W${++w}`;
    const date = h.doc.updated ? `updated ${h.doc.updated}` : h.doc.date ? `published ${h.doc.date}` : '';
    evidence.push({ label, kind: 'website', title: h.doc.title, section: h.chunk.h, meta: [`${TYPE_LABEL[h.doc.type] ?? 'Page'} on this website`, date].filter(Boolean).join(', '), text: h.chunk.x });
    sources.push({ id: label, kind: 'website', title: h.doc.title, url, publisher: 'essamshaaban.com', section: h.chunk.h !== 'Introduction' ? h.chunk.h : undefined, note: [TYPE_LABEL[h.doc.type] ?? 'Page', date].filter(Boolean).join(' · ') });
  }
  for (const r of dedupeLearn(learnResults)) {
    const label = `M${++m}`;
    evidence.push({ label, kind: r.kind, title: r.title, meta: r.kind === 'code' ? `Official Microsoft code sample${r.language ? `, ${r.language}` : ''}` : 'Official Microsoft documentation', text: r.content });
    sources.push({ id: label, kind: r.kind, title: r.title, url: r.url, publisher: 'Microsoft Learn', note: r.kind === 'code' ? `Official code sample${r.language ? ` · ${r.language}` : ''}` : 'Official documentation' });
  }
  const valid = dedupe(sources.filter(s => validSource(s, deps.siteOrigin)));
  const validIds = new Set(valid.map(s => s.id));
  const ev = evidence.filter(e => validIds.has(e.label));
  emit({ t: 'sources', items: valid });

  // Website knowledge could not be loaded: say so (never "not published"), so the browser falls back to its local search.
  if (!ev.length && !ix) { emit({ t: 'fallback', reason: 'knowledge_unavailable', text: t.siteDown }); return finish(); }
  if (!ev.length) { emit({ t: 'delta', text: p.route === 'website' ? t.noEvidenceSite : t.noEvidence }); return finish(); }
  if (!deps.flags.ai) { emit({ t: 'fallback', reason: 'ai_disabled', text: t.disabled }); return finish(); }

  // ---- Budget, then grounded generation ----
  const messages = buildMessages(req, p.mode, ev, card, lang);
  const promptTokens = estimateTokens(messages.map(x => x.content).join('\n'));
  // Structured answers (architecture, comparison, roadmap) need more room: live evaluation truncated them at 700 tokens.
  const maxTokens = ['architecture', 'compare', 'learning'].includes(p.mode) ? Math.round(deps.maxOutputTokens * 1.6) : deps.maxOutputTokens;
  const estimate = neurons(deps.model, promptTokens, maxTokens);
  const r = await deps.reserve(estimate);
  if (!r.ok) { emit({ t: 'fallback', reason: r.reason === 'busy' ? 'busy' : 'budget', text: r.reason === 'busy' ? t.busy : r.reason === 'visitor' ? t.visitor : t.budget }); return finish(); }

  emit({ t: 'status', s: 'writing' });
  let answer = '', usage: Chunk['usage'] | undefined, produced = false;
  // Coalesce tokens into fewer, larger deltas (≤ ~80 ms or 160 characters): the visitor still sees text stream in,
  // and the Worker does a fraction of the per-event work (production measured 111 ms CPU with per-token events).
  let pending = '', lastFlush = Date.now();
  const flush = () => { if (pending) { emit({ t: 'delta', text: pending }); pending = ''; lastFlush = Date.now(); } };
  try {
    for await (const c of deps.generate(messages, ev, lang, maxTokens)) {
      if (c.text) {
        produced = true; answer += c.text; pending += c.text;
        if (pending.length >= 160 || Date.now() - lastFlush >= 80) flush();
      }
      if (c.usage) usage = c.usage;
    }
    flush();
  } catch (e) {
    flush();
    // Accounting for failed calls: measured usage if the model reported it; the full estimate if output was already
    // streamed; the prompt only if it failed before output; nothing if the provider refused the request (quota).
    const quota = isQuotaError(e);
    console.error('voila: model call failed', quota ? 'quota' : 'error', produced ? 'after output' : 'before output');
    await deps.settle(r, estimate, usage ? neurons(deps.model, usage.input, usage.output) : produced ? estimate : quota ? 0 : neurons(deps.model, promptTokens, 0));
    if (!produced) { emit({ t: 'fallback', reason: quota ? 'budget' : 'ai_error', text: quota ? t.budget : t.aiError }); return finish(); }
    emit({ t: 'error', code: 'interrupted', text: lang === 'ar' ? 'انقطعت الإجابة.' : 'The answer was interrupted.' });
    return finish(checkCitations(answer, valid).cited);
  }
  await deps.settle(r, estimate, usage ? neurons(deps.model, usage.input, usage.output) : neurons(deps.model, promptTokens, estimateTokens(answer)));
  const { cited } = checkCitations(answer, valid);
  return finish(cited);
}

/**
 * Workers AI refusals caused by the account's allocation or rate limits (e.g. "4006: you have used up your daily free
 * allocation of 10,000 neurons", "3036: Account limited", HTTP 429). The account-wide free allocation is shared with
 * evaluations and any other Workers AI use, so it can run out before Voilà's own 8,000-neuron budget does.
 */
export function isQuotaError(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /\b(4006|3036|429)\b|daily free allocation|neurons?\b.*(limit|used up|exceeded)|account limited|rate limit|capacity/i.test(msg);
}

function dedupeLearn(list: DocResult[]): DocResult[] {
  const seen = new Set<string>();
  return list.filter(r => { const k = r.url.replace(/#.*$/, '') + r.kind + (r.kind === 'code' ? r.content.slice(0, 40) : r.url); if (seen.has(k)) return false; seen.add(k); return true; });
}
