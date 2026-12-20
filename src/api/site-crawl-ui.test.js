import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("report page runs the sitemap crawl with cancellation and renders per-page results", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const home = source.slice(source.indexOf("function Home()"), source.indexOf("function ReportPage()"));
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /new AbortController/);
  assert.match(report, /signal: controller\.signal/);
  assert.match(report, /api\/site-crawl/);
  assert.match(report, /crawlResult\.pages\.map|filteredPages\.map|pages\.map/);
  assert.match(report, /duplicate candidates/);
  assert.match(report, /Googlebot robots rules/);\n  assert.match(report, /Orphan candidates/);\n  assert.match(report, /Broken internal links/);\n  assert.match(report, /Export CSV/);\n  assert.match(report, /Save as PDF/);\n  assert.match(report, /Orphan candidates/);\n  assert.match(report, /Broken internal links/);\n  assert.match(report, /Export CSV/);\n  assert.match(report, /Save as PDF/);
  assert.doesNotMatch(home, /fetch\(|crawlResult|FULL WEBSITE SEO AUDIT|SITE-WIDE FINDINGS|PAGE-BY-PAGE RESULTS/);
});

test("report page displays aggregated site findings and per-page SEO checks", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /FULL WEBSITE SEO AUDIT/);
  assert.match(report, /SITE-WIDE FINDINGS/);
  assert.match(report, /PAGE-BY-PAGE RESULTS/);
  assert.match(report, /page\.audit\.checks\.map/);
  assert.match(report, /prioritizedIssues\.map|issues\.map/);
  assert.match(report, /summary\.totalChecks/);
});
