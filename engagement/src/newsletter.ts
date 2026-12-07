// Newsletter (prepared, DISABLED). Sender.net is the intended provider; no other email provider is implemented.
// The endpoint answers 503 until NEWSLETTER_ENABLED = "true" AND a SENDER_API_TOKEN secret exists AND the adapter
// below has been reviewed against Sender.net's current API documentation. Nothing is sent while disabled.
import { type Env, json } from './util';

export interface NewsletterProvider {
  readonly name: string;
  subscribe(email: string): Promise<{ ok: boolean; status: number }>;
}

/** Sender.net adapter. Review the endpoint and payload against https://api.sender.net/ before enabling. */
export class SenderNetProvider implements NewsletterProvider {
  readonly name = 'sender.net';
  constructor(private token: string, private groupId?: string) {}
  async subscribe(email: string) {
    const res = await fetch('https://api.sender.net/v2/subscribers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, ...(this.groupId ? { groups: [this.groupId] } : {}) }),
    });
    return { ok: res.ok, status: res.status };
  }
}

export const newsletterEnabled = (env: Env) => env.NEWSLETTER_ENABLED === 'true' && !!env.SENDER_API_TOKEN;

export async function subscribe(_req: Request, env: Env): Promise<Response> {
  if (!newsletterEnabled(env)) return json({ error: 'newsletter_disabled', message: 'The newsletter is not available yet.' }, 503);
  // Intentionally not wired: enabling requires consent wording, double opt-in confirmation and an approved adapter.
  return json({ error: 'newsletter_disabled', message: 'The newsletter is not available yet.' }, 503);
}
