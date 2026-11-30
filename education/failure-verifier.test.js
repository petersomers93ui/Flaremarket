const assert=require("node:assert/strict");
const ethers=require("ethers");
const {verifyFailedMint}=require("./failure-verifier");
(async()=>{
 const wallet=ethers.Wallet.createRandom(), contractAddress="0x"+"2".repeat(40),recipient="0x"+"3".repeat(40),operationId="00000000-0000-0000-0000-000000000001";
 const iface=new ethers.Interface(["function mint(address,uint256,uint8,bytes32)"]);
 const data=iface.encodeFunctionData("mint",[recipient,1,1,ethers.zeroPadValue("0x"+operationId.replace(/-/g,""),32)]);
 const raw=await wallet.signTransaction({to:contractAddress,chainId:16,nonce:1,gasLimit:100000,gasPrice:1,value:0,data,type:0});
 const signed=ethers.Transaction.from(raw), hash=signed.hash, blockHash="0x"+"4".repeat(64);
 function fixture(){
 const receipt={hash,status:0,blockNumber:10,blockHash,to:contractAddress};
 const tx={hash,blockHash,to:contractAddress,from:wallet.address,chainId:16n,nonce:1,data,value:0n};
 const provider={getNetwork:async()=>({chainId:16n}),getTransactionReceipt:async()=>receipt,getTransaction:async()=>tx,getBlock:async n=>({number:n==="finalized"?12:n,hash:blockHash}),getTransactionCount:async()=>2,call:async()=>ethers.AbiCoder.defaultAbiCoder().encode(["bool"],[false])};
 return {receipt,tx,provider,args:{provider,ethers,chainId:16,contractAddress,signerAddress:wallet.address,job:{chainId:16,recipient,tier:1,tokenId:"1",operationId,txHash:hash,signedTransaction:raw}}};
 }
 const good=fixture();assert.equal((await verifyFailedMint(good.args)).txHash,hash);console.log("Finalized failure: PASS");
 for(const [name,mutate] of [
 ["successful receipt",f=>f.receipt.status=1],
 ["missing receipt",f=>f.provider.getTransactionReceipt=async()=>null],
 ["unfinalized receipt",f=>f.receipt.blockNumber=13],
 ["wrong chain",f=>f.provider.getNetwork=async()=>({chainId:19n})],
 ["wrong signer",f=>f.args.signerAddress=recipient],
 ["wrong recipient",f=>f.args.job.recipient=contractAddress],
 ["wrong token",f=>f.args.job.tokenId="2"],
 ["wrong hash",f=>f.args.job.txHash="0x"+"5".repeat(64)],
 ["noncanonical block",f=>f.receipt.blockHash="0x"+"6".repeat(64)],
 ["already minted",f=>f.provider.call=async()=>ethers.AbiCoder.defaultAbiCoder().encode(["bool"],[true])],
 ["unconsumed nonce",f=>f.provider.getTransactionCount=async()=>1],
 ["RPC outage",f=>f.provider.getTransactionReceipt=async()=>{throw Error("offline")}]
 ]){const f=fixture();mutate(f);await assert.rejects(verifyFailedMint(f.args));console.log(name+": PASS");}
})().catch(e=>{console.error(e);process.exitCode=1;});
