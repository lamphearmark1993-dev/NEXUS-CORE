-- NEXUS CORE initial relational schema.
-- Apply only to a disposable development database until reviewed.
-- UUIDs are supplied by the application; no extension is required here.

BEGIN;

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  status TEXT NOT NULL CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_memberships (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  status TEXT NOT NULL CHECK (status IN ('active', 'revoked', 'invited')),
  granted_by TEXT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (project_id, subject_id),
  CHECK ((status = 'revoked' AND revoked_at IS NOT NULL) OR (status <> 'revoked' AND revoked_at IS NULL))
);

CREATE TABLE IF NOT EXISTS work_items (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued', 'in_progress', 'blocked', 'completed', 'cancelled')),
  assigned_subject_id TEXT,
  created_by TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_digest CHAR(64) NOT NULL CHECK (request_digest ~ '^[a-f0-9]{64}
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS work_items_project_status_idx ON work_items(project_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS work_items_idempotency_idx ON work_items(project_id, created_by, idempotency_key);

CREATE TABLE IF NOT EXISTS approval_requests (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL,
  action_type TEXT NOT NULL,
  action_digest CHAR(64) NOT NULL CHECK (action_digest ~ '^[a-f0-9]{64}$'),
  action_summary JSONB NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'executed', 'failed')),
  expires_at TIMESTAMPTZ NOT NULL,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, idempotency_key),
  CHECK ((status IN ('pending', 'expired') AND decided_at IS NULL) OR (status IN ('approved', 'rejected', 'executed', 'failed') AND decided_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS approval_requests_pending_idx ON approval_requests(project_id, expires_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  sequence BIGINT NOT NULL CHECK (sequence > 0),
  actor_subject_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  correlation_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  previous_event_digest CHAR(64),
  event_digest CHAR(64) NOT NULL CHECK (event_digest ~ '^[a-f0-9]{64}$'),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_project_time_idx ON audit_events(project_id, occurred_at);
CREATE UNIQUE INDEX IF NOT EXISTS audit_events_project_sequence_idx ON audit_events(project_id, sequence);

-- Prevent ordinary application sessions from editing or deleting audit rows.
CREATE OR REPLACE FUNCTION nexus_reject_audit_mutation() RETURNS trigger AS $
BEGIN
  RAISE EXCEPTION 'audit_events is append-only';
END;
$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_events_no_update ON audit_events;
CREATE TRIGGER audit_events_no_update
  BEFORE UPDATE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION nexus_reject_audit_mutation();

DROP TRIGGER IF EXISTS audit_events_no_delete ON audit_events;
CREATE TRIGGER audit_events_no_delete
  BEFORE DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION nexus_reject_audit_mutation();

COMMIT;
),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS work_items_project_status_idx ON work_items(project_id, status);

CREATE TABLE IF NOT EXISTS approval_requests (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL,
  action_type TEXT NOT NULL,
  action_digest CHAR(64) NOT NULL CHECK (action_digest ~ '^[a-f0-9]{64}$'),
  action_summary JSONB NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'executed', 'failed')),
  expires_at TIMESTAMPTZ NOT NULL,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, idempotency_key),
  CHECK ((status IN ('pending', 'expired') AND decided_at IS NULL) OR (status IN ('approved', 'rejected', 'executed', 'failed') AND decided_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS approval_requests_pending_idx ON approval_requests(project_id, expires_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  actor_subject_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  correlation_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  previous_event_digest CHAR(64),
  event_digest CHAR(64) NOT NULL CHECK (event_digest ~ '^[a-f0-9]{64}$'),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_project_time_idx ON audit_events(project_id, occurred_at);

COMMIT;
