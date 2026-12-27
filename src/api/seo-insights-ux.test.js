import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFile(resolve(here, path), "utf8");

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
  assert.match(analyzer, /selectedAuditHistory \? <div className="seo-dashboard-setup seo-domain-saved-audit">/);
  assert.match(analyzer, /<span>1 of 4<\/span>/);
  assert.match(analyzer, /Website project/);
  assert.match(analyzer, /\(!isInsightsHost\|\|activeView==="audit"\)/);
  assert.match(analyzer, /seoToolDescriptions\[activeView\]/);
  assert.match(panel, /\(tool==="all"\|\|tool==="suite"\)&&<h3>Advanced SEO workspace<\/h3>/);
  assert.match(panel, /Keyword metrics/);
  assert.match(panel, /seo-integration-unavailable/);
  const gbp = await read("../server/api/seo-gbp.js");
  assert.match(gbp, /configured:false,message:"Google Business Profile is not configured for this deployment/);
  assert.match(gbp, /configured:true,updatedAt/);
});
