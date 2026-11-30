"use strict";
// Server-only configuration. Inject the pg Pool constructor from the installed driver.
function createSecurePool(Pool, env = process.env) {
  const required = ["EDU_DB_HOST","EDU_DB_NAME","EDU_DB_USER","EDU_DB_PASSWORD","EDU_DB_CA"];
  for (const key of required) if (!env[key] || !env[key].trim()) throw new Error("Missing " + key);
  if (!env.EDU_DB_CA.includes("-----BEGIN CERTIFICATE-----")) throw new Error("Invalid database CA");
  const port = Number(env.EDU_DB_PORT || "5432");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid database port");
  return new Pool({
    host: env.EDU_DB_HOST, port, database: env.EDU_DB_NAME,
    user: env.EDU_DB_USER, password: env.EDU_DB_PASSWORD,
    ssl: { ca: env.EDU_DB_CA, rejectUnauthorized: true, minVersion: "TLSv1.2", servername: env.EDU_DB_HOST },
    max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000
  });
}
module.exports = { createSecurePool };
