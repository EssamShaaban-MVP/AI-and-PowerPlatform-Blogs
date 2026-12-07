# Live model evaluation — 2026-12-07

Setup: `wrangler dev --env eval` (local Worker, **real Workers AI inference** on the account's free allocation, live Microsoft Learn MCP, knowledge base from the local production build). 13 `live` cases from `voila/eval/dataset.json` per model (12 generated answers + 1 deterministic "not published" reply). Same prompts, evidence and limits for every model. Per-answer reports with full answers: the four `.md` files in this folder.

Account check before running: Cloudflare subscriptions = "Teams Free" only (no Workers Paid), so Workers AI usage beyond the free 10,000 neurons/day fails instead of billing. Each model also had a local 1,500-neuron cap.

| Model | Automatic checks | Median latency | Max latency | Avg neurons / answer | Human review |
|---|---|---|---|---|---|
| **@cf/zai-org/glm-4.7-flash** (selected) | 12/13 ¹ | **4.4 s** | 16.9 s | **25.8** | Grounded, well structured, correct citations; good Arabic; complete architecture answer. Minor: listed "rejected → revise" for both rework and rejection in one workflow. |
| @cf/google/gemma-4-26b-a4b-it (runner-up) | 12/13 ¹ | 9.8 s | 22.3 s | 33.7 | Richest answers, excellent Arabic and comparison table; slower. |
| @cf/openai/gpt-oss-20b | 10/13 | 8.7 s | 36.7 s | 59.1 | Missing citations in the comparison and learning answers; slow outliers. |
| @cf/meta/llama-4-scout-17b-16e-instruct | 10/13 | 16.6 s | 28.2 s | 83.8 | Most expensive and slowest; heading-heavy formatting. |

¹ The remaining "failure" is the raw-URL check on an official value quoted from Microsoft documentation (an Entra sign-in URL / a project-endpoint format), which is correct content, not an invented link.

Fixes made from the first Gemma run (then re-run): grouped citations `[W1, W2]` are now recognised; architecture/compare/learning answers get 1,120 output tokens (one was truncated at 700); the credentials page is always included for certification questions (Arabic answer had missed the certification list); comparisons search Microsoft Learn once per product (Foundry side had no documentation); a prompt rule stops unsolicited mentions of Essam; website-only "not found" replies now say the website does not publish the information.

Cost verification: Cloudflare GraphQL analytics (`aiInferenceAdaptiveGroups`) for the day matched the Worker's own budget counter (Gemma 824.1 vs 824, GLM 298.5 vs 309, gpt-oss 708.6 vs 709). Total evaluation usage ≈ 2,850 neurons of the 10,000 free daily allocation; $0 billed (no paid plan).

## Final validation of the selected model (after all fixes) — 2026-12-07 18:59 UTC

GLM 4.7 Flash, 15 live cases (the 13 above + 2 multi-turn follow-ups), live local Worker with real Workers AI and live Microsoft Learn: **15/15 automatic checks passed**; every answer human-reviewed ([report](2026-12-07-18-59-_cf_zai-org_glm-4.7-flash.md)). 363 neurons for 14 generated answers (≈ 26 per answer). Follow-ups resolved correctly ("What are its limitations?" → Maker–checker trade-offs; "Show me an example in Python" → official Foundry agent code). The former raw-URL flag (Entra sign-in address quoted from documentation) is now in inline code; citation validation was not changed.

## Production (deployed Worker, real Workers AI, live Microsoft Learn)

Two controlled runs of `voila/tools/prod-check.ts`: [run 1](production-2026-12-07-19-06.md) (streaming version, 16/16 checks, 11 AI answers, median 8.0 s, p90 13.0 s, max 26.1 s) and [run 2](production-2026-12-07-19-29.md) (final non-streaming version; 5 AI answers, median 8.9 s, max 11.8 s; then the per-visitor daily cap of 30 answers was reached and correctly enforced). Production total for the day: 30 answers, 652 neurons (≈ 22 per answer). The website knowledge index was not yet published, so website-knowledge questions returned the "temporarily unavailable" fallback by design.
