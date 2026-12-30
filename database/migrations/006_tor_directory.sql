-- Curated Tor v3 website directory. No crawler, Tor daemon, or proxy is started by this migration.
CREATE TABLE IF NOT EXISTS tor_directory_entries (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  url text NOT NULL CHECK (url ~ '^https?://[a-z2-7]{56}\.onion([/:?#].*)?$'),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  summary text NOT NULL CHECK (length(trim(summary)) BETWEEN 1 AND 1200),
  category text NOT NULL CHECK (category IN ('documentation','privacy','journalism','research','human_rights','community','software','other')),
  language text NOT NULL DEFAULT 'und',
  discovery_method text NOT NULL CHECK (discovery_method IN ('user_submitted','trusted_directory','public_reference')),
  source_reference text,
  review_status text NOT NULL DEFAULT 'needs_review' CHECK (review_status IN ('needs_review','approved','rejected')),
  submitted_by text NOT NULL,
  reviewed_by text,
  review_note_sha256 char(64) CHECK (review_note_sha256 IS NULL OR review_note_sha256 ~ '^[a-f0-9]{64}$'),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  search_document tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(summary,'') || ' ' || coalesce(category,''))) STORED,
  UNIQUE (project_id, url)
);
CREATE INDEX IF NOT EXISTS tor_directory_search_idx ON tor_directory_entries USING GIN(search_document);
CREATE INDEX IF NOT EXISTS tor_directory_approved_idx ON tor_directory_entries(project_id, review_status, last_verified_at DESC);
