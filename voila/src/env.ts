// Worker bindings and configuration. Only what Voilà needs: Workers AI, two rate limiters and one Durable Object for
// the daily budget. No D1, KV, secrets, engagement data, Access configuration or admin APIs are bound here.
import type { BudgetGuard } from './budget.ts';

export interface Env {
  /** Workers AI. Absent in the `local` environment, where MOCK_AI provides a deterministic extractive answer. */
  AI?: Ai;
  BUDGET: DurableObjectNamespace<BudgetGuard>;
  /** Per-visitor limits (key: hashed IP + day). Approximate and per Cloudflare location, by design. */
  RL_MINUTE: RateLimit;
  RL_BURST: RateLimit;

  ENVIRONMENT: string;
  /** Comma-separated browser origins allowed to call the API. */
  SITE_ORIGINS: string;
  /** The published knowledge base, e.g. https://essamshaaban.com/voila/knowledge.json */
  KNOWLEDGE_URL: string;
  /** Absolute origin used to turn site-relative knowledge URLs into citations. */
  SITE_URL: string;

  // Feature flags ("true" / "false")
  AI_ENABLED: string;
  MCP_ENABLED: string;
  ADVISOR_ENABLED: string;
  /** Aggregated Voilà Insights (future phase; not implemented, must stay "false"). */
  ANALYTICS_ENABLED: string;
  /** Local development only: answer without a model (never honoured when ENVIRONMENT is "production"). */
  MOCK_AI?: string;

  MODEL: string;
  /** "false" = non-streaming model calls (lowest Worker CPU). Default: streaming. */
  STREAM_MODEL?: string;
  /** Hard daily cap in Workers AI neurons (the free allocation is 10,000/day). */
  DAILY_NEURON_BUDGET: string;
  /** Hard daily cap on generated answers. */
  DAILY_AI_ANSWERS: string;
  /** Simultaneous model generations across all visitors. */
  MAX_CONCURRENT: string;
  /** Max generated answers per visitor (hashed IP) per UTC day. */
  VISITOR_DAILY_ANSWERS?: string;
  /** Strict chat requests per visitor per minute (Durable Object). */
  VISITOR_PER_MINUTE?: string;
  /** Secret (wrangler secret put VISITOR_KEY): HMAC key for visitor hashes. Required in production. */
  VISITOR_KEY?: string;
  /** Max output tokens per answer. */
  MAX_OUTPUT_TOKENS: string;
}

export const flag = (v: string | undefined) => v === 'true';
export const num = (v: string | undefined, d: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
export const isDev = (env: Env) => env.ENVIRONMENT !== 'production';
export const mockAi = (env: Env) => isDev(env) && flag(env.MOCK_AI);
