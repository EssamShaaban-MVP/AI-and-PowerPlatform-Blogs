# Voilà — AI Architecture & Technical Knowledge Assistant

Voilà is the assistant on essamshaaban.com. It has two layers:

1. **In the browser (live as soon as the site is deployed):** instant answers from the website's own content (navigation, profile, credentials, latest articles), passage-level full-text search across all articles, pattern pages and tools, a deterministic **Agentic AI Architecture Advisor** built on the site's 20 orchestration patterns, page-aware suggestions, and a safe conversation UI. No AI service is contacted and nothing leaves the browser.
2. **The Voilà AI Worker (this folder) — deployed 2026-12-07 at `https://ai.essamshaaban.com/`:** grounded, cited generative answers that combine this website's knowledge base with the official **Microsoft Learn MCP Server**, using **Cloudflare Workers AI** (`@cf/zai-org/glm-4.7-flash`), with hard daily cost caps. The public website uses it since 2026-12-07 (commit after `01d72f0`; `apiBase` default in `src/data/assistant.ts`).

Every result below says how it was obtained: **production** (the deployed Worker, real Workers AI, live Microsoft Learn), **live local** (local Worker with real Workers AI and live Microsoft Learn), **mocked/simulated** (unit tests or a local Worker with a mock model), or **estimate**.

---

## 1. Assessment of the previous Voilà (2026-12-07)

| Area | Finding |
|---|---|
| Architecture | Static Astro site; a 2.2 KB launcher script; chat module (21 KB) lazy-loaded on hover/focus/click; a build-time JSON index (20 KB) of article metadata, pages, certifications and profile. |
| Intelligence | Regex intent matching + title/tag/description article search. No passage text, no patterns or tools, no AI, no Microsoft documentation. |
| Conversation | In memory only; lost on navigation. No follow-ups, no Markdown, no sources. |
| Defects found | A regex in `latest()` contained literal backspace characters (topic labels kept digits); "Reset" did not announce anything to screen readers; panel styles (≈4.4 KB) were render-blocking on every page although most visitors never open the chat. |
| **Main-thread blocking (SEO audit)** | Investigated with a real Chromium trace (CDP throttling: 150 ms RTT, 1.6 Mbps, 4× CPU; Long Animation Frame script attribution). **On the current build, no long task is attributed to Voilà** on the home page, an article, the Pattern Explorer or a pattern page, first or returning visit. Long frames are attributed to the page-reveal MutationObserver (Base layout), `EngagementAssets`, `ComparePatterns` and the three.js robot (`TimerHandler` ≈ 0.6–1 s on the Explorer). The audit most likely predates commit `086fa76` (6 Dec), which deferred the Web Audio context — the source of the multi-second task the code comments describe. The idle robot animation costs ≈ 27 ms of main-thread time per 5 s (measured), i.e. negligible. |

## 2. Architecture

```
Visitor ─► Voilà launcher (2 KB) ─► chat module (lazy) ─┬─► quick local answer (no AI): nav, profile, credentials, lists
                                                        ├─► local search / advisor  ◄─ /voila/search.json (browser copy)
                                                        └─► POST https://ai.essamshaaban.com/v1/chat   (only if PUBLIC_VOILA_API)
                                                                 │
                  Voilà AI Worker (voila/src) ───────────────────┘
                  1. validate.ts   strict input limits, protocol version, CORS origin, rate limits (per hashed IP)
                  2. router.ts     deterministic plan: blocked / unsupported / website / learn / both + mode
                  3. retrieval     BM25 over /voila/knowledge.json (fetched from the live site, cached 5 min)
                  4. advisor.ts    pattern recommendation + workflow (structured, validated)
                  5. mcp.ts        ≤ 2 Microsoft Learn MCP calls (docs search / code samples), cached 6 h
                  6. citations.ts  evidence → labelled sources [W#]/[M#] with validated URLs
                  7. budget.ts     Durable Object: reserve neurons → generate → commit actual usage
                  8. model.ts      Workers AI streaming (OpenAI-compatible SSE) → NDJSON events to the browser
                  9. citations.ts  only markers that match retrieved sources count; the browser drops the rest
```

**Component responsibilities**

| Component | Responsibility | File |
|---|---|---|
| Knowledge builder | Chunks every published article (by heading, with Astro's exact anchors), the 20 pattern pages (by page section), tools, profile, experience, expertise, credentials; precomputes the BM25 index | `src/lib/voila-knowledge.ts`, `src/pages/voila/*.json.ts` |
| Retrieval | BM25 with field boosts, light stemming, synonyms, Arabic→English glossary; lazy posting decode | `src/assistant/retrieval.ts` (shared) |
| Advisor | Requirement signals → catalog patterns (uses the Explorer's own goals table), conceptual workflow with revision/rejection loops | `src/assistant/advisor.ts` (shared) |
| Router | Application-controlled intent and tool selection; no model-chosen tools | `voila/src/router.ts` |
| MCP client | Streamable HTTP JSON-RPC client for one fixed endpoint | `voila/src/mcp.ts` |
| Pipeline | Bounded orchestration, fallbacks, budget, streaming | `voila/src/pipeline.ts` |
| Worker entry | HTTP, CORS, rate limits, caching, health | `voila/src/index.ts` |
| Browser UI | Rendering (no innerHTML), streaming, sources, diagram, session | `src/assistant/chat.ts`, `markdown.ts`, `diagram.ts`, `remote.ts` |

**Alternatives considered**

| Option | Decision |
|---|---|
| Add AI to the engagement Worker | Rejected: different risk profile; a chatbot failure or abuse must never affect views, Love, comments or the admin portal; the chatbot must not hold a D1 binding. |
| Microsoft Foundry Agent Service | Not chosen for phase 3: needs an Azure subscription with pay-as-you-go model tokens (no zero-cost tier for public traffic), Azure-side hosting and secret management. Strong upgrade path (better models, native MCP tools): only `model.ts` would change, calling a Foundry endpoint with a Worker secret. |
| Model-driven tool calling (Workers AI function calling) | Not used: the router is a free, deterministic, testable decision table that a prompt cannot redirect. |
| Cloudflare Agents SDK MCP client | Not used: built around Durable Object-hosted, stateful connections; the Learn server is stateless (verified). |
| Official MCP TypeScript SDK | Not used: extra dependency weight for three read-only tools; the custom client follows the spec (initialize, tools/list discovery, tools/call, SSE or JSON responses). |
| Vector database (Vectorize / AI Search) / embeddings | Not needed yet: lexical BM25 reached **100 % hit@3 on 18 retrieval cases** over the real corpus. Revisit if real questions show semantic misses (see Known limitations). |
| Pagefind | Not used: designed for browser search UIs, not for server-side passage retrieval in a 10 ms CPU budget. |
| Durable Objects | Used **only** for the daily budget/concurrency guard, which needs global consistency (rate-limit bindings are per location; KV is eventually consistent). Conversations are stateless. |
| AI Gateway | Optional later (logging, caching dashboards); not required: Cache API + the budget DO cover caching and cost caps. |

## 3. Knowledge base

- Generated by `astro build` into `/voila/knowledge.json` (Worker: full passages, 811 KB / 211 KB gzip) and `/voila/search.json` (browser: 260-character snippets, 514 KB / 144 KB gzip, loaded only when a local question needs passage search). Both carry the same precomputed index.
- Current content: **54 documents, 651 passages** (30 articles, 20 pattern pages, 1 tool, pattern hub, about/profile, credentials). Median passage 688 characters, p95 1,097.
- Metadata per passage: stable id (`<doc>#<anchor>[~n]`), title, canonical path, type, heading path, section anchor, text; per document: tags, category, technology labels, publication date, genuine `updated`/review date, pattern id + Explorer link, tool id.
- Excluded by construction: drafts (`draft: true`), planned tools, hidden/"soon" pages, engagement data, comments, admin data, secrets.
- **Update lifecycle:** every deploy rebuilds the files. The Worker refetches the knowledge base at most every 5 minutes (edge cache 5 min); GitHub Pages may cache for up to 10 minutes, so new or removed content is reflected **≈ 10–20 minutes after a deploy**. Removed content disappears because only the current file is used (a stale copy is used for at most 1 hour if the site is unreachable).
- Worker CPU (Workers Free allows 10 ms per request): building the index at request time took 44 ms, so it is precomputed. Measured on a desktop CPU in Node: JSON parse 2.7 ms + index load 0.6 ms + first search 1.6 ms (cold isolate), ≈ 0.2 ms per later search. **Not yet measured on Cloudflare.**

## 4. Microsoft Learn MCP integration

Verified against the live server on 2026-12-07:

- Endpoint `https://learn.microsoft.com/api/mcp`, Streamable HTTP (SSE responses), protocol `2025-06-18`, server "Microsoft Learn MCP Server 1.0.0". **Stateless:** `tools/list` and `tools/call` work without a session.
- Tools (all annotated `readOnlyHint: true`): `microsoft_docs_search {query}`, `microsoft_code_sample_search {query, language?}`, `microsoft_docs_fetch {url}`.
- Microsoft documentation: generally available since 2025-11-07, free, no authentication; usage under the Microsoft Learn Terms of Use; **rate limits exist but are not published** ("As a public and free endpoint, our service does have rate limits"); Microsoft asks clients to discover tools dynamically and refresh on 400/404; `?maxTokenBudget=` caps search responses (results beyond the budget arrive without content and are dropped).
- Live test (`npm run voila:live-mcp`): **18 calls, 0 failures, 0 empty; latency p50 632 ms, p95 1,036 ms**. Search often ranks "(classic)" Foundry pages first; the client prefers current pages when both appear.
- Enforced in code: one fixed endpoint; only the three allowed tools, only if advertised; arguments validated against the live schema; ≤ 2 calls per question; 6 s timeout; one retry for network/5xx only; 400 KB response cap; `https` + Microsoft hosts only for result URLs; redirects refused; results cached 6 h; only a query derived from the current question is sent (no conversation, no personal data). `microsoft_docs_fetch` is supported by the client but not used by the router (cost/latency), and it only accepts Microsoft URLs.
- Found and fixed during integration testing: `redirect: 'error'` is not supported by the Workers runtime (every call failed inside workerd while unit tests passed).

## 5. Routing and orchestration

Deterministic plan per message (`router.ts`), no autonomous loop:

| Example | Route / mode | Sources |
|---|---|---|
| Who is Essam? Which certifications? Where is the Pattern Explorer? | answered **in the browser** (no Worker call) | site index |
| Explain the Maker–Checker pattern; find articles about Power Apps | website / answer | knowledge base |
| How do I create an agent in Microsoft Foundry? Copilot Studio limits? | both / answer | knowledge base + 1 docs search |
| Official Python code for Foundry agents | learn / code | code-sample search + docs search |
| Compare Foundry and Copilot Studio | both / compare | knowledge base + docs search |
| Design an architecture with validation and human approval | both / architecture | advisor card + pattern passages + docs search |
| Which certification should I pursue? | both / learning | learning-path article, credentials + docs search |
| Summarize this article (on an article page) | website / summary | that article only |
| Prompt injection, secrets, admin data, other MCP servers, internal URLs | blocked | nothing (no model call) |
| Off-topic (poems, weather) | unsupported | nothing (rescued to website only if retrieval is strong) |

Follow-ups ("what are its limitations?") inherit the previous question's key terms; "this article/pattern" adds the page title. The browser sends at most 6 recent turns (≤ 600 characters each); the prompt uses the last 4.

## 6. Grounding, citations and answer generation

- The system prompt is fixed application text; evidence, the advisor card and earlier turns are wrapped as labelled, untrusted data. Rules: use only evidence; cite `[W#]` (website) / `[M#]` (Microsoft); never write URLs; distinguish website content, Microsoft documentation and AI recommendations; prefer Microsoft documentation over an older article for product capabilities; no unverified preview/GA/limit claims; code only from evidence; say when evidence is insufficient; answer in Arabic when asked in Arabic.
- Sources are built **only from retrieved evidence** with validated URLs. After generation the Worker reports which markers match real sources; the browser re-validates every source URL and pattern link, shows source cards only for cited sources, and removes unknown markers.
- No evidence → a fixed "I couldn't find reliable information" reply, no model call.
- Microsoft Learn down → website-only answer with a notice; for code/official-docs-only questions, no answer from model memory.
- Model: **`@cf/zai-org/glm-4.7-flash`**, selected by the live evaluation of 2026-12-07 ([eval/results/SUMMARY.md](eval/results/SUMMARY.md)): 12/13 automatic checks, median **4.4 s**, **25.8 neurons per answer**, grounded and well-cited answers in English and Arabic on human review. Runner-up `@cf/google/gemma-4-26b-a4b-it` (12/13, 9.8 s, 33.7 neurons, richest answers). `@cf/openai/gpt-oss-20b` and `@cf/meta/llama-4-scout-17b-16e-instruct` missed citations and cost 2–3× more. `@cf/qwen/qwen3-30b-a3b-fp8` was excluded (deprecated 2026-11-20). Reasoning ("thinking") is disabled via `chat_template_kwargs`; the measured output token counts confirm no hidden reasoning tokens were billed for GLM or Gemma. Architecture, comparison and learning answers get 1.6× the output token limit (1,120).

## 7. Security

| Control | Where | Verified |
|---|---|---|
| One secret only: `VISITOR_KEY` (HMAC key for visitor hashes, random 32 bytes, set with `wrangler secret put`, never printed or stored in the repository); no keys in the browser | Worker secret | production: secret listed, not exposed |
| Strict validation: JSON only, ≤ 12 KB body, ≤ 800-char message, ≤ 6 turns × 600 chars, control/bidi characters stripped, page context regex-validated, protocol version | `validate.ts` | production: 400/426 responses |
| Origin allow-list (`https://essamshaaban.com` only in production; **not** treated as authentication) | `index.ts` | production: no/other/localhost origin → 403 |
| Rate limit 1 (approximate, per Cloudflare location): 3 / 10 s and 10 / 60 s per visitor | `[[ratelimits]]` | production: did **not** trigger on 25 requests in 15 s — as documented by Cloudflare, it is best-effort |
| Rate limit 2 (**strict**, enforcing): 6 chat requests per visitor per minute, in the Durable Object, before any retrieval, Microsoft Learn call or model call | `budget.ts` `admit` | production: 6 × 200 then 429 + `Retry-After: 60` |
| Per-visitor daily cap: 20 AI answers per visitor per UTC day (≈ 10 % of the budget at most; 30 before 2026-12-07) | `budget.ts` `reserve` | production (tested at the former cap of 30): 30th answer allowed, then the daily-limit fallback (English and Arabic) with no model call |
| Global caps: 8,000 neurons and 250 answers per UTC day; ≤ 4 concurrent generations; estimate reserved before the model call, reconciled with measured usage after | `budget.ts` | production: 5 concurrent → 4 answered + 1 "busy"; simulated: 12 concurrent with a 150-neuron budget → 4 reserved, 8 refused, final 52 ≤ 150; counters survived a restart |
| Provider quota errors (`4006`, `3036`, 429) → daily-limit fallback, not charged | `pipeline.ts` `isQuotaError` | mocked (unit test) |
| Prompt-injection / secret / admin / tool-misuse / SSRF patterns refused before retrieval | `router.ts` | production: injection and SSRF/custom-MCP requests blocked in < 100 ms, 0 neurons |
| Capabilities enforced in code: fixed MCP endpoint, allow-listed read-only tools (re-checked on cached lists), schema validation, URL allow-list, ≤ 2 calls, 6 s timeout, one retry, 400 KB cap, redirects refused | `mcp.ts`, `router.ts` | mocked (unit tests) + live MCP |
| Output: Markdown rendered with createElement/textContent only; no HTML, images or scripts; links only to this site and Microsoft hosts; the browser re-validates every source and pattern link; diagrams from validated structured data | `markdown.ts`, `diagram.ts`, `chat.ts` | browser: hostile-stream tests (no script ran, `javascript:` sources rejected) |
| Isolation: own Worker; bindings are AI, one Durable Object and two rate limiters only — no D1, KV, engagement database, Access or admin API; `workers.dev` and preview URLs disabled; unknown paths 404 | `wrangler.toml` | production: API check `{"enabled":false,"previews_enabled":false}`; `/admin`, `/v1/views` → 404 |
| Logging: route/mode labels and error codes only; never message text or IPs; invocation logs off | `index.ts` | production: `wrangler tail` shows labels only |
| Security headers on every response (`nosniff`, CSP `default-src 'none'`, `no-referrer`, `no-store`) | `index.ts` | production |
| Degraded answers (fallbacks, errors, outage notices, answers without sources, knowledge index unavailable) are never cached | `index.ts` | production: fixed after a degraded reply was found cached |

Turnstile: evaluated and **not** added — it would add friction for every visitor and a new widget needs approval. The strict per-visitor limits bound cost per IP; many-IP abuse is bounded by the global daily caps. If abuse appears, a Turnstile check before the first AI answer of a session is the recommended next step. The engagement Turnstile configuration is untouched.

## 8. Privacy

- Browser-only mode (default): nothing typed leaves the browser.
- AI mode: the message, ≤ 6 shortened recent turns and the page path/title go to the Worker; Microsoft Learn receives only a search query built from the question. No conversation is stored server-side and no message text is logged. The Worker keeps daily aggregate counters (neurons, answers, refusals) and, to enforce per-visitor limits, a keyed hash (HMAC with a secret) of the visitor's IP address and the UTC day with an answer count; these rows are deleted after the day ends, and the IP itself is never stored. Not linked to engagement identifiers.
- The conversation is kept in `sessionStorage` (this tab, 2 h inactivity expiry); **New conversation** clears it.
- The Privacy page (`/privacy/#voila`) describes whichever mode is built, so it never describes a feature that is not live. Analytics events are unchanged (existing anonymous gtag events only when gtag is present).

## 9. Feature flags and configuration

| Setting | Where | Production value / effect |
|---|---|---|
| `PUBLIC_VOILA_ENABLED=false` | site build env | removes Voilà from every page |
| `PUBLIC_VOILA_API` | site build env | default `https://ai.essamshaaban.com` (AI answers on); empty value = browser-only |
| `AI_ENABLED` | `voila/wrangler.toml` `[vars]` | `true`; `false` → sources only, the browser falls back to local search |
| `MCP_ENABLED` | same | `true`; `false` → website knowledge only |
| `ADVISOR_ENABLED` | same | `true` |
| `ANALYTICS_ENABLED` | same | `false` (Voilà Insights not implemented) |
| `MODEL` | same | `@cf/zai-org/glm-4.7-flash` |
| `STREAM_MODEL` | same | `false`: one model response per answer (≈ 25 ms Worker CPU) instead of token streaming (40–120 ms, measured) |
| `MAX_OUTPUT_TOKENS` | same | 700 (1,120 for architecture, comparison and learning answers) |
| `DAILY_NEURON_BUDGET` / `DAILY_AI_ANSWERS` / `MAX_CONCURRENT` | same | 8,000 / 250 / 4 |
| `VISITOR_PER_MINUTE` / `VISITOR_DAILY_ANSWERS` | same | 6 / 20 |
| `MOCK_AI` | `[env.local]` only | ignored in production |

Bindings: `AI` (Workers AI), `BUDGET` (Durable Object `BudgetGuard`, SQLite, namespace `essamshaaban-voila_BudgetGuard`), `RL_BURST`, `RL_MINUTE`. Secret: `VISITOR_KEY`.

## 10. Testing

| Kind | How | Result (2026-12-07) |
|---|---|---|
| Unit, mocked-service and retrieval tests | `npm run voila:test` | **83/83 pass** (mocked) |
| Retrieval evaluation (18 cases, real corpus) | included above | **hit@3 = 100 %** |
| Type checks | `npm run voila:check`, `npm run check` | 0 errors |
| Live MCP | `npm run voila:live-mcp` | 18/18 calls succeeded (live) |
| Model comparison (4 models × 13 cases) | `npm run voila:eval` | GLM 4.7 Flash selected — [summary](eval/results/SUMMARY.md) (live local) |
| **Final GLM 4.7 Flash evaluation** (15 cases incl. 2 multi-turn, all fixes) | `npm run voila:eval` | **15/15 automatic checks; every answer human-reviewed** — [report](eval/results/2026-12-07-18-59-_cf_zai-org_glm-4.7-flash.md) (live local) |
| Budget, concurrency, per-visitor cap, restart durability | local Worker, mock model with realistic usage | pass (simulated) |
| Production functional checks (16 cases) | `node voila/tools/prod-check.ts` | 16/16 checks — [run 1](eval/results/production-2026-12-07-19-06.md); [run 2 on the final version](eval/results/production-2026-12-07-19-29.md) also validated the per-visitor cap (production) |
| Production security / HTTP checks | curl (no AI cost) | all as expected (production; see §7) |
| Browser UI (Chromium) | Playwright scripts | see the earlier table rows: welcome, architecture card, sources, Arabic RTL, light theme, mobile, keyboard, XSS, Retry, Worker-down fallback (local) |

Previously failed check ("raw URL in the answer", Gemma ms-03 / GLM ms-06): **investigated — not a citation defect.** The answers quoted configuration values from Microsoft documentation (an Entra sign-in address, a project-endpoint format). Citations and source URLs were valid. The renderer never turns non-allow-listed URLs into links, and inline code is never linked. Fix: the prompt asks the model to put such configuration values in inline code, and the check (a style heuristic for "no reference links in prose") ignores code. Citation validation itself was not changed or weakened. Final run: 15/15.

## 11. Performance (lab, Chromium, 150 ms RTT, 1.6 Mbps, 4× CPU; single runs, ±10–20 % noise)

| Page (desktop) | LCP before → after | TBT before → after | Voilà-attributed long frames |
|---|---|---|---|
| Home, first visit | 2,124 → 2,004 ms | 105 → 0 ms | 0 → 0 |
| Article, first visit | 1,624 → 1,484 ms | 172 → 50 ms | 0 → 0 |
| Pattern Explorer, first visit | 1,392 → 1,164 ms | 1,718 → 1,458 ms (three.js/compare, not Voilà) | 0 → 0 |
| Pattern page, first visit | 1,416 → 1,428 ms | 22 → 9 ms | 0 → 0 |
| Mobile 390 px: home / article (after) | 1,892 / 1,164 ms | 0 / 78 ms | 0 / 0 |

Before opening: 2.2 KB launcher script (unchanged), render-blocking Voilà CSS 9.9 → 5.5 KB, no requests to AI services. Opening: chat JS 21.7 KB gzip (was 8 KB), panel CSS 2.8 KB, site index 8.6 KB; open-to-greeting ≈ 1.1–1.2 s throttled (≈ same as before; up to 1.6 s on the Explorer while three.js runs). No long tasks while opening. Lab data only; field data (CrUX/Search Console) will show the real effect after deployment.

## 12. Capacity and cost

**Measured in production** (GLM 4.7 Flash, 30 answers): 652 neurons → **≈ 22 neurons per AI answer** (live local evaluation: 25.8). Policy-refused, unsupported, cached and browser-only answers use 0 neurons.

| Limit | Value | Daily AI answers it allows (at ≈ 22–26 neurons) |
|---|---|---|
| Voilà neuron budget | 8,000 / UTC day | ≈ 300–360 |
| Voilà answer cap | 250 / UTC day | **250 (binding)** |
| Per visitor | 30 / UTC day, 6 requests / minute | — |
| Workers AI free allocation (account-wide) | 10,000 neurons / UTC day | shared with evaluations and any other Workers AI use |

| Interactions/day (estimate) | AI answers | Neurons/day | Within free tier? | Cost |
|---|---|---|---|---|
| 50 | ~30 | ~700 | Yes | $0 |
| 100 | ~60 | ~1,400 | Yes | $0 |
| 250 | ~150 | ~3,500 | Yes | $0 |
| 500 | ~300 wanted | ≤ 6,000 (250 served) | Yes — the rest get local website search with a notice | $0 |
| 1,000 | ~600 wanted | ≤ 6,000 (250 served) | Yes — the rest get local website search | $0 (serving all would require Workers Paid — **not enabled**) |

**Free-plan verification (2026-12-07):** Cloudflare API subscriptions = "Teams Free Base, $0" only (no Workers Paid, no prepaid AI Gateway credits). On Workers Free, Workers AI usage beyond 10,000 neurons/day is **refused, not billed**. Cloudflare analytics: **3,801.7 / 10,000** neurons used account-wide today (evaluations ≈ 3,150 + production ≈ 650). Voilà's counter matched Cloudflare's analytics within 4 % in every comparison.

**Account-wide quota note:** Voilà's 8,000-neuron budget covers production traffic only. Evaluations and other Workers AI use share the same 10,000 free neurons, so on a day with heavy testing the provider can refuse requests before Voilà's budget is reached. That case is handled: quota errors fall back to website search and are not charged.

**Worker CPU (Workers Free documents 10 ms per request):** production analytics over 602 requests — p50 0.6 ms, p90 4.5 ms, p99 74 ms (the p99 comes from earlier streaming answers). Per answer, measured with `wrangler tail`: streaming 40–120 ms → non-streaming 25–29 ms → final configuration (non-streaming + edge-cached tool list) **8 ms warm, 23 ms cold**. **0 requests were terminated** (all 602 outcomes "success"), but cold requests still exceed the documented 10 ms; see Known limitations.

## 13. Local development

```bash
npm run build && npm run preview                          # site on http://127.0.0.1:4321
npm run voila:dev                                         # Worker on http://127.0.0.1:8788 (mock model, live MCP; no login)
PUBLIC_VOILA_API=http://127.0.0.1:8788 npm run build      # rebuild the site in AI mode, then reload the preview
npm run voila:test && npm run voila:check && npm run voila:live-mcp
```

## 14. Production deployment (2026-12-07)

| Item | Value |
|---|---|
| Worker | `essamshaaban-voila` |
| Active version | `92fb033b-7640-4a52-b5ac-330682fec2f7` (first deploy `3bff5002…`, secret added in `d0ae6a12…`) |
| URL | `https://ai.essamshaaban.com/` — `POST /v1/chat`, `GET /v1/health` (everything else 404) |
| Custom domain / DNS | created by Cloudflare for the Worker; before deploying, public DNS returned NXDOMAIN for `ai.essamshaaban.com` and there is no wildcard; Wrangler's token cannot list DNS records, and Cloudflare refuses a Worker custom domain over an existing record unless told to override (not used) |
| HTTPS | valid certificate (Let's Encrypt, `CN=essamshaaban.com`, valid to 2027-03-06), TLS verification passes |
| `workers.dev` / preview URLs | disabled (API: `{"enabled":false,"previews_enabled":false}`) |
| Durable Object namespace | `essamshaaban-voila_BudgetGuard` (SQLite) — the only one in the account |
| Existing resources | unchanged: Worker `essamshaaban-engagement` (last modified 01:25 UTC, cron `17 3 * * *`), custom domains `api.` and `admin.essamshaaban.com` |

Commands used (repeatable):

```bash
npx wrangler deploy -c voila/wrangler.toml --env=""                     # production (top-level environment)
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | npx wrangler secret put VISITOR_KEY -c voila/wrangler.toml --env=""
curl https://ai.essamshaaban.com/v1/health
```

**Frontend dependency — resolved 2026-12-07:** the site was deployed (`01d72f0`); `/v1/health` reports `knowledge.available: true` and production website retrieval returned the expected pages and the Maker–checker + HITL advisor card. Background: the Worker reads the website knowledge base from `https://essamshaaban.com/voila/knowledge.json`, which is published by the updated Astro site. Until the site is deployed: `/v1/health` reports `knowledge.available: false`; website-knowledge questions return a "website search temporarily unavailable" fallback (the browser then uses local search); architecture answers have no pattern-catalog card and rely on Microsoft Learn only (production example: Group chat + HITL, versus Maker–checker + HITL with the index in the live local evaluation). Website retrieval itself was validated with the locally built production index (live local evaluation, hit@3 100 %). **Live website-knowledge retrieval has not been validated in production yet.** After the site is deployed, every build regenerates the index, and the Worker picks it up within ≈ 5 minutes (≈ 10–20 minutes with Pages caching) — no manual step.

To activate the public assistant later (after approval): set `apiBase` in `src/data/assistant.ts` to `https://ai.essamshaaban.com` (or build with `PUBLIC_VOILA_API`), deploy the site, confirm `/v1/health` shows `knowledge.available: true`, then run `node voila/tools/prod-check.ts`.

## 15. Rollback

| Goal | Command / action | Effect |
|---|---|---|
| Turn AI answers off, keep the Worker | set `AI_ENABLED = "false"` in `voila/wrangler.toml`, then `npx wrangler deploy -c voila/wrangler.toml --env=""` (or one-off: `… --var AI_ENABLED:false`) | sources only; the browser falls back to local search |
| Previous Worker version | `npx wrangler deployments list -c voila/wrangler.toml --env=""`, then `npx wrangler rollback <version-id> -c voila/wrangler.toml --env=""` | instant |
| Disconnect the website (after activation) | set `apiBase` back to `''` in `src/data/assistant.ts` and redeploy the site | browser-only Voilà |
| Remove the backend completely | `npx wrangler delete essamshaaban-voila` (removes the Worker, its `ai.essamshaaban.com` custom domain and DNS record, and — after confirmation — the Durable Object data) | nothing else is affected |

The engagement Worker, its D1 database, the admin portal, Access, Turnstile, DNS for the site, api and admin hosts, and IndexNow are not involved in any of these steps.

## 16. Operations and monitoring

- `GET /v1/health`: flags, model, knowledge availability and version, today's neurons / answers / refusals (aggregates only).
- `npx wrangler tail essamshaaban-voila --format json`: per-request CPU time and outcome; logs `voila: answered {route, mode, failed}`, `voila: learn call failed <tool> <code>`, `voila: model call failed quota|error` (never visitor text).
- Cloudflare dashboard → Workers AI (neurons per model) and Workers → essamshaaban-voila → Metrics (watch for `exceededCpu`).
- Troubleshooting: every answer falls back → `/v1/health`, Workers AI quota, `AI_ENABLED`; "Microsoft Learn unavailable" notices → MCP outage or rate limit; "website search temporarily unavailable" → `/voila/knowledge.json` not reachable on the live site.

## 17. Known limitations

- **Worker CPU:** cold requests use ≈ 23 ms and earlier streaming answers up to 125 ms, above the documented 10 ms Workers Free limit; Cloudflare terminated none of 602 requests, but this is not guaranteed under sustained load. If `exceededCpu` errors appear, the visitor gets the "interrupted / temporarily unavailable" path and local search. Options then: fewer Microsoft Learn results per question, or Workers Paid (not enabled; needs your decision).
- **No token streaming** in the production configuration (`STREAM_MODEL=false`): visitors see progress statuses, then the whole answer. Production latency (sample of 16 answers over two runs — not a guarantee): median ≈ 8 s, p90 ≈ 12–13 s, max 26 s (streaming run) / 12 s (final run).
- **Website knowledge in production** depends on deploying the updated site (§14). Architecture-card recommendations and website answers are validated only with the local production build.
- The approximate rate-limit binding does not reliably limit; the strict Durable Object limit (6/min, 20/day per visitor) is the effective control. Many-IP abuse is bounded only by the global daily caps (it would degrade service for others to local search, not cost money).
- Answers to an older-API question can be grounded in older Microsoft Learn pages (e.g. a classic Foundry `create_agent` sample); current pages are preferred when both are returned.
- Arabic: AI answers evaluated on 3 questions (good on human review); browser-only answers to Arabic questions are composed in English from the content.
- Lexical retrieval can include loosely related passages; they are only evidence and are shown only when cited.
- Microsoft Learn MCP rate limits are unpublished; throttling degrades answers to website-only with a notice.
- Feedback (helpful / not helpful) is not implemented (needs approved analytics; see Voilà Insights).

## 18. Proposed future phase: Voilà Insights (not implemented)

Private, aggregate-only analytics in the existing admin portal, without connecting the chatbot to the engagement database:

- The Voilà Worker already keeps daily counters in its own Durable Object (neurons, answers, refusals). Extend that table with aggregate counts per **route, mode, fallback reason, Microsoft Learn failures, latency bucket**, top **pattern ids recommended** and **source document ids cited**, plus "no evidence" counts per normalized topic keyword (top terms only, never raw questions).
- Optional helpful/not-helpful buttons increment counters only.
- Exposure: a read-only `GET /v1/insights` protected by Cloudflare Access (same team domain, separate application) **or** a daily push of the aggregate JSON to the engagement Worker's admin API over a signed request — the admin portal then shows "Voilà Insights". Either way the public chatbot gets no admin bindings, and no raw conversation is stored.
- Needs your approval for scope, retention (e.g. 13 months of daily aggregates) and a Privacy page update before any implementation.
