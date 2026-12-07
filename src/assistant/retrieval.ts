// Passage retrieval over the Voilà knowledge base (/voila/knowledge.json). Lexical BM25 with field boosts (title,
// heading, tags, technology labels, text), light English stemming, a small synonym table and an Arabic → English
// term glossary so Arabic questions can reach English content. No dependencies and no DOM: used by the Voilà Worker
// and, in local mode, by the browser.
import type { Knowledge, KnowledgeChunk, KnowledgeDoc } from './knowledge-types.ts';

const STOP = new Set(('a an the and or of to in on for with about is are was were be been being do does did can could should would will how what ' +
  'which who whom where when why i you me my your we our us it its this that these those any some there than then so as at by from into over under ' +
  'up out show tell give find get want need please have has had if not no yes he she they them his her their also just only more most very ' +
  'use using used one two vs versus explain describe me let lets i\'m im').split(' '));

/** Query words that should also match related vocabulary. Kept small and generic. */
const SYN: Record<string, string[]> = {
  ai: ['agentic', 'agent', 'copilot'], agent: ['agentic', 'copilot'], multiagent: ['orchestration', 'agentic'],
  automation: ['automate', 'flow'], automate: ['flow'], flow: ['automate'], database: ['dataverse'],
  approval: ['human', 'checker', 'approve'], approve: ['approval', 'human'], review: ['checker', 'evaluator', 'validation'],
  validate: ['validation', 'checker', 'evaluator'], validation: ['checker', 'evaluator'], parallel: ['concurrent'],
  concurrent: ['parallel'], route: ['router', 'routing'], routing: ['router'], plan: ['planner'], planning: ['planner'],
  vote: ['consensus'], certification: ['certif', 'exam', 'credential'], exam: ['certification'], cert: ['certification'],
  learn: ['learning', 'path'], roadmap: ['learning', 'path'], mcp: ['protocol', 'context'], foundry: ['azure'],
  security: ['governance', 'secure'], governance: ['security'], cost: ['price', 'pricing'], hitl: ['human'],
};

/** Arabic terms → English search terms (retrieval only; answers are still generated in Arabic). */
const AR: [RegExp, string][] = [
  [/مقال|مقالات|تدوين/, 'article'], [/شهاد|اعتماد/, 'certification'], [/امتحان|اختبار/, 'exam'], [/مسار|خارطة|تعلم|تعلّم|دراسة/, 'learning path'],
  [/وكيل|وكلاء/, 'agent'], [/ذكاء اصطناعي|الذكاء الاصطناعي/, 'ai'], [/نمط|أنماط|انماط/, 'pattern'], [/تنسيق|أوركسترا/, 'orchestration'],
  [/بنية|معمارية|هندسة/, 'architecture'], [/أمان|أمن|حماية/, 'security'], [/حوكمة/, 'governance'], [/موافقة|اعتماد بشري|بشري/, 'human approval'],
  [/تحقق|مراجعة|مدقق/, 'validation checker'], [/متواز|بالتوازي/, 'parallel concurrent'], [/تسلسل|متسلسل/, 'sequential'],
  [/توجيه|موجه/, 'router routing'], [/تخطيط|مخطط/, 'planner'], [/تطبيق|تطبيقات/, 'app'], [/أتمتة|اتمتة|تدفق/, 'power automate flow'],
  [/خبرة|خبرات/, 'experience'], [/مهارات|تخصص/, 'expertise'], [/كود|شيفرة|مثال برمجي/, 'code example'], [/تكلفة|سعر/, 'cost'],
  [/أداة|أدوات/, 'tool'], [/سير العمل|سير عمل/, 'workflow'], [/بيانات/, 'data'], [/عصام|شعبان/, 'essam'],
  [/من هو|من هي|نبذة|السيرة/, 'who is profile'], [/اشرح|وضح|وضّح|ما هو|ما هي|ما معنى/, 'explain'], [/قارن|مقارنة|الفرق بين/, 'compare'], [/مايكروسوفت/, 'microsoft'], [/فاوندري/, 'foundry'], [/كوبايلوت/, 'copilot'],
];

/** English glossary terms for an Arabic question ('' for other text). Used for routing and retrieval. */
export function arabicGloss(q: string): string {
  if (!hasArabic(q)) return '';
  return AR.filter(([rx]) => rx.test(q)).map(([, en]) => en).join(' ');
}

export function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && w.endsWith('ed') && !w.endsWith('eed')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

export const hasArabic = (s: string) => /[؀-ۿ]/.test(s);

/** Lower-cased tokens (Latin letters/digits and a few code characters), stop words removed, stemmed. */
export function tokens(s: string, keepStop = false): string[] {
  const out: string[] = [];
  // Hyphenated or split compounds also index their joined form: "drop-down" / "drop down" → "dropdown".
  const lower = s.toLowerCase().replace(/[’']/g, '').replace(/\b([a-z]{2,})-([a-z]{2,})\b/g, '$1 $2 $1$2').replace(/\bdrop down\b/g, 'drop down dropdown');
  for (const raw of lower.split(/[^a-z0-9+#.؀-ۿ]+/)) {
    const w = raw.replace(/^[.]+|[.]+$/g, '');
    if (!w || /[؀-ۿ]/.test(w)) continue;
    if (!keepStop && (STOP.has(w) || (w.length < 2 && !/\d/.test(w)))) continue;
    out.push(stem(w));
  }
  return out;
}

/** Query terms with synonyms (weight 0.5) and Arabic glossary terms (weight 1). */
export function queryTerms(q: string): Map<string, number> {
  const terms = new Map<string, number>();
  const add = (t: string, w: number) => terms.set(t, Math.max(terms.get(t) ?? 0, w));
  for (const t of tokens(q)) { add(t, 1); for (const s of SYN[t] ?? []) add(stem(s), 0.5); }
  if (hasArabic(q)) for (const [rx, en] of AR) if (rx.test(q)) for (const t of tokens(en)) add(t, 1);
  return terms;
}

interface Posting { c: number; tf: number }
export interface Index {
  k: Knowledge;
  /** Posting list of a term (decoded on first use). */
  get(term: string): Posting[] | undefined;
  len: ArrayLike<number>;
  avg: number;
  terms: number;
}

/**
 * Precomputed inverted index stored inside knowledge.json, so the Worker never tokenizes the corpus at request time
 * (measured: ~45 ms to build, versus a 10 ms CPU budget per request on Workers Free). Posting lists are compact
 * strings ("chunk.tf chunk.tf", base 36) decoded only for the terms of the current query.
 */
export interface SerializedIndex { avg: number; len: number[]; p: Record<string, string> }

const FIELD = { title: 3, heading: 2, tags: 2, text: 1 };

/** Index from the precomputed form in knowledge.json (cheap), or built from the passages when it is missing. */
export function loadIndex(k: Knowledge & { ix?: SerializedIndex }): Index {
  if (!k.ix) return buildIndex(k);
  const { p, len, avg } = k.ix;
  const cache = new Map<string, Posting[] | undefined>();
  return {
    k, len, avg, terms: Object.keys(p).length,
    get(t) {
      if (cache.has(t)) return cache.get(t);
      const s = Object.prototype.hasOwnProperty.call(p, t) ? p[t] : undefined;
      const v = s ? s.split(' ').map(e => { const [c, tf] = e.split('.'); return { c: parseInt(c, 36), tf: parseInt(tf, 36) }; }) : undefined;
      cache.set(t, v);
      return v;
    },
  };
}

export function serializeIndex(ix: Index, all: Map<string, Posting[]>): SerializedIndex {
  const p: Record<string, string> = {};
  for (const [t, list] of all) p[t] = list.map(e => `${e.c.toString(36)}.${e.tf.toString(36)}`).join(' ');
  return { avg: +ix.avg.toFixed(2), len: Array.from(ix.len), p };
}

/** Build the inverted index from the passages (build time; also the fallback when no precomputed index exists). */
export function buildIndex(k: Knowledge): Index & { postings: Map<string, Posting[]> } {
  const postings = new Map<string, Posting[]>();
  const len = new Array<number>(k.chunks.length).fill(0);
  const docFields = k.docs.map(d => ({ title: tokens(d.title), tags: tokens([...(d.tags ?? []), ...d.tech, d.category ?? ''].join(' ')) }));
  let total = 0;
  k.chunks.forEach((c, i) => {
    const tf = new Map<string, number>();
    const bump = (ts: string[], w: number) => { for (const t of ts) tf.set(t, (tf.get(t) ?? 0) + w); };
    const df = docFields[c.d];
    bump(df.title, FIELD.title); bump(df.tags, FIELD.tags); bump(tokens(c.h), FIELD.heading);
    const body = tokens(c.x);
    bump(body, FIELD.text);
    len[i] = body.length + df.title.length + 4;
    total += len[i];
    for (const [t, f] of tf) { let p = postings.get(t); if (!p) postings.set(t, (p = [])); p.push({ c: i, tf: f }); }
  });
  return { k, postings, get: t => postings.get(t), len, avg: total / Math.max(1, k.chunks.length), terms: postings.size };
}

export interface Hit { chunk: KnowledgeChunk; doc: KnowledgeDoc; score: number; coverage: number }

export interface SearchOptions {
  limit?: number;
  /** Max passages per document (diversity). */
  perDoc?: number;
  /** Only these document types. */
  types?: KnowledgeDoc['type'][];
  /** Boost passages of this document (the page the visitor is on). */
  boostDoc?: string;
  /** Boost passages of these document types (e.g. credentials for certification questions). */
  boostTypes?: KnowledgeDoc['type'][];
  /** Minimum share of the query terms a passage must contain (0–1). */
  minCoverage?: number;
}

/** BM25 (k1 = 1.2, b = 0.75) with a coverage factor so passages matching more of the question rank higher. */
export function search(ix: Index, q: string, o: SearchOptions = {}): Hit[] {
  const terms = queryTerms(q);
  if (!terms.size) return [];
  const N = ix.k.chunks.length, k1 = 1.2, b = 0.75;
  const scores = new Map<number, { s: number; m: number }>();
  const primary = [...terms.values()].filter(w => w === 1).length || 1;
  for (const [t, w] of terms) {
    const plist = ix.get(t);
    if (!plist) continue;
    const idf = Math.log(1 + (N - plist.length + 0.5) / (plist.length + 0.5));
    for (const { c, tf } of plist) {
      const norm = tf * (k1 + 1) / (tf + k1 * (1 - b + b * ix.len[c] / ix.avg));
      const e = scores.get(c) ?? { s: 0, m: 0 };
      e.s += w * idf * norm;
      if (w === 1) e.m += 1;
      scores.set(c, e);
    }
  }
  const boostIdx = o.boostDoc ? ix.k.docs.findIndex(d => d.id === o.boostDoc) : -1;
  const hits: Hit[] = [];
  for (const [c, { s, m }] of scores) {
    const chunk = ix.k.chunks[c], doc = ix.k.docs[chunk.d];
    if (o.types && !o.types.includes(doc.type)) continue;
    const coverage = Math.min(1, m / primary);
    if (coverage < (o.minCoverage ?? 0)) continue;
    let score = s * (0.4 + 0.6 * coverage);
    if (chunk.d === boostIdx) score *= 1.6;
    if (o.boostTypes?.includes(doc.type)) score *= 1.8;
    hits.push({ chunk, doc, score, coverage });
  }
  hits.sort((x, y) => y.score - x.score);
  const perDoc = o.perDoc ?? 2, limit = o.limit ?? 6, used = new Map<number, number>(), out: Hit[] = [];
  for (const h of hits) {
    const n = used.get(h.chunk.d) ?? 0;
    if (n >= perDoc) continue;
    used.set(h.chunk.d, n + 1);
    out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}

/** Best documents for a query (one entry per document), e.g. for "find articles about …". */
export function searchDocs(ix: Index, q: string, o: SearchOptions = {}): Hit[] {
  return search(ix, q, { ...o, perDoc: 1, limit: o.limit ?? 5 });
}

/** Passages of one document, in page order (for "summarize this article"). */
export function docChunks(ix: Index, docId: string, max = 6): KnowledgeChunk[] {
  const i = ix.k.docs.findIndex(d => d.id === docId);
  return i < 0 ? [] : ix.k.chunks.filter(c => c.d === i).slice(0, max);
}
