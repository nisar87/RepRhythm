-- Optional body measurements (PRG-01). One row per local day; either value may be empty.
-- Private: never sent to Claude, never in reminders, exported and deleted with the account.
CREATE TABLE body_logs (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  weight_kg REAL,
  waist_cm REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, local_date)
);
