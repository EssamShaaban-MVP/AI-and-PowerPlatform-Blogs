// Local development helper: writes engagement/.dev.vars (random salts, Turnstile test secret, a throwaway Access key)
// and prints an admin token for the local admin portal. Nothing leaves this machine.
//   node engagement/test/dev-setup.mjs          -> (re)create .dev.vars + key, print a token
//   node engagement/test/dev-setup.mjs token    -> print a fresh token for the existing key
// Use the token as the Cf-Access-Jwt-Assertion header when calling http://127.0.0.1:8787/admin/ (for example with a
// browser extension that sets request headers, or curl -H). In production Cloudflare Access adds this header itself.
import { generateKeyPairSync, createPrivateKey, createSign, randomBytes } from 'node:crypto';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(here, '..');
const keyFile = path.join(here, '.state', 'dev-access-key.pem');
const TEAM = 'dev.cloudflareaccess.test', AUD = 'dev-audience', EMAIL = 'admin@example.test';

function token(privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64u({ alg: 'RS256', kid: 'dev-key', typ: 'JWT' })}.${b64u({ aud: [AUD], iss: `https://${TEAM}`, email: EMAIL, sub: 'dev-admin', iat: now, nbf: now - 5, exp: now + 8 * 3600 })}`;
  return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(privateKey).toString('base64url')}`;
}

if (process.argv[2] === 'token') {
  if (!existsSync(keyFile)) { console.error('Run without arguments first.'); process.exit(1); }
  console.log(token(createPrivateKey(readFileSync(keyFile))));
} else {
  mkdirSync(path.dirname(keyFile), { recursive: true });
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'dev-key', alg: 'RS256' };
  const rnd = () => randomBytes(32).toString('base64url');
  writeFileSync(path.join(workerDir, '.dev.vars'), [
    'ENVIRONMENT=development',
    'SITE_ORIGINS=http://localhost:4321',
    'CONTENT_MANIFEST_URL=http://localhost:4321/engagement-content.json',
    `VISITOR_SALT=${rnd()}`, `IP_SALT=${rnd()}`, `CSRF_SECRET=${rnd()}`,
    'TURNSTILE_SECRET=1x0000000000000000000000000000000AA',
    `ADMIN_EMAILS=${EMAIL}`, `ACCESS_TEAM_DOMAIN=${TEAM}`, `ACCESS_AUD=${AUD}`,
    `ACCESS_JWKS=${JSON.stringify({ keys: [jwk] })}`,
  ].join('\n') + '\n');
  console.log('Wrote engagement/.dev.vars. Admin token (valid 8 hours):\n' + token(privateKey));
}
