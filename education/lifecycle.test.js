const {ethers}=require("hardhat");
const {expect}=require("chai");
const {Pool}=require("pg");
const {createMintStore}=require("../mint-store");
const {mintNext}=require("../mint-worker");
const {verifyMintReceipt}=require("../receipt-verifier");
describe("Database and blockchain lifecycle",function(){
 it("reserves once, mints once and settles independently",async function(){
 const pool=new Pool();
 try{
 const [admin,alice]=await ethers.getSigners();
 const signer=ethers.Wallet.createRandom().connect(ethers.provider);
 await (await admin.sendTransaction({to:signer.address,value:ethers.parseEther("1")})).wait();
 const contract=await ethers.deployContract("EducationalCollectible",[admin.address]);await contract.waitForDeployment();
 await contract.grantRole(await contract.MINTER_ROLE(),signer.address);await contract.unpause();
 const a="00000000-0000-0000-0000-000000000001",g="00000000-0000-0000-0000-000000000002",v="00000000-0000-0000-0000-000000000003",item="00000000-0000-0000-0000-000000000004",op="00000000-0000-0000-0000-000000000005";
 const recipient=alice.address.toLowerCase(),address=(await contract.getAddress()).toLowerCase();
 await pool.query("INSERT INTO education.accounts VALUES($1,true,100)",[a]);
 await pool.query("INSERT INTO education.guardian_verifications VALUES($1,$2,$3,'test','event',true,true,true,now()-interval '1 day',now()+interval '1 day',NULL)",[v,g,a]);
 await pool.query("INSERT INTO education.consent VALUES($1,now(),now()+interval '1 day',NULL,$2)",[a,v]);
 await pool.query("INSERT INTO education.collectibles(id,owner_id,tier) VALUES($1,$2,'education-1')",[item,a]);
 await pool.query("INSERT INTO education.nft_mint_outbox(operation_id,collectible_id,token_id,chain_id,recipient,tier,contract_address) VALUES($1,$2,1,16,$3,1,$4)",[op,item,recipient,address]);
 for(let i=0;i<2;i++)await pool.query("SELECT education.reserve_mint($1,$2,25)",[op,a]);
 await pool.query("INSERT INTO education.mint_authorizations(operation_id,recipient,contract_address,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[op,recipient,address]);
 const args={store:createMintStore(pool),signer,contract,provider:ethers.provider,chainId:16,ethers};
 const child=require("child_process").fork(require.resolve("../lifecycle-crash-child"),[],{env:{...process.env,TEST_SIGNER_KEY:signer.privateKey,TEST_CONTRACT:address}});
 const exited=new Promise(resolve=>child.once("exit",(code,signal)=>resolve({code,signal})));
 let accepted;
 try{
 accepted=await new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error("Crash checkpoint timeout")),15000);
 child.once("message",m=>{clearTimeout(timer);resolve(m.hash);});
 child.once("exit",()=>{clearTimeout(timer);reject(Error("Worker exited before checkpoint"));});
 });
 }finally{child.kill("SIGKILL");}
 expect((await exited).signal).to.equal("SIGKILL");
 const before=(await pool.query("SELECT state,tx_hash,signed_transaction FROM education.nft_mint_outbox WHERE operation_id=$1",[op])).rows[0];
 expect(before.state).to.equal("pending");
 expect(before.tx_hash).to.equal(accepted);
 expect(ethers.keccak256(before.signed_transaction)).to.equal(accepted);
 expect((await ethers.provider.getTransactionReceipt(accepted)).status).to.equal(1);
 const hash=await mintNext(args);
 expect(hash).to.equal(accepted);
 console.log("Combined SIGKILL after broadcast and restart: PASS");
 const evidence=await verifyMintReceipt({provider:ethers.provider,ethers,contractAddress:address,chainId:16,job:{operationId:op,chainId:16,recipient,tier:1,tokenId:"1",txHash:hash}});
 // Simulate inconsistent RPC responses without changing the actual chain.
 const verifyArgs={provider:ethers.provider,ethers,contractAddress:address,chainId:16,job:{operationId:op,chainId:16,recipient,tier:1,tokenId:"1",txHash:hash}};
 const reject=async(overrides)=>{
 const provider=new Proxy(ethers.provider,{get(target,key){if(key in overrides)return overrides[key];const v=Reflect.get(target,key,target);return typeof v==="function"?v.bind(target):v;}});
 let rejected=false;try{await verifyMintReceipt({...verifyArgs,provider});}catch{rejected=true;}expect(rejected).to.equal(true);
 };
 await reject({getTransactionReceipt:async()=>null});
 await reject({getTransactionReceipt:async()=>{throw Error("RPC offline");}});
 await reject({getBlock:async(tag)=>{const b=await ethers.provider.getBlock(tag);return tag==="finalized"?{number:0,hash:b.hash}:b;}});
 await reject({getBlock:async(tag)=>{const b=await ethers.provider.getBlock(tag);return tag===evidence.blockNumber?{number:b.number,hash:"0x"+"f".repeat(64)}:b;}});
 console.log("RPC outage, missing receipt, unfinalized and noncanonical block rejection: PASS");
 const c=await pool.connect();
 try{
 await c.query("SET ROLE edu_receipt_verifier");
 await c.query("INSERT INTO education.mint_success_evidence(operation_id,tx_hash,block_hash,block_number) VALUES($1,$2,$3,$4)",[op,hash,evidence.blockHash,evidence.blockNumber]);
 await c.query("RESET ROLE");
 await c.query("SET ROLE edu_settlement_worker");
 for(let i=0;i<2;i++)await c.query("SELECT education.confirm_mint($1,$2)",[op,hash]);
 }finally{c.release(true);}
 expect(await mintNext(args)).to.equal(null);
 expect(await contract.balanceOf(recipient)).to.equal(1n);
 expect((await pool.query("SELECT xp FROM education.accounts WHERE id=$1",[a])).rows[0].xp).to.equal("75");
 expect((await pool.query("SELECT state FROM education.mint_reservations WHERE operation_id=$1",[op])).rows[0].state).to.equal("settled");

// Second operation: reserve XP, persist a real signed transaction, then force a revert.
 const item2="00000000-0000-0000-0000-000000000006",op2="00000000-0000-0000-0000-000000000007";
 await pool.query("INSERT INTO education.collectibles(id,owner_id,tier) VALUES($1,$2,'education-1')",[item2,a]);
 await pool.query("INSERT INTO education.nft_mint_outbox(operation_id,collectible_id,token_id,chain_id,recipient,tier,contract_address) VALUES($1,$2,2,16,$3,1,$4)",[op2,item2,recipient,address]);
 await pool.query("SELECT education.reserve_mint($1,$2,25)",[op2,a]);
 await pool.query("INSERT INTO education.mint_authorizations(operation_id,recipient,contract_address,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[op2,recipient,address]);
 const operation=ethers.zeroPadValue("0x"+op2.replace(/-/g,""),32);
 const raw=await signer.signTransaction({to:address,data:contract.interface.encodeFunctionData("mint",[recipient,2,1,operation]),chainId:16,nonce:await signer.getNonce("pending"),gasLimit:500000,gasPrice:10000000000n,type:0,value:0});
 const failedHash=ethers.keccak256(raw);
 await args.store.withSignerLease(16,signer.address,async s=>{await s.persistSignedTransaction(op2,raw,failedHash);});
 await contract.pause();
 try{await ethers.provider.broadcastTransaction(raw);}catch(e){if(!(await ethers.provider.getTransactionReceipt(failedHash)))throw e;}
 const receipt=await ethers.provider.getTransactionReceipt(failedHash);
 expect(receipt.status).to.equal(0);
 await pool.query("SELECT education.freeze_mint($1)",[op2]);
 const {verifyFailedMint}=require("../failure-verifier");
 const failure=await verifyFailedMint({provider:ethers.provider,ethers,chainId:16,contractAddress:address,signerAddress:signer.address,job:{operationId:op2,chainId:16,recipient,tier:1,tokenId:"2",txHash:failedHash,signedTransaction:raw}});
 const verifier=await pool.connect();
 try{
 await verifier.query("SET ROLE edu_receipt_verifier");
 await verifier.query("INSERT INTO education.mint_failure_evidence(operation_id,tx_hash,block_hash,block_number) VALUES($1,$2,$3,$4)",[op2,failedHash,failure.blockHash,failure.blockNumber]);
 }finally{verifier.release(true);}
 // Test administrator only; production refund execution is deliberately not granted.
 await Promise.all(Array.from({length:8},()=>pool.query("SELECT education.refund_failed_mint($1)",[op2])));
 expect((await pool.query("SELECT xp FROM education.accounts WHERE id=$1",[a])).rows[0].xp).to.equal("75");
 expect((await pool.query("SELECT state FROM education.mint_reservations WHERE operation_id=$1",[op2])).rows[0].state).to.equal("refunded");
 expect(await contract.balanceOf(recipient)).to.equal(1n);
 expect(await contract.usedOperation(operation)).to.equal(false);
 // Actual local chain rollback: mint after snapshot, then remove the block.
 await contract.unpause();
 const snapshot=await ethers.provider.send("evm_snapshot",[]);
 const op3="00000000-0000-0000-0000-000000000008";
 const bytes3=ethers.zeroPadValue("0x"+op3.replace(/-/g,""),32);
 const sent=await contract.connect(signer).mint(recipient,3,1,bytes3);
 await sent.wait();
 expect(await contract.balanceOf(recipient)).to.equal(2n);
 expect(await ethers.provider.send("evm_revert",[snapshot])).to.equal(true);
 expect(await contract.balanceOf(recipient)).to.equal(1n);
 let rejected=false;
 try{await verifyMintReceipt({provider:ethers.provider,ethers,contractAddress:address,chainId:16,job:{operationId:op3,chainId:16,recipient,tier:1,tokenId:"3",txHash:sent.hash}});}catch{rejected=true;}
 expect(rejected).to.equal(true);
 console.log("Actual local chain rollback receipt rejection: PASS");
 // Emergency signer revocation must prevent further minting.
 await contract.revokeRole(await contract.MINTER_ROLE(),signer.address);
 await expect(contract.connect(signer).mint(recipient,3,1,bytes3)).to.be.reverted;
 await contract.pause();
 expect(await contract.paused()).to.equal(true);
 console.log("Emergency signer revocation and pause: PASS");
 }finally{await pool.end();}
 });
});
