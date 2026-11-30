"use strict";
// Server-only adapter. Pool and authenticated identity must come from trusted infrastructure.
async function transaction(pool, work) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch (_) { discard = true; }
    throw error;
  } finally { client.release(discard); }
}
// Internal worker only. Never expose this method directly to HTTP clients.
// Evidence registration and award execution must use separate database roles.
async function settleVerifiedXP(pool, evidenceId, accountId, amount) {
  if (typeof amount !== "string" || !/^[1-9][0-9]{0,18}$/.test(amount) || BigInt(amount)>9223372036854775807n)
    throw new Error("Invalid XP amount");
  return transaction(pool, async client => {
    await client.query("SELECT education.award($1::uuid,$2::uuid,$3::bigint)", [evidenceId,accountId,amount]);
  });
}
module.exports = { transaction, settleVerifiedXP };
