# Required quality gate for every milestone
Sources: https://asvs.owasp.org/ and https://scs.owasp.org/SCSVS/ (tailored checklist, not certification).
Record commit, reviewer, date, pass/fail/not tested/not applicable with justification and evidence for every check. Never claim a test passed without logs.
- Requirements and interface contracts agree across modules; build from clean checkout.
- Unit, integration, browser/mobile and regression tests; negative cases and concurrent requests.
- Authentication, signature replay, authorization, session expiry, inputs, SQL injection, XSS, CSRF, rate limits.
- Dependency advisory scan, static analysis, secret scan; record tool versions and findings.
- Database migrations, constraints, atomicity, backups and recovery.
- XP, referrals, duplicate accounts, market closure, verified weather provenance, missing data and settlement idempotency.
- Shadow vault conservation, rounding, exposure, concurrent markets, adverse sequences and replay reproducibility.
- Free mode cannot request transactions or money; research disclosure and privacy controls.
- Solidity where applicable: access control, reentrancy, arithmetic, oracle manipulation, fuzz/invariant tests and testnet deployment.
- Maintain bug ledger: ID, introduced commit if known, severity, reproduction, fix commit, regression test, status. Never guess attribution.
- No release with unresolved critical/high findings or missing required evidence. Independent human review before public launch; independent smart-contract audit and regulatory review before any real-money activation.
Suggested tooling: CodeQL/Semgrep, npm audit or OSV scanner, Gitleaks, Slither for Solidity. Installation and CI enforcement pending. Existing tests are not evidence of full compliance.
