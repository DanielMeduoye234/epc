-- Add center_name to bacentas to support center-level grouping and combined attendance tracking
ALTER TABLE bacentas ADD COLUMN IF NOT EXISTS center_name TEXT DEFAULT 'Central';

CREATE INDEX IF NOT EXISTS idx_bacentas_center_name ON bacentas(branch_id, center_name);
