// Cloudflare Turnstile server-side validation (Siteverify). A token is single-use and valid for 300 seconds.
import { type Env, HttpError, clientIp, isDev, splitList } from './util';

interface SiteverifyResult { success: boolean; 'error-codes'?: string[]; hostname?: string; action?: string }

export async function verifyTurnstile(env: Env, req: Request, token: unknown, action: string, idempotencyKey?: string): Promise<void> {
  if (typeof token !== 'string' || !token || token.length > 2048) throw new HttpError(400, 'verification_required', 'Please complete the verification.');
  if (!env.TURNSTILE_SECRET) throw new HttpError(503, 'not_configured', 'Verification is not configured.');
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  form.append('remoteip', clientIp(req)); // sent to Cloudflare for validation only; never stored
  if (idempotencyKey) form.append('idempotency_key', idempotencyKey);
  let result: SiteverifyResult;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    result = (await res.json()) as SiteverifyResult;
  } catch {
    throw new HttpError(503, 'verification_unavailable', 'Verification is temporarily unavailable. Please try again.');
  }
  if (!result.success) throw new HttpError(403, 'verification_failed', 'Verification failed. Please try again.');
  // Test keys (development) return placeholder hostname/action values, so these checks apply in production only.
  if (!isDev(env)) {
    if (!result.hostname || !splitList(env.TURNSTILE_HOSTNAMES).includes(result.hostname)) throw new HttpError(403, 'verification_failed', 'Verification failed. Please try again.');
    if (result.action !== action) throw new HttpError(403, 'verification_failed', 'Verification failed. Please try again.');
  }
}
