"use strict";
// Dedicated internal pool only. Requires separately provisioned restricted database grants.
function createMintStore(pool) {
 return {
 async withSignerLease(chain,address,work) {
  const client=await pool.connect();
  let locked=false;
  try {
   // Global chain lease also serializes competing signers for this queue.
   await client.query("SELECT pg_advisory_lock(81462,$1::integer)",[chain]);locked=true;
   const store={
    async claimAuthorizedReservation(chainId,contractAddress) {
     if(chainId!==chain)throw Error("Lease mismatch");
     const {rows}=await client.query(`SELECT o.operation_id AS "operationId",o.chain_id AS "chainId",o.token_id::text AS "tokenId",o.recipient,o.tier,o.signed_transaction AS "signedTransaction"
      FROM education.nft_mint_outbox o JOIN education.mint_reservations r USING(operation_id)
      JOIN education.mint_authorizations a USING(operation_id)
      JOIN education.accounts u ON u.id=r.account_id
      JOIN education.collectibles c ON c.id=o.collectible_id
      WHERE o.chain_id=$1 AND o.state='pending' AND NOT o.signing_frozen AND r.state='reserved' AND u.enabled
      AND c.owner_id=r.account_id AND c.tier='education-'||o.tier::text
      AND a.recipient=o.recipient AND a.contract_address=$2 AND o.contract_address=$2
      AND a.revoked_at IS NULL AND a.expires_at>clock_timestamp() AND education.has_consent(r.account_id)
      ORDER BY o.created_at,o.operation_id LIMIT 1`,[chainId,contractAddress.toLowerCase()]);
     return rows[0]||null;
    },
    async persistSignedTransaction(id,raw,hash) {
     const r=await client.query("UPDATE education.nft_mint_outbox SET signed_transaction=$2,tx_hash=$3 WHERE operation_id=$1 AND chain_id=$4 AND state='pending' AND NOT signing_frozen AND signed_transaction IS NULL",[id,raw,hash,chain]);
     if(r.rowCount!==1)throw Error("Signed transaction persistence failed");
    },
    async markSubmitted(id,hash) {
     const r=await client.query("UPDATE education.nft_mint_outbox SET state='submitted' WHERE operation_id=$1 AND chain_id=$3 AND state='pending' AND NOT signing_frozen AND tx_hash=$2 AND signed_transaction IS NOT NULL",[id,hash,chain]);
     if(r.rowCount!==1)throw Error("Submission state mismatch");
    },
    async flagReview(id,reason) {
     await client.query("UPDATE education.nft_mint_outbox SET state='review',review_reason=$2 WHERE operation_id=$1 AND chain_id=$3 AND state IN ('pending','submitted')",[id,reason,chain]);
    }
   };
   return await work(store);
  } finally {
   // Destroy session rather than return a potentially locked connection.
   client.release(true);
  }
 }
 };
}
module.exports={createMintStore};
