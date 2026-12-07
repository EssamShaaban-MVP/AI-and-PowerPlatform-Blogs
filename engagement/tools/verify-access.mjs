// Read-only verification of the existing Cloudflare Access application for admin.essamshaaban.com, and (with
// --write) copying its non-secret identifiers (AUD tag, team domain) into wrangler.toml.
// The Wrangler OAuth login has no Access scope, so this uses a separate API token that YOU create with only:
//   Account > Access: Apps and Policies > Read
//   Account > Access: Organizations, Identity Providers, and Groups > Read
// and pass through an environment variable (never on the command line, never committed):
//   PowerShell (input hidden while typing/pasting):
//     $s = Read-Host -AsSecureString "Access read token"
//     $env:CF_ACCESS_READ_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
//     node engagement/tools/verify-access.mjs --write
//     Remove-Item Env:CF_ACCESS_READ_TOKEN; Remove-Variable s
// Nothing in Cloudflare is changed. The token is never printed.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ACCOUNT_ID = '956f13f10298ecf91aea3903aa4ac119';
const ADMIN_HOST = 'admin.essamshaaban.com';
const PUBLIC_HOSTS = ['essamshaaban.com', 'www.essamshaaban.com', 'api.essamshaaban.com'];
const token = process.env.CF_ACCESS_READ_TOKEN;
if (!token) { console.error('Set CF_ACCESS_READ_TOKEN (see the header of this file).'); process.exit(2); }
const api = async p => {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}${p}`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) throw new Error(`${p}: HTTP ${r.status} ${(j.errors ?? []).map(e => e.message).join('; ')}`);
  return j.result;
};

const problems = [], notes = [];
const org = await api('/access/organizations');
const apps = await api('/access/apps');
const idps = await api('/access/identity_providers').catch(() => []);
const hostsOf = a => [a.domain, ...(a.self_hosted_domains ?? []), ...(a.destinations ?? []).map(d => d.uri)].filter(Boolean).map(h => h.replace(/^https?:\/\//, '').replace(/\/+$/, ''));
const matches = apps.filter(a => hostsOf(a).some(h => h === ADMIN_HOST || h.startsWith(ADMIN_HOST + '/') || h === '*.essamshaaban.com'));
if (matches.length !== 1) problems.push(`Expected exactly one Access application covering ${ADMIN_HOST}; found ${matches.length}.`);
const app = matches[0];
if (app) {
  const hosts = hostsOf(app);
  console.log(`Application: ${app.name} | type ${app.type} | id ${app.id}`);
  console.log(`Destinations: ${hosts.join(', ')}`);
  console.log(`AUD tag: ${app.aud}`);
  console.log(`Team domain: ${org.auth_domain}`);
  console.log(`Session duration: ${app.session_duration ?? '(default)'} | instant auth (auto redirect): ${app.auto_redirect_to_identity ?? false}`);
  if (app.type !== 'self_hosted') problems.push(`Application type is ${app.type}, expected self_hosted.`);
  if (!hosts.includes(ADMIN_HOST)) problems.push(`The whole hostname ${ADMIN_HOST} (no path) is not a destination; part of the portal may be unprotected.`);
  for (const h of hosts) if (PUBLIC_HOSTS.some(p => h === p || h.startsWith(p + '/'))) problems.push(`Public hostname ${h} is protected by Access; it must stay public.`);
  const allowed = (app.allowed_idps ?? []).map(id => idps.find(i => i.id === id)?.name ?? id);
  console.log(`Allowed identity providers: ${allowed.length ? allowed.join(', ') : '(all configured, incl. Cloudflare one-time PIN)'}`);
  const policies = app.policies ?? [];
  if (!policies.length) problems.push('No policies attached: Access would deny everyone (safe, but you could not sign in).');
  for (const p of policies) {
    const rule = r => Object.entries(r).map(([k, v]) => k === 'email' ? `email=${v.email}` : k === 'email_domain' ? `email_domain=${v.domain}` : k).join('+');
    console.log(`Policy: ${p.name} | decision ${p.decision} | include [${(p.include ?? []).map(rule).join(', ')}] | require [${(p.require ?? []).map(rule).join(', ')}] | exclude [${(p.exclude ?? []).map(rule).join(', ')}]`);
    if (p.decision === 'bypass') problems.push(`Policy "${p.name}" is a Bypass policy.`);
    if (p.decision === 'non_identity') problems.push(`Policy "${p.name}" is a Service Auth policy (no user identity).`);
    if (p.decision === 'allow') {
      for (const r of p.include ?? []) {
        const k = Object.keys(r)[0];
        if (k !== 'email') problems.push(`Policy "${p.name}" includes a broad rule (${k}); only explicit email rules are expected.`);
      }
    }
  }
  const emails = policies.filter(p => p.decision === 'allow').flatMap(p => (p.include ?? []).filter(r => r.email).map(r => r.email.email.toLowerCase()));
  console.log(`Allowed emails: ${emails.join(', ') || '(none)'}`);
  notes.push('Compare the allowed emails above with the Worker ADMIN_EMAILS secret; both must list the same administrator.');
}

if (process.argv.includes('--write') && app && !problems.length) {
  const tomlPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'wrangler.toml');
  let toml = readFileSync(tomlPath, 'utf8');
  toml = toml.replace(/^ACCESS_TEAM_DOMAIN = ".*?"/m, `ACCESS_TEAM_DOMAIN = "${org.auth_domain}"`).replace(/^ACCESS_AUD = ".*?"/m, `ACCESS_AUD = "${app.aud}"`);
  writeFileSync(tomlPath, toml);
  console.log('wrangler.toml updated with ACCESS_TEAM_DOMAIN and ACCESS_AUD.');
}
for (const n of notes) console.log('NOTE: ' + n);
if (problems.length) { for (const p of problems) console.log('PROBLEM: ' + p); process.exit(1); }
console.log('Access configuration: OK');
