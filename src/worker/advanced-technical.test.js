import test from "node:test";
import assert from "node:assert/strict";
import { buildAdvancedTechnicalFindings } from "./advanced-technical.js";

test("reports page indexability, canonical, structured data and hreflang evidence", () => {
  const pages = [{
    url:"https://example.com/a", state:"crawled", status:200, redirects:2,
    canonical:"/other", canonicalSameOrigin:true,
    audit:{ page:{ robots:"noindex", responseRobots:"index", canonicalValid:false,
      canonicalError:"Multiple canonical links", structuredDataBlocks:2, invalidStructuredDataBlocks:1,
      hreflangCount:2, invalidHreflangCount:1 } }
  }];
  const result = buildAdvancedTechnicalFindings(pages, {nodes:[],edges:[]}, {});
  const keys = result.findings.map(item => item.issueKey);
  assert.ok(keys.includes("page_noindex"));
  assert.ok(keys.includes("canonical_malformed"));
  assert.ok(keys.includes("redirect_chain"));
  assert.ok(keys.includes("jsonld_syntax"));
  assert.ok(keys.includes("hreflang_syntax"));
  assert.equal(result.bySeverity.high, 3);
});

test("reports broken and redirecting internal edges with actionable evidence", () => {
  const pages = [{url:"https://example.com/",state:"crawled",status:200,audit:{page:{}}}];
  const graph = {nodes:[{url:"https://example.com/",state:"crawled",depth:0}],edges:[
    {source:"https://example.com/",target:"https://example.com/old",status:"redirect",httpStatus:200},
    {source:"https://example.com/",target:"https://example.com/missing",status:"broken",httpStatus:404}
  ]};
  const result = buildAdvancedTechnicalFindings(pages,graph,{});
  assert.ok(result.findings.some(item => item.issueKey === "link_to_redirect"));
  assert.ok(result.findings.some(item => item.issueKey === "broken_internal_link" && /404/.test(item.evidence)));
});

test("labels depth and orphan signals as heuristics", () => {
  const pages = [{url:"https://example.com/deep",state:"crawled",status:200,audit:{page:{}}}];
  const graph = {nodes:[{url:"https://example.com/",state:"crawled",depth:0},{url:"https://example.com/deep",state:"crawled",depth:4}],edges:[]};
  const result = buildAdvancedTechnicalFindings(pages,graph,{});
  assert.ok(result.findings.filter(item => item.heuristic).length >= 2);
  assert.ok(result.issues.every(issue => Array.isArray(issue.examples)));
});
