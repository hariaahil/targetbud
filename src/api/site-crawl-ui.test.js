import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage routes the selected sitemap mode to an on-demand crawl with cancellation and page results", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  assert.match(source, /const handleSiteCrawl = async/);
  assert.match(source, /new AbortController/);
  assert.ok(source.includes("signal: controller.signal"));
  assert.match(source, /Crawl Sitemap/);
  assert.match(source, /name="audit-mode" value="sitemap"/);
  assert.match(source, /onSubmit={handleSearch}/);
  assert.match(source, /if \(auditMode === "sitemap"\)/);
  assert.match(source, /api\/site-crawl/);
  assert.match(source, /Cancel crawl/);
  assert.match(source, /crawlResult\.pages\.map/);
  assert.match(source, /canonical duplicates/);
  assert.match(source, /domain: submittedDomain\.trim\(\)/);
  assert.match(source, /Googlebot robots\.txt rules/);
});

test("homepage displays aggregated site findings and per-page SEO checks", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  assert.match(source, /FULL WEBSITE SEO AUDIT/);
  assert.match(source, /SITE-WIDE FINDINGS/);
  assert.match(source, /PAGE-BY-PAGE RESULTS/);
  assert.match(source, /page\.audit\.checks\.map/);
  assert.match(source, /crawlResult\.siteAudit\.issues\.map/);
  assert.match(source, /summary\.totalChecks/);
});
