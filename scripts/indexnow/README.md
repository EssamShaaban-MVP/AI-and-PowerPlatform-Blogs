# IndexNow integration

The site notifies [IndexNow](https://www.indexnow.org/documentation) about new, updated and removed pages after each successful production deployment.

- One notification to `https://api.indexnow.org/indexnow` is shared with every participating engine: Bing, Yandex, Seznam.cz, Naver, Yep and Amazon.
- Google does not use IndexNow. It keeps relying on the sitemap in Search Console.
- An accepted notification (HTTP 200/202) means the engines were **told** about a URL. It does **not** mean the page was crawled or indexed. Indexing decisions remain with each search engine.

## Files

| File | Purpose |
|---|---|
| `public/0be0d602ea5338d664c8cdb53ef22c96.txt` | The UTF-8 key file, served at `https://essamshaaban.com/0be0d602ea5338d664c8cdb53ef22c96.txt` (content = the key, no newline). The key is public by design |
| `scripts/indexnow/key.mjs` | The key constant (must match the key file name and content) |
| `scripts/indexnow/lib.mjs` | Pure logic: filtering, fingerprints, reconciliation, state advance, payloads, responses, retries, run conditions, `reconcile()` |
| `scripts/indexnow/cli.mjs` | `state` (after every build), `notify` (auto / dry-run / initial), `manual` (fallback for specific URLs) |
| `scripts/indexnow/indexnow.test.mjs` | 36 automated tests (`npm run test:indexnow`) |
| `.github/workflows/indexnow.yml` | The notification workflow: after each deploy, daily, and on demand |
| `dist/indexnow-state.json` (generated) | **Live state**, published at `/indexnow-state.json`: URL → content fingerprint for every indexable page, plus the commit |
| Branch `indexnow-state` → `notified-state.json` | **Notified state**: each URL's fingerprint as of its last *accepted* (200/202) notification. Written only by the workflow |

`package.json`: `build` ends with `node scripts/indexnow/cli.mjs state`. New scripts: `test:indexnow` and `indexnow`. No dependencies were added. `.github/workflows/deploy.yml` is **unchanged**.

## Reliability model

Notifications are reconciled, not fired once per deployment.

1. **After every build**, `state` writes the live state. It contains the indexable sitemap URLs only. Excluded:
   - noindex pages and redirect stubs;
   - admin/API paths, assets, `.json`/`.xml`/`.txt` files, other hosts and query strings.

   Each page is fingerprinted from its **meaningful content**: title, description, canonical, robots, Open Graph image, and from `<main>`: the visible text, link targets, image sources and alt text. Ignored: scripts, styles, hashed asset names, layout markup, header and footer (the copyright year) and the engagement widgets. Identical builds give identical fingerprints.
2. **Every IndexNow run** compares the live state with the notified state and submits the difference: new pages, changed pages and removed pages (HTTP 404 now).
3. The notified state **advances only for URLs IndexNow accepted (200 or 202)**. It's committed to the `indexnow-state` branch with the workflow's built-in `GITHUB_TOKEN`. Everything else stays pending.
4. **When runs happen**:
   - after each successful production deployment of `main` (`workflow_run`);
   - **daily at 04:41 UTC**, as a safety net that retries anything pending even when nothing new is deployed;
   - on demand.

| Scenario | What happens |
|---|---|
| Deployment succeeds, IndexNow run cancelled or never runs | Its changes stay pending; the next run (next deploy, or daily) submits them |
| IndexNow API down, or retries exhausted (429/5xx) | Nothing advances; the next run resubmits the same URLs |
| Several pushes close together | Runs are serialized (`concurrency: indexnow`, never cancelled mid-run). A queued run may be superseded, but every run reconciles the complete live state, so nothing is lost. A run for an older deployment that finds a newer one live waits, then defers to the newer run |
| Live state stale (CDN) or unavailable | A deploy-triggered run waits up to 5 minutes for the live state of *its* commit (cache-busted). Otherwise it defers without submitting or advancing |
| Page deleted while its notification fails | It stays in the notified state (pending removal) until a later submission is accepted |
| Later deployment without content changes | Earlier pending URLs are still submitted |
| Partial acceptance (more than 10,000 URLs in several requests) | Only the accepted URLs advance |
| Key file not yet live | Deferred; nothing sent |

Unchanged pages are never resubmitted. A failed submission marks the IndexNow run red (an error annotation and the job summary list the pending URLs). The website deployment is never affected.

## Responses and retries

| HTTP | Meaning | Action |
|---|---|---|
| 200 | URLs received | Accepted; state advances |
| 202 | Received; key validation pending (normal on the first submissions) | Accepted; state advances |
| 400 | Invalid request format | Not retried in this run; stays pending |
| 403 | Key not valid: key file missing or wrong content | Not retried in this run; stays pending |
| 422 | URLs not under the host, key/schema mismatch, or unchanged URLs resubmitted | Not retried in this run; stays pending |
| 429 | Rate limited | Retried in-run (honouring `Retry-After`); then pending |
| 5xx / network | Transient | Retried in-run (5 s, 10 s, 20 s; 4 attempts in total); then pending |

## Manual operation (fallback only)

Actions → **IndexNow** → *Run workflow*, or from a terminal with the GitHub CLI:

- `gh workflow run indexnow.yml -f mode=dry-run`: preview what would be sent. Before the initial submission, that's every live URL.
- `gh workflow run indexnow.yml -f mode=auto`: reconcile now instead of waiting for the next deploy or the daily run.
- `gh workflow run indexnow.yml -f mode=initial -f confirm=SUBMIT`: **one time only**. Submits every live URL and seeds the notified state. It refuses to run again once initialized.
- `gh workflow run indexnow.yml -f mode=urls -f urls="https://essamshaaban.com/x/" -f confirm=SUBMIT`: notify specific URLs. Doesn't change the state.

Until the initial submission is made, automatic runs submit nothing; they report `awaiting-initial`.

## Production status (2026-12-07)

| Item | Result |
|---|---|
| Commits | `c874362` (IndexNow), `f39ff4e` (engagement documentation) |
| Pages deployment | Success (build + deploy). The build fingerprinted 57 URLs for `c874362` |
| Key file | `https://essamshaaban.com/0be0d602ea5338d664c8cdb53ef22c96.txt` serves exactly the key |
| Live state | `/indexnow-state.json`: commit = deployed `c874362`, 57 URLs, all canonical `https://essamshaaban.com/` pages, no admin/API/technical/noindex URLs, only `version`, `site`, `commit` and `pages` |
| First automatic run (after the deploy) | `awaiting-initial`: nothing submitted, state not written |
| Dry run (`mode=dry-run`) | 57 URLs: home, 30 articles, the pattern hub + 20 pattern pages, About, Credentials, Privacy, Tools, Pattern Explorer |
| **Initial submission** (`mode=initial`, `SUBMIT`) | **HTTP 202** (accepted, key validation pending) on the first attempt; **57 accepted, 0 pending** |
| Notified state | Branch `indexnow-state` (orphan, `github-actions[bot]`): only `notified-state.json`, 57 URLs identical to the live fingerprints. Writing it triggered no deployment |
| Unchanged site (`mode=auto`) | `up-to-date`: 0 new / 0 updated / 0 removed; nothing submitted; state unchanged |
| Schedule | Workflow *IndexNow* active, daily at **04:41 UTC** (not yet run at the time of writing) |
| Deploy workflow | Unchanged |

HTTP 202 means IndexNow received the URLs and will validate the key file. It is **notification, not indexing**: whether and when pages are crawled and indexed is up to each search engine. Bing Webmaster Tools → IndexNow shows what Bing received.

Failure and recovery behaviour (API outage, cancelled runs, stale state, deletions, partial acceptance, a fully rejected initial submission, rejected state pushes) is covered by isolated automated tests and a local git simulation. It wasn't provoked in production, so no fake pages were created and no content was modified.

Cosmetic: the "Notified state loaded (N URLs)" log line counts one extra line (the `site` field). The notification logic uses the real count.

## Troubleshooting

- **`deferred: key file not verifiable`**: the deployment hasn't propagated, or `public/<key>.txt` and `key.mjs` don't match. The next run retries automatically.
- **403**: same as above.
- **422**: the list contained a URL outside `https://essamshaaban.com`, or unchanged URLs were resent.
- **`deferred: live state is from …`**: a newer deployment or a stale cache. Its own run or the daily run catches up.
- **Inspect the notified state**: `git fetch origin indexnow-state && git show FETCH_HEAD:notified-state.json`.
- **Force a full resynchronisation** (rarely needed): delete the `indexnow-state` branch, then run `mode=initial`.

## Rollback

- **Pause notifications**: disable the *IndexNow* workflow (`gh workflow disable indexnow.yml`). Pending changes are kept and are sent once it's re-enabled.
- **Remove entirely**:
  - delete `.github/workflows/indexnow.yml`, `scripts/indexnow/` and `public/<key>.txt`;
  - restore `"build": "node scripts/generate-thumbs.mjs && astro build"` in `package.json`;
  - optionally delete the `indexnow-state` branch.
- The website build and deployment are unaffected either way. Notifications already sent can't be recalled, and none is needed.
- **Rotate the key**: replace the key file and `key.mjs` in the same commit, and delete the old file.

## Cost

$0. IndexNow is free. The workflow uses about 1 minute of GitHub Actions per run (one per deploy plus one daily), and Actions is free for public repositories. No new services, databases or credentials.
