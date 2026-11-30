"use strict";
// Read-only evidence candidate. Never directly authorizes a refund.
// Durable store must freeze the operation, prohibit further signing/broadcast,
// and prove this is the sole signed transaction before registering evidence.
async function verifyFailedMint({provider,ethers,chainId,contractAddress,signerAddress,job}) {
 if (![16,19].includes(chainId) || job.chainId!==chainId ||
     BigInt((await provider.getNetwork()).chainId)!==BigInt(chainId)) throw Error("Wrong chain");
 if (!ethers.isAddress(contractAddress)||!ethers.isAddress(signerAddress)||!ethers.isAddress(job.recipient)||
     ![1,2,3].includes(job.tier)||!/^0x[0-9a-f]{64}$/.test(job.txHash)||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(job.operationId)) throw Error("Invalid job");
 const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.toLowerCase()===b.toLowerCase();
 const operation=ethers.zeroPadValue("0x"+job.operationId.replace(/-/g,""),32);
 const abi=["function mint(address,uint256,uint8,bytes32)","function usedOperation(bytes32) view returns(bool)"];
 const iface=new ethers.Interface(abi);
 const signed=ethers.Transaction.from(job.signedTransaction);
 const expected=iface.encodeFunctionData("mint",[job.recipient,BigInt(job.tokenId),job.tier,operation]);
 if (!same(signed.hash,job.txHash)||!same(signed.from,signerAddress)||!same(signed.to,contractAddress)||
     signed.chainId!==BigInt(chainId)||signed.data!==expected||signed.value!==0n) throw Error("Signed transaction mismatch");
 const [receipt,tx,finalized]=await Promise.all([provider.getTransactionReceipt(job.txHash),provider.getTransaction(job.txHash),provider.getBlock("finalized")]);
 if (!receipt||!tx||!finalized||receipt.status!==0||receipt.blockNumber>finalized.number) throw Error("No finalized failure");
 if (!same(receipt.hash,job.txHash)||!same(tx.hash,job.txHash)||!same(tx.blockHash,receipt.blockHash)||
     !same(tx.from,signerAddress)||!same(receipt.to,contractAddress)||!same(tx.to,contractAddress)||
     tx.chainId!==BigInt(chainId)||tx.nonce!==signed.nonce||tx.data!==expected||tx.value!==0n) throw Error("Failure receipt mismatch");
 const canonical=await provider.getBlock(receipt.blockNumber);
 if(!canonical||!same(canonical.hash,receipt.blockHash))throw Error("Noncanonical failure");
 const contract=new ethers.Contract(contractAddress,abi,provider);
 if(await contract.usedOperation(operation,{blockTag:finalized.number})!==false)throw Error("Operation already minted");
 if(await provider.getTransactionCount(signerAddress,finalized.number)<=signed.nonce)throw Error("Nonce not consumed");
 const check=await provider.getBlock(finalized.number);
 if(!check||!same(check.hash,finalized.hash))throw Error("Finality changed");
 return Object.freeze({operationId:job.operationId,txHash:job.txHash,blockHash:receipt.blockHash,blockNumber:receipt.blockNumber,chainId});
}
module.exports={verifyFailedMint};
