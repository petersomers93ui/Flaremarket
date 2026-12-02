# Shared verified weather observation — draft v2

Source basis: FCC scaffold template, external-api example, extension-contract.md; fcc-node v0.1.0, fce v0.2. Verify upstream before deployment. Keep shared scaffold libraries unchanged.

## Governing operating policy
Follow FW-DATA-001 in independent-data-provider-policy.md. Routine observations arrive through authenticated inbound feeds from independent operators. Outbound retrieval is limited to free authorized independent comparison, challenges, historical evidence and emergency backup. No paid data acquisition or routine company equipment ownership. Inbound transport and FCC verification interfaces require prototype validation; do not assume FCC accepts arbitrary inbound connections.

## Canonical observation schema
Request key = keccak256(abi.encode(schemaVersion, providerId, stationId, metricId, periodStartUTC, periodEndUTC, sourcePolicyVersion)). All identifiers bytes32, times uint64 seconds, schema/policy uint32. Distinguish observation identity from chain-specific instruction identity. Signed result includes request key, revision uint32, signed integer measurement int256, unitId bytes32, decimal scale uint8, observedAtUTC uint64, retrievedAtUTC uint64, sourceContentHash bytes32, qualityFlags uint32. Canonical ABI encoding; no floating point. Registry keys include revision; never silently overwrite evidence. Explicit missing/trace values; no missing-to-zero coercion. Source licence and provenance metadata retained off-chain with content hash. No personal data on-chain.

## Verification and reuse
Bind signatures to chain, verifying contract, instruction ID, schema version and canonical result digest; verify authorized distinct TEE identities and approved image/version under official FCC interfaces. Do not trust unsigned envelope fields. Require policy-defined quorum on equivalent normalized observations; reject stale, malformed, conflicting or unauthorized evidence. No automatic settlement on failure. Deduplicate pending requests atomically by request key; bounded retries and explicit expiry. Multiple markets may reference same accepted observation only if their immutable station, metric, interval, units and correction policy match. Each market settles at most once. Cross-chain reuse is a separate verification problem; no assumed trust transfer.

## Prototype acceptance gates
1. Select one authoritative Halifax station and licensed metric, confirm station ID and observation semantics. No invented live readings.
2. Prototype authenticated inbound ingestion, durable evidence storage, deduplication and independent verification. Adapt official external-api example only for permitted outbound verification in extension-specific files. HTTPS allowlist, no redirects, bounded response and timeout, strict parsing; respond pending within official 2s limit for long tasks. Use official sign port and conformance fixtures.
3. Compile FCC entrypoint separately if required; preserve financial compiler and capacity. Test Go handlers, forge contract, conformance and reproducible image. Record revisions.
4. Register Coston2 extension using official fce tooling and authorized test account; verify status, retrieve signed result and independently validate chain evidence. Simulated machine is not production attestation.
5. Two mock markets consume one observation; assert no second retrieval, no duplicate settlement, wrong station/interval/units rejected, balances conserved.
6. Test distinct signer quorum, duplicates, conflicts, withheld responses, timeouts, stale observations, invalid signatures, replay across chain/contract, correction revisions and outage recovery.
7. Measure actual instruction fees, gas, storage, latency and batch limits; compare single vs shared retrieval with identical assurance. No speculative savings treated as realized.
8. Independent review and regression before expansion. No duplicate active workflows; no production deployment or customer funds.

Status: draft schema and test plan only; not implemented or independently verified. Inbound integration, station, live registration, signatures and costs remain outstanding.
