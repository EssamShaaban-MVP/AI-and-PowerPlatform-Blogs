// Prepares the production secrets file consumed by `wrangler deploy --secrets-file` (no Worker is created by this
// script). Values are never printed; only names and lengths are reported.
//   - VISITOR_SALT, IP_SALT, CSRF_SECRET: 32 random bytes each from the OS CSPRNG (kept if already present, so a
//     re-run never rotates them).
//   - TURNSTILE_SECRET: read from the existing widget with the official Turnstile API (GET, no rotation), using the
//     current Wrangler login obtained via `wrangler auth token`.
//   - ADMIN_EMAILS: the administrator allowlist, passed with --admin-emails (must match the Access policy).
// The file is written outside the repository and OneDrive (default %LOCALAPPDATA%\essamshaaban-engagement) and its
// Windows ACL is restricted to the current user. Delete it after the deployment has uploaded the secrets.
//
// Usage: node engagement/tools/prepare-secrets.mjs --admin-emails you@example.com [--out <file>]
import { execSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ACCOUNT_ID = '956f13f10298ecf91aea3903aa4ac119';
const SITEKEY = '0x4AAAAAAGjYmZormIfKDgHU';
const workerDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const out = arg('--out') ?? path.join(process.env.LOCALAPPDATA ?? path.join(process.env.HOME ?? '.', '.config'), 'essamshaaban-engagement', 'production.secrets.json');
const adminEmails = (arg('--admin-emails') ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
if (!adminEmails.length || !adminEmails.every(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) { console.error('Provide --admin-emails with valid address(es).'); process.exit(2); }
if (out.startsWith(path.resolve(workerDir, '..')) || /onedrive/i.test(out)) { console.error('Refusing to write secrets inside the repository or a OneDrive folder.'); process.exit(2); }

const existing = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const rnd = () => randomBytes(32).toString('base64url');

// Turnstile secret via the official API (read-only GET).
const token = execSync('npx wrangler auth token', { cwd: workerDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  .split(/\r?\n/).map(s => s.trim()).filter(s => /^[A-Za-z0-9._~+/=-]{20,}$/.test(s)).pop();
if (!token) { console.error('No Wrangler token available.'); process.exit(2); }
const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/challenges/widgets/${SITEKEY}`, { headers: { Authorization: `Bearer ${token}` } });
const body = await res.json().catch(() => null);
const turnstileSecret = body?.result?.secret;
if (!res.ok || !turnstileSecret) { console.error(`Could not read the Turnstile widget secret (HTTP ${res.status}).`); process.exit(2); }
const widget = { name: body.result.name, mode: body.result.mode, domains: body.result.domains };

const secrets = {
  VISITOR_SALT: existing.VISITOR_SALT ?? rnd(),
  IP_SALT: existing.IP_SALT ?? rnd(),
  CSRF_SECRET: existing.CSRF_SECRET ?? rnd(),
  TURNSTILE_SECRET: turnstileSecret,
  ADMIN_EMAILS: adminEmails.join(','),
};
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(secrets, null, 1), { mode: 0o600 });
if (process.platform === 'win32') {
  const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  const r = spawnSync('icacls', [out, '/inheritance:r', '/grant:r', `${user}:F`], { encoding: 'utf8' });
  if (r.status !== 0) console.error('Warning: could not restrict the file ACL.');
}
console.log(`Secrets file: ${out}`);
console.log(`Turnstile widget: ${widget.name} | mode ${widget.mode} | hostnames ${widget.domains.join(', ')}`);
for (const [k, v] of Object.entries(secrets)) console.log(`  ${k.padEnd(17)} set (${k === 'ADMIN_EMAILS' ? `${adminEmails.length} address` : `${v.length} chars`})${existing[k] && k !== 'TURNSTILE_SECRET' && k !== 'ADMIN_EMAILS' ? ' - kept existing value' : ''}`);
