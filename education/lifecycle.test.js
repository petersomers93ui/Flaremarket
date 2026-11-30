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
 const hash=await mintNext(args);
 const evidence=await verifyMintReceipt({provider:ethers.provider,ethers,contractAddress:address,chainId:16,job:{operationId:op,chainId:16,recipient,tier:1,tokenId:"1",txHash:hash}});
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
 }finally{await pool.end();}
 });
});
