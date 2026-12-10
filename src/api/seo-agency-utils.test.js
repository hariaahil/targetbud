import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSeoDomain,auditMatchesDomain} from "../server/api/seo-agency-utils.js";

test("normalizes URLs and www prefixes to a domain",()=>{
 assert.equal(normalizeSeoDomain("https://www.Example.com/products?id=2"),"example.com");
 assert.equal(normalizeSeoDomain("example.com"),"example.com");
});
test("rejects unsafe or malformed domain inputs",()=>{
 for(const value of ["","javascript:alert(1)","https://user:pass@example.com","localhost","127.0.0.1","example","https://example.com:bad"])assert.equal(normalizeSeoDomain(value),"",value);
});
test("matches only the exact audited host",()=>{
 assert.equal(auditMatchesDomain("https://www.example.com/page","example.com"),true);
 assert.equal(auditMatchesDomain("https://example.com.evil.test/page","example.com"),false);
 assert.equal(auditMatchesDomain("https://notexample.com/page","example.com"),false);
 assert.equal(auditMatchesDomain("not a URL","example.com"),false);
});

import {hasCronBearer} from "../server/api/seo-agency-utils.js";
test("accepts only the configured cron bearer token",()=>{
 const req={headers:{authorization:"Bearer cron-secret"}};
 assert.equal(hasCronBearer(req,"cron-secret"),true);
 assert.equal(hasCronBearer(req,"other-secret"),false);
 assert.equal(hasCronBearer({headers:{}}, "cron-secret"),false);
 assert.equal(hasCronBearer(req,""),false);
});
