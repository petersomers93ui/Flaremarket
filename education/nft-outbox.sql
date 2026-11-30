-- Prototype outbox: private server-side state, never expose to clients.
BEGIN;
CREATE TABLE education.nft_mint_outbox (
 operation_id uuid PRIMARY KEY,
 collectible_id uuid NOT NULL UNIQUE REFERENCES education.collectibles(id),
 token_id numeric(78,0) NOT NULL UNIQUE CHECK(token_id>=0 AND token_id< power(2::numeric,256)),
 chain_id integer NOT NULL CHECK(chain_id IN (16,19)),
 recipient text NOT NULL CHECK(recipient ~ '^0x[0-9a-f]{40}$' AND recipient <> '0x0000000000000000000000000000000000000000'),
 tier smallint NOT NULL CHECK(tier BETWEEN 1 AND 3),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','submitted','confirmed','review')),
 tx_hash text CHECK(tx_hash ~ '^0x[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(state NOT IN ('submitted','confirmed') OR tx_hash IS NOT NULL)
);
REVOKE ALL ON education.nft_mint_outbox FROM PUBLIC;
-- No XP debit or mint authorization is implied by an outbox row.
-- Only a trusted server may enqueue after checking consent, entitlement,
-- custody wallet mapping and collectible ownership in a transaction.
COMMIT;
