"use strict";
// Prototype: injected trusted store, signer and ethers v6 contract.
// Store must atomically claim a reserved operation, recheck consent, wallet,
// entitlement and price, and persist signed bytes before any broadcast.
// Use a dedicated MINTER_ROLE signer, never the admin or marketplace signer.
async function mintNext({store, signer, contract, provider, chainId, ethers}) {
 if (![16,19].includes(chainId)) throw Error("Unsupported chain");
 if (Number((await provider.getNetwork()).chainId)!==chainId) throw Error("Wrong chain");
 const address=await signer.getAddress();
 if (!await contract.hasRole(await contract.MINTER_ROLE(),address)) throw Error("Missing mint role");
 if (await contract.paused()) throw Error("Contract paused");
 // A single durable signer lease must serialize nonce allocation across workers.
 return store.withSignerLease(chainId,address,async(store)=>{
  const job=await store.claimAuthorizedReservation(chainId,await contract.getAddress());
  if (!job) return null;
  if (job.chainId!==chainId || ![1,2,3].includes(job.tier) ||
      !ethers.isAddress(job.recipient) || job.recipient===ethers.ZeroAddress ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(job.operationId))
    throw Error("Invalid mint job");
  const operation=ethers.zeroPadValue("0x"+job.operationId.replace(/-/g,""),32);
  if (job.signedTransaction) {
    const hash=ethers.keccak256(job.signedTransaction);
    const receipt=await provider.getTransactionReceipt(hash);
    if(receipt){
      // Submission acknowledgement only; independent verifier must settle.
      await store.markSubmitted(job.operationId,hash);
      return hash;
    }
  }
  if (await contract.usedOperation(operation)) {
    await store.flagReview(job.operationId,"Operation already used");
    return null;
  }
  // Reuse durable signed bytes after a crash; never allocate a replacement nonce blindly.
  let raw=job.signedTransaction;
  if (!raw) {
    const request=await contract.connect(signer).mint.populateTransaction(job.recipient,BigInt(job.tokenId),job.tier,operation);
    const populated=await signer.populateTransaction({...request,chainId,value:0n});
    raw=await signer.signTransaction(populated);
    await store.persistSignedTransaction(job.operationId,raw,ethers.keccak256(raw));
  }
  const tx=ethers.Transaction.from(raw);
  const expected=contract.interface.encodeFunctionData("mint",[job.recipient,BigInt(job.tokenId),job.tier,operation]);
  if (tx.chainId!==BigInt(chainId) || tx.from?.toLowerCase()!==address.toLowerCase() ||
      tx.to?.toLowerCase()!==(await contract.getAddress()).toLowerCase() ||
      tx.data!==expected || tx.value!==0n) throw Error("Signed transaction mismatch");
  try {
    const sent=await provider.broadcastTransaction(raw);
    if (sent.hash!==ethers.keccak256(raw)) throw Error("Broadcast hash mismatch");
    await store.markSubmitted(job.operationId,sent.hash);
    return sent.hash;
  } catch(error) {
    // Broadcast errors can be ambiguous; retain reservation and signed bytes.
    await store.flagReview(job.operationId,"Broadcast requires reconciliation");
    throw error;
  }
 });
}
module.exports={mintNext};
