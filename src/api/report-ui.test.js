import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("audit reports provide section navigation and actionable page exploration", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(source, /import \{ getIssueGuidance, buildBusinessSummary, buildDeveloperBrief \} from "\.\/report-guidance\.js"/);
  assert.match(source, /function BusinessSummaryBanner/);
  assert.match(report, /<BusinessSummaryBanner/);
  assert.match(report, /ReportNavigation/);
  assert.match(report, /const siteNavGroups = \[/);
  assert.match(report, /id: "overview", label: "Overview"/);
  assert.match(report, /id: "pages", label: "Pages"/);
  assert.match(report, /pageQuery/);
  assert.match(report, /pageFilter/);
  assert.match(report, /prioritizedIssues/);
  assert.match(report, /No pages match this search or filter/);
  assert.match(report, /new AbortController/);
});

test("report stylesheet includes responsive and reduced-motion treatments", async () => {
  const css = await readFile(new URL("../targetbud-report.css", import.meta.url), "utf8");
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /@media\(max-width:420px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /overflow-x:auto/);
});


test("website report does not invent a zero-percent score when no pages were analyzed", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /const hasChecks = totalChecks > 0/);
  assert.match(report, /No HTML pages could be analyzed/);
  assert.match(report, /No SEO checks were returned for the analyzed pages/);
  assert.match(report, /hasChecks \? passRate \+ "%" : "—"/);
  assert.doesNotMatch(report, /const passRate = totalChecks \? Math\.round\(\(passedChecks \/ totalChecks\) \* 100\) : 0/);
});


test("website report distinguishes page and sitemap discovery limits", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const home = source.slice(source.indexOf("function Home()"), source.indexOf("function ReportPage()"));
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(home, /50 sitemap documents and 10,000 sitemap URLs, with up to 500 links per page/);
  assert.match(report, /summary\.pageLimitReached/);
  assert.match(report, /summary\.sitemapDiscoveryTruncated/);
  assert.match(report, /result\.sitemap\?\.limits\?\.maxDocuments/);
  assert.match(report, /result\.sitemap\?\.limits\?\.maxUrls/);
});


test("website report discloses link extraction and graph/sample caps", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.match(report, /summary\.linkDiscoveryTruncated/);
  assert.match(report, /discovery\.linkGraph\?\.truncated/);
  assert.match(report, /brokenLinkExamplesTruncated/);
  assert.match(report, /summary\.maxLinksPerPage/);
  assert.match(report, /linkGraph\.edgeLimit/);
  assert.match(report, /linkGraph\.nodeLimit/);
  assert.match(report, /summary\.maxConcurrency/);
  assert.match(report, /summary\.requestTimeoutMs/);
  assert.match(report, /summary\.maxLinksPerPage/);
  assert.match(report, /summary\.maxGraphEdges/);
  assert.match(report, /result\.sitemap\?\.limits\?\.maxXmlBytes/);
  assert.match(report, /result\.sitemap\?\.limits\?\.maxRobotsBytes/);
});


test("report route always uses the website-crawl browser title", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const report = source.slice(source.indexOf("function ReportPage()"), source.indexOf("const legal = {"));
  assert.ok(report.includes('const reportTitle = "Website SEO Audit Report";'));
  assert.doesNotMatch(report, /Page SEO Audit Report|singleSection|PAGE CHECK SCORE|\/api\/analyze/);
  assert.ok(report.includes('document.title = `${reportTitle} | TargetBud`;'));
});

test("website report navigation presents all sections in a mobile grid", async () => {
  const css = await readFile(new URL("../targetbud-phase2-design.css", import.meta.url), "utf8");
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*?\.tb-report-shell\.tb-site-report-shell > \.tb-report-nav\s*\{[\s\S]*?display: grid/);
  assert.match(css, /\.tb-site-report-shell > \.tb-report-nav button\s*\{[\s\S]*?white-space: normal/);
});


test("website report tabs support keyboard navigation and labelled tab panels", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  const navigation = source.slice(source.indexOf("function ReportNavigation"), source.indexOf("function ReportPage"));
  const reportPage = source.slice(source.indexOf("function ReportPage"));
  assert.ok(navigation.includes('aria-controls={id}'));
  assert.ok(navigation.includes('tabIndex={activeSection === id ? 0 : -1}'));
  assert.ok(navigation.includes('ArrowRight'));
  assert.ok(navigation.includes('ArrowLeft'));
  assert.ok(reportPage.includes('aria-labelledby="report-tab-overview"'));
  assert.ok(reportPage.includes('role="tabpanel"'));
});
