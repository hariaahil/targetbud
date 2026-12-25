import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage always sends website-crawl mode and URL to the dedicated report page", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const home = source.slice(source.indexOf("function Home()"), source.indexOf("function ReportPage()"));
  assert.doesNotMatch(home, /name="audit-mode" value="single"|Check one page|auditMode|setAuditMode/);
  assert.match(home, /name="audit-mode" value="sitemap"/);
  assert.match(home, /Check my website/);
  assert.match(home, /checked readOnly/);
  assert.match(home, /Limited to 100 analyzed pages, 50 sitemap documents and 10,000 sitemap URLs, with up to 500 links per page/);
  assert.match(home, /external links are recorded but not fetched/);
  assert.match(home, /onSubmit={handleSearch}/);
  assert.match(home, /mode=sitemap/);
  assert.match(home, /window\.location\.assign\(reportUrl\)/);
  assert.doesNotMatch(home, /FULL WEBSITE SEO AUDIT|SITE-WIDE FINDINGS|PAGE-BY-PAGE RESULTS|DETAILED FINDINGS|fetch\(/);
});

test("report page always executes website crawl and displays full sitemap results", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /const endpoint = "\/api\/site-crawl"/);
  assert.doesNotMatch(report, /\/api\/analyze|Page SEO Audit Report|PAGE CHECK SCORE|singleSection/);
  assert.match(report, /FULL WEBSITE SEO AUDIT/);
  assert.match(report, /SITE-WIDE FINDINGS/);
  assert.match(report, /PAGE-BY-PAGE RESULTS/);
  assert.match(report, /page\.audit\.checks\.map/);
  assert.match(report, /summary\.totalChecks/);
  assert.match(report, /new AbortController/);
});
