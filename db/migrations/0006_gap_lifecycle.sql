-- Runtime gap lifecycle (spec §5): open → queued → draft_created → reviewed → resolved,
-- or rejected / snoozed. catalog_gaps.data holds only the generalized scenario.
ALTER TABLE catalog_gaps ADD COLUMN catalog_revision INTEGER NOT NULL DEFAULT 0;   -- revision when last seen
ALTER TABLE catalog_gaps ADD COLUMN state_revision INTEGER NOT NULL DEFAULT 0;     -- revision when state last changed
ALTER TABLE catalog_gaps ADD COLUMN state_changed_at TEXT;
ALTER TABLE catalog_gaps ADD COLUMN note TEXT;                                     -- reviewer note, no personal data
CREATE INDEX idx_catalog_gaps_state ON catalog_gaps(state, count DESC);
