"use strict";
// Read-only verifier. Configuration and job must originate from trusted storage.
// Require an independently configured RPC and finalized block support; fail closed.
async function verifyMintReceipt({provider,ethers,contractAddress,chainId,job}) {
 if (![16,19].includes(chainId) || job.chainId!==chainId ||
     BigInt((await provider.getNetwork()).chainId)!==BigInt(chainId)) throw Error("Wrong chain");
 if (!ethers.isAddress(contractAddress) || !ethers.isAddress(job.recipient) ||
     job.recipient===ethers.ZeroAddress || ![1,2,3].includes(job.tier) ||
     !/^0x[0-9a-f]{64}$/.test(job.txHash) ||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(job.operationId)) throw Error("Invalid job");
 const same=(a,b)=>typeof a==="string" && typeof b==="string" && a.toLowerCase()===b.toLowerCase();
 const operation=ethers.zeroPadValue("0x"+job.operationId.replace(/-/g,""),32);
 const token=BigInt(job.tokenId);
 const abi=["function mint(address,uint256,uint8,bytes32)","function ownerOf(uint256) view returns(address)","function tier(uint256) view returns(uint8)","function usedOperation(bytes32) view returns(bool)","event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)"];
 const iface=new ethers.Interface(abi);
 const [receipt,tx,finalized]=await Promise.all([provider.getTransactionReceipt(job.txHash),provider.getTransaction(job.txHash),provider.getBlock("finalized")]);
 if (!receipt || !tx || !finalized || receipt.status!==1 || receipt.blockNumber>finalized.number) throw Error("Mint not finalized successfully");
 if (!same(receipt.hash,job.txHash) || !same(tx.hash,job.txHash) || !same(tx.blockHash,receipt.blockHash) ||
     !same(receipt.to,contractAddress) || !same(tx.to,contractAddress) || tx.chainId!==BigInt(chainId) ||
     tx.value!==0n || tx.data!==iface.encodeFunctionData("mint",[job.recipient,token,job.tier,operation])) throw Error("Transaction mismatch");
 const canonical=await provider.getBlock(receipt.blockNumber);
 if (!canonical || !same(canonical.hash,receipt.blockHash)) throw Error("Noncanonical receipt");
 const matches=receipt.logs.filter(log=>{
  if (!same(log.address,contractAddress)) return false;
  try {const e=iface.parseLog(log);return e?.name==="Transfer" && same(e.args[0],ethers.ZeroAddress) && same(e.args[1],job.recipient) && e.args[2]===token;} catch {return false;}
 });
 if(matches.length!==1) throw Error("Mint event mismatch");
 const contract=new ethers.Contract(contractAddress,abi,provider);
 const blockTag=finalized.number;
 const [owner,tier,used]=await Promise.all([contract.ownerOf(token,{blockTag}),contract.tier(token,{blockTag}),contract.usedOperation(operation,{blockTag})]);
 if(!same(owner,job.recipient) || tier!==BigInt(job.tier) || used!==true) throw Error("NFT state mismatch");
 const check=await provider.getBlock(blockTag);
 if(!check || !same(check.hash,finalized.hash)) throw Error("Finality changed");
 return Object.freeze({operationId:job.operationId,txHash:job.txHash,chainId,blockHash:receipt.blockHash,blockNumber:receipt.blockNumber});
}
module.exports={verifyMintReceipt};
