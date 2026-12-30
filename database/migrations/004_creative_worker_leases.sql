-- Lease and heartbeat fields for isolated Creative Studio workers.
ALTER TABLE creative_jobs
  ADD COLUMN IF NOT EXISTS worker_id text,
  ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz;

ALTER TABLE creative_jobs
  DROP CONSTRAINT IF EXISTS creative_jobs_worker_lease_consistency;

ALTER TABLE creative_jobs
  ADD CONSTRAINT creative_jobs_worker_lease_consistency
  CHECK (
    (worker_id IS NULL AND lease_expires_at IS NULL)
    OR
    (worker_id IS NOT NULL AND lease_expires_at IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS creative_jobs_expired_lease_idx
  ON creative_jobs(lease_expires_at)
  WHERE status IN ('planning', 'running') AND lease_expires_at IS NOT NULL;
