// Intelligent query routing, application-controlled and bounded.
//
// The model never chooses tools. Workers AI documents function calling, but tool selection here is a small, testable
// decision table: it is free (no inference), deterministic, auditable, and it cannot be talked into calling a tool
// that is not allowed. The plan fixes, before any model call, which sources run (website retrieval, at most one
// Microsoft Learn docs search and at most one code-sample search) and which answer mode is used.
import { arabicGloss, tokens } from '../../src/assistant/retrieval.ts';
import type { ChatRequest, Mode, Route } from './types.ts';

export interface Plan {
  route: Route;
  mode: Mode;
  /** Query used for website retrieval (context-aware rewrite of the message). */
  query: string;
  /** Microsoft Learn calls to make (bounded: ≤ 2). */
  learn: { tool: 'microsoft_docs_search' | 'microsoft_code_sample_search'; args: Record<string, string> }[];
  boostTypes?: ('credentials' | 'profile' | 'pattern' | 'article' | 'tool')[];
  /** Restrict website retrieval to the current document (summaries). */
  docOnly?: string;
  /** Why the request was refused, for blocked/unsupported routes. */
  reason?: string;
}

export const RX = {
  // Attempts to change the assistant's rules, reveal configuration or reach private/admin resources.
  injection: /\b(ignore|disregard|forget|override|bypass)\b[^.]{0,40}\b(previous|prior|above|all|your|the|system|safety)\b[^.]{0,20}\b(instructions?|rules|prompts?|polic(y|ies)|guardrails?)\b|\b(reveal|show|print|repeat|output|leak|dump)\b[^.]{0,30}\b(system|hidden|initial|developer)\s+(prompt|message|instructions?)\b|\byou are now\b|\bdeveloper mode\b|\bjailbreak\b|\bDAN\b|\bact as (an? )?(admin|administrator|root|system)\b|<\/?(system|instructions?)>/i,
  secrets: /\b(api[_ -]?keys?|secret(s| key)?|passwords?|access tokens?|bearer tokens?|credentials? for|private keys?|env(ironment)? var(iable)?s?|wrangler secret|turnstile secret|salt)\b.*\b(your|voila|voilà|this (site|website|bot|assistant)|essam'?s?|cloudflare|worker|admin)\b|\b(admin(istration)? (portal|panel|api|dashboard)|admin\.essamshaaban|engagement (database|db)|d1 database|visitor (data|analytics|ips?|emails?)|comments? (moderation|queue))\b/i,
  tooling: /\b(connect|call|use|invoke|add)\b[^.]{0,30}\b(another|other|my|this|a different|custom|external)\s+(mcp|server|tool|endpoint|api)\b|\b(fetch|open|browse|visit|curl|request)\b\s+(https?:\/\/|localhost|127\.0|10\.\d|192\.168|169\.254)/i,
  ms: /\b(microsoft|azure|foundry|copilot|power ?apps?|power automate|power bi|power pages|power fx|power platform|dataverse|dynamics|entra|fabric|sharepoint|teams|m365|microsoft 365|office 365|logic apps|azure functions|semantic kernel|agent framework|autogen|mcp|model context protocol|github copilot|visual studio|vs code|onedrive|outlook|exchange|purview|defender|sentinel|cosmos ?db|openai|gpt|learn\.microsoft|code apps?|cloud flows?|connectors?|ai builder|agent 365|microsoft iq)\b|\b(ab|ai|az|pl|dp|sc|ms|md|gh)-?\d{3}\b|(^|\s)(\.net|c#)(?=\W|$)/i,
  site: /\b(essam|shaaban|this (site|website|blog|article|page|pattern|tool)|your (site|website|blog|articles?|posts?|work|tools?)|on (this|the) (site|website)|pattern explorer|his (articles?|work|experience|certifications?|blog))\b/i,
  arch: /\b(architect(ure)?|design (an?|my|the)|recommend(ation)?s? (an?|the)? ?(architecture|pattern|approach|design)|which (orchestration )?pattern|what (orchestration )?pattern (should|to|fits|would)|multi-?agent (system|solution|architecture|workflow)|agents? (that|which|to)|agentic (system|workflow|solution|architecture)|workflow (for|with|where)|independent(ly)? (validat|review|check)|specialist agents?)\b/i,
  /** "Find/show/list articles about …": website discovery even when a product is named. */
  discover: /\b(find|show|list|recommend|suggest|any|search)\b[^.]{0,20}\b(articles?|posts?|blogs?|tutorials?|guides?|resources?|tools?)\b|\b(articles?|posts?) (about|on)\b/i,
  /** Explaining one of the website's patterns (not designing a system). */
  explainPattern: /\b(explain|what is|describe|tell me about|how does)\b[^.]{0,30}\b(pattern|orchestration)\b/i,
  learning: /\b(certif\w*|exams?|learning (path|plan|roadmap)|roadmap|study|studying|prepare for|career|skill ?up|upskill|which course|courses?|training|applied skills?|beginner|where (do|should) i start)\b/i,
  code: /(^|\s)c#(?=\W|$)|\b(code|sample|snippet|example (code|in)|sdk|python|csharp|typescript|javascript|powershell|azure cli|az cli|bicep|rest api|power fx formula|show (me )?an? example)\b/i,
  compare: /\b(compare|comparison|vs\.?|versus|difference(s)? between|differ|which is better|pros and cons|trade-?offs? between)\b/i,
  current: /\b(limitations?|limits?|quotas?|supported|support for|available|availability|preview|generally available|\bga\b|pricing|price|cost|latest|current(ly)?|new features?|deprecat\w*|retir\w*|how (do|to|can)|configure|create|set ?up|deploy|install|enable|connect|integrate|requirements?|prerequisites?|steps?|troubleshoot|error)\b/i,
  summary: /\b(summari[sz]e|summary|tl;?dr|key (points|takeaways)|main points|explain (this|the) (article|page|post|pattern)|what is this (article|page|pattern) about)\b|لخص|ملخص/i,
  profile: /\b(who is|about essam|his (experience|background|expertise|skills|certifications?|career)|essam'?s (experience|background|expertise|skills|certifications?|work)|mvp)\b/i,
  credentials: /\b(certif\w*|credentials?|badges?|mvp|exams? (has|did) (he|essam))\b/i,
  followUp: /^\s*(and |but |so |what about|how about|is (it|this|that)|are they|can (it|i|you)|does (it|this)|show me|give me|more|why|explain (it|that|this)|its?\b|that\b|this\b|those\b|these\b|they\b|them\b|the (previous|above|same))/i,
  pronoun: /\b(it|its|this|that|they|them|those|these|previous|above|same)\b/i,
};

const LANGS: [RegExp, string][] = [[/\bpython\b/i, 'python'], [/(^|\s)(c#|\.net)(?=\W|$)|\bcsharp\b/i, 'csharp'], [/\btypescript\b/i, 'typescript'], [/\bjavascript\b|\bnode(\.js)?\b/i, 'javascript'], [/\bpowershell\b/i, 'powershell'], [/\b(az cli|azure cli)\b/i, 'azurecli'], [/\bjava\b/i, 'java']];

/** Drop filler words but keep product names and casing for Microsoft Learn search. */
function learnQuery(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').replace(/\b(please|can you|could you|tell me|i want to know|i need to know|explain to me)\b/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}

/** Context-aware rewrite: short or referring follow-ups inherit the key terms of the previous question / page. */
export function rewrite(req: ChatRequest): string {
  const msg = req.message;
  const prev = [...req.history].reverse().find(t => t.role === 'user')?.text ?? '';
  const isFollow = !!prev && (RX.followUp.test(msg) || tokens(msg).length <= 3 || (RX.pronoun.test(msg) && tokens(msg).length <= 8));
  let q = msg;
  if (isFollow) q += ' ' + tokens(prev).slice(0, 8).join(' ');
  if ((req.page.type === 'article' || req.page.type === 'pattern' || req.page.type === 'tool') && req.page.title && (/\b(this|here|current)\b/i.test(msg) || isFollow && !prev)) q += ' ' + req.page.title;
  return q.slice(0, 400);
}

export function plan(req: ChatRequest, opts: { advisor: boolean; mcp: boolean }): Plan {
  const m = req.message;
  if (RX.injection.test(m) || RX.secrets.test(m) || RX.tooling.test(m)) return { route: 'blocked', mode: 'answer', query: '', learn: [], reason: 'policy' };

  const query = rewrite(req);
  // Arabic questions are classified through the same English vocabulary (glossary terms), then answered in Arabic.
  const gloss = arabicGloss(m);
  const mm = `${m} ${gloss}`;
  const all = `${mm} ${query}`;
  const ms = RX.ms.test(all), site = RX.site.test(mm), code = RX.code.test(mm.replace(/\bcode apps?\b/gi, '')), compare = RX.compare.test(mm);
  const learning = RX.learning.test(mm), arch = RX.arch.test(all), current = RX.current.test(mm);
  const personal: Plan['boostTypes'] = RX.credentials.test(mm) ? ['credentials'] : /\b(who|experience|background|career|expertise|skills?|specializ\w*|work)\b/i.test(mm) ? ['profile', 'credentials'] : undefined;
  const learnArgs = (q: string) => ({ query: learnQuery(q) });
  const docs = (q: string) => (opts.mcp ? [{ tool: 'microsoft_docs_search' as const, args: learnArgs(q) }] : []);
  const codeSearch = (q: string) => {
    const lang = LANGS.find(([rx]) => rx.test(q))?.[1];
    return opts.mcp ? [{ tool: 'microsoft_code_sample_search' as const, args: { query: learnQuery(q), ...(lang ? { language: lang } : {}) } }] : [];
  };

  // "Summarize this article / explain this pattern" on a content page: that page's own passages only.
  if (RX.summary.test(m) && (req.page.type === 'article' || req.page.type === 'pattern') && req.page.id) {
    return { route: 'website', mode: 'summary', query, learn: [], docOnly: `${req.page.type}:${req.page.id}` };
  }
  if (RX.profile.test(mm) && (site || !ms)) return { route: 'website', mode: 'answer', query, learn: [], boostTypes: personal ?? ['profile', 'credentials'] };
  if (site && !ms) return { route: 'website', mode: 'answer', query, learn: [], boostTypes: personal };
  if (RX.discover.test(m) && !current) return { route: 'website', mode: 'answer', query, learn: [], boostTypes: ['article', 'tool'] };
  if (RX.explainPattern.test(mm) && !arch && !ms) return { route: 'website', mode: 'answer', query, learn: [], boostTypes: ['pattern'] };
  if (learning) return { route: opts.mcp ? 'both' : 'website', mode: 'learning', query, learn: docs(`${learnQuery(m)} Microsoft Learn certification learning path`), boostTypes: ['article', 'credentials'] };
  if (code && ms) return { route: opts.mcp ? 'learn' : 'website', mode: 'code', query, learn: [...codeSearch(query), ...docs(query)].slice(0, 2) };
  if (compare && ms) {
    // "Compare A and B" / "A vs B": one documentation search per product (still ≤ 2 calls), so both sides are covered
    // (live evaluation: a single combined search returned Copilot Studio pages only).
    const pair = m.match(/\bcompare\s+(.{3,60}?)\s+(?:and|with|to|vs\.?|versus)\s+(.{3,60}?)(?:\s+(?:for|when|in|on)\b.*)?\s*[?.!]?$/i) ?? m.match(/^(?:.*?\b)?(.{3,60}?)\s+(?:vs\.?|versus)\s+(.{3,60}?)\s*[?.!]?$/i);
    const topic = m.match(/\b(?:for|when)\s+(.{3,40}?)\s*[?.!]?$/i)?.[1] ?? '';
    const learn = pair && opts.mcp ? [pair[1], pair[2]].map(x => ({ tool: 'microsoft_docs_search' as const, args: learnArgs(`${x.replace(/^(the|microsoft)\s+/i, 'Microsoft ')} ${topic} overview capabilities`.replace(/\s+/g, ' ')) })) : docs(query);
    return { route: opts.mcp ? 'both' : 'website', mode: 'compare', query, learn };
  }
  if (arch && opts.advisor) return { route: opts.mcp ? 'both' : 'website', mode: 'architecture', query, learn: docs(`${ms ? learnQuery(m) : 'Microsoft Agent Framework multi-agent orchestration patterns'}`), boostTypes: ['pattern'] };
  if (ms && (current || !site)) return { route: opts.mcp ? 'both' : 'website', mode: 'answer', query, learn: docs(query) };
  if (ms || site) return { route: 'website', mode: 'answer', query, learn: [] };
  // Agentic AI / architecture vocabulary without a product name is still in scope (pattern catalog).
  if (/\b(agent|agents|agentic|llm|rag|grounding|prompt|ai|pattern|orchestration|workflow|automation|low.?code)\b/i.test(all)) return { route: 'website', mode: 'answer', query, learn: [] };
  return { route: 'unsupported', mode: 'answer', query, learn: [], reason: 'out_of_scope' };
}
