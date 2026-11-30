-- Prototype reservation ledger. Apply after nft-outbox.sql.
-- Only trusted internal workers may call these functions; no public grants.
BEGIN;
CREATE TABLE education.mint_reservations (
 operation_id uuid PRIMARY KEY REFERENCES education.nft_mint_outbox(operation_id),
 account_id uuid NOT NULL REFERENCES education.accounts(id),
 price bigint NOT NULL CHECK(price>=0),
 state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','settled','refunded'))
);
REVOKE ALL ON education.mint_reservations FROM PUBLIC;
CREATE FUNCTION education.reserve_mint(p_operation uuid,p_account uuid,p_price bigint)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $reserve$
DECLARE o education.nft_mint_outbox%ROWTYPE; r education.mint_reservations%ROWTYPE;
BEGIN
 IF p_price IS NULL OR p_price<0 THEN RAISE EXCEPTION 'invalid price'; END IF;
 SELECT * INTO STRICT o FROM education.nft_mint_outbox WHERE operation_id=p_operation FOR UPDATE;
 SELECT * INTO r FROM education.mint_reservations WHERE operation_id=p_operation;
 IF FOUND THEN
  IF r.account_id<>p_account OR r.price<>p_price THEN RAISE EXCEPTION 'reservation mismatch'; END IF;
  RETURN;
 END IF;
 IF o.state<>'pending' THEN RAISE EXCEPTION 'not pending'; END IF;
 PERFORM id FROM education.collectibles WHERE id=o.collectible_id AND owner_id=p_account AND tier='education-'||o.tier::text FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'collectible mismatch'; END IF;
 PERFORM id FROM education.accounts WHERE id=p_account FOR UPDATE;
 PERFORM account_id FROM education.consent WHERE account_id=p_account FOR UPDATE;
 PERFORM id FROM education.guardian_verifications WHERE child_id=p_account ORDER BY id FOR UPDATE;
 IF NOT education.has_consent(p_account) THEN RAISE EXCEPTION 'consent required'; END IF;
 UPDATE education.accounts SET xp=xp-p_price WHERE id=p_account AND enabled AND xp>=p_price;
 IF NOT FOUND THEN RAISE EXCEPTION 'insufficient XP or disabled account'; END IF;
 INSERT INTO education.mint_reservations(operation_id,account_id,price) VALUES(p_operation,p_account,p_price);
END;
$reserve$;
-- Confirmation is an internal attestation boundary, not an RPC verifier.
-- Caller must independently verify chain, contract, finality, operation, token and recipient.
CREATE FUNCTION education.confirm_mint(p_operation uuid,p_hash text)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $confirm$
DECLARE o education.nft_mint_outbox%ROWTYPE; r education.mint_reservations%ROWTYPE;
BEGIN
 SELECT * INTO STRICT o FROM education.nft_mint_outbox WHERE operation_id=p_operation FOR UPDATE;
 SELECT * INTO STRICT r FROM education.mint_reservations WHERE operation_id=p_operation FOR UPDATE;
 IF p_hash IS NULL OR p_hash IS DISTINCT FROM o.tx_hash THEN RAISE EXCEPTION 'transaction mismatch'; END IF;
 IF o.state='confirmed' AND r.state='settled' THEN RETURN; END IF;
 IF o.state<>'submitted' OR r.state<>'reserved' THEN RAISE EXCEPTION 'invalid settlement state'; END IF;
 UPDATE education.nft_mint_outbox SET state='confirmed' WHERE operation_id=p_operation;
 UPDATE education.mint_reservations SET state='settled' WHERE operation_id=p_operation;
END;
$confirm$;
REVOKE ALL ON FUNCTION education.reserve_mint(uuid,uuid,bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION education.confirm_mint(uuid,text) FROM PUBLIC;
-- No automatic refund: an ambiguous broadcast must be reconciled before releasing XP.
COMMIT;
