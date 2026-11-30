-- Apply after settlement-roles.sql. Refund execution remains disabled.
BEGIN;
ALTER TABLE education.nft_mint_outbox ADD COLUMN signing_frozen boolean NOT NULL DEFAULT false;
CREATE FUNCTION education.guard_frozen_mint() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $guard$
BEGIN
 IF OLD.signing_frozen AND (NOT NEW.signing_frozen OR NEW.signed_transaction IS DISTINCT FROM OLD.signed_transaction OR NEW.tx_hash IS DISTINCT FROM OLD.tx_hash OR NEW.state IN ('pending','submitted') OR NEW.chain_id IS DISTINCT FROM OLD.chain_id OR NEW.recipient IS DISTINCT FROM OLD.recipient OR NEW.token_id IS DISTINCT FROM OLD.token_id OR NEW.contract_address IS DISTINCT FROM OLD.contract_address OR NEW.tier IS DISTINCT FROM OLD.tier) THEN
 RAISE EXCEPTION 'mint signing permanently frozen';
 END IF;
 RETURN NEW;
END;
$guard$;
CREATE TRIGGER guard_frozen_mint BEFORE UPDATE ON education.nft_mint_outbox FOR EACH ROW EXECUTE FUNCTION education.guard_frozen_mint();
CREATE ROLE edu_freeze_worker NOLOGIN;
GRANT USAGE ON SCHEMA education TO edu_freeze_worker;
GRANT UPDATE(signing_frozen) ON education.nft_mint_outbox TO edu_settlement_owner;
CREATE FUNCTION education.freeze_mint(p_operation uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $freeze$
DECLARE c integer;
BEGIN
 SELECT chain_id INTO STRICT c FROM education.nft_mint_outbox WHERE operation_id=p_operation;
 PERFORM pg_advisory_xact_lock(81462,c);
 UPDATE education.nft_mint_outbox SET signing_frozen=true,state='review'
 WHERE operation_id=p_operation AND state IN ('pending','submitted','review') AND signed_transaction IS NOT NULL AND tx_hash IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'not eligible for freeze'; END IF;
END;
$freeze$;
ALTER FUNCTION education.freeze_mint(uuid) OWNER TO edu_settlement_owner;
REVOKE ALL ON FUNCTION education.freeze_mint(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION education.freeze_mint(uuid) TO edu_freeze_worker;
-- Do not enable refunds until independent evidence and exclusive signer controls are tested.
-- Serialize evidence insertion with settlement on the same operation.
CREATE FUNCTION education.guard_mint_evidence() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $evidence$
DECLARE o education.nft_mint_outbox%ROWTYPE; s text;
BEGIN
 SELECT * INTO STRICT o FROM education.nft_mint_outbox WHERE operation_id=NEW.operation_id FOR UPDATE;
 SELECT state INTO STRICT s FROM education.mint_reservations WHERE operation_id=NEW.operation_id FOR UPDATE;
 IF s<>'reserved' OR o.tx_hash IS DISTINCT FROM NEW.tx_hash THEN RAISE EXCEPTION 'evidence does not match active reservation'; END IF;
 IF TG_TABLE_NAME='mint_failure_evidence' THEN
 IF NOT o.signing_frozen OR EXISTS(SELECT 1 FROM education.mint_success_evidence WHERE operation_id=NEW.operation_id) THEN RAISE EXCEPTION 'freeze and unambiguous failure required'; END IF;
 ELSE
 IF EXISTS(SELECT 1 FROM education.mint_failure_evidence WHERE operation_id=NEW.operation_id) THEN RAISE EXCEPTION 'conflicting evidence'; END IF;
 END IF;
 RETURN NEW;
END;
$evidence$;
ALTER FUNCTION education.guard_mint_evidence() OWNER TO edu_settlement_owner;
REVOKE ALL ON FUNCTION education.guard_mint_evidence() FROM PUBLIC;
CREATE TRIGGER guard_failure_evidence BEFORE INSERT ON education.mint_failure_evidence FOR EACH ROW EXECUTE FUNCTION education.guard_mint_evidence();
CREATE TRIGGER guard_success_evidence BEFORE INSERT ON education.mint_success_evidence FOR EACH ROW EXECUTE FUNCTION education.guard_mint_evidence();
CREATE OR REPLACE FUNCTION education.refund_failed_mint(p_operation uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $refund$
DECLARE o education.nft_mint_outbox%ROWTYPE; r education.mint_reservations%ROWTYPE;
BEGIN
 SELECT * INTO STRICT o FROM education.nft_mint_outbox WHERE operation_id=p_operation FOR UPDATE;
 SELECT * INTO STRICT r FROM education.mint_reservations WHERE operation_id=p_operation FOR UPDATE;
 IF r.state='refunded' THEN RETURN; END IF;
 IF r.state<>'reserved' OR o.state<>'review' OR NOT o.signing_frozen OR o.signed_transaction IS NULL OR o.tx_hash IS NULL THEN RAISE EXCEPTION 'frozen reservation required'; END IF;
 IF EXISTS(SELECT 1 FROM education.mint_success_evidence WHERE operation_id=p_operation) OR NOT EXISTS(SELECT 1 FROM education.mint_failure_evidence WHERE operation_id=p_operation AND tx_hash=o.tx_hash) THEN RAISE EXCEPTION 'unambiguous verified failure required'; END IF;
 UPDATE education.accounts SET xp=xp+r.price WHERE id=r.account_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'account missing'; END IF;
 UPDATE education.mint_reservations SET state='refunded' WHERE operation_id=p_operation;
END;
$refund$;
REVOKE ALL ON FUNCTION education.refund_failed_mint(uuid) FROM PUBLIC;
-- No execution grants: exclusive signer and independent RPC still required.
COMMIT;
