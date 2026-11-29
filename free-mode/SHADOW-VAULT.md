# Shadow vault — simulation only
Public free play remains independent of the vault. No deposits, withdrawals, token approvals, transactions, redeemable XP or player financial balances.
Record accepted predictions and verified settlements as idempotent events. Replay asynchronously into a separate paper ledger; failures must never block free play. Use pseudonymous player IDs and disclose aggregate analytics use.
Track daily unique participants, predictions per market, side imbalance, fill rate, hypothetical unmatched exposure, fees, payouts, reserves, drawdown, cumulative profit and break-even. Distinguish observed choices from assumed monetary stakes and fee rates. Run multiple stake and participation scenarios; never assume free choices equal paid demand.
Version configurations and preserve event history; reconcile ledger conservation and enforce simulated exposure caps. Keep fees in simulated reserves until profitable per prior design, subject to confirming exact financial rules.
No mainnet financial activation or real capital without explicit approval, regulatory review, independent security review and deployment tests.
Implementation pending: durable event outbox, isolated replay worker, paper ledger, tests, monitoring and hosting. This specification does not start a background process.
