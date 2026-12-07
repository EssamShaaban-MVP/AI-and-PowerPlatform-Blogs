// Workers AI cost model used for the daily budget (pure functions; no Cloudflare imports, so tests run in Node).
/** Neurons per million tokens, from the Workers AI pricing page (checked 2026-12-07). */
export const PRICING: Record<string, { input: number; output: number }> = {
  '@cf/google/gemma-4-26b-a4b-it': { input: 9091, output: 27273 },
  '@cf/zai-org/glm-4.7-flash': { input: 5500, output: 36400 },
  '@cf/openai/gpt-oss-20b': { input: 18182, output: 27273 },
  '@cf/meta/llama-4-scout-17b-16e-instruct': { input: 24545, output: 77273 },
  '@cf/mistralai/mistral-small-3.1-24b-instruct': { input: 31876, output: 50488 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { input: 26668, output: 204805 },
};

export function neurons(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICING[model] ?? { input: 40000, output: 400000 }; // unknown model: assume an expensive one
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}

/** Rough token estimate for budgeting before the call (≈ 4 characters per token for English; Arabic is denser). */
export const estimateTokens = (s: string) => Math.ceil(s.length / (/[؀-ۿ]/.test(s) ? 2.5 : 3.6));
