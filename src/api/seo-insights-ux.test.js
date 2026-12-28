import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFile(resolve(here, path), "utf8");
import gbpHandler from "../server/api/seo-gbp.js";

test("Insights responsive navigation and tool forms remain usable on mobile", async () => {
  const css = await read("../src/seo-analyzer.css");
  assert.match(css, /\.seo-insights \.seo-sidebar\s*\{[\s\S]*?flex-direction:\s*row/);
  assert.match(css, /\.seo-insights \.seo-sidebar \.seo-side-label\s*\{[\s\S]*?display:\s*inline-flex/);
  assert.match(css, /\.seo-insights \.seo-suite-card form input[^\{]*\{[\s\S]*?height:\s*42px/);
  assert.match(css, /\.seo-insights \.seo-suite-card form textarea\s*\{[\s\S]*?min-height:\s*112px/);
});

test("Insights pages show saved audit state and avoid duplicated or unrelated content", async () => {
  const analyzer = await read("../src/SeoAnalyzer.jsx");
  const panel = await read("../src/SeoSuitePanel.jsx");
  const css = await read("../src/seo-analyzer.css");
  assert.match(analyzer, /selectedAuditHistory \? <div className="seo-dashboard-setup seo-domain-saved-audit">/);
  assert.match(analyzer, /seo-dashboard-kpi-grid/);
  assert.match(analyzer, /Website project/);
  assert.match(analyzer, /isInsightsHost&&activeView==="audit"&&<SeoSiteAuditWorkspace/);
  assert.match(analyzer, /\/api\/site-crawl/);
  assert.match(analyzer, /seoToolDescriptions\[activeView\]/);
  assert.match(panel, /\(tool==="all"\|\|tool==="suite"\)&&<h3>Advanced SEO workspace<\/h3>/);
  assert.match(panel, /Keyword metrics/);
  assert.match(panel, /seo-table-empty/);
  assert.match(panel, /Historical monitoring/);
  assert.match(css, /Swipe horizontally to see more columns/);
  assert.match(analyzer, /seo-audit-explainer/);
  assert.match(analyzer, /<span>Organic Traffic<\/span>/);
  assert.doesNotMatch(analyzer, /<label>Authority score<\/label>/);
  assert.match(analyzer, /<span>Search data<\/span>/);
  assert.match(analyzer, /<span>Organic Keywords<\/span>/);
  assert.match(panel, /seo-integration-unavailable/);
  assert.match(panel, /reportDeliveryReady===false&&subscriptions.length===0/);
  assert.match(panel, /gbp.configured===false&&!gbp.connected/);
  assert.match(panel, /tool==="backlinks"&&<div className="seo-suite-group-heading"><h2>Backlink profile/);
  const gbp = await read("../server/api/seo-gbp.js");
  assert.match(gbp, /configured:false,message:"Google Business Profile is not configured for this deployment/);
  assert.match(gbp, /configured:true,updatedAt/);
});

test("Google Business Profile status is a normal unconfigured state when OAuth is absent", async () => {
  const keys = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "GBP_CLIENT_ID", "GBP_CLIENT_SECRET", "GBP_REDIRECT_URI", "GBP_TOKEN_ENCRYPTION_KEY"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let statusCode = 0;
  let body = null;
  const response = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
  };
  try {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_ANON_KEY = "test-anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service";
    for (const key of keys.slice(3)) delete process.env[key];
    await gbpHandler({ method: "GET", url: "/api/seo-gbp?action=status", headers: {} }, response);
    assert.equal(statusCode, 200);
    assert.equal(body.configured, false);
    assert.match(body.message, /Google Business Profile is not configured/);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});


test("Insights tablet header prevents the URL analyzer from colliding with account controls", async () => {
  const css = await read("../src/seo-analyzer.css");
  assert.match(css, /@media\s*\(min-width:\s*901px\)\s*and\s*\(max-width:\s*1100px\)[\s\S]*?\.seo-top-search\s*\{\s*display:\s*none\s*!important/);
  assert.match(css, /\.seo-top-actions\s*\{\s*grid-column:\s*2/);
});


test("Insights Google Analytics dashboard renders Semrush-style real-data channel trends", async () => {
  const analyzer = await read("../src/SeoAnalyzer.jsx");
  const css = await read("../src/seo-analyzer.css");
  const api = await read("../server/api/seo-google.js");
  assert.match(analyzer, /seo-ga4-summary/);
  assert.match(analyzer, /seo-ga4-channel-filters/);
  assert.match(analyzer, /googleMetrics\.rows\|\|\[\]/);
  assert.match(analyzer, /Google Analytics date range/);
  assert.match(analyzer, /Google Analytics settings/);
  assert.match(analyzer, /Engaged Sessions Per User/);
  assert.match(css, /\.seo-ga4-line-chart/);
  assert.match(css, /\.seo-ga4-channel-filters/);
  assert.match(api, /sessionDefaultChannelGroup/);
  assert.match(api, /averageEngagementTime/);
  assert.match(api, /previousStartDate/);
});

test("Insights Site Audit has a clear Semrush-style workspace navigation and data-backed overview", async () => {
  const workspace = await read("../src/SeoSiteAuditWorkspace.jsx");
  const css = await read("../src/seo-analyzer.css");
  for (const label of ["Overview", "Issues", "Crawled Pages", "Statistics", "Compare Crawls", "Progress", "JS Impact"]) {
    assert.ok(workspace.includes(label), "Missing audit navigation: " + label);
  }
  assert.match(workspace, /Site Health/);
  assert.match(workspace, /AI Search Health/);
  assert.match(workspace, /Issue Trend/);
  assert.match(workspace, /Pages to Improve/);
  assert.match(workspace, /Top Issues/);
  assert.match(workspace, /Thematic Reports/);
  assert.match(workspace, /Core Web Vitals/);
  assert.match(workspace, /Coming soon/);
  assert.match(css, /\.sa-top-grid/);
  assert.match(css, /\.sa-thematic-2x4/);
  assert.match(css, /\.sa-tabs/);
});


test("Insights Site Audit workspace handles empty, loading, cancel, export, and Coming soon states", async () => {
  const workspace = await read("../src/SeoSiteAuditWorkspace.jsx");
  const analyzer = await read("../src/SeoAnalyzer.jsx");
  assert.match(workspace, /Start Site Audit/);
  assert.match(workspace, /Cancel crawl/);
  assert.match(workspace, /Export CSV/);
  assert.match(workspace, /JS Impact Analysis/);
  assert.match(analyzer, /buildAuditFromSiteCrawl/);
  assert.match(analyzer, /extendedProbes:true/);
});


test("Insights project dashboard follows the Semrush dashboard visual hierarchy without fabricated metrics", async () => {
  const analyzer = await read("../src/SeoAnalyzer.jsx");
  const css = await read("../src/seo-analyzer.css");
  assert.match(analyzer, /seo-semrush-project-dashboard/);
  assert.match(analyzer, /Organic Traffic/);
  assert.match(analyzer, /Organic Keywords/);
  assert.match(analyzer, /Authority Score/);
  assert.match(analyzer, /Referring Domains/);
  assert.match(analyzer, /Site Performance/);
  assert.match(analyzer, /Competitors/);
  assert.match(analyzer, /Improvements/);
  assert.match(analyzer, /Semrush-only metric/);
  assert.match(analyzer, /Connect Google Analytics/);
  assert.match(css, /\.seo-dashboard-kpi-grid/);
  assert.match(css, /\.seo-dashboard-site-performance/);
  assert.match(css, /@media\(max-width:680px\)/);
});


test("Insights GA4 report and Google connection modal use consistent responsive reporting UI", async () => {
  const analyzer = await read("../src/SeoAnalyzer.jsx");
  const css = await read("../src/seo-analyzer.css");
  assert.match(analyzer, /seo-ga4-report-toolbar/);
  assert.match(analyzer, /seo-ga4-channel-filters/);
  assert.match(analyzer, /Traffic trends/);
  assert.match(analyzer, /Google Analytics date range/);
  assert.match(analyzer, /Google Analytics settings/);
  assert.match(analyzer, /Engaged Sessions Per User/);
  assert.match(analyzer, /Choose properties/);
  assert.match(analyzer, /row\.position==null\|\|!Number\.isFinite\(Number\(row\.position\)\)/);
  assert.match(css, /\.seo-ga4-report-toolbar/);
  assert.match(css, /\.tb-google-advanced/);
  assert.match(css, /@media\(max-width:640px\)\{\.seo-insights \.seo-ga4-summary/);
});
