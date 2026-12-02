# Slither triage — 2026-12-02

Baseline: 6b8229372f72c134f99c531d8c282a29f4e3213f.
[Original scanner job](https://github.com/petersomers93ui/Flaremarket/actions/runs/46804659458/job/143199526880): 168 contracts, 102 detectors, 203 findings, exit 255.
[Targeted regression](https://github.com/petersomers93ui/Flaremarket/actions/runs/46899644316): commit d7ce1be16e22ccb7f3a27dc164c7fa804af6867b, 169 Solidity files compiled, 1 passing. Same-caller withdrawal outside transaction succeeds; callback during buy returns exact ReentrancyGuardReentrantCall selector; subsequent withdrawal succeeds.

| Finding | Current disposition |
|---|---|
| FPMM buy callback into withdrawFees | Specific scenario verified; not blanket closure of buy findings |
| FPMM addFunding, buy, sell (reentrancy-no-eth/benign) | Guard present; cross-contract and read-only reentrancy review open |
| ConditionalTokens split, merge, redeem and internal exact collateral send | Guard present on entry points; exact error and cross-contract review open |
| IgniteOracle initializeQuestion | nonReentrant and admin role present; callback/state ordering review open |
| Exact balance equality | Intentional exact-transfer invariant; preserve; token trust and callback review open |
| Zero factory address | Investigate deployment bootstrap and deliberate factory disable semantics before changing |
| Zero treasury and creator | Investigate fee-disabled configuration and initialization invariants; add tests before repair |
| Test mock zero addresses | Deliberate sentinel behavior in some mocks; classify individually |

No detector suppressions approved. No production findings closed solely on guard presence. All other findings remain unclassified pending full report review. No release authorization.
