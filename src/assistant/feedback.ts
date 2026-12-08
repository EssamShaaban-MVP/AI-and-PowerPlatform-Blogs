// Helpful / not helpful ratings on Voilà answers, sent to the site's engagement API (POST /v1/voila/feedback) so the
// owner can review answer quality in the administration portal. Sent only when the visitor clicks a rating.
// What is sent: the rating, an optional reason and comment, the question and the rated answer (shortened), how the
// answer was produced, the page path and the language. No visitor identifier: the id is random per answer, so changing
// the rating or adding a comment updates the same record.

export type Rating = 'up' | 'down';
export const REASONS = [
  { id: 'inaccurate', label: 'Inaccurate' },
  { id: 'incomplete', label: 'Incomplete' },
  { id: 'not_helpful', label: 'Not helpful' },
  { id: 'off_topic', label: 'Off topic' },
  { id: 'other', label: 'Other' },
] as const;
export type Reason = (typeof REASONS)[number]['id'];
export const MAX_COMMENT = 1000;

export interface FeedbackInput {
  submissionId: string; rating: Rating; reason?: Reason; comment?: string;
  question: string; answer: string; intent?: string; lang: 'en' | 'ar';
}

export function newSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const enc = new TextEncoder();

/** Sends the rating. Resolves true when the API accepted it. Keeps the request under the API's 8 KB body limit. */
export async function sendFeedback(apiBase: string, f: FeedbackInput): Promise<boolean> {
  const payload = {
    submissionId: f.submissionId,
    rating: f.rating,
    reason: f.rating === 'down' ? f.reason : undefined,
    comment: f.rating === 'down' && f.comment?.trim() ? f.comment.trim().slice(0, MAX_COMMENT) : undefined,
    question: f.question.slice(0, 600),
    answer: f.answer.slice(0, 2400),
    intent: f.intent && /^[a-z][a-z0-9-]{0,39}$/.test(f.intent) ? f.intent : undefined,
    page: location.pathname.slice(0, 200),
    lang: f.lang,
  };
  let body = JSON.stringify(payload);
  while (enc.encode(body).length > 7800 && payload.answer.length > 200) {
    payload.answer = payload.answer.slice(0, Math.floor(payload.answer.length * 0.8));
    body = JSON.stringify(payload);
  }
  try {
    const res = await fetch(apiBase.replace(/\/+$/, '') + '/v1/voila/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, credentials: 'omit', mode: 'cors', keepalive: true,
    });
    return res.ok;
  } catch { return false; }
}
