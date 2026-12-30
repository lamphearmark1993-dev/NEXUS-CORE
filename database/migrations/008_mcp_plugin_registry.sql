-- Project-scoped MCP server registry. Registration never starts a process or opens a network connection.
CREATE TABLE IF NOT EXISTS mcp_servers (
 id uuid PRIMARY KEY,
 project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 server_id text NOT NULL CHECK (server_id ~ '^[a-z][a-z0-9-]{2,90}$'),
 display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 160),
 transport text NOT NULL CHECK (transport IN ('stdio','streamable_http','sse_legacy')),
 endpoint text,
 executable text,
 arguments jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(arguments)='array'),
 publisher text NOT NULL,
 pinned_revision text NOT NULL CHECK (pinned_revision ~ '^([a-f0-9]{40}|[a-f0-9]{64})$'),
 network_hosts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(network_hosts)='array'),
 requested_scopes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(requested_scopes)='array'),
 review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected','disabled')),
 license_spdx text,
 license_text_sha256 char(64) CHECK (license_text_sha256 IS NULL OR license_text_sha256 ~ '^[a-f0-9]{64}$'),
 license_evidence_url text,
 sbom_sha256 char(64) CHECK (sbom_sha256 IS NULL OR sbom_sha256 ~ '^[a-f0-9]{64}$'),
 security_evidence_url text,
 security_review_notes text,
 reviewed_by text,
 reviewed_at timestamptz,
 created_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(project_id,server_id),
 CHECK ((transport IN ('streamable_http','sse_legacy') AND endpoint LIKE 'https://%' AND executable IS NULL)
     OR (transport='stdio' AND endpoint IS NULL AND executable IS NOT NULL)),
 CHECK (review_status <> 'approved' OR
       (license_spdx IS NOT NULL AND license_text_sha256 IS NOT NULL AND license_evidence_url LIKE 'https://%'
        AND sbom_sha256 IS NOT NULL AND security_evidence_url LIKE 'https://%' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS mcp_servers_project_status_idx ON mcp_servers(project_id,review_status,updated_at DESC);
