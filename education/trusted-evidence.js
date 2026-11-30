"use strict";
const crypto = require("node:crypto");
const {transaction}=require("./database-adapter");
// Internal prototype protocol, not a claim of compatibility with external providers.
// Provider keys and event resolver are injected by trusted server configuration.
function createVerifier({pool, providers, resolveEvent, now=Date.now}) {
  return async function verify(provider, raw, signature) {
    const key=providers.get(provider);
    if (!Buffer.isBuffer(key) || key.length<32 || !Buffer.isBuffer(raw) || raw.length>16384 ||
        typeof signature!=="string" || !/^[a-f0-9]{64}$/.test(signature)) throw new Error("Invalid submission");
    const expected=crypto.createHmac("sha256",key).update(raw).digest();
    if (!crypto.timingSafeEqual(expected,Buffer.from(signature,"hex"))) throw new Error("Invalid signature");
    const event=JSON.parse(raw.toString("utf8"));
    if (!event || typeof event.eventRef!=="string" || !event.eventRef.trim() || event.eventRef.length>200 ||
        !Number.isSafeInteger(event.timestamp) || Math.abs(now()-event.timestamp)>300000) throw new Error("Invalid event");
    // Resolve entitlement from independent server-owned records, never trust a submitted XP amount.
    const verified=await resolveEvent(provider,event.eventRef);
    if (!verified || verified.approved!==true || typeof verified.accountId!=="string" ||
        typeof verified.amount!=="string" || !/^[1-9][0-9]{0,18}$/.test(verified.amount) ||
        BigInt(verified.amount)>9223372036854775807n) throw new Error("Unapproved event");
    const id=crypto.randomUUID();
    await transaction(pool,client=>client.query(
      "INSERT INTO education.verified_award_evidence(id,account_id,amount,provider,event_ref) VALUES ($1,$2,$3,$4,$5)",
      [id,verified.accountId,verified.amount,provider,event.eventRef]));
    return id;
  };
}
module.exports={createVerifier};
