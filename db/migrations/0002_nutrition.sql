-- NUT-01: each distinct set of nutrition targets shown to a user, so a past
-- number can be explained (inputs, method version and result).
CREATE TABLE nutrition_snapshots (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  inputs_hash TEXT NOT NULL,
  inputs TEXT NOT NULL,
  targets TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX nutrition_snapshots_account ON nutrition_snapshots (account_id, created_at);
