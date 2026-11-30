const {Pool}=require("pg");
const {createMintStore}=require("./mint-store");
const [op,recipient,contract,raw,hash]=process.argv.slice(2);
const pool=new Pool();
createMintStore(pool).withSignerLease(16,recipient,async s=>{
 const job=await s.claimAuthorizedReservation(16,contract);
 if(job?.operationId!==op)throw Error("Wrong job");
 await s.persistSignedTransaction(op,raw,hash);
 process.send("persisted");
 await new Promise(()=>{setInterval(()=>{},1000)});
}).catch(e=>{console.error(e);process.exit(1)});
