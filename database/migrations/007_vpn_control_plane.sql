-- VPN control-plane metadata and command queue. This does not create tunnels or store private keys.
CREATE TABLE IF NOT EXISTS vpn_profiles (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  profile_id text NOT NULL CHECK (profile_id ~ '^[a-z][a-z0-9_.-]{2,79}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 100),
  provider text NOT NULL CHECK (provider IN ('nexus_self_hosted_wireguard','wireguard_custom','openvpn_custom','proton_vpn','windscribe','privadovpn','other')),
  mode text NOT NULL CHECK (mode IN ('provider_managed','self_hosted','custom_configuration')),
  protocol text NOT NULL CHECK (protocol IN ('wireguard','openvpn')),
  platform text NOT NULL CHECK (platform IN ('android','windows','macos','linux','android_tv','router')),
  config_secret_ref text,
  auto_connect boolean NOT NULL DEFAULT false,
  kill_switch boolean NOT NULL DEFAULT true,
  split_tunnel boolean NOT NULL DEFAULT false,
  desired_enabled boolean NOT NULL DEFAULT false,
  actual_state text NOT NULL DEFAULT 'disconnected' CHECK (actual_state IN ('disconnected','connecting','connected','disconnecting','error')),
  last_handshake_at timestamptz,
  last_error_code text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, profile_id),
  UNIQUE(id, project_id),
  CHECK (mode <> 'self_hosted' OR provider = 'nexus_self_hosted_wireguard'),
  CHECK (mode <> 'custom_configuration' OR config_secret_ref LIKE 'vault://%')
);

CREATE TABLE IF NOT EXISTS vpn_connection_requests (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  vpn_profile_id uuid NOT NULL,
  requested_enabled boolean NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','claimed','completed','failed','cancelled')),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 128),
  requested_by text NOT NULL,
  request_correlation_id text NOT NULL,
  result_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, idempotency_key),
  FOREIGN KEY(vpn_profile_id, project_id) REFERENCES vpn_profiles(id, project_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS vpn_profiles_project_updated_idx ON vpn_profiles(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS vpn_requests_queue_idx ON vpn_connection_requests(status, created_at) WHERE status='queued';
CREATE INDEX IF NOT EXISTS vpn_requests_project_idx ON vpn_connection_requests(project_id, created_at DESC);
