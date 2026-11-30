-- Apply after ledger.sql and nft-outbox.sql as migration administrator.
BEGIN;
CREATE ROLE edu_verifier NOLOGIN;
CREATE ROLE edu_award_worker NOLOGIN;
CREATE ROLE edu_mint_reader NOLOGIN;
GRANT USAGE ON SCHEMA education TO edu_verifier,edu_award_worker,edu_mint_reader;
GRANT INSERT ON education.verified_award_evidence TO edu_verifier;
-- Keep privileged writes inside the existing checked award function.
ALTER FUNCTION education.award(uuid,uuid,bigint) SECURITY DEFINER;
REVOKE ALL ON FUNCTION education.award(uuid,uuid,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION education.award(uuid,uuid,bigint) TO edu_award_worker;
GRANT SELECT ON education.nft_mint_outbox TO edu_mint_reader;
-- Function owner must be a dedicated non-login migration owner, not a superuser.
-- Provision distinct login identities externally; never grant multiple worker roles to one identity.
COMMIT;
