import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage sends selected crawl mode and URL to the dedicated report page", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const home = source.slice(source.indexOf("function Home()"), source.indexOf("function ReportPage()"));
  assert.match(home, /name="audit-mode" value="single"/);
  assert.match(home, /name="audit-mode" value="sitemap"/);
  assert.match(home, /Limited to 100 analyzed pages, 50 sitemap documents and 10,000 sitemap URLs, with up to 500 links per page/);
  assert.match(home, /external links are recorded but not fetched/);
  assert.match(home, /onSubmit={handleSearch}/);
  assert.match(home, /mode=/);
  assert.match(home, /window\.location\.assign\(reportUrl\)/);
  assert.doesNotMatch(home, /FULL WEBSITE SEO AUDIT|SITE-WIDE FINDINGS|PAGE-BY-PAGE RESULTS|DETAILED FINDINGS|fetch\(/);
});

test("report page executes both audit modes and displays full sitemap results", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /mode === "sitemap" \? "\/api\/site-crawl" : "\/api\/analyze"/);
  assert.match(report, /FULL WEBSITE SEO AUDIT/);
  assert.match(report, /SITE-WIDE FINDINGS/);
  assert.match(report, /PAGE-BY-PAGE RESULTS/);
  assert.match(report, /page\.audit\.checks\.map/);
  assert.match(report, /summary\.totalChecks/);
  assert.match(report, /new AbortController/);
});
