DO $test$
BEGIN
 IF NOT has_function_privilege('edu_settlement_worker','education.confirm_mint(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'missing settlement grant'; END IF;
 IF has_function_privilege('edu_receipt_verifier','education.confirm_mint(uuid,text)','EXECUTE') OR has_function_privilege('edu_freeze_worker','education.confirm_mint(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'settlement bypass'; END IF;
 IF has_function_privilege('edu_settlement_worker','education.confirm_mint_internal(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'internal bypass'; END IF;
 IF has_table_privilege('edu_settlement_worker','education.mint_success_evidence','INSERT') OR has_table_privilege('edu_settlement_worker','education.mint_failure_evidence','INSERT') THEN RAISE EXCEPTION 'self attestation'; END IF;
 IF NOT has_table_privilege('edu_receipt_verifier','education.mint_success_evidence','INSERT') THEN RAISE EXCEPTION 'missing verifier grant'; END IF;
 IF has_column_privilege('edu_receipt_verifier','education.accounts','xp','UPDATE') OR has_column_privilege('edu_settlement_worker','education.accounts','xp','UPDATE') THEN RAISE EXCEPTION 'direct XP write'; END IF;
 IF has_function_privilege('edu_settlement_worker','education.refund_failed_mint(uuid)','EXECUTE') OR has_function_privilege('edu_receipt_verifier','education.refund_failed_mint(uuid)','EXECUTE') OR has_function_privilege('edu_freeze_worker','education.refund_failed_mint(uuid)','EXECUTE') THEN RAISE EXCEPTION 'refund enabled'; END IF;
 IF has_function_privilege('edu_receipt_verifier','education.freeze_mint(uuid)','EXECUTE') THEN RAISE EXCEPTION 'freeze bypass'; END IF;
 RAISE NOTICE 'Settlement role privilege isolation: PASS';
END;
$test$;
SET ROLE edu_settlement_worker;
DO $test$
BEGIN
 BEGIN
  PERFORM education.confirm_mint('00000000-0000-0000-0000-000000000005', '0x'||repeat('3',64));
  RAISE EXCEPTION 'accepted missing evidence';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'unambiguous success evidence required' THEN RAISE; END IF;
 END;
 RAISE NOTICE 'Missing evidence rejected: PASS';
END;
$test$;
RESET ROLE;

SET ROLE edu_freeze_worker;
SELECT education.freeze_mint('00000000-0000-0000-0000-000000000005');
RESET ROLE;
DO $freeze_test$
DECLARE q text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM education.nft_mint_outbox WHERE operation_id='00000000-0000-0000-0000-000000000005' AND signing_frozen AND state='review') THEN RAISE EXCEPTION 'freeze missing'; END IF;
 FOREACH q IN ARRAY ARRAY['signing_frozen=false','state=''pending''','signed_transaction=''0xabcd''','tx_hash=''0x''||repeat(''4'',64)'] LOOP
 BEGIN
 EXECUTE 'UPDATE education.nft_mint_outbox SET '||q||' WHERE operation_id=''00000000-0000-0000-0000-000000000005''';
 RAISE EXCEPTION 'freeze bypass';
 EXCEPTION WHEN raise_exception THEN
 IF SQLERRM <> 'mint signing permanently frozen' THEN RAISE; END IF;
 END;
 END LOOP;
 RAISE NOTICE 'Signing freeze mutation protection: PASS';
END;
$freeze_test$;
