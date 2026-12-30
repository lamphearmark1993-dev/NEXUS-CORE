BEGIN;
CREATE TABLE IF NOT EXISTS compute_environments (
 id UUID PRIMARY KEY, project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 kind TEXT NOT NULL CHECK(kind IN ('general_virtual','quantum_simulator')),
 profile TEXT NOT NULL CHECK(profile IN ('starter','standard','compute','quantum-lab','custom')),
 specification JSONB NOT NULL, state TEXT NOT NULL CHECK(state IN ('configured','provisioning','ready','stopped','failed')),
 generated_by TEXT NOT NULL, idempotency_key TEXT NOT NULL, request_digest CHAR(64) NOT NULL CHECK(length(request_digest)=64),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(project_id,generated_by,idempotency_key)
);
CREATE INDEX IF NOT EXISTS compute_environments_project_created_idx ON compute_environments(project_id,created_at DESC);
CREATE TABLE IF NOT EXISTS quantum_simulations (
 id UUID PRIMARY KEY, project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 compute_environment_id UUID REFERENCES compute_environments(id) ON DELETE SET NULL,
 created_by TEXT NOT NULL, qubits SMALLINT NOT NULL CHECK(qubits BETWEEN 1 AND 20),
 gate_count SMALLINT NOT NULL CHECK(gate_count BETWEEN 0 AND 64),
 shots INTEGER NOT NULL CHECK(shots BETWEEN 1 AND 10000),
 circuit_digest CHAR(64) NOT NULL CHECK(length(circuit_digest)=64),
 result_summary JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quantum_simulations_project_created_idx ON quantum_simulations(project_id,created_at DESC);
COMMIT;
