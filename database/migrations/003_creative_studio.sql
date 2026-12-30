-- NEXUS Creative Studio: project-scoped briefs, jobs, assets, provider/engine status, artifacts, and QA.
-- This migration stores orchestration metadata only. It does not connect providers or execute generated code.

CREATE TABLE IF NOT EXISTS creative_briefs (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by text NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  brief jsonb NOT NULL CHECK (jsonb_typeof(brief) = 'object'),
  brief_digest char(64) NOT NULL CHECK (brief_digest ~ '^[a-f0-9]{64}$'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, project_id)
);

CREATE INDEX IF NOT EXISTS creative_briefs_project_created_idx
  ON creative_briefs(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS creative_jobs (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  brief_id uuid,
  parent_job_id uuid,
  created_by text NOT NULL,
  job_type text NOT NULL CHECK (job_type IN (
    'asset_generation', 'asset_processing', 'scene_generation', 'game_scaffold',
    'engine_operation', 'build', 'qa', 'repair', 'export'
  )),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'planning', 'waiting_approval', 'running', 'succeeded', 'failed', 'cancelled'
  )),
  priority smallint NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100),
  input jsonb NOT NULL CHECK (jsonb_typeof(input) = 'object'),
  result jsonb CHECK (result IS NULL OR jsonb_typeof(result) = 'object'),
  error_summary text CHECK (error_summary IS NULL OR length(error_summary) <= 2000),
  idempotency_key varchar(128) NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 128),
  request_digest char(64) NOT NULL CHECK (request_digest ~ '^[a-f0-9]{64}$'),
  attempt_count smallint NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 10),
  max_attempts smallint NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (brief_id, project_id) REFERENCES creative_briefs(id, project_id) ON DELETE SET NULL,
  FOREIGN KEY (parent_job_id) REFERENCES creative_jobs(id) ON DELETE SET NULL,
  UNIQUE (project_id, created_by, idempotency_key)
);

CREATE INDEX IF NOT EXISTS creative_jobs_project_status_created_idx
  ON creative_jobs(project_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS creative_jobs_queue_idx
  ON creative_jobs(priority DESC, created_at ASC) WHERE status = 'queued';

CREATE TABLE IF NOT EXISTS creative_assets (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_job_id uuid,
  created_by text NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  asset_type text NOT NULL CHECK (asset_type IN (
    'mesh', 'material', 'texture', 'character', 'animation', 'audio', 'scene',
    'level', 'prefab', 'blueprint', 'script', 'project', 'other'
  )),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN (
    'generated', 'processing', 'validated', 'pending_review', 'approved', 'rejected', 'archived'
  )),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  provenance jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(provenance) = 'object'),
  license_status text NOT NULL DEFAULT 'unverified' CHECK (license_status IN (
    'unverified', 'review_required', 'approved', 'restricted', 'rejected'
  )),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (source_job_id) REFERENCES creative_jobs(id) ON DELETE SET NULL,
  UNIQUE (id, project_id)
);

CREATE INDEX IF NOT EXISTS creative_assets_project_created_idx
  ON creative_assets(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS creative_assets_project_type_idx
  ON creative_assets(project_id, asset_type, status);

CREATE TABLE IF NOT EXISTS creative_provider_connections (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  provider_id text NOT NULL CHECK (provider_id ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  status text NOT NULL DEFAULT 'not_configured' CHECK (status IN (
    'not_configured', 'configured', 'connected', 'degraded', 'disabled'
  )),
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(capabilities) = 'array'),
  credential_reference text,
  last_health_check_at timestamptz,
  last_health_status text CHECK (last_health_status IS NULL OR last_health_status IN ('ok', 'failed', 'unknown')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, provider_id)
);

CREATE TABLE IF NOT EXISTS creative_engine_connections (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  engine text NOT NULL CHECK (engine IN ('unity', 'unreal', 'blender')),
  status text NOT NULL DEFAULT 'not_connected' CHECK (status IN (
    'not_connected', 'connected', 'degraded', 'disabled'
  )),
  engine_version text,
  adapter_version text,
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(capabilities) = 'array'),
  health_checked_at timestamptz,
  health_status text CHECK (health_status IS NULL OR health_status IN ('ok', 'failed', 'unknown')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, engine)
);

CREATE TABLE IF NOT EXISTS creative_artifacts (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  job_id uuid,
  asset_id uuid,
  storage_key text NOT NULL,
  media_type text NOT NULL CHECK (length(media_type) <= 160),
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 255),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes >= 0),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (job_id) REFERENCES creative_jobs(id) ON DELETE SET NULL,
  FOREIGN KEY (asset_id, project_id) REFERENCES creative_assets(id, project_id) ON DELETE SET NULL,
  UNIQUE (project_id, storage_key),
  UNIQUE (id, project_id)
);

CREATE INDEX IF NOT EXISTS creative_artifacts_project_created_idx
  ON creative_artifacts(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS creative_qa_runs (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  job_id uuid,
  asset_id uuid,
  target_engine text CHECK (target_engine IS NULL OR target_engine IN ('unity', 'unreal', 'blender', 'generic')),
  status text NOT NULL CHECK (status IN ('queued', 'running', 'passed', 'failed', 'needs_review', 'cancelled')),
  checks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checks) = 'array'),
  summary jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(summary) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  FOREIGN KEY (job_id) REFERENCES creative_jobs(id) ON DELETE SET NULL,
  FOREIGN KEY (asset_id, project_id) REFERENCES creative_assets(id, project_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS creative_qa_project_created_idx
  ON creative_qa_runs(project_id, created_at DESC);
