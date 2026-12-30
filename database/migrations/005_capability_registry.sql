-- NEXUS upstream source and capability registry.
-- Registry metadata only: this migration does not clone, execute, or approve external code.

CREATE TABLE IF NOT EXISTS upstream_sources (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  canonical_url text NOT NULL CHECK (canonical_url LIKE 'https://%'),
  hosting_platform text NOT NULL CHECK (hosting_platform IN ('github','gitlab','codeberg','official_forge','vendor','other')),
  repository_name text NOT NULL CHECK (length(trim(repository_name)) BETWEEN 1 AND 200),
  immutable_revision text NOT NULL CHECK (length(immutable_revision) BETWEEN 7 AND 128),
  release_tag text,
  source_sha256 char(64) CHECK (source_sha256 IS NULL OR source_sha256 ~ '^[a-f0-9]{64}$'),
  license_spdx text,
  license_text_sha256 char(64) CHECK (license_text_sha256 IS NULL OR license_text_sha256 ~ '^[a-f0-9]{64}$'),
  license_review_status text NOT NULL DEFAULT 'pending' CHECK (license_review_status IN ('pending','approved','restricted','rejected','unknown')),
  security_review_status text NOT NULL DEFAULT 'pending' CHECK (security_review_status IN ('pending','approved','findings','blocked')),
  archived boolean NOT NULL DEFAULT false,
  attribution_required boolean NOT NULL DEFAULT true,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, canonical_url, immutable_revision),
  UNIQUE (id, project_id),
  CHECK (license_review_status <> 'approved' OR (license_spdx IS NOT NULL AND license_text_sha256 IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS upstream_sources_review_idx
  ON upstream_sources(license_review_status, security_review_status, updated_at DESC);

CREATE TABLE IF NOT EXISTS capability_packs (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  capability_id text NOT NULL CHECK (capability_id ~ '^[a-z][a-z0-9_.-]{2,119}$'),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  domain text NOT NULL CHECK (domain IN (
    'ai_reasoning','knowledge_data','software_engineering','os_console',
    'creative_media','automation','security_privacy','analytics_science',
    'infrastructure','business_operations'
  )),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 4000),
  semantic_version text NOT NULL,
  integration_mode text NOT NULL CHECK (integration_mode IN (
    'native','pinned_dependency','isolated_service','provider_adapter','reference_only','rejected'
  )),
  lifecycle_status text NOT NULL DEFAULT 'discovered' CHECK (lifecycle_status IN (
    'discovered','metadata_incomplete','license_review_required','security_review_required',
    'evaluation_queued','sandbox_evaluated','approved_for_integration','integrated_unverified',
    'verified','production_eligible','blocked','deprecated'
  )),
  dependency_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(dependency_ids) = 'array'),
  supported_architectures jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(supported_architectures) = 'array'),
  required_scopes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(required_scopes) = 'array'),
  network_policy text NOT NULL DEFAULT 'deny_by_default' CHECK (network_policy IN ('deny_by_default','allowlisted','unrestricted_requires_exception')),
  sandbox_required boolean NOT NULL DEFAULT true,
  sbom_sha256 char(64) CHECK (sbom_sha256 IS NULL OR sbom_sha256 ~ '^[a-f0-9]{64}$'),
  threat_model_ref text,
  test_evidence_refs jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(test_evidence_refs) = 'array'),
  benchmark_evidence_refs jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(benchmark_evidence_refs) = 'array'),
  known_limitations jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(known_limitations) = 'array'),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, capability_id),
  UNIQUE (id, project_id),
  CHECK (integration_mode <> 'rejected' OR lifecycle_status = 'blocked'),
  CHECK (lifecycle_status <> 'production_eligible' OR (sbom_sha256 IS NOT NULL AND jsonb_array_length(test_evidence_refs) > 0))
);

CREATE TABLE IF NOT EXISTS capability_pack_sources (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  capability_pack_id uuid NOT NULL,
  upstream_source_id uuid NOT NULL,
  source_role text NOT NULL DEFAULT 'primary' CHECK (source_role IN ('primary','dependency','reference')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, capability_pack_id, upstream_source_id),
  FOREIGN KEY (capability_pack_id, project_id) REFERENCES capability_packs(id, project_id) ON DELETE CASCADE,
  FOREIGN KEY (upstream_source_id, project_id) REFERENCES upstream_sources(id, project_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS capability_evidence (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  capability_pack_id uuid NOT NULL,
  evidence_type text NOT NULL CHECK (evidence_type IN ('test','benchmark','sbom','security_scan','license_review','build_provenance','manual_review')),
  evidence_uri text,
  evidence_sha256 char(64) CHECK (evidence_sha256 IS NULL OR evidence_sha256 ~ '^[a-f0-9]{64}$'),
  outcome text NOT NULL CHECK (outcome IN ('passed','failed','warning','pending')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  recorded_by text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (capability_pack_id, project_id) REFERENCES capability_packs(id, project_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS capability_evidence_pack_idx
  ON capability_evidence(capability_pack_id, recorded_at DESC);
