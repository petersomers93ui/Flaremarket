# Financial security engineering roadmap

Status: proposals, not verified controls. No real-money release until independent review and all applicable gates pass.

## Immediate containment
- Rotate exposed RPC credential at provider; verify old access revoked. Never commit replacement.
- Review secret scanning, push protection, branch protection, CI permissions and tracked-file history.
- Generate reproducible dependency lockfile in isolated environment; review vulnerability reachability and licenses; avoid forced upgrades.
- Confirm LGPL-3.0 obligations and component-specific licenses.

## Engineering gates
| Priority | Work | Acceptance evidence |
|---|---|---|
| P0 | Solvency and segregation | Assets cover redeemable liabilities under every valid outcome; no double counting; reserve separate from customer collateral. |
| P0 | Settlement/refund idempotency | Duplicate, reordered, failed and replayed calls cannot cause double payment; mutually exclusive terminal states. |
| P0 | Oracle/FCC evidence | Verify attestation, source, observation time, units, market binding, freshness and replay protection; reject invalid evidence. |
| P0 | Treasury authorization | Independent signers, least privilege, timelocks where appropriate, bounded emergency pause and safe recovery. |
| P0 | Reconciliation | Independent on-chain receipt verification; zero unexplained accounting differences; deterministic rounding policy. |
| P1 | Adversarial testing | Foundry or compatible invariant runner; assess Echidna/Medusa and symbolic/formal tools; retain counterexamples and seeds. |
| P1 | Financial stress | Extreme correlated outcomes, withdrawals, depegging, gas spikes, data outage, low adoption and malicious token behavior. |
| P1 | Recovery | Test RPC failover, chain reorg, interrupted settlement, backup restoration and incident response. |
| P1 | Environment separation | No real-money conversion for child XP; independent credentials, ledgers, permissions and deployments. |
| P2 | Assurance | Independent contract and operational audits, licensing/jurisdiction, applicable privacy and financial compliance, insurance terms verified. |

## Execution discipline
Preserve existing compiler settings and baseline contract size. Record revision, tool versions, seeds and outputs. Check existing workflows before starting another. Do not weaken tests or automatically increase timeouts. Stage compatible patches and review before merging. No production credentials in tests. Adopt tools only after compatibility and coverage review.
