# Protocol evolution and architectural extensibility

Founder direction, 2026-12-02. Applies to FlareWeather and SongbirdWeather, existing and future code.

Prioritize official Flare developer guidance and supported upgrade paths. Trust protocol expertise; independently verify application compatibility. No automatic production adoption of unverified changes.

## Existing code review requirements
- Inventory contracts, adapters, dependencies, APIs, data schemas, deployment scripts, workflows and frontend integrations, with versions, owners and supported networks.
- Identify deprecated interfaces, hardcoded addresses, chain assumptions, obsolete dependencies and tightly coupled modules. Prefer official registries where supported and validate chain identity.
- Isolate protocol-specific interfaces behind narrow adapters; preserve business logic and financial invariants. Use versioned interfaces and evidence schemas; reject unsupported versions safely.
- Assess FCC extension interfaces, signed data verification, replay protection, freshness, domain separation and failure handling. Replace deprecated Web2Json dependencies only after verified migration tests.
- Preserve existing compiler configuration and recovered contract capacity unless a measured, reviewed migration requires change. Track gas, bytecode, latency, throughput and dependency reproducibility.
- For deployed contracts, evaluate migration and storage compatibility; do not introduce proxy upgrade authority by default. Document rollback or safe migration, authorization and customer balance reconciliation.
- Keep adult financial systems and children's nonfinancial systems isolated.

## Acceptance gates
1. Record authoritative protocol guidance and affected components.
2. Establish baseline and compatibility matrix, including unsupported or unknown items.
3. Prepare minimal isolated repairs, versioned migrations and failure tests.
4. Verify on appropriate Flare test network; test old/new interfaces, malformed data, outages, load and financial invariants.
5. Independent review under AI work verification policy; qualified human approval for sensitive production changes.
6. Record evidence and deployment/recovery plan; no duplicate active workflows or weakened tests.

Status: standard recorded; repository-wide compliance not yet established. No automatic upgrades or production permissions granted.
