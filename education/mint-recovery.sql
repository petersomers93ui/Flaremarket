-- Apply after mint-settlement.sql. Internal reconciliation only.
BEGIN;
CREATE TABLE education.mint_failure_evidence (
 operation_id uuid PRIMARY KEY REFERENCES education.mint_reservations(operation_id),
 tx_hash text NOT NULL CHECK(tx_hash ~ '^0x[0-9a-f]{64}$'),
 block_hash text NOT NULL CHECK(block_hash ~ '^0x[0-9a-f]{64}$'),
 block_number bigint NOT NULL CHECK(block_number>=0),
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(tx_hash)
);
REVOKE ALL ON education.mint_failure_evidence FROM PUBLIC;
-- Only an independent verifier may register finalized failure evidence.
-- It must establish that no other signed transaction can mint this operation.
CREATE FUNCTION education.refund_failed_mint(p_operation uuid)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $refund$
DECLARE o education.nft_mint_outbox%ROWTYPE; r education.mint_reservations%ROWTYPE;
BEGIN
 SELECT * INTO STRICT o FROM education.nft_mint_outbox WHERE operation_id=p_operation FOR UPDATE;
 SELECT * INTO STRICT r FROM education.mint_reservations WHERE operation_id=p_operation FOR UPDATE;
 IF r.state='refunded' THEN RETURN; END IF;
 IF r.state<>'reserved' OR o.state NOT IN ('submitted','review') THEN RAISE EXCEPTION 'not refundable'; END IF;
 PERFORM operation_id FROM education.mint_failure_evidence WHERE operation_id=p_operation AND tx_hash=o.tx_hash FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'verified failure required'; END IF;
 UPDATE education.accounts SET xp=xp+r.price WHERE id=r.account_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'account missing'; END IF;
 UPDATE education.mint_reservations SET state='refunded' WHERE operation_id=p_operation;
 UPDATE education.nft_mint_outbox SET state='review' WHERE operation_id=p_operation;
END;
$refund$;
REVOKE ALL ON FUNCTION education.refund_failed_mint(uuid) FROM PUBLIC;
-- No worker grants until durable signing state and independent verification are integrated.
COMMIT;
