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
COMMIT;
