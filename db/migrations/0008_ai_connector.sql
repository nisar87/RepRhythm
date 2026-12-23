-- AI assistant connector (MCP over OAuth 2.1, D-45).
-- Off for everyone until the person turns it on in Settings.
ALTER TABLE accounts ADD COLUMN ai_enabled INTEGER NOT NULL DEFAULT 0;

-- Apps that registered themselves (dynamic client registration). Only allowlisted redirect hosts.
CREATE TABLE oauth_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  redirect_uris TEXT NOT NULL,           -- JSON array
  secret_hash TEXT,                      -- null for public clients (PKCE only)
  created_at TEXT NOT NULL
);

-- One connection = one app the person allowed. Disconnecting revokes every token under it.
CREATE TABLE oauth_grants (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX idx_oauth_grants_account ON oauth_grants(account_id);

-- Single-use authorization codes (10 minutes), stored hashed with the PKCE challenge.
CREATE TABLE oauth_codes (
  code_hash TEXT PRIMARY KEY,
  grant_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

-- Access (1 hour) and refresh (60 days, rotated on use) tokens, stored hashed.
CREATE TABLE oauth_tokens (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('access','refresh')),
  grant_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_oauth_tokens_grant ON oauth_tokens(grant_id);
CREATE INDEX idx_oauth_tokens_account ON oauth_tokens(account_id);

-- An exercise the person (or their assistant) chose for one planned movement. Survives plan
-- rebuilds and block rotation while it stays allowed (approved, equipment, limits).
CREATE TABLE exercise_pins (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  slot_code TEXT NOT NULL,
  item_key TEXT NOT NULL,
  pattern TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  setting TEXT NOT NULL CHECK (setting IN ('gym','home')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, item_key, setting)
);

-- Every change an assistant made, with what undo needs. Shown in Settings with an Undo button.
CREATE TABLE ai_changes (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  grant_id TEXT,
  client_name TEXT NOT NULL,
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  undo TEXT NOT NULL,                    -- JSON
  created_at TEXT NOT NULL,
  undone_at TEXT
);
CREATE INDEX idx_ai_changes_account ON ai_changes(account_id, created_at);
