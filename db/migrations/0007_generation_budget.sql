-- Paid-call ledger for program generation.
-- calls: paid Claude calls made for the row (1 for the design, +1 for a repair turn).
-- Monthly caps (per account and global) sum `calls` over every row of the month,
-- whatever its status; stale 'running' rows become 'uncertain' and stay counted.
ALTER TABLE generation_requests ADD COLUMN calls INTEGER NOT NULL DEFAULT 1;
CREATE INDEX idx_generation_account_created ON generation_requests(account_id, created_at);
CREATE INDEX idx_generation_created ON generation_requests(created_at);
