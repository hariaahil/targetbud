import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("website crawl report exposes discovery, cancellation, and export controls", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const home = source.slice(source.indexOf("function Home()"), source.indexOf("function ReportPage()"));
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /new AbortController/);
  assert.match(report, /Cancel audit/);
  assert.match(report, /signal: controller\.signal/);
  assert.match(report, /api\/site-crawl/);
  assert.match(report, /filteredPages\.map/);
  assert.match(report, /duplicate candidates/);
  assert.match(report, /Googlebot robots rules/);
  assert.match(report, /Orphan candidates/);
  assert.match(report, /Broken internal links/);
  assert.match(report, /Export CSV/);
  assert.match(source, /setTimeout\(\(\) => URL\.revokeObjectURL\(objectUrl\), 1000\)/);
  assert.match(report, /crawlCoveragePercent/);
  assert.match(report, /summary\.notAttempted/);
  assert.match(report, /summary\.pageLimitReached/);
  assert.match(report, /result\.sitemap\?\.limits\?\.maxDocuments/);
  assert.match(report, /View sitemap discovery details/);
  assert.match(report, /Save as PDF/);
  assert.doesNotMatch(home, /fetch\(|crawlResult|FULL WEBSITE SEO AUDIT|SITE-WIDE FINDINGS|PAGE-BY-PAGE RESULTS/);
});

test("website crawl report displays aggregate findings and per-page SEO checks", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /FULL WEBSITE SEO AUDIT/);
  assert.match(report, /SITE-WIDE FINDINGS/);
  assert.match(report, /PAGE-BY-PAGE RESULTS/);
  assert.match(report, /page\.audit\.checks\.map/);
  assert.match(report, /prioritizedIssues\.map/);
  assert.match(report, /issues\.filter\(issue => \(issue\.bad \|\| 0\) > 0 \|\| \(issue\.warn \|\| 0\) > 0\)/);
  assert.match(report, /summary\.totalChecks/);
});


test("website-crawl report provides a print-to-PDF download action", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /Save as PDF/);
  assert.match(report, /window\.print\(\)/);
  assert.doesNotMatch(report, /Page SEO Audit Report|PAGE CHECK SCORE|singleSection/);
});
