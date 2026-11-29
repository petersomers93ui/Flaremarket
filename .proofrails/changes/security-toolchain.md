# Security toolchain integration

Approved scope: integrate ProofRails, OpenSpec, gstack, Superpowers, Slither, Echidna and Foundry; run each and combined verification before claiming readiness.

Sources for new tools: https://github.com/crytic/slither ; https://github.com/crytic/echidna ; https://github.com/foundry-rs/foundry . Pin reviewed releases and verify provenance before installation. Do not run unreviewed installer scripts or expose wallet keys.

Acceptance gates: validate ProofRails target; validate OpenSpec specifications; exercise gstack review and Superpowers testing workflow; compile contracts and run Foundry tests; run Slither analysis and review findings; run Echidna invariant campaigns. Record versions, commands, exit codes, findings and reproducible seeds. Missing tools or failing checks block readiness. Financial invariants: customer funds segregated, no duplicate payouts, unmatched funds recoverable, reserve cap enforced, queue conservation, approved 55% cutoff. No production deployment or financial logic changes authorized by this integration.

Current evidence: four uploaded archives present in local workspace. forge, slither, echidna and bun not on PATH. GitHub download attempt failed DNS resolution. Full installation and combined execution NOT verified.
