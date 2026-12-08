-- Voilà (website assistant) answer feedback: a helpful / not helpful rating per answer, with an optional reason and
-- comment for "not helpful". Stored so the site owner can review answer quality in the administration portal.
-- No visitor identifiers of any kind are stored: one row per rated answer, keyed by a random id the browser creates
-- for that answer (so changing the rating or adding a comment updates the same row instead of adding another).
-- Rows are removed by the retention job after RETENTION_DAYS.
CREATE TABLE voila_feedback (
  id            TEXT PRIMARY KEY,                                 -- 'f_' + 24 hex
  submission_id TEXT NOT NULL UNIQUE,                             -- random UUID from the browser, one per answer
  rating        TEXT NOT NULL CHECK (rating IN ('up', 'down')),
  reason        TEXT CHECK (reason IS NULL OR reason IN ('inaccurate', 'not_helpful', 'incomplete', 'off_topic', 'other')),
  comment       TEXT,                                             -- optional, "not helpful" only
  question      TEXT NOT NULL,                                    -- the visitor's question (shortened)
  answer        TEXT NOT NULL,                                    -- the answer that was rated (shortened, plain text)
  intent        TEXT,                                             -- how the answer was produced (e.g. ai-grounded, articles)
  page_path     TEXT,                                             -- the page the visitor was on
  lang          TEXT,                                             -- 'en' or 'ar'
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed')),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX ix_voila_feedback_created ON voila_feedback (created_at);
CREATE INDEX ix_voila_feedback_rating ON voila_feedback (rating, status, created_at);
