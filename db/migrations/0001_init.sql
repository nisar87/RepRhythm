-- RepRhythm initial schema. All private rows are scoped by account_id.
PRAGMA foreign_keys = ON;

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  number_hash TEXT NOT NULL UNIQUE,
  number_hint TEXT NOT NULL,             -- last 4 digits, for admin recognition only
  preferred_name TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','reviewer','admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled','deleting')),
  label TEXT,                            -- admin's private label, e.g. "Nisar"
  onboarded_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE device_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX idx_device_sessions_account ON device_sessions(account_id);

CREATE TABLE auth_failures (
  bucket TEXT NOT NULL,                  -- 'ip:<hash>' or 'global'
  window_start INTEGER NOT NULL,         -- epoch hour
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, window_start)
);

CREATE TABLE profiles (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  data TEXT NOT NULL,                    -- ProfileData JSON
  updated_at TEXT NOT NULL
);

CREATE TABLE equipment_settings (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  setting TEXT NOT NULL CHECK (setting IN ('gym','home')),
  data TEXT NOT NULL,                    -- EquipmentSetting JSON
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, setting)
);

CREATE TABLE restrictions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  data TEXT NOT NULL,                    -- Restriction JSON (note stays here only)
  status TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_restrictions_account ON restrictions(account_id, status);

CREATE TABLE hidden_exercises (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('dislike','pain')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, exercise_id)
);

CREATE TABLE programs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','superseded')),
  source TEXT NOT NULL,
  template_id TEXT,
  model TEXT,
  prompt_version TEXT,
  catalog_release TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  input_signature TEXT NOT NULL,
  start_date TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_programs_account ON programs(account_id, status);
CREATE UNIQUE INDEX idx_programs_one_active ON programs(account_id) WHERE status = 'active';

CREATE TABLE day_overrides (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  data TEXT NOT NULL,                    -- {setting, minutesCap, readiness, swaps, removed}
  revision INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, local_date)
);

CREATE TABLE workouts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  program_id TEXT NOT NULL,
  local_date TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  slot_index INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','completed','partial','skipped')),
  revision INTEGER NOT NULL,
  snapshot TEXT NOT NULL,                -- Workout JSON without sets
  one_tap INTEGER NOT NULL DEFAULT 0,
  effort_feedback TEXT,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_workouts_day ON workouts(account_id, local_date);
CREATE INDEX idx_workouts_account_date ON workouts(account_id, local_date DESC);

CREATE TABLE set_logs (
  id TEXT PRIMARY KEY,                   -- client-generated, doubles as idempotency key
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  reps INTEGER,
  load_kg REAL,
  band_level TEXT,
  duration_s INTEGER,
  rir INTEGER,
  logged_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_set_logs_workout ON set_logs(workout_id);
CREATE INDEX idx_set_logs_exercise ON set_logs(account_id, exercise_id, logged_at DESC);

CREATE TABLE operations (
  account_id TEXT NOT NULL,
  op_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, op_id)
);

CREATE TABLE catalog_exercises (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  status TEXT NOT NULL,
  source TEXT NOT NULL,
  data TEXT NOT NULL,                    -- Exercise JSON
  flagged INTEGER NOT NULL DEFAULT 0,    -- second-pass check raised issues
  priority INTEGER NOT NULL DEFAULT 100, -- lower = review sooner
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_catalog_status ON catalog_exercises(status, priority);

CREATE TABLE catalog_reviews (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  reviewer_account_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approve','reject','edit','retire')),
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE catalog_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO catalog_meta (key, value) VALUES ('revision', '1');

CREATE TABLE generation_requests (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  input_signature TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','rejected','failed','uncertain')),
  model TEXT,
  outcome TEXT,                          -- safe code only
  input_tokens INTEGER,
  output_tokens INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_generation_running ON generation_requests(account_id) WHERE status = 'running';

CREATE TABLE catalog_gaps (
  gap_key TEXT PRIMARY KEY,
  data TEXT NOT NULL,                    -- generalized scenario only, never personal data
  count INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'open',
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);
