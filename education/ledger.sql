-- PostgreSQL reference migration. Apply as a dedicated non-login owner.
-- Trusted authenticated backend only; never expose database credentials to clients.
BEGIN;
CREATE SCHEMA education;
REVOKE ALL ON SCHEMA education FROM PUBLIC;
CREATE TABLE education.accounts (
 id uuid PRIMARY KEY, enabled boolean NOT NULL DEFAULT false,
 xp bigint NOT NULL DEFAULT 0 CHECK (xp >= 0)
);
CREATE TABLE education.guardian_verifications (
 id uuid PRIMARY KEY,
 guardian_ref uuid NOT NULL,
 child_id uuid NOT NULL REFERENCES education.accounts,
 provider text NOT NULL CHECK (length(provider)>0),
 provider_event_ref text NOT NULL CHECK (length(provider_event_ref)>0),
 identity_verified boolean NOT NULL CHECK (identity_verified),
 adult_verified boolean NOT NULL CHECK (adult_verified),
 authority_verified boolean NOT NULL CHECK (authority_verified),
 verified_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK (expires_at>verified_at),
 revoked_at timestamptz,
 UNIQUE(provider,provider_event_ref),
 UNIQUE(id,child_id)
);
CREATE TABLE education.consent (
 account_id uuid PRIMARY KEY REFERENCES education.accounts,
 verified_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK (expires_at > verified_at),
 revoked_at timestamptz,
 evidence_ref uuid NOT NULL UNIQUE,
 FOREIGN KEY (evidence_ref,account_id) REFERENCES education.guardian_verifications(id,child_id)
);
CREATE FUNCTION education.has_consent(p_account uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT EXISTS (SELECT 1 FROM education.consent c JOIN education.guardian_verifications g
 ON g.id=c.evidence_ref AND g.child_id=c.account_id WHERE c.account_id=p_account
 AND c.verified_at>=g.verified_at AND c.verified_at<=clock_timestamp()
 AND c.expires_at>clock_timestamp() AND c.revoked_at IS NULL
 AND g.verified_at<=clock_timestamp() AND g.expires_at>clock_timestamp() AND g.revoked_at IS NULL)
$$;
CREATE TABLE education.collectibles (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES education.accounts,
 tier text NOT NULL CHECK (tier IN ('education-1','education-2','education-3')),
 version bigint NOT NULL DEFAULT 0 CHECK (version >= 0)
);
-- Only a separately authorized evidence verifier may register approved events.
CREATE TABLE education.verified_award_evidence (
 id uuid PRIMARY KEY, account_id uuid NOT NULL REFERENCES education.accounts,
 amount bigint NOT NULL CHECK (amount > 0),
 provider text NOT NULL CHECK (length(provider)>0),
 event_ref text NOT NULL CHECK (length(event_ref)>0),
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 revoked_at timestamptz,
 UNIQUE(provider,event_ref), UNIQUE(id,account_id,amount)
);
CREATE TABLE education.awards (
 evidence_id uuid PRIMARY KEY, account_id uuid NOT NULL REFERENCES education.accounts,
 amount bigint NOT NULL CHECK (amount > 0), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (evidence_id,account_id,amount) REFERENCES education.verified_award_evidence(id,account_id,amount)
);
CREATE TABLE education.listings (
 id uuid PRIMARY KEY, item_id uuid NOT NULL REFERENCES education.collectibles,
 seller_id uuid NOT NULL REFERENCES education.accounts,
 item_version bigint NOT NULL, price bigint NOT NULL CHECK (price >= 0),
 expires_at timestamptz NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX one_active_listing ON education.listings(item_id) WHERE active;
CREATE TABLE education.sales (
 request_id uuid PRIMARY KEY, listing_id uuid UNIQUE NOT NULL REFERENCES education.listings,
 buyer_id uuid NOT NULL REFERENCES education.accounts,
 seller_id uuid NOT NULL REFERENCES education.accounts,
 item_id uuid NOT NULL REFERENCES education.collectibles,
 price bigint NOT NULL CHECK (price >= 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION education.award(p_evidence uuid,p_account uuid,p_amount bigint)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
 IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'invalid award'; END IF;
 PERFORM id FROM education.accounts WHERE id=p_account FOR UPDATE;
 PERFORM account_id FROM education.consent WHERE account_id=p_account FOR UPDATE;
 PERFORM id FROM education.guardian_verifications WHERE child_id=p_account ORDER BY id FOR UPDATE;
 IF NOT education.has_consent(p_account) THEN RAISE EXCEPTION 'consent required'; END IF;
 IF EXISTS (SELECT 1 FROM education.awards WHERE evidence_id=p_evidence) THEN RAISE EXCEPTION 'duplicate key: evidence already used'; END IF;
 PERFORM id FROM education.verified_award_evidence
 WHERE id=p_evidence AND account_id=p_account AND amount=p_amount
 AND verified_at<=clock_timestamp() AND revoked_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unverified evidence'; END IF;
 INSERT INTO education.awards(evidence_id,account_id,amount) VALUES(p_evidence,p_account,p_amount);
 UPDATE education.accounts SET xp=xp+p_amount WHERE id=p_account AND enabled;
 IF NOT FOUND THEN RAISE EXCEPTION 'account unavailable'; END IF;
END $$;
CREATE FUNCTION education.purchase(p_request uuid,p_listing uuid,p_buyer uuid,p_expected_price bigint)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE l education.listings%ROWTYPE; c education.collectibles%ROWTYPE; s education.sales%ROWTYPE;
BEGIN
 -- Serialize duplicate requests; unique constraints remain the final guard.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 SELECT * INTO s FROM education.sales WHERE request_id=p_request;
 IF FOUND THEN
  IF s.listing_id IS DISTINCT FROM p_listing OR s.buyer_id IS DISTINCT FROM p_buyer OR s.price IS DISTINCT FROM p_expected_price THEN
   RAISE EXCEPTION 'request mismatch';
  END IF;
  RETURN;
 END IF;
 SELECT * INTO STRICT l FROM education.listings WHERE id=p_listing FOR UPDATE;
 IF NOT l.active OR l.expires_at <= clock_timestamp() OR l.seller_id=p_buyer OR l.price IS DISTINCT FROM p_expected_price THEN
  RAISE EXCEPTION 'listing unavailable';
 END IF;
 SELECT * INTO STRICT c FROM education.collectibles WHERE id=l.item_id FOR UPDATE;
 IF c.owner_id<>l.seller_id OR c.version<>l.item_version THEN RAISE EXCEPTION 'stale listing'; END IF;
 -- Deterministic account lock ordering prevents opposing purchases deadlocking.
 PERFORM id FROM education.accounts WHERE id IN (p_buyer,l.seller_id) ORDER BY id FOR UPDATE;
 PERFORM account_id FROM education.consent WHERE account_id IN (p_buyer,l.seller_id) ORDER BY account_id FOR UPDATE;
 PERFORM id FROM education.guardian_verifications WHERE child_id IN (p_buyer,l.seller_id) ORDER BY id FOR UPDATE;
 IF NOT education.has_consent(p_buyer) OR NOT education.has_consent(l.seller_id) THEN RAISE EXCEPTION 'consent required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM education.accounts WHERE id=l.seller_id AND enabled) THEN RAISE EXCEPTION 'seller unavailable'; END IF;
 UPDATE education.accounts SET xp=xp-l.price WHERE id=p_buyer AND enabled AND xp>=l.price;
 IF NOT FOUND THEN RAISE EXCEPTION 'buyer unavailable or insufficient XP'; END IF;
 UPDATE education.accounts SET xp=xp+l.price WHERE id=l.seller_id;
 UPDATE education.collectibles SET owner_id=p_buyer,version=version+1 WHERE id=l.item_id;
 UPDATE education.listings SET active=false WHERE id=p_listing;
 INSERT INTO education.sales(request_id,listing_id,buyer_id,seller_id,item_id,price)
 VALUES(p_request,p_listing,p_buyer,l.seller_id,l.item_id,l.price);
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA education FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA education FROM PUBLIC;
COMMIT;
-- Deployment must bind authenticated actor IDs server-side, verify award evidence,
-- enforce parental consent, rate limits and seller-authorized listing creation.
-- No direct client writes, cash conversion, blockchain bridge or external NFT transfer.
-- Tier identifiers are placeholders pending approved names.
