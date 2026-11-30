-- Apply after mint-durable.sql as migration administrator.
BEGIN;
CREATE ROLE edu_settlement_owner NOLOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB;
CREATE ROLE edu_receipt_verifier NOLOGIN;
CREATE ROLE edu_settlement_worker NOLOGIN;
GRANT USAGE ON SCHEMA education TO edu_settlement_owner,edu_receipt_verifier,edu_settlement_worker;
CREATE TABLE education.mint_success_evidence (
 operation_id uuid PRIMARY KEY REFERENCES education.mint_reservations(operation_id),
 tx_hash text NOT NULL UNIQUE CHECK(tx_hash ~ '^0x[0-9a-f]{64}$'),
 block_hash text NOT NULL CHECK(block_hash ~ '^0x[0-9a-f]{64}$'),
 block_number bigint NOT NULL CHECK(block_number>=0)
);
REVOKE ALL ON education.mint_success_evidence FROM PUBLIC;
GRANT INSERT ON education.mint_success_evidence,education.mint_failure_evidence TO edu_receipt_verifier;
GRANT SELECT ON education.nft_mint_outbox,education.mint_reservations TO edu_receipt_verifier;
GRANT SELECT ON education.nft_mint_outbox,education.mint_reservations,education.accounts,education.mint_success_evidence,education.mint_failure_evidence TO edu_settlement_owner;
GRANT UPDATE(state) ON education.nft_mint_outbox,education.mint_reservations TO edu_settlement_owner;
GRANT UPDATE(xp) ON education.accounts TO edu_settlement_owner;
-- Row locks on evidence require UPDATE privilege on at least one column.
GRANT UPDATE(block_number) ON education.mint_failure_evidence TO edu_settlement_owner;
ALTER FUNCTION education.confirm_mint(uuid,text) RENAME TO confirm_mint_internal;
ALTER FUNCTION education.confirm_mint_internal(uuid,text) OWNER TO edu_settlement_owner;
ALTER FUNCTION education.refund_failed_mint(uuid) OWNER TO edu_settlement_owner;
ALTER FUNCTION education.refund_failed_mint(uuid) SECURITY DEFINER;
CREATE FUNCTION education.confirm_mint(p_operation uuid,p_hash text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $verified$
BEGIN
 PERFORM operation_id FROM education.nft_mint_outbox WHERE operation_id=p_operation FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM education.mint_success_evidence WHERE operation_id=p_operation AND tx_hash=p_hash)
 OR EXISTS(SELECT 1 FROM education.mint_failure_evidence WHERE operation_id=p_operation)
 THEN RAISE EXCEPTION 'unambiguous success evidence required'; END IF;
 PERFORM education.confirm_mint_internal(p_operation,p_hash);
END;
$verified$;
ALTER FUNCTION education.confirm_mint(uuid,text) OWNER TO edu_settlement_owner;
REVOKE ALL ON FUNCTION education.confirm_mint(uuid,text),education.confirm_mint_internal(uuid,text),education.refund_failed_mint(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION education.confirm_mint(uuid,text) TO edu_settlement_worker;
-- Refund execution remains disabled until signing freeze and conflicting evidence checks are integrated.
COMMIT;
