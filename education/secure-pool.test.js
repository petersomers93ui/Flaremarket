"use strict";
const assert = require("node:assert/strict");
const {createSecurePool}=require("./secure-pool");
class FakePool { constructor(options){this.options=options;} }
const env={EDU_DB_HOST:"db.example.test",EDU_DB_NAME:"education",EDU_DB_USER:"worker",EDU_DB_PASSWORD:"test-only",EDU_DB_CA:"-----BEGIN CERTIFICATE-----\nfixture"};
const p=createSecurePool(FakePool,env);
assert.equal(p.options.ssl.rejectUnauthorized,true);
assert.equal(p.options.ssl.minVersion,"TLSv1.2");
assert.equal(p.options.ssl.servername,env.EDU_DB_HOST);
for(const key of Object.keys(env)) assert.throws(()=>createSecurePool(FakePool,{...env,[key]:""}));
assert.throws(()=>createSecurePool(FakePool,{...env,EDU_DB_CA:"invalid"}));
for(const port of ["0","65536","abc","1.5"]) assert.throws(()=>createSecurePool(FakePool,{...env,EDU_DB_PORT:port}));
console.log("Secure database configuration: PASS");
