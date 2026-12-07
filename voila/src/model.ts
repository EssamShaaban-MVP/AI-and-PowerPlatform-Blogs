// Workers AI adapter: streaming chat completion with usage reporting, plus a deterministic mock for local development.
import type { Evidence } from './prompt.ts';

export interface Chunk { text?: string; usage?: { input: number; output: number } }
type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

/** Parse an SSE byte stream from Workers AI (OpenAI-compatible chunks or the legacy `{response}` format). */
export async function* parseSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<Chunk> {
  // Manual decoding (no TextDecoderStream pipe): fewer stream hops per network chunk.
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value: bytes, done } = await reader.read();
    if (done) break;
    const value = dec.decode(bytes, { stream: true });
    // Split each network chunk once (CPU: Workers Free allows 10 ms per request; per-line slicing was measurable).
    const lines = (buf + value).split('\n');
    buf = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let j: { response?: string; choices?: { delta?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      try { j = JSON.parse(data); } catch { continue; }
      const text = j.choices?.[0]?.delta?.content ?? j.response ?? '';
      const usage = j.usage && (j.usage.prompt_tokens || j.usage.completion_tokens) ? { input: j.usage.prompt_tokens ?? 0, output: j.usage.completion_tokens ?? 0 } : undefined;
      if (text || usage) yield { text: text || undefined, usage };
    }
  }
}

/**
 * stream = true: tokens are forwarded as they arrive (costs Worker CPU per chunk: measured 40–120 ms per answer).
 * stream = false: one response, one JSON parse (Workers Free allows 10 ms CPU per request); the browser shows progress
 * statuses while waiting and receives the whole answer at once.
 */
export async function* generate(ai: Ai, model: string, messages: Msg[], maxTokens: number, stream = true): AsyncGenerator<Chunk> {
  const input: Record<string, unknown> = { messages, stream, max_completion_tokens: maxTokens, temperature: 0.2 };
  if (stream) input.stream_options = { include_usage: true };
  // Reasoning ("thinking") tokens are billed as output and add latency; grounded answers do not need them.
  // NOTE: parameter accepted by the model schema (chat_template_kwargs); its effect must be confirmed in the live model
  // evaluation (voila/tools/eval.mjs) before production.
  if (/gemma-4|glm-4\.7/.test(model)) input.chat_template_kwargs = { enable_thinking: false };
  const out = await ai.run(model as Parameters<Ai['run']>[0], input as never);
  if (stream) { yield* parseSse(out as unknown as ReadableStream<Uint8Array>); return; }
  const r = out as { response?: string; choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const text = r.choices?.[0]?.message?.content ?? r.response ?? '';
  if (text) yield { text };
  if (r.usage) yield { usage: { input: r.usage.prompt_tokens ?? 0, output: r.usage.completion_tokens ?? 0 } };
}

/** Local development only: an extractive "answer" built from the evidence, so the full pipeline can be exercised
 * (retrieval, Microsoft Learn MCP, streaming, citations, UI) without a model or a Cloudflare account. */
export async function* mockGenerate(question: string, evidence: Evidence[], lang: 'ar' | 'en'): AsyncGenerator<Chunk> {
  const first = (t: string) => (t.replace(/```[\s\S]*?```/g, ' ').replace(/\s+/g, ' ').match(/^.{40,260}?[.!?](\s|$)/)?.[0] ?? t.slice(0, 200)).trim();
  const lines = [lang === 'ar' ? '_(إجابة تجريبية محلية بدون نموذج ذكاء اصطناعي)_' : '_(Local development mock answer: no AI model was called.)_', '',
    `**${question.slice(0, 120)}**`, '',
    ...evidence.slice(0, 4).map(e => `- ${first(e.text)} [${e.label}]`)];
  if (!evidence.length) lines.push('I could not find evidence for this question.');
  const text = lines.join('\n');
  for (let i = 0; i < text.length; i += 40) { yield { text: text.slice(i, i + 40) }; await new Promise(r => setTimeout(r, 15)); }
  // Realistic usage so local runs exercise the budget accounting (≈ 4 characters per token).
  yield { usage: { input: Math.ceil(evidence.reduce((n, e) => n + e.text.length, 1500) / 4), output: Math.ceil(text.length / 4) } };
}
