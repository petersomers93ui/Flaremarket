-- Apply after mint-recovery.sql. Internal prototype; no login grants.
BEGIN;
ALTER TABLE education.nft_mint_outbox ADD COLUMN signed_transaction text CHECK(signed_transaction ~ '^0x([0-9a-f]{2})+$');
ALTER TABLE education.nft_mint_outbox ADD COLUMN review_reason text;
ALTER TABLE education.nft_mint_outbox ADD COLUMN contract_address text CHECK(contract_address ~ '^0x[0-9a-f]{40}$');
CREATE UNIQUE INDEX mint_unique_tx_hash ON education.nft_mint_outbox(tx_hash) WHERE tx_hash IS NOT NULL;
-- Explicit authorization is produced by a separate trusted service after wallet and price checks.
CREATE TABLE education.mint_authorizations (
 operation_id uuid PRIMARY KEY REFERENCES education.mint_reservations(operation_id),
 recipient text NOT NULL,
 contract_address text NOT NULL CHECK(contract_address ~ '^0x[0-9a-f]{40}$'),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz
);
REVOKE ALL ON education.mint_authorizations FROM PUBLIC;
COMMIT;
