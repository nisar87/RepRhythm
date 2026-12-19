-- REM-01/02: opt-in reminders, per-device push subscriptions, and one
-- dispatch claim per account and local day so a reminder is never sent twice.
CREATE TABLE reminder_settings (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  daily INTEGER NOT NULL DEFAULT 0,
  missed_prompt INTEGER NOT NULL DEFAULT 0,
  time TEXT NOT NULL,
  next_due_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX reminder_settings_due ON reminder_settings (next_due_at) WHERE next_due_at IS NOT NULL;

CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_success_at TEXT,
  fail_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX push_subscriptions_account ON push_subscriptions (account_id);

CREATE TABLE reminder_dispatches (
  slot_key TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX reminder_dispatches_account ON reminder_dispatches (account_id, created_at);
