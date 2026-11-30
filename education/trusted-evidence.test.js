"use strict";
const assert=require("node:assert/strict"), crypto=require("node:crypto");
const {createVerifier}=require("./trusted-evidence");
(async()=>{
 const key=Buffer.alloc(32,7), now=1700000000000, seen=new Set();
 const pool={connect:async()=>({release(){},async query(q,p){if(q.startsWith("INSERT")){if(seen.has(p[4]))throw Error("duplicate");seen.add(p[4]);assert.equal(p[2],"25");}}})};
 const verify=createVerifier({pool,providers:new Map([["test",key]]),now:()=>now,resolveEvent:async(p,e)=>e==="approved"?{approved:true,accountId:"00000000-0000-0000-0000-000000000001",amount:"25"}:null});
 const raw=(eventRef,timestamp=now)=>Buffer.from(JSON.stringify({eventRef,timestamp,amount:"999999"}));
 const sign=b=>crypto.createHmac("sha256",key).update(b).digest("hex");
 let b=raw("approved");
 await assert.rejects(verify("test",b,"0".repeat(64)),/signature/);
 await assert.rejects(verify("unknown",b,sign(b)));
 let old=raw("approved",now-300001);await assert.rejects(verify("test",old,sign(old)),/event/);
 let bad=raw("unapproved");await assert.rejects(verify("test",bad,sign(bad)),/Unapproved/);
 await verify("test",b,sign(b));await assert.rejects(verify("test",b,sign(b)),/duplicate/);
 console.log("Trusted evidence verifier mock regression: PASS");
})().catch(e=>{console.error(e);process.exitCode=1;});
