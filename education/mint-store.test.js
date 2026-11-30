"use strict";
const assert=require("node:assert/strict");
const {Pool}=require("pg");
const {fork}=require("node:child_process");
const {once}=require("node:events");
const {createMintStore}=require("./mint-store");
(async()=>{
 const pool=new Pool({max:4});
 const a="00000000-0000-0000-0000-000000000001",g="00000000-0000-0000-0000-000000000002",v="00000000-0000-0000-0000-000000000003",item="00000000-0000-0000-0000-000000000004",op="00000000-0000-0000-0000-000000000005";
 const recipient="0x"+"1".repeat(40),contract="0x"+"2".repeat(40),raw="0x1234",hash="0x"+"3".repeat(64);
 try {
 await pool.query("INSERT INTO education.accounts VALUES($1,true,100)",[a]);
 await pool.query("INSERT INTO education.guardian_verifications VALUES($1,$2,$3,'test','event',true,true,true,now()-interval '1 day',now()+interval '1 day',NULL)",[v,g,a]);
 await pool.query("INSERT INTO education.consent VALUES($1,now(),now()+interval '1 day',NULL,$2)",[a,v]);
 await pool.query("INSERT INTO education.collectibles(id,owner_id,tier) VALUES($1,$2,'education-1')",[item,a]);
 await pool.query("INSERT INTO education.nft_mint_outbox(operation_id,collectible_id,token_id,chain_id,recipient,tier,contract_address) VALUES($1,$2,1,16,$3,1,$4)",[op,item,recipient,contract]);
 await pool.query("SELECT education.reserve_mint($1,$2,25)",[op,a]);
 await pool.query("INSERT INTO education.mint_authorizations(operation_id,recipient,contract_address,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[op,recipient,contract]);
 let store=createMintStore(pool);
 const child=fork(require.resolve("./mint-crash-child"),[op,recipient,contract,raw,hash],{stdio:["ignore","inherit","inherit","ipc"]});
 const exited=once(child,"exit");
 const timer=setTimeout(()=>child.kill("SIGKILL"),15000);
 try {
 const [message]=await Promise.race([once(child,"message"),exited.then(()=>{throw Error("Child exited before persistence")})]);
 assert.equal(message,"persisted");
 child.kill("SIGKILL");
 const [code,signal]=await exited;
 assert.equal(signal,"SIGKILL");
 } finally {clearTimeout(timer);if(child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");}
 await store.withSignerLease(16,recipient,async s=>{
 const j=await s.claimAuthorizedReservation(16,contract);assert.equal(j.signedTransaction,raw);
 });
 console.log("Actual SIGKILL and database lease recovery: PASS");
 await assert.rejects(store.withSignerLease(16,recipient,async s=>{
 const j=await s.claimAuthorizedReservation(16,contract);assert.equal(j.operationId,op);
 assert.equal(j.signedTransaction,raw);throw Error("simulated crash");
 }),/simulated crash/);
 store=createMintStore(pool);
 await store.withSignerLease(16,recipient,async s=>{
 const j=await s.claimAuthorizedReservation(16,contract);assert.equal(j.signedTransaction,raw);
 await assert.rejects(s.persistSignedTransaction(op,"0xabcd",hash));
 await s.markSubmitted(op,hash);
 });
 await store.withSignerLease(16,recipient,async s=>assert.equal(await s.claimAuthorizedReservation(16,contract),null));
 const {rows}=await pool.query("SELECT xp FROM education.accounts WHERE id=$1",[a]);assert.equal(rows[0].xp,"75");
 console.log("Durable signed transaction restart and duplicate protection: PASS");
 } finally {await pool.end();}
})().catch(e=>{console.error(e);process.exitCode=1;});
