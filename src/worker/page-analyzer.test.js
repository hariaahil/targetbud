import test from "node:test";
import assert from "node:assert/strict";
import { analyzeHtml } from "./page-analyzer.js";

const headers = new Headers({ "content-type": "text/html" });

test("analyzes duplicate metadata, heading hierarchy and malformed canonical markup", () => {
  const html = `<!doctype html><html lang="en"><head>
    <title>Example page title</title><title>Second title</title>
    <meta name="description" content="First description"><meta name="description" content="Second description">
    <link rel="canonical" href="https://example.com/page#fragment">
  </head><body><h1>Heading</h1><h3>Skipped level</h3></body></html>`;
  const result = analyzeHtml(html, "https://example.com/page", headers, 200);
  const byKey = Object.fromEntries(result.checks.map(check => [check.issueKey, check]));
  assert.equal(byKey.duplicate_title_tags.status, "bad");
  assert.equal(byKey.duplicate_meta_descriptions.status, "warn");
  assert.equal(byKey.heading_hierarchy.status, "warn");
  assert.equal(byKey.canonical_validation.status, "bad");
  assert.equal(result.page.headingHierarchyIssue, true);
});

test("validates JSON-LD syntax and hreflang language tags", () => {
  const html = `<html lang="en"><head><title>Example title</title>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage"}</script>
    <script type="application/ld+json">{not-json}</script>
    <link rel="alternate" hreflang="en-US" href="/en">
    <link rel="alternate" hreflang="not_a_locale" href="/bad">
  </head><body><h1>Heading</h1></body></html>`;
  const result = analyzeHtml(html, "https://example.com/", headers, 200);
  const byKey = Object.fromEntries(result.checks.map(check => [check.issueKey, check]));
  assert.equal(byKey.structured_data_json.status, "bad");
  assert.equal(result.page.structuredDataBlocks, 2);
  assert.equal(result.page.invalidStructuredDataBlocks, 1);
  assert.equal(byKey.hreflang_validation.status, "warn");
  assert.equal(result.page.invalidHreflangCount, 1);
});

test("does not flag valid JSON-LD, a valid canonical, or ordinary heading progression", () => {
  const html = `<html lang="en"><head><title>Example page title</title>
    <link rel="canonical" href="https://example.com/">
    <script type="application/ld+json">{"@type":"WebSite"}</script>
  </head><body><h1>Heading</h1><h2>Section</h2><h3>Subsection</h3></body></html>`;
  const result = analyzeHtml(html, "https://example.com/", headers, 200);
  const byKey = Object.fromEntries(result.checks.map(check => [check.issueKey, check]));
  assert.equal(byKey.canonical_validation.status, "good");
  assert.equal(byKey.structured_data_json.status, "good");
  assert.equal(byKey.heading_hierarchy.status, "good");
});


test("malformed numeric HTML entities do not crash page analysis", () => {
  const html = '<html><head><title>Bad &#99999999; and &#xD800; entities</title><meta name="description" content="Description"></head><body><h1>Safe</h1></body></html>';
  const result = analyzeHtml(html, "https://example.com/", headers, 200);
  assert.match(result.page.title, /�/);
  assert.ok(result.checks.length > 0);
});

test("extracts structured-data types and hreflang alternates for cross-page checks", () => {
  const html = `<html><head><title>Example</title>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","headline":"Story","author":{"@type":"Person","name":"Writer"}}</script>
    <link rel="alternate" hreflang="en" href="https://example.com/en">
    <link rel="alternate" hreflang="fr" href="https://example.com/fr">
  </head><body><h1>Example</h1></body></html>`;
  const result = analyzeHtml(html, "https://example.com/en", headers, 200);
  assert.deepEqual(result.page.structuredDataTypes.sort(), ["Article", "Person"]);
  assert.equal(result.page.canonicalCount, 0);
  assert.equal(result.page.hreflangAlternates.length, 2);
  assert.equal(result.page.hreflangSelfReference, true);
  assert.equal(result.page.unknownStructuredDataTypes, 0);
  assert.ok(result.page.structuredDataRecommendations.some(item => item.type === "Article" && item.missing.includes("datePublished")));
});

test("reports technical response header checks without claiming browser performance", () => {
  const result = analyzeHtml("<html><head><meta name='viewport' content='width=device-width'><title>Example</title></head><body></body></html>", "https://example.com/", new Headers({
    "content-type":"text/html",
    "content-encoding":"br",
    "cache-control":"public, max-age=3600"
  }), 200);
  const checks = new Map(result.checks.map(check => [check.issueKey, check]));
  assert.equal(checks.get("https").status, "good");
  assert.equal(checks.get("cache_control").status, "good");
  assert.equal(checks.get("compression").status, "good");
  assert.equal(checks.get("x_robots_tag").status, "good");
  assert.equal(checks.get("url_structure").status, "good");
});
