import test from "node:test";
import assert from "node:assert/strict";
import { buildAdvancedTechnicalFindings, normalizedVariant } from "./advanced-technical.js";

test("reports indexability, canonical, redirect, JSON-LD and hreflang evidence", () => {
  const pages = [{ url:"https://example.com/a", requestedUrl:"https://example.com/a", state:"crawled", status:200, redirects:2,
    canonical:"/other", canonicalSameOrigin:true,
    audit:{ page:{ robots:"noindex", responseRobots:"index", canonicalValid:false, canonicalError:"Multiple canonical links",
      structuredDataBlocks:2, invalidStructuredDataBlocks:1, hreflangCount:2, invalidHreflangCount:1 } } }];
  const result = buildAdvancedTechnicalFindings(pages, {nodes:[],edges:[]}, {});
  const keys = result.findings.map(item => item.issueKey);
  for (const key of ["page_noindex","robots_directive_conflict","canonical_malformed","redirect_chain","jsonld_syntax","hreflang_syntax"]) assert.ok(keys.includes(key), key);
  assert.equal(result.bySeverity.high, 3);
});

test("reports broken, redirected, blocked and non-HTML internal links", () => {
  const pages = [{url:"https://example.com/",state:"crawled",status:200,audit:{page:{}}}];
  const graph = {nodes:[{url:"https://example.com/",state:"crawled",depth:0}],edges:[
    {source:"https://example.com/",target:"https://example.com/old",status:"redirect",httpStatus:200,redirects:2},
    {source:"https://example.com/",target:"https://example.com/missing",status:"broken",httpStatus:404},
    {source:"https://example.com/",target:"https://example.com/private",status:"blocked"},
    {source:"https://example.com/",target:"https://example.com/file.pdf",status:"non-html"}
  ]};
  const keys = buildAdvancedTechnicalFindings(pages,graph,{}).findings.map(item=>item.issueKey);
  for (const key of ["link_to_redirect","broken_internal_link","link_to_robots_blocked","link_to_non_html"]) assert.ok(keys.includes(key), key);
});

test("reports crawl depth, orphan and weak anchor signals as heuristics", () => {
  const pages = [{url:"https://example.com/deep",state:"crawled",status:200,audit:{page:{}}}];
  const graph = {nodes:[{url:"https://example.com/",state:"crawled",depth:0},{url:"https://example.com/deep",state:"crawled",depth:4}],
    edges:[{source:"https://example.com/",target:"https://example.com/deep",status:"ok",anchor:"https://example.com/deep"}]};
  const result = buildAdvancedTechnicalFindings(pages,graph,{});
  assert.ok(result.findings.some(item=>item.issueKey==="deep_page" && item.heuristic));
  assert.ok(result.findings.some(item=>item.issueKey==="weak_anchor_text" && item.heuristic));
  assert.ok(result.issues.every(issue=>Array.isArray(issue.examples)));
});

test("normalizes tracking and fragment variants without collapsing meaningful query parameters", () => {
  const a = normalizedVariant("https://example.com/a?utm_source=x&id=1#section");
  const b = normalizedVariant("https://example.com/a?id=1&utm_source=y");
  assert.equal(a.normalized, "https://example.com/a?id=1");
  assert.equal(b.normalized, "https://example.com/a?id=1");
  assert.notEqual(normalizedVariant("https://example.com/a?id=1").normalized,
    normalizedVariant("https://example.com/a?id=2").normalized);
});

test("flags sitemap canonical mismatch and canonical target errors", () => {
  const pages = [
    {url:"https://example.com/a",requestedUrl:"https://example.com/a",state:"crawled",status:200,canonical:"https://example.com/b",canonicalSameOrigin:true,audit:{page:{}}},
    {url:"https://example.com/b",requestedUrl:"https://example.com/b",state:"failed",status:404,error:"HTTP 404"}
  ];
  const result=buildAdvancedTechnicalFindings(pages,{nodes:[],edges:[]},{sitemapUrls:["https://example.com/a"]});
  const keys=result.findings.map(item=>item.issueKey);
  assert.ok(keys.includes("canonical_sitemap_mismatch"));
  assert.ok(keys.includes("canonical_broken_target"));
});

test("labels depth and orphan observations as heuristics", () => {
  const pages = [{url:"https://example.com/deep",state:"crawled",status:200,audit:{page:{}}}];
  const graph = {nodes:[{url:"https://example.com/",state:"crawled",depth:0},{url:"https://example.com/deep",state:"crawled",depth:4}],edges:[]};
  const result = buildAdvancedTechnicalFindings(pages,graph,{});
  assert.ok(result.findings.filter(item=>item.heuristic).length >= 2);
});

test("checks hreflang reciprocity and conflicting structured-data entity IDs", () => {
  const pages = [
    {url:"https://example.com/en",requestedUrl:"https://example.com/en",state:"crawled",status:200,canonical:"https://example.com/en",audit:{page:{
      hreflangAlternates:[{language:"en",url:"https://example.com/en"},{language:"fr",url:"https://example.com/fr"}],
      structuredDataEntities:[{id:"https://example.com/#org",name:"Example A",url:"https://example.com"},{id:"https://example.com/#org",name:"Example B",url:"https://example.com"}]
    }}},
    {url:"https://example.com/fr",requestedUrl:"https://example.com/fr",state:"crawled",status:200,canonical:"https://example.com/other",audit:{page:{hreflangAlternates:[{language:"fr",url:"https://example.com/fr"}]}}}
  ];
  const result=buildAdvancedTechnicalFindings(pages,{nodes:[],edges:[]},{});
  const keys=result.findings.map(item=>item.issueKey);
  assert.ok(keys.includes("hreflang_nonreciprocal"));
  assert.ok(keys.includes("hreflang_canonical_conflict"));
  assert.ok(keys.includes("jsonld_entity_conflict"));
});

test("flags case and trailing-slash URL variants without collapsing query values", () => {
  const nodes = [
    {url:"https://example.com/Products/",state:"crawled",depth:1},
    {url:"https://example.com/products",state:"crawled",depth:1},
    {url:"https://example.com/products?id=1",state:"crawled",depth:1},
    {url:"https://example.com/products?id=2",state:"crawled",depth:1}
  ];
  const result=buildAdvancedTechnicalFindings([], {nodes,edges:[]},{});
  assert.ok(result.findings.some(item=>item.issueKey==="url_path_variants" && item.heuristic));
  assert.equal(result.findings.filter(item=>item.issueKey==="url_path_variants").length, 1);
});

test("reports canonical targets outside the bounded crawl as unverified, not broken", () => {
  const pages=[{url:"https://example.com/a",requestedUrl:"https://example.com/a",state:"crawled",status:200,canonical:"https://example.com/preferred",canonicalSameOrigin:true,audit:{page:{}}}];
  const result=buildAdvancedTechnicalFindings(pages,{nodes:[{url:"https://example.com/a",state:"crawled",depth:0}],edges:[]},{});
  assert.ok(result.findings.some(item=>item.issueKey==="canonical_target_not_crawled" && item.severity==="informational"));
  assert.equal(result.findings.some(item=>item.issueKey==="canonical_broken_target"),false);
});

test("returns incoming/outgoing and anchor distribution metrics", () => {
  const graph={nodes:[{url:"https://example.com/",state:"crawled",depth:0},{url:"https://example.com/about",state:"crawled",depth:1}],edges:[
    {source:"https://example.com/",target:"https://example.com/about",status:"ok",anchor:"About"},
    {source:"https://example.com/",target:"https://example.com/about",status:"ok",anchor:"Company",nofollow:true}
  ]};
  const result=buildAdvancedTechnicalFindings([],graph,{});
  const about=result.linkMetrics.find(item=>item.url==="https://example.com/about");
  assert.equal(about.incomingLinks,2);
  assert.equal(about.uniqueAnchorTexts,2);
  assert.equal(about.nofollowIncoming,1);
});

test("includes DotPlus-comparable technical checks and flags missing robots and cache headers", () => {
  const pages = [{
    url:"https://example.com/", requestedUrl:"https://example.com/", state:"crawled", status:200,
    canonical:"", audit:{page:{viewport:true,responseCacheControl:"",responseContentEncoding:"",responseRobots:""}}
  }];
  const result = buildAdvancedTechnicalFindings(pages,{nodes:[{url:"https://example.com/",state:"crawled",depth:0}],edges:[]},{found:false,status:404,rules:[]});
  const keys = result.findings.map(item=>item.issueKey);
  assert.ok(keys.includes("robots_txt_missing"));
  assert.ok(keys.includes("cache_control_missing"));
  assert.ok(keys.includes("compression_missing"));
  const checks = new Map(result.technicalChecks.map(item=>[item.issueKey,item]));
  assert.equal(checks.get("https").status,"good");
  assert.equal(checks.get("http_status").status,"good");
  assert.equal(checks.get("mobile_viewport").status,"good");
  assert.equal(checks.get("cache_control").status,"warn");
  assert.equal(checks.get("compression").status,"warn");
  assert.equal(checks.get("page_load_speed").status,"not_analyzed");
});
