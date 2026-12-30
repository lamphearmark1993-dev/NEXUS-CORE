# NEXUS Quantum & Virtual Compute Mode

## Quantum computer mode
- Configurable virtual simulator supporting 1–20 logical qubits.
- Classical complex-amplitude state-vector simulation with 2^n basis states.
- Gates: H, X, Y, Z, S, T, RX, RY, RZ, CNOT, CZ, and SWAP.
- Sampled measurement with up to 64 most frequent output bitstrings.
- Limits: 64 circuit operations, 10,000 shots, and 80 million state-operation units.
- Not physical quantum hardware; no quantum advantage, noise model, fault tolerance, calibration, or error correction.

## Workspace virtual computers
The current API treats each NEXUS project as an isolated workspace boundary. It can generate a desired-state compute manifest with vCPU, RAM, storage, profile, and optional quantum simulator capacity. Saving a manifest does not provision cloud resources, install an operating system, allocate a hypervisor, or incur provider charges.

Initial profiles:
- starter: 2 vCPU, 4 GiB RAM, 40 GiB storage.
- standard: 4 vCPU, 8 GiB RAM, 100 GiB storage.
- compute: 8 vCPU, 32 GiB RAM, 250 GiB storage.
- quantum-lab: 4 vCPU, 16 GiB RAM, 100 GiB storage, quantum simulator up to 20 qubits.
- Custom limits: 1–32 vCPU, 1–128 GiB RAM, 10–2,000 GiB storage.

Actual cloud provisioning, paid usage, public networking, or external execution requires separate provider adapters and explicit human approval.

## Security
- Endpoints require authenticated project membership; writes are audited.
- Simulation is bounded by qubit, gate, shot, and operation limits.
- No arbitrary shell execution, host access, or code execution endpoint is provided.
- CPU-intensive simulation requires worker isolation and stricter production rate limits.