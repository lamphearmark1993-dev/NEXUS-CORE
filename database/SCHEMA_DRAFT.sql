-- NEXUS CORE conceptual schema draft.
-- Not a migration. Review, threat-model, and test before use.
-- UUID generation and identity-provider mapping are deployment decisions.

CREATE TABLE projects (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE project_memberships (
  project_id UUID NOT NULL REFERENCES projects(id),
  subject_id TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'revoked', 'invited')),
  granted_by TEXT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (project_id, subject_id),
  CHECK ((status <> 'revoked') OR revoked_at IS NOT NULL)
);

CREATE TABLE work_items (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued', 'in_progress', 'blocked', 'completed', 'cancelled')),
  assigned_subject_id TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX work_items_project_status_idx ON work_items(project_id, status);

CREATE TABLE approval_requests (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id),
  requested_by TEXT NOT NULL,
  action_type TEXT NOT NULL,
  action_digest TEXT NOT NULL,
  action_summary JSONB NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'executed', 'failed')),
  expires_at TIMESTAMPTZ NOT NULL,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, idempotency_key),
  CHECK ((status NOT IN ('approved', 'rejected', 'executed', 'failed')) OR decided_at IS NOT NULL)
);
CREATE INDEX approval_requests_pending_idx ON approval_requests(project_id, expires_at) WHERE status = 'pending';

CREATE TABLE audit_events (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id),
  actor_subject_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  correlation_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  previous_event_digest TEXT,
  event_digest TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_project_time_idx ON audit_events(project_id, occurred_at);

-- Production requirements:
-- * Enforce project authorization in the service layer and, where feasible,
--   PostgreSQL row-level security; never rely on client-side filtering.
-- * Restrict UPDATE/DELETE on audit_events for application roles.
-- * Define tenant-safe foreign keys, migration strategy, retention, encryption,
--   key management, and backup/restore before production.
-- * Add immutable action payload storage and explicit approval/execution
--   transaction semantics before enabling external actions.
