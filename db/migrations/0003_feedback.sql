-- Pilot feedback. Free text only; nothing is attached automatically. The
-- sender is shown to admins only when they allow contact.
CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  screen TEXT,
  contact_ok INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);
CREATE INDEX feedback_created ON feedback (created_at);
CREATE INDEX feedback_account ON feedback (account_id, created_at);
