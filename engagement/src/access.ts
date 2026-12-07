// Server-side authorization for the admin portal. Cloudflare Access protects admin.essamshaaban.com at the edge;
// the Worker independently verifies the Access JWT (Cf-Access-Jwt-Assertion): RS256 signature against the team's
// public keys, audience, issuer, expiry, and an email allowlist. Fails closed when anything is not configured.
import { type Env, HttpError, isDev, splitList, hmacHex, safeEqual, dayOf, toB64Url } from './util';

interface Jwk { kid: string; kty: string; n: string; e: string; alg?: string }
interface Claims { aud: string | string[]; iss: string; exp: number; nbf?: number; iat?: number; email?: string; sub: string }
export interface Admin { email: string; sub: string }

let jwksCache: { at: number; issuer: string; keys: Jwk[] } | null = null;

const b64urlDecode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

async function getKeys(env: Env, issuer: string): Promise<Jwk[]> {
  if (isDev(env) && env.ACCESS_JWKS) return (JSON.parse(env.ACCESS_JWKS) as { keys: Jwk[] }).keys;
  if (jwksCache && jwksCache.issuer === issuer && Date.now() - jwksCache.at < 10 * 60_000) return jwksCache.keys;
  const res = await fetch(`${issuer}/cdn-cgi/access/certs`);
  if (!res.ok) throw new HttpError(503, 'auth_unavailable');
  const keys = ((await res.json()) as { keys: Jwk[] }).keys;
  jwksCache = { at: Date.now(), issuer, keys };
  return keys;
}

export async function requireAdmin(req: Request, env: Env): Promise<Admin> {
  const team = (env.ACCESS_TEAM_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!team || !env.ACCESS_AUD || !splitList(env.ADMIN_EMAILS).length) throw new HttpError(503, 'admin_not_configured', 'Administrator access is not configured.');
  const issuer = `https://${team}`;
  const token = req.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) throw new HttpError(401, 'unauthenticated');
  const parts = token.split('.');
  if (parts.length !== 3) throw new HttpError(401, 'unauthenticated');
  let header: { alg: string; kid: string }, claims: Claims;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  } catch { throw new HttpError(401, 'unauthenticated'); }
  if (header.alg !== 'RS256') throw new HttpError(401, 'unauthenticated');
  let jwk = (await getKeys(env, issuer)).find(k => k.kid === header.kid);
  if (!jwk && !isDev(env)) { jwksCache = null; jwk = (await getKeys(env, issuer)).find(k => k.kid === header.kid); } // key rotation
  if (!jwk) throw new HttpError(401, 'unauthenticated');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new HttpError(401, 'unauthenticated');
  const now = Math.floor(Date.now() / 1000);
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!auds.includes(env.ACCESS_AUD) || claims.iss !== issuer || !claims.exp || claims.exp < now - 30 || (claims.nbf && claims.nbf > now + 30))
    throw new HttpError(401, 'unauthenticated');
  const email = (claims.email ?? '').toLowerCase();
  if (!email || !splitList(env.ADMIN_EMAILS).map(e => e.toLowerCase()).includes(email)) throw new HttpError(403, 'forbidden', 'This account is not an administrator.');
  return { email, sub: claims.sub || email };
}

// ---------- CSRF (for state-changing admin requests) ----------
// Token = HMAC(CSRF_SECRET, sub|day), valid for the current and previous UTC day. Writes also require the request
// Origin to be the admin origin, so a cross-site page cannot submit requests with the administrator's Access cookie.
export async function csrfToken(env: Env, admin: Admin, day = dayOf()): Promise<string> {
  const hex = await hmacHex(env.CSRF_SECRET, `csrf|${admin.sub}|${day}`);
  return toB64Url(Uint8Array.from(hex.match(/../g)!.map(h => parseInt(h, 16))).buffer as ArrayBuffer);
}

export async function requireCsrf(req: Request, env: Env, admin: Admin, adminOrigin: string): Promise<void> {
  const origin = req.headers.get('Origin');
  if (origin !== adminOrigin) throw new HttpError(403, 'csrf_failed', 'Request origin not allowed.');
  const site = req.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin') throw new HttpError(403, 'csrf_failed');
  const sent = req.headers.get('X-CSRF-Token') ?? '';
  const today = await csrfToken(env, admin);
  const yesterday = await csrfToken(env, admin, dayOf(new Date(Date.now() - 864e5)));
  if (!sent || !(safeEqual(sent, today) || safeEqual(sent, yesterday))) throw new HttpError(403, 'csrf_failed', 'Session expired. Reload the page.');
}
