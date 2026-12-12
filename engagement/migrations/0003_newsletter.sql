-- Newsletter orchestration (Sender.net). Sender.net is the source of truth for subscribers, their status and
-- unsubscribes: no email address is stored in these tables. D1 only keeps what Sender.net cannot:
--   * which articles were already announced (so an article is never sent twice), with the Sender.net campaign id
--   * the owner's automation switch and the "historical articles recorded" baseline flag
--   * this system's own monthly email counts (confirmation, welcome, test, campaign) for the free-plan guard
--   * short-lived throttles for confirmation emails, a global daily cap, single-use confirmation link ids and
--     replay protection for the publish webhook
--   * a consent record per confirmed subscriber, keyed by a keyed hash of the address (not the address itself)

CREATE TABLE newsletter_settings (
  key        TEXT PRIMARY KEY,                  -- 'subscriptions', 'automation' ('on' | 'off'), 'group_id', 'test_group_id',
                                                -- 'address_source', 'unsubscribe_tag', 'baseline_done', 'last_error'
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO newsletter_settings (key, value, updated_at) VALUES
  ('automation', 'off', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('subscriptions', 'off', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE TABLE newsletter_articles (
  article_id    TEXT PRIMARY KEY,               -- stable id 'article:<slug>' (same as the engagement content id)
  title         TEXT NOT NULL,
  url           TEXT NOT NULL,
  published_on  TEXT,                           -- article date (YYYY-MM-DD) from the feed
  status        TEXT NOT NULL CHECK (status IN ('baseline', 'held', 'queued', 'sending', 'sent', 'failed', 'skipped')),
  campaign_id   TEXT,                           -- Sender.net campaign id once created (reused on retry: never a 2nd send)
  recipients    INTEGER,                        -- active subscribers in the group when the campaign was sent
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,                           -- short, sanitized reason (no personal data)
  first_seen_at TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  sent_at       TEXT
);
CREATE INDEX ix_newsletter_articles_status ON newsletter_articles (status, first_seen_at);

CREATE TABLE newsletter_usage (
  month TEXT NOT NULL,                          -- 'YYYY-MM' (UTC calendar month)
  kind  TEXT NOT NULL CHECK (kind IN ('confirmation', 'welcome', 'test', 'campaign')),
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (month, kind)
);

CREATE TABLE newsletter_throttle (
  email_hash TEXT PRIMARY KEY,                  -- HMAC of the normalized address (purpose-separated); not reversible
  last_at    TEXT NOT NULL,
  day        TEXT NOT NULL,                     -- UTC day of the counter below
  sends      INTEGER NOT NULL DEFAULT 1         -- confirmation emails sent to this address on that day
);

CREATE TABLE newsletter_daily (
  day   TEXT NOT NULL,                          -- 'YYYY-MM-DD' (UTC)
  kind  TEXT NOT NULL CHECK (kind IN ('confirmation')),
  count INTEGER NOT NULL DEFAULT 0,             -- global cap across all addresses (abuse of the free allowance)
  PRIMARY KEY (day, kind)
);

CREATE TABLE newsletter_tokens (
  id         TEXT PRIMARY KEY,                  -- random id carried inside an (encrypted) confirmation link
  used_at    TEXT NOT NULL,                     -- a link can be used once; replays answer "already confirmed"
  expires_at INTEGER NOT NULL                   -- epoch ms; purged after expiry
);

CREATE TABLE newsletter_consents (
  email_hash   TEXT PRIMARY KEY,                -- HMAC of the normalized address (purpose-separated)
  confirmed_at TEXT NOT NULL,                   -- when the confirmation link was used (double opt-in)
  requested_at TEXT,                            -- when the sign-up form was submitted
  source       TEXT,                            -- 'home' | 'article' | 'footer'
  wording      TEXT NOT NULL                    -- version of the consent text shown on the form
);

CREATE TABLE newsletter_nonces (
  nonce TEXT PRIMARY KEY,                       -- publish webhook nonce (replay protection)
  at    INTEGER NOT NULL                        -- epoch ms; purged after 1 day
);

CREATE TABLE newsletter_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger     TEXT NOT NULL,                    -- 'deploy' | 'cron' | 'admin'
  ref         TEXT,                             -- deployed commit (deploy trigger)
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  result      TEXT                              -- JSON summary (counts and short messages only)
);
