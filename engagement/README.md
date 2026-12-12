# Website Engagement System

Views, Love and moderated comments for essamshaaban.com. The backend is one Cloudflare Worker with a D1 database; the website (static, GitHub Pages) calls it from the browser.

| Host | Purpose | Protection |
|---|---|---|
| `https://api.essamshaaban.com/` | Public REST API | Strict CORS (only `https://essamshaaban.com`), Origin check on writes, rate limits, Turnstile on comments |
| `https://admin.essamshaaban.com/` | Administration portal and admin API | Cloudflare Access at the edge, plus Access JWT verification, an email allowlist and CSRF checks in the Worker |

Status (2026-12-07): **in production and accepted.**

- The backend (Worker version `9dfe05d9-3e0d-4048-ad0b-51f5f8200e1d`) and the website feature (commit `bb59f24`) are live.
- The owner's manual acceptance tests passed and are confirmed in the production database.
- The first scheduled maintenance run (03:17 UTC) succeeded.
- See section 7 for the acceptance record and section 11 for operations.
---

## 1. Architecture

```
Browser (essamshaaban.com, static)                 Cloudflare
 ├─ article / tool page ──POST /v1/views──────────▶ Worker (api host) ──▶ D1 "engagement"
 │    Love toggle ───────PUT /v1/reactions/love──▶      │
 │    comments ──────────GET/POST /v1/comments────▶      ├─ Turnstile siteverify (comments)
 ├─ cards (home, blog, tools) ─GET /v1/stats?ids=▶      │  (edge cache 30 s)
 └─ /privacy/ visitor-statistics choice (local only)    │
Admin browser ──Access login──▶ Worker (admin host) ────┤  portal + /api/* (JWT + allowlist + CSRF)
GitHub Pages build ─ /engagement-content.json ◀── content sync (daily cron 03:17 UTC, or "Sync" button)
```

- **Content IDs** are stable: `article:<slug>` and `tool:<tool-id>`. The build publishes `/engagement-content.json`. The sync registers new items, updates titles and paths, and deactivates removed items without resetting their counters. A guard refuses a sync that would deactivate more than half of the catalogue unless it's forced.
- **Views**: every real page opening sends one random `eventId`. Retries reuse it, and the D1 primary key stores it once, so a retry never double-counts. The count, daily total and (with consent) visitor record are updated in the same D1 transaction. The client skips automation (`navigator.webdriver`), prerendering and pages that never became visible. The server ignores crawler/headless user agents and prefetch requests. Cards only read counters.
- **Unique visitors**: these are counted only after the visitor opts in on the Privacy page; Global Privacy Control and Do Not Track keep them off.
  - The browser keeps a dedicated random ID, `eng-visitor-id`. It's created only after opting in, sent only with page views, and deleted as soon as the choice is switched off.
  - The server stores only `HMAC(VISITOR_SALT, "visit:" + id)`.
  - Reports show short labels (`V-1A2B3C4D`), never stored hashes.
  - Raw IPs are never stored: rate-limit keys are `HMAC(IP_SALT, scope|ip|day)` and are deleted after 2 days.
- **Love**: an idempotent desired-state `PUT` (`active: true/false`), one per browser per item, using a **separate** functional ID, `eng-reaction-id`.
  - The ID is created only when the browser first presses Love or reports a comment, and is never sent with page views.
  - The server stores `HMAC(VISITOR_SALT, "love:" + id)`; reports use the `"report:"` prefix. These codes can't be matched to visitor-statistics codes, even if the same value were sent for both.
  - The public total is recomputed from the reactions table in the same transaction.
- **Lifetime counters are independent of the detailed logs.** `content_stats.views` is only ever incremented, and nothing recomputes it from `view_events`. The retention job deletes old `view_events` and `visitors` rows but never touches `content_stats` or `daily_views`, so public counts and historical totals are unaffected.
- **Comments**: a display name (self-reported, labelled as such) and text; no email or account. Every visitor comment starts as `pending`, and the owner is emailed a link to the moderation queue.
  - Replies are one level deep (a reply to a reply attaches to the top-level comment).
  - Author replies are created in the admin portal and get the `Author` badge. Names that imitate the author or staff are reserved, including look-alike characters.
  - Text is stored and rendered as plain text (`textContent`, `white-space: pre-line`).
  - Visitors can report a comment; reports flag it for review but don't hide it.

### Files

| Path | What it is |
|---|---|
| `engagement/wrangler.toml` | Worker config: custom domains, D1 binding, cron, variables (no secrets) |
| `engagement/migrations/0001_init.sql` | Database schema |
| `engagement/migrations/0002_voila_feedback.sql` | Voilà answer feedback table |
| `engagement/src/index.ts` | Host routing, CORS, admin security headers, cron (retention cleanup and sync) |
| `engagement/src/public.ts` | Public API |
| `engagement/src/admin.ts` | Admin API (analytics, moderation, content, audit, CSV) |
| `engagement/src/access.ts` | Access JWT verification, allowlist, CSRF |
| `engagement/src/turnstile.ts`, `sync.ts`, `newsletter.ts`, `util.ts` | Turnstile check, content sync, disabled Sender.net adapter, helpers |
| `engagement/src/admin-ui/*` | Admin portal (vanilla JS, served under a strict CSP) |
| `engagement/test/run.mjs` | End-to-end local test (148 checks, including a production-mode host-isolation phase) |
| `engagement/tools/prepare-secrets.mjs` | Stages the production secrets file (outside the repo) for `wrangler deploy --secrets-file` |
| `engagement/tools/verify-access.mjs` | Read-only check of the existing Access application; fills `ACCESS_AUD`/`ACCESS_TEAM_DOMAIN` |
| `engagement/test/dev-setup.mjs` | Creates `.dev.vars` and a local admin token |
| `src/data/engagement.ts` | Site config: on/off switch, API URL, Turnstile **site** key |
| `src/lib/engagement-client.ts` | Browser client for all engagement elements |
| `src/components/EngagementBar.astro`, `EngagementCounts.astro`, `Discussion.astro`, `EngagementIcon.astro`, `EngagementAssets.astro` | UI components |
| `src/styles/engagement.css` | Styles (Midnight Azure tokens; dark/light, responsive, reduced motion, forced colours) |
| `src/pages/engagement-content.json.ts` | Content manifest |
| `src/pages/[privacy].astro` | Privacy Notice (built only while enabled) |

Integration points: article cards (`BlogCard`), article pages (`blog/[slug].astro`: counters under the share buttons, "Join the Discussion" below the article), tool cards (`ToolCard`), tool pages (`ToolLayout`: counters under the intro, "Feedback & Discussion" below the tool), and a footer "Privacy" link (only while enabled).

## 2. Database schema

`migrations/0001_init.sql`:

- `content`: registered items.
- `content_stats`: public lifetime counters.
- `view_events`: one row per counted opening, unique `event_id`, retained 395 days.
- `voila_feedback` (`0002_voila_feedback.sql`): one row per rated Voilà answer (rating `up`/`down`, optional reason and comment, shortened question and answer, answer type, page path, language, review status). Keyed by a random per-answer `submission_id` from the browser; no visitor identifier, IP or hash. Retained 395 days after the last update.
- `daily_views`: kept permanently.
- `visitors`: consented pseudonymous browsers.
- `reactions`: Love.
- `comments`, `comment_reports`.
- `audit_log`: moderation, replies, report dismissals, syncs, exports.
- `rate_limits`.

All queries are parameterized. Status values and sort columns come from fixed allowlists.

## 3. Public API (`https://api.essamshaaban.com`)

All requests are JSON (`Content-Type: application/json`, max 8 KB). Writes need `Origin: https://essamshaaban.com`. Errors look like `{ "error": "code", "message"?: "…" }`.

| Method & path | Body / query | Response |
|---|---|---|
| `GET /v1/stats?ids=a,b` | 1–50 content ids | `{ stats: { id: { views, loves, comments } } }`. Cached 30 s, never increments |
| `POST /v1/views` | `{ contentId, eventId: uuid, visitorId?: uuid }` | `201 { counted: true, stats }`; retry gives `200 { counted: false }`; bot/prefetch/rate-limited gives `202 { counted: false }`; `404` unknown or inactive |
| `POST /v1/reactions/state` | `{ contentId, browserId }` | `{ loved }` |
| `PUT /v1/reactions/love` | `{ contentId, browserId, active: boolean }` | `{ loved, loves }` (idempotent) |
| `GET /v1/comments?contentId=` | | `{ count, comments: [{ id, parentId, name, body, isAuthor, publishedAt }] }`, approved only |
| `POST /v1/comments` | `{ contentId, parentId?, displayName (2–50), body (2–2000), turnstileToken, submissionId: uuid }` | `202 { id, status: "pending" }`; `422 { fields }` for validation; `429` rate limited. The same `submissionId` returns the original comment |
| `POST /v1/comments/:id/report` | `{ reason: spam\|abuse\|off-topic\|other, browserId? }` | `202` |
| `POST /v1/voila/feedback` | `{ submissionId: uuid, rating: up\|down, reason?: inaccurate\|incomplete\|not_helpful\|off_topic\|other, comment? (≤1000), question, answer, intent?, page?, lang? }` | `202 { saved: true }`. The same `submissionId` updates the record (switching to `up` clears reason and comment); `422 { fields }` for a long comment; `429` above 30 per hour / 120 per day per network |
| `POST /v1/newsletter/subscribe` | `{ email, consent: true, source?, turnstileToken, submissionId: uuid, website? }` | `202 { status: "check_email" }` for every valid address (no enumeration); `422` invalid address; `429` rate limited; `503 newsletter_disabled` while off. See §14 |
| `POST /v1/newsletter/confirm` | `{ token }` (from the confirmation link's `#t=` fragment) | `{ status: confirmed \| already_subscribed \| already_confirmed \| not_reactivated }`; `400` invalid link, `410` expired |
| `POST /v1/newsletter/unsubscribe` | `{ token }` | `{ status: "unsubscribed" }` |
| `POST /v1/newsletter/publish` | Raw JSON, signed with `X-Newsletter-Timestamp`, `-Nonce`, `-Signature` (HMAC-SHA256 with `NEWSLETTER_PUBLISH_SECRET`) | Called by GitHub Actions after a successful Pages deploy; 401 bad signature, 409 replayed nonce |

Rate limits (per network, fixed windows):

| Action | Limit |
|---|---|
| Views | 240/hour |
| Love | 60/hour |
| Comments | 5 per 10 minutes and 20/day |
| Reports | 10/hour |
| Reads | 600 per 10 minutes |

## 4. Admin API (`https://admin.essamshaaban.com/api`)

Every request needs a valid Access JWT (`Cf-Access-Jwt-Assertion`, added by Cloudflare Access) for an email in `ADMIN_EMAILS`. Every `POST` also needs `X-CSRF-Token` (from `GET /api/session`), `Origin` equal to the admin origin, and no cross-site `Sec-Fetch-Site`.

| Endpoint | Purpose |
|---|---|
| `GET /api/session` | Email, CSRF token, environment |
| `GET /api/overview?from&to` | Views, unique visitors (consented), views per visitor, new/returning, Loves, comment statuses, top 5 |
| `GET /api/trends?from&to&grain=day\|week\|month&kind&contentId` | Views and unique-visitor series (ranges up to 400 days) |
| `GET /api/content?from&to&q&kind&active&sort&limit&offset` | Content management and top content |
| `GET /api/events?from&to&contentId&limit&offset` | View event log (pseudonymous labels) |
| `GET /api/comments?status=pending\|reported\|approved\|rejected\|spam\|deleted\|all&q&contentId` | Moderation queue |
| `POST /api/comments/moderate` | `{ ids: [≤100], action: approve\|reject\|spam\|delete\|restore, note? }` |
| `POST /api/comments/:id/reply` | `{ body }`: author reply, published with the Author badge |
| `POST /api/comments/:id/dismiss-reports` | Clears reports |
| `GET /api/feedback?from&to&rating=up\|down&status=new\|reviewed&q&limit&offset` | Voilà answer feedback with summary (`total, up, down, downNew, withComment`) |
| `POST /api/feedback/action` | `{ ids: [≤100], action: reviewed\|new\|delete }` (audited) |
| `GET /api/audit?target` | Audit history |
| `POST /api/content/sync` | `{ dryRun?, force? }` |
| `GET /api/export/{content\|daily\|comments\|events\|feedback}.csv` | CSV exports: every cell quoted, cells starting with `= + - @ TAB CR` prefixed with `'`, no stored hashes, each export logged |

## 5. Cloudflare resources (state on 2026-12-07, after activation)

| Resource | State | Identifier |
|---|---|---|
| Account | Existing | `956f13f10298ecf91aea3903aa4ac119` |
| Zone `essamshaaban.com` | Existing, active, Free plan | `fd2dc8f2533433cb73ffb52b89142420` |
| D1 database `engagement` | Created 2026-12-06 (ENAM), migration `0001_init.sql` applied, binding `DB` | `b37b38c5-f309-4b93-a767-bec8a9611b7f` |
| Worker `essamshaaban-engagement` | **Deployed** 2026-12-07 01:25 UTC | version `9dfe05d9-3e0d-4048-ad0b-51f5f8200e1d` |
| Custom domain `api.essamshaaban.com` | **Active**, HTTPS (Cloudflare-managed certificate) | DNS record created by the custom domain |
| Custom domain `admin.essamshaaban.com` | **Active**, behind Cloudflare Access | DNS record created by the custom domain |
| Worker secrets | All 5 uploaded with the deploy (`--secrets-file`); the staged file was overwritten and deleted | `VISITOR_SALT`, `IP_SALT`, `CSRF_SECRET`, `TURNSTILE_SECRET`, `ADMIN_EMAILS` |
| Turnstile widget "Essam Website Engagement" | Existing, reused (Managed, `essamshaaban.com`) | site key `0x4AAAAAAGjYmZormIfKDgHU` |
| Access application "Essam Website Administration" | Existing, reused, not modified | AUD `9286fadc…0b259a`, team domain `mute-cell-340d.cloudflareaccess.com` |
| workers.dev / preview URLs | Disabled for this Worker (`enabled: false`, `previews_enabled: false`). The account now has a workers.dev subdomain (needed for cron triggers); this Worker's address there returns "Page not found" | — |
| Cron trigger `17 3 * * *` | **Active**: registered 2026-12-07 01:47 UTC; first run 2026-12-07 03:17:22 UTC, status `success`, 5.5 ms CPU | — |
| Website feature | **Enabled** (`enabled: true`), deployed by GitHub Actions from commit `bb59f24` | — |

The deploy created only the Worker, its two custom domains (with their DNS records and certificates) and the secrets. Nothing else was modified: existing DNS records, Email Routing, MX/SPF/DKIM/DMARC, Sender.net, GitHub Pages, the Turnstile widget and Access all stayed as they were.

**Content registration**:

- The Worker's sync reads `https://essamshaaban.com/engagement-content.json`, which goes live only with the website deploy.
- So the initial registration was a one-time controlled import: the Worker's exact three sync statements, using the manifest built from commit `9db8f99`. That is the deployed commit; its content files are identical and its Pages run succeeded.
- Result: 30 articles and 1 tool, with 31 counter rows at 0, and one `content_sync` entry in the audit log.
- From the website deploy on, the admin **Sync** button and the daily cron use the live manifest.

**Permissions**: the Wrangler OAuth login covers Workers, D1, routes, zone read, Turnstile and Browser Rendering. It doesn't cover Access or DNS read. The Access values were supplied by the owner and checked against the issuer's public signing keys (2 RS256 keys).

## 6. Configuration and secrets

| Name | Class | Where it lives | Value / status |
|---|---|---|---|
| `enabled`, `apiBase`, `turnstileSiteKey`, `privacyPath` | Public frontend config | `src/data/engagement.ts` | `false`, `https://api.essamshaaban.com`, production site key, `/privacy/` |
| `PUBLIC_ENGAGEMENT_ENABLED`, `PUBLIC_ENGAGEMENT_API`, `PUBLIC_TURNSTILE_SITE_KEY` | Local test overrides only | build environment | not set in production |
| `ENVIRONMENT`, `SITE_ORIGINS`, `API_HOST`, `ADMIN_HOST`, `CONTENT_MANIFEST_URL`, `AUTHOR_NAME`, `TURNSTILE_HOSTNAMES`, `RETENTION_DAYS`, `NEWSLETTER_ENABLED` | Non-sensitive backend config | `wrangler.toml` `[vars]` | `production`, `https://essamshaaban.com`, `api.…`, `admin.…`, manifest URL, `Essam Shaaban`, `essamshaaban.com`, `395`, `false` |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | Non-sensitive backend config | `wrangler.toml` `[vars]` | `mute-cell-340d.cloudflareaccess.com`, AUD of "Essam Website Administration" (configured 2026-12-07). If either is ever emptied, the admin portal answers 503 (fails closed) |
| `VISITOR_SALT`, `IP_SALT`, `CSRF_SECRET` | Sensitive backend secrets | Worker secrets | Generated (32 random bytes each); uploaded with the deploy |
| `TURNSTILE_SECRET` | External service credential | Worker secret | Read from the existing widget with the Turnstile API (not rotated); uploaded with the deploy |
| `ADMIN_EMAILS` | Sensitive backend config (personal data) | Worker secret | Uploaded with the deploy (the administrator authorized in the Access policy) |
| `SENDER_API_TOKEN` | External service credential | Worker secret | Sender.net API token (set 2026-12-12) |
| `NEWSLETTER_POSTAL_ADDRESS` | Personal data (optional) | Worker secret only, never a var | Only if the address is not taken from Sender.net Company info; never returned by any endpoint |
| `NEWSLETTER_SECRET` | Sensitive backend secret | Worker secret | ≥32 random characters; encrypts confirmation/unsubscribe links and hashes addresses in D1. Rotating it invalidates outstanding links |
| `NEWSLETTER_PUBLISH_SECRET` | Sensitive backend secret | Worker secret **and** GitHub repository secret (same value) | Authenticates the post-deploy webhook |
| `NEWSLETTER_ENABLED`, `SENDER_GROUP_ID`, `NEWSLETTER_FROM_EMAIL`, `NEWSLETTER_FROM_NAME`, `NEWSLETTER_UNSUBSCRIBE_TAG`, `NEWSLETTER_ADDRESS_TAG`, `NEWSLETTER_DAILY_CONFIRMATIONS`, `NEWSLETTER_SITE_URL`, `NEWSLETTER_FEED_URL`, `NEWSLETTER_*_LIMIT` | Non-sensitive backend config | `wrangler.toml` `[vars]` | See §14. The production group, switches and address source are managed in the admin portal (D1) |
| `NOTIFY_EMAIL` | `send_email` binding (Cloudflare Email Sending) | `wrangler.toml` | Unrestricted binding; on the Workers Free plan it can only deliver to a verified destination address |
| `NOTIFY_TO`, `NOTIFY_FROM` | Sensitive backend config (personal data) | Worker secrets | Recipient (a verified destination address) and sender (an address on essamshaaban.com) of the new-comment email. If either is missing, no email is sent; comments are unaffected |
| `ACCESS_JWKS` | Development only | `.dev.vars` | Ignored unless `ENVIRONMENT=development`; never deployed |

**Environment separation**:

- `wrangler.toml` contains production values only: `ENVIRONMENT=production`, the production origin only, and no secrets.
- Local overrides live in the git-ignored `.dev.vars`, which `wrangler deploy` never uploads.
- Production mode ignores the local JWKS, rejects localhost origins and disables the `/admin` localhost route (all covered by tests).
- Local `wrangler dev` uses a local D1 copy unless `--remote` is passed.

**Secrets**:

- The 5 secrets were staged by `tools/prepare-secrets.mjs`, outside the repository and OneDrive, readable only by your Windows account and never printed.
- They were uploaded by `wrangler deploy --secrets-file` on 2026-12-07. Afterwards the staged file was overwritten with random bytes and deleted.
- `npx wrangler secret list` shows only the names.
- To change one later, run `npx wrangler secret put <NAME>` from `engagement/`; it prompts for the value.

`VISITOR_SALT` must not change after launch: Love hashes would stop matching, and unique visitors would restart. `IP_SALT` and `CSRF_SECRET` can be rotated at any time.

## 7. Production acceptance (2026-12-07)

The owner tested on the live site from a network without the corporate filter. Each result was then checked against the production database (read-only, aggregates only):

| Test | Owner result | Production evidence |
|---|---|---|
| Administrator sign-in (Cloudflare Access) | ✅ | Portal loaded with the administrator email; Overview, 30 articles + 1 tool, counters at zero, newsletter disabled |
| View counting, repeated openings and refreshes | ✅ | Each opening counted; lifetime views = view events = daily totals (34 at the post-cron check), 0 mismatches |
| Love and Love removal | ✅ | Love total always equals the reaction rows (1 active Love remains from testing) |
| Real production Turnstile + named comments | ✅ | 2 visitor comments stored (one on the article, one on the tool) after Siteverify |
| Reserved names | ✅ | "Essam" and "Essam Shaaban" refused on the public form (server 422); author identity only through the portal |
| Moderation and approval | ✅ | 2 `approve` audit entries; approved comments public |
| Administrator replies with the verified Author badge | ✅ | 2 author replies (`is_author = 1`, name "Essam Shaaban"), 2 `author_reply` audit entries, threaded under the visitor comments |
| Public comment counts | ✅ | Article = 2, tool = 2 (comment + reply); 0 counter mismatches |
| Content synchronization | ✅ | Live manifest identical to the database (31 items) |
| Private analytics and admin restrictions | ✅ | Admin paths 404 on the API host; Access login required on the admin host |

The test comments and the remaining Love are genuine production records. Keep or delete them in Moderation as you prefer; deleting is logged in the audit log.

**Scheduled maintenance**:

- The first run was 2026-12-07 03:17:22 UTC: status `success`, 5.5 ms CPU, no Worker errors that hour (Cloudflare GraphQL Analytics, `workersInvocationsScheduled`).
- Data after the run: 31 active items, views consistent (0 mismatches), all comments, replies and audit entries intact.
- Nothing was old enough to purge yet.

## 8. Deployment plan and progress

| # | Step | State |
|---|---|---|
| 1 | Final configuration review (13 pre-deployment checks) | ✅ 2026-12-07 |
| 2 | Secrets | ✅ Uploaded with the deploy; staged file overwritten and deleted |
| 3 | Deploy the Worker | ✅ Version `9dfe05d9-3e0d-4048-ad0b-51f5f8200e1d` |
| 4 | Custom domains | ✅ `api` and `admin` active over HTTPS |
| 5 | Access login | ✅ Owner signed in; unauthenticated and forged-token requests reach the Cloudflare login |
| 6 | Unauthorized access rejection | ✅ |
| 7 | Public API + content registration | ✅ 31 items; live manifest identical |
| 8 | Production Turnstile | ✅ Widget renders; invalid tokens are rejected; real submissions accepted (section 7) |
| 9 | Database connectivity | ✅ |
| — | Cron trigger | ✅ Registered; first run succeeded 03:17:22 UTC |
| 10 | Turn on the website feature | ✅ `enabled: true` |
| 11 | Deploy the website | ✅ Commit `bb59f24`; GitHub Actions build and deploy succeeded |
| 12 | Production end-to-end check | ✅ Automated (section 10) and owner acceptance (section 7) |
| 13 | Rollback | Section 13 |

## 9. Local development and testing

```sh
npm run build                                   # builds the site and dist/engagement-content.json
node engagement/test/run.mjs                    # full suite: fresh local D1, wrangler dev, 148 checks (incl. production-mode host isolation)

# Manual local testing (never touches production data)
node engagement/test/dev-setup.mjs              # writes engagement/.dev.vars, prints a local admin token
cd engagement && npx wrangler d1 migrations apply engagement --local -y
npx wrangler dev --local --ip 127.0.0.1 --port 8787 --infer-origin-from-routes=false
#   public API: http://127.0.0.1:8787/v1/...   admin: http://127.0.0.1:8787/admin/  (send the token as Cf-Access-Jwt-Assertion)
PUBLIC_ENGAGEMENT_ENABLED=true PUBLIC_ENGAGEMENT_API=http://127.0.0.1:8787 PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run build && npx astro preview
```

Local mode uses Cloudflare's Turnstile test keys (always pass) and a throwaway RSA key in place of Access. Both overrides only work when `ENVIRONMENT=development`, which exists only in the git-ignored `.dev.vars`.

## 10. Test results (2026-12-06)

**End-to-end suite** (`node engagement/test/run.mjs`): **148/148 passed** (114 → 147 → 148: the architecture-verification checks were added, then one check that the portal files themselves require a verified administrator). It covers:

- **Admin access**: the portal files and API need a verified administrator; no token, unknown signing key, wrong audience, wrong issuer, expired, tampered and non-allowlisted tokens are all rejected (401/403).
- **CSRF**: requests are rejected when the token is missing, the Origin is foreign, or `Sec-Fetch-Site` is cross-site.
- **CORS and request hygiene**: preflight allow/deny; 415, 413 and 400 responses; SQL-like ids rejected; 404s without internals.
- **Views**:
  - 5 openings count 5; a retry isn't counted, including 3 concurrent retries.
  - Event id reuse across items isn't counted.
  - Crawlers, prefetch and headless browsers aren't counted.
- **Counters and Love**:
  - Batched card stats (read-only, cacheable, ≤50 ids).
  - Love is idempotent both ways with no drift.
- **Comment validation**: length limits; reserved and look-alike names; Turnstile required; idempotent retry; honeypot.
- **Moderation**:
  - The queue, approve, bulk actions, reject hiding a whole thread, and restore.
  - One-level threading; the author reply badge; counters recomputed.
  - Audit history.
- **Reports**: duplicate reports deduped; dismiss.
- **Analytics**: overview, trends (day/week/month), content sort and filter, LIKE escaping, pseudonymous event log.
- **Privacy of responses**: no 64-hex hashes in any admin or public response; public payloads have whitelisted fields only.
- **CSV**: attachment headers, formula neutralization, all cells quoted, export audit.
- **Sync**: guard, deactivation, invalid manifest, reactivation with history.
- **Cron and other endpoints**: cron purge (old events, rate-limit rows, old spam; daily totals kept); newsletter disabled; comment rate limit (429 with a readable message).

**Pre-deployment architecture verification** (part of the suite, plus a browser check):

1. **One Worker, two domains.** The suite restarts the Worker in production mode, with the real `wrangler.toml` hostnames and development overrides off, and sends requests with explicit `Host` headers.
   - On `api.essamshaaban.com`, 11 admin paths (GET pages, `/api/*`, exports, `/admin/*`) return 404 even with a valid admin token. Admin writes return 404 from the site origin, and 403 from any other origin before routing.
   - The workers.dev host, `localhost`, `127.0.0.1`, the apex and unknown hosts return 404 for everything.
   - `admin.essamshaaban.com` returns 401 without a token. A locally signed token is rejected, because the development key override is ignored in production. The admin host sends no CORS headers and doesn't serve the public API.
   - `workers_dev = false` and `preview_urls = false`, and the routes are exactly the two custom domains.
2. **Views without analytics.** With no visitor ID (statistics declined or a privacy signal), 3 repeat openings gave +1 each, and no visitor record or browser code was stored.
   - In the browser, before consent and after withdrawing it, view requests carried only `{contentId, eventId}` and the count kept increasing.
   - With GPC on, views still counted, nothing was sent or stored, and the setting was locked off.
3. **Love vs analytics.** Love works with no visitor record. The stored Love codes never match visitor codes, even when the same UUID is used for both.
   - In the browser, Love creates only `eng-reaction-id`, and consent creates a different `eng-visitor-id`. Neither ID was ever sent on the other's requests.
   - Withdrawing consent deleted `eng-visitor-id` immediately while the Love stayed remembered.
   - The Privacy Notice describes both IDs, and each has its own removal button.
4. **Historical statistics.** The suite simulates 3 views counted in January 2024 (events, daily total, lifetime counter, one visitor), then runs the cron job.
   - The old events and visitor record are deleted.
   - These stay the same: the item's lifetime counter, the sum of all counters, daily totals, the public count and the admin lifetime total.
   - The 2024 overview and monthly trend still show 3 views, and new views continue from the preserved total.

**Browser test** (Playwright against the local Worker and the built site; re-run after the production configuration):

- 3 openings and a reload gave 1, 2, 3, 4 views.
- Love toggled and persisted across a reload.
- Identifier separation, consent withdrawal and GPC behaved as described in the verification above.
- A comment went through the real Turnstile test widget and was held for review.
- Approval and an author reply in the admin portal appeared threaded on the article, with markup shown as text. (A newly approved comment shows within about 15 seconds because the comments list is cached briefly.)
- 30 home cards were filled from one batched request.
- The consent toggle on /privacy/ was saved.
- Dark and light themes were checked; no horizontal overflow at 375 px (site) or 390 px (admin).

**Other checks**:

- `astro check`: 0 errors, 0 warnings. Worker `tsc`: 0 errors.
- `wrangler deploy --dry-run` (validates the configuration, uploads nothing): no warnings. Bindings: `DB` → D1 `engagement`, production variables as listed in section 6.
- **Secret exposure scan**: none of the 5 production secret values, and not the administrator's email address, appears in any of the 793 tracked or untracked repository files or in `dist/`. `.dev.vars`, `.wrangler/` and `test/.state/` are git-ignored.
- **Remote database (read-only validation)**:
  - 10 application tables, 6 named indexes and 11 primary-key/unique indexes.
  - The definitions are identical to `migrations/0001_init.sql` (16/16 objects).
  - `PRAGMA foreign_keys = 1`; migration history: `0001_init.sql`; every table empty.
  - Behavioural constraint tests (idempotency, Love uniqueness, moderation states, cleanup) run on local databases only; no test data is written to production.
- The site link check has 3 arxiv.org links that this network blocks (unrelated to engagement); all Microsoft links return 200.
- Production build with engagement disabled: the same 58 pages, with no engagement markup or assets.
- Worker bundle: 94.9 KiB (27 KiB gzipped).

**Not yet testable (needs the approved deployment)**: real Access login and JWT validation against Cloudflare's keys, the custom domains and certificates, production CORS from the live site, real Turnstile tokens (hostname and action checks), and remote D1 connectivity from the Worker.

### Production validation (2026-12-07, after deploying version `9dfe05d9`)

**How it was tested**:

- This workstation's network blocks the new hostnames: corporate TLS inspection fails the certificate revocation check, and `essamshaaban.com` is filtered as a newly seen domain. Neither was bypassed.
- Instead, the checks ran from Cloudflare's network through the Browser Rendering API, a real headless Chrome. The script was injected into the live `https://essamshaaban.com/` page (the real site origin) and into `https://example.com/` (an unauthorized origin).
- Writes used a temporary content item, `tool:engagement-selftest`. It and every row it produced were deleted afterwards, so real articles' statistics were never touched.

**Public API: 28 of 28 automated checks passed**:

- HTTPS works, and the API is reachable cross-origin from `https://essamshaaban.com` without Access.
- Public stats are readable, report zero for real content and cache `public, max-age=30`; responses contain only `views/loves/comments`.
- Request handling:
  - An unknown content id is ignored in stats and gets 404 for views.
  - Malformed ids get 400, malformed JSON 400, oversized bodies 413, a non-JSON content type 415, and unknown routes 404 with no internals.
- Admin isolation on the API host:
  - `/api/session`, `/api/overview`, `/admin/`, `/admin/api/session` and `/api/export/events.csv` all return 404.
  - Admin writes return 404.
- Production D1: the first opening was counted (201), a retry of the same opening was not, and a second opening was counted independently. View responses contain no identifiers.
- Love is idempotent: twice gives 1, state is reported, and it can be removed (back to 0).
- Comments:
  - Siteverify rejects an invalid Turnstile token (403).
  - Author-name impersonation is rejected (422).
  - Rate limiting reaches 429.
- From the public site, the admin API is not readable without a login. The newsletter endpoint answers 503.

**Unauthorized origin (`https://example.com`)**: reading stats, sending a view and toggling Love were all blocked by the browser (CORS). No view was stored.

**Admin host**:

- Requests with no token, a token with valid claims but a fake signature, an expired token, a wrong audience, or `alg: none` were each sent to `/`, `/api/session` and `/api/export/events.csv`.
- All 15 were redirected to the Cloudflare login ("Cloudflare Dashboard | Manage Your Account", `dash.cloudflare.com/login`). None returned portal content or data.
- The Worker-level token checks (signature, issuer, audience, expiry, allowlist, CSRF) are covered by the 148 local tests, because Access intercepts these requests before the Worker.

**Turnstile**:

- The production widget's script loaded and rendered on `essamshaaban.com` (response field created, no error callback).
- Invalid tokens are rejected.
- The headless browser didn't receive a token (challenge not auto-solved), so a real successful submission and the production hostname/action checks on real tokens remain **pending** until activation. They're covered locally, and invalid tokens fail.

**Database after validation**: 31 content rows (30 articles, 1 tool) matching the published site; all counters 0; no view events, daily totals, visitors, reactions, comments, reports or rate-limit rows; one audit entry (the initial import); no self-test rows.

**Logs**: automatic invocation logs are disabled (`invocation_logs = false`), so request IPs and Access tokens aren't recorded. The Worker logs only error messages and cron summaries, with no request data.

**Not yet verified in production (needs your action or activation)**:

- your administrator sign-in, and the email check on a real Access token;
- `no-store` on authenticated admin responses (verified locally);
- an authenticated CSRF write (section 7, item 1);
- a real Turnstile token round trip;
- the cron trigger.

**Usage after deployment and testing**:

- D1: 147 kB stored; 572 rows read and 267 written in 24 hours.
- Browser Rendering: about 2 minutes of the Free plan's daily allowance.
- Worker: a few hundred requests.

### Activation validation (2026-12-07)

**Pre-activation**:

- The account workers.dev subdomain exists, and the cron trigger is registered (`17 3 * * *`).
- This Worker's workers.dev URL and previews stay disabled; its workers.dev address returns "Page not found" from Cloudflare's network.
- `api` still answers, and `admin` still redirects to the Cloudflare login.

**Local, after enabling**:

- `astro check` 0 errors / 0 warnings; Worker `tsc` 0 errors; 148/148 end-to-end checks.
- Real-browser checks against a local Worker:
  - views 1→2→3; no browser storage and no IDs before consent;
  - Love persists, and the two IDs stay separate;
  - consent on and off;
  - 30 home cards and 1 tool card filled; tool page bar and "Feedback & Discussion" present; Pattern Explorer present; footer Privacy link present;
  - a comment through the Turnstile test widget, then approval and an author reply, threaded with the badge and shown as plain text;
  - the admin portal shows one panel at a time.

**Production build**:

- 59 pages, including `/privacy/`.
- The bar and discussion are on all 30 articles and the tool page; 30 counted cards on Home.
- The only API base is `https://api.essamshaaban.com`, and the only site key is the production one.
- No localhost or test-key references.

**Commit**: `bb59f24`.

- It contains 42 engagement-related files, plus `wrangler` as a dev dependency (100 added lockfile packages, 0 existing packages changed).
- The staged-content scan found no secret, token, private key or personal email. The only matches were the documented placeholder values and Cloudflare's public test secret.
- GitHub Actions: build ✅, deploy ✅.

**Live site** (Cloudflare Browser Rendering; its automated browser is intentionally not counted, so no statistics changed):

- **Article and tool pages**: the bar is visible with the live counts (CORS from the real site works) and points at the production API. The engagement stylesheet loads. "Join the Discussion" / "Feedback & Discussion" load approved comments, and the **production Turnstile widget renders in the comment form**. The self-reported-name notice, the form's privacy link and the footer privacy link are present.
- **Home**: 30/30 cards filled from one batched request. **Tools**: 1/1.
- **Privacy page**: the consent control is visible.
- **Unchanged existing routes**: Pattern hub, About, Credentials, sitemap and RSS.
- The live `/engagement-content.json` is published and identical to the database (31 items), so a sync is a no-op. The sitemap has 57 URLs, including `/privacy/`.
- **Production data after all testing**: 0 view events, 0 views, 0 comments, 0 Loves.

## 11. Capacity on the Free plan (limits verified 2026-12-06; re-derived from the actual SQL)

**Free-plan limits**:

| Service | Limit |
|---|---|
| Workers | 100,000 requests/day, 10 ms CPU/request |
| D1 | 5,000,000 rows read/day; 100,000 rows written/day; 500 MB per database (5 GB per account); resets 00:00 UTC |
| Turnstile | Free, unlimited challenges, up to 20 widgets |
| Cron triggers | 5 per account (this Worker uses 1) |
| Access | Free plan; one administrator seat used. Cloudflare's pages don't state the free seat limit, so no number is quoted |

**Writes per counted view** (D1 counts each changed row and each changed index entry):

| Statement | Rows written |
|---|---|
| `view_events` insert (row, primary-key index, day index) | 3 |
| Lifetime counter update | 1 |
| Daily total upsert | 1 (2 for an item's first view of the day) |
| Rate-limit upsert | 1 (2 when a new window starts) |
| Consented visitor upsert | +1 |
| **Total** | **About 6–7** |

**Retention doesn't reduce this.** After the first 395 days, the daily cleanup also deletes one old event per new event, which is about 3 more writes. The steady state is therefore **about 9–10 writes per view**.

**First bottleneck: D1 rows written.**

- About **15,000 counted views/day** in the first year.
- About **10,000/day** once retention trimming starts.
- Comments, Loves and reports are negligible by comparison.

**Worker requests** reach the limit much later:

- An article opening uses about 2–3 requests: the view, the comments list when scrolled near, an occasional CORS preflight, and Love state for returning Love users.
- A card page uses 1 batched request.
- That's roughly **35,000–45,000 page views/day**.

**Rows read**:

- Small per request: about 5–10 per view, and about 2 per card in a stats request.
- The heavy reader is admin analytics. Unique-visitor figures scan the view events in the chosen range, so at 10,000 views/day a 12-month unique-visitor query reads about 3.6 million rows, most of the daily read allowance. Prefer 30–90-day ranges at high traffic.

**Storage**: about 300–350 bytes per view event, including its two index entries. Daily totals, counters and comments are small.

| Sustained views/day | Events kept (395 days) | Approximate size |
|---|---|---|
| 1,000 | 395,000 | about 130 MB |
| 3,000 | 1.2 million | about 400 MB |
| Above about 3,000 | — | Lower `RETENTION_DAYS` before reaching 500 MB |

**Cleanup job**: one batch a day (6 statements, plus a 3-statement content sync). It is well inside the 50 queries per invocation and CPU limits; deletion time on D1 doesn't count against Worker CPU.

**Worker CPU**: normal requests use a few ms. The heaviest operation is the events CSV (up to 20,000 rows); use shorter ranges if an export fails.

**Monitoring** (`npx wrangler d1 info engagement`, plus the Workers & D1 metrics in the dashboard):

| Measure | Warn at | Act at |
|---|---|---|
| D1 rows written/day | 60,000 (60%) | 80,000 |
| D1 rows read/day | 3,000,000 | — |
| Database size | 300 MB | 400 MB (lower `RETENTION_DAYS`) |
| Worker requests/day | 70,000 | — |
| Worker errors | Any sustained 5xx | — |

When a daily limit is hit, requests fail until 00:00 UTC. The site degrades gracefully: counters hide, and comments say they couldn't be loaded or sent.

**Cost**: $0 on the Free plan. Nothing billable was provisioned, and no plan was upgraded.

### Operations and maintenance

**Monitoring**: check once a week, or after a traffic spike.

- `npx wrangler d1 info engagement` (from `engagement/`) shows the database size and rows read/written in the last 24 hours.
- In the Cloudflare dashboard, Workers & Pages → `essamshaaban-engagement` shows:
  - **Metrics**: requests, errors and CPU;
  - **Settings → Trigger events**: daily cron runs;
  - **Logs**: the Worker's own error messages and cron summaries; per-request logs are off on purpose.
- Act on the thresholds in the monitoring table above.

**Current usage (2026-12-07)**: well within the Free plan.

| Measure | Usage | Free-plan limit |
|---|---|---|
| Worker requests | A few hundred a day | 100,000/day |
| Worker errors | 0 | — |
| CPU (median / 99th percentile) | 0.7–1.7 ms / 4.3–5.5 ms | 10 ms |
| D1 rows read | About 1,300 a day | 5,000,000/day |
| D1 rows written | About 300 a day | 100,000/day |
| D1 storage | 147 kB | 500 MB |

**Daily** (automatic, 03:17 UTC): retention cleanup and content sync. Nothing to do. If a run fails, it is retried the next day; counters are never affected.

**Moderation**: you get an email for every new comment (subject “New comment awaiting approval: …”) with a link to `https://admin.essamshaaban.com/#moderation`. New comments appear as **Pending** in the portal and on the Overview badge. Approve, reject or mark spam; reply as author from **Approved**. Reported comments appear under **Reported**.

**New articles or tools**: nothing to do. The website deploy publishes the manifest, and the daily sync registers them. To register them immediately, use Content → *Sync from website…*.

**Secrets**: `wrangler secret put <NAME>` from `engagement/`. Never change `VISITOR_SALT` (section 6).

**Code changes to the Worker**:
1. Run `node engagement/test/run.mjs`.
2. Run `npx wrangler deploy` from `engagement/`. Secrets persist across deploys.
3. Note the new version ID for rollback.

**Database changes**: add a new numbered migration. Before applying it with `npx wrangler d1 migrations apply engagement --remote`, take a backup (`npx wrangler d1 export engagement --remote --output backup.sql`). Never edit `0001_init.sql`.

**Remaining issues**: none blocking.

- The test comments and Love created during acceptance are live data. The owner can keep them or delete them.
- The corporate network blocks the site and API hostnames, so the owner tests from another network.

## 12. Limitations

- Unique visitors count only opted-in browsers (privacy by default), so they're a lower bound, and the same person on two browsers counts twice.
- Rate limits are per network: many readers behind one corporate NAT share a limit. Over-limit views are silently not counted.
- Bot filtering is user-agent and header based. Sophisticated bots running real browsers can still be counted.
- A Love is per browser: clearing site data or using another browser allows another Love.
- Self-reported names are only protected against obvious impersonation of the author.
- Counters on cards can lag up to 30 seconds, and newly approved comments up to about 15 seconds (short caches).
- Reporting a comment uses rate limits and per-browser deduplication rather than Turnstile; reports only flag a comment for review.
- Newsletter limitations are listed in §14.
- The comment form needs JavaScript and the Turnstile script from `challenges.cloudflare.com`. Strict content blockers can prevent commenting; the form says so.
- Automatic per-request invocation logs are turned off (to avoid storing visitor IPs). The Worker's own error logs remain.

## 13. Rollback

- **Website (fastest, no data loss)**: set `enabled: false` in `src/data/engagement.ts` and push. GitHub Actions rebuilds the site without any engagement markup, CSS or JS in a few minutes, while the Worker and data stay intact. To remove the code entirely: `git revert bb59f24` and push.
- **Worker version**: `npx wrangler deployments list`, then `npx wrangler rollback [version-id]`.
- **Take the backend offline**: `npx wrangler delete` removes the Worker and its custom domains (and their DNS records). The D1 data is kept. A faster partial option: remove only the custom domains in the dashboard (Workers → essamshaaban-engagement → Settings → Domains & Routes).
- **Current production version**: `9dfe05d9-3e0d-4048-ad0b-51f5f8200e1d` (first deployment; there is no earlier version to roll back to).
- **Cron only**: remove `[triggers]` from `wrangler.toml` and run `npx wrangler triggers deploy`. That stops the scheduled cleanup and sync.
- **Data**:
  - Back up with `npx wrangler d1 export engagement --remote --output backup.sql` before risky changes.
  - Restore with D1 Time Travel: `npx wrangler d1 time-travel info engagement`, then `npx wrangler d1 time-travel restore engagement --timestamp=<ISO time>`.
- Migrations are forward-only; undo a schema change by restoring the database.
- **Never** delete or re-create the `engagement` database to "reset" it once it holds real data.
- **Newsletter only**: see §14 → Rollback.

## 14. Newsletter (Sender.net)

Sender.net is the source of truth for subscribers and unsubscribes. D1 stores only orchestration state: settings, which articles were announced, estimated email counts, hashed consent records, throttles, used confirmation-link ids and webhook nonces (migration `0003_newsletter.sql`, applied to production 2026-12-12). No subscriber address is stored in D1.

**Switches.** `NEWSLETTER_ENABLED` (`wrangler.toml`) is the master kill switch. In the admin portal: **Public subscriptions** (sign-up form accepts addresses) and **Automatic new-article emails**, both off by default and independent. Unsubscribing works whatever the switches say.

**Sign-up flow (double opt-in).** Sender.net's API creates contacts as active immediately (its double opt-in exists only on Sender-hosted forms), so the opt-in is done here:

1. The form posts to `/v1/newsletter/subscribe`: validation, honeypot, rate limits per network (5 per 10 min, 20 per day), Turnstile (action `newsletter`), monthly quota and a global daily cap (`NEWSLETTER_DAILY_CONFIRMATIONS`, 100). The answer is always `202 check_email` and is returned before Sender.net is contacted, so it reveals nothing about the address.
2. In the background: a per-address slot (one email per 10 min, 3 per day) is claimed atomically before anything is sent, so concurrent submissions give one email. Bounced and spam-reported contacts get nothing; active members of the group get nothing. Others (new, other list, or previously unsubscribed) get a confirmation email via the transactional API (`POST /message/send`, idempotency key) with an encrypted link (AES-256-GCM, valid 48 hours, single use).
3. `/newsletter/confirm/` (a page that requires a click, so link scanners don't confirm) calls `/v1/newsletter/confirm`. The link id is claimed atomically (a second use answers `already_confirmed`, no second welcome). The contact is created in the production group (`trigger_automation: false`), or re-subscribed (`subscriber_status: ACTIVE`) if it had unsubscribed and has now consented again; a hashed consent record is written and a welcome email sent.

**New-article emails.** `.github/workflows/newsletter.yml` runs after "Deploy Astro to GitHub Pages" succeeds on `main`; `scripts/newsletter/notify.mjs` waits until `/newsletter-feed.json` reports the deployed commit, then calls the signed `/v1/newsletter/publish`. A daily cron run is the fallback.
- The first run records every existing article as history; those are never emailed automatically.
- Only blog articles appear in the feed (no tools, no drafts). An article is identified by its stable id and emailed at most once; edits never re-send.
- An article must answer 200 on the live site before it is queued. Articles dated more than 30 days ago are skipped; more than 5 new at once are all held for review.
- With automation off, new articles wait in the admin portal (Preview / Send now / Skip).
- **Send an article to subscribers** (top of the Newsletter tab): pick any published article (including older ones recorded as history or skipped), preview it, and send it to the production group after a confirmation that names the group and subscriber count. It goes through the same checks and the same atomic claim. An article already sent can be sent again on purpose: the portal asks for confirmation and sends `again: true`; the API refuses a resend without that flag or within 10 minutes of the last send (409), and creates a new campaign (a sent campaign is never reused). Automatic runs never resend.
- Sending is paused (article held, reason shown) when no postal address source is set, no production group is selected or found, active subscribers exceed the free-plan limit, or the month's emails plus recipients would pass `NEWSLETTER_EMAIL_LIMIT − NEWSLETTER_EMAIL_RESERVE`.
- Retries are safe: the article row is claimed atomically (deploy webhook, cron and portal can overlap), the campaign id is stored before sending, its status is read back before any retry (anything but DRAFT counts as sent), and a draft titled `[auto] <article id>` left by an interrupted run is reused.

**Transactional email channel.** Sender.net keeps a separate transactional status per contact (`status.temail`, set with `transactional_email_status`); it does not deliver confirmation or welcome emails to a contact whose transactional channel is not active. Unsubscribing (website link or portal) unsubscribes the newsletter only and states the transactional channel as ACTIVE when it was active, so a person who leaves can sign up again later. A sign-up whose transactional channel is blocked sends nothing; the reason appears as the last background error, and the portal's subscriber search shows both statuses with an **Allow confirmation emails** action (only on the person's request; bounced or spam-reported channels can't be re-enabled). Sender.net's group listing omits unsubscribed people, so the portal's subscriber list and CSV export read every contact in the account (`GET /subscribers`, up to 2,500) and keep those in the production group or with a consent record from this website (matched by keyed hash). Unsubscribing never deletes: the contact stays, marked unsubscribed, until deleted in the portal.

**Postal address.** Campaigns show it in the footer, visible to every recipient. Two sources: (a) **Sender.net Company info** (Account settings → General settings → Company info), inserted by Sender.net through the merge tag `{{ account.address }}` (`NEWSLETTER_ADDRESS_TAG`), so the address never passes through Cloudflare, GitHub or this code; or (b) the optional Worker secret `NEWSLETTER_POSTAL_ADDRESS` (`npx wrangler secret put NEWSLETTER_POSTAL_ADDRESS`). The admin overview only reports which source is used. Without either, campaigns to subscribers stay paused; confirmation and welcome emails carry no address line (never a placeholder).

**Admin** (Newsletter tab): article picker (send any published article once), KPIs (subscription state, active subscribers, estimated emails and remaining allowance, confirmations today), warnings, switches, production group selection, isolated test group set-up (only the signed-in administrator; sends nothing), postal address source, unsubscribe merge tag (`{{unsubscribe_link}}` or `{$unsubscribe_link}`), integration health with all groups and ids, article queue and runs, subscriber lookup / list / status filter / CSV export / unsubscribe / delete (audited, masked addresses), campaigns with Sender.net statistics (no "delivered" figure), template preview, test email to yourself, and a real test campaign to the test group only (refused if the group holds anyone but portal administrators).

**Activation (in order).** Done: secrets, migration, Worker deploy, website deploy; the sign-up form is shown on the site (it answers "not available" while public subscriptions are off). Then, in the admin portal: select the production group → choose the postal address source → switch on public subscriptions → sign up on the site with a test address and confirm → check it under Subscribers → optionally send an article to the group → when satisfied, switch on automatic article emails. Also switch off open/click tracking in Sender.net (it can't be set via the API).

**Rollback.** Immediate: switch off public subscriptions and/or automation in the portal. Backend: `NEWSLETTER_ENABLED = "false"` and `npx wrangler deploy` (sign-ups, confirmations and campaigns answer 503; unsubscribing still works). Worker version: `npx wrangler rollback <version>` (before the newsletter: `0aab6d94-21f9-4e36-a692-0ca5d437b895`). Site form: set the `enabled` default in `src/data/newsletter.ts` to `false` and push (the confirm/unsubscribe pages stay). Data: D1 bookmark before migration 0003: `00000089-00000000-0000513f-78df3d7a64f9a0753a31220d327d2a40` (`npx wrangler d1 time-travel restore engagement --bookmark=…`). Sender.net data is never changed by a rollback.

**Limitations.** No Sender.net usage endpoint (counts are this system's own estimate; Sender.net's billing page is authoritative). Whether transactional emails count toward the 15,000/month is not documented, so they are counted. Sender.net confirms sends, not deliveries. Open/click tracking can't be set via the API. No webhooks on the free plan, so unsubscribes are read from Sender.net live. The subscriber search needs a complete address, and the status filter works per page. Rate-limit numbers aren't documented; 429 is retried on the next run.

**Tests.** `node test/newsletter.mjs` runs the Worker locally against a mock Sender.net (port 8796) and a mock site (8797); no real API is contacted.
