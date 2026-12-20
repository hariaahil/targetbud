import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const component = await readFile(path.join(root, "../TargetBudHome.jsx"), "utf8");
const html = await readFile(path.join(root, "../index.html"), "utf8");

test("homepage is focused on the free public website SEO audit", () => {
  assert.match(component, /Find what's holding your website back/);
  assert.match(component, /Run free audit/);
  assert.match(component, /WHAT THE AUDIT CHECKS/);
  assert.match(component, /How it works/);
  assert.match(html, /Free Website SEO Audit Tool \| TargetBud/);
});

test("homepage exposes only the Stage 1 audit navigation", () => {
  assert.match(component, /href="\/#how-it-works"/);
  assert.match(component, /href="\/#checks"/);
  assert.match(component, /href="\/#faq"/);
  assert.doesNotMatch(component, /Open SiteForge|Browser MCP|Keyword Research|Backlink Explorer|Rank Tracking|Coming soon/);
});

test("homepage offers two crawl modes above one shared search input", () => {
  assert.match(component, /name="audit-mode" value="single"/);
  assert.match(component, /name="audit-mode" value="sitemap"/);
  assert.match(component, /Crawl Single Page/);
  assert.match(component, /Crawl Sitemap/);
  assert.match(component, /onSubmit={handleSearch}/);
  assert.match(component, /fetch\("\/api\/analyze"/);
  assert.match(component, /fetch\("\/api\/site-crawl"/);
  assert.match(component, /Checks only the exact URL entered/);
  assert.match(component, /audits their listed pages only/);
  assert.doesNotMatch(component, /Preview sitemap URLs|Crawl sitemap URLs/);
});

test("footer retains compact legal and contact navigation", () => {
  assert.match(component, /href="\/privacy-policy"/);
  assert.match(component, /href="\/terms"/);
  assert.match(component, /href="\/contact"/);
});

test("homepage includes responsive and reduced-motion styling", async () => {
  const css = await readFile(path.join(root, "../targetbud-home.css"), "utf8");
  assert.match(css, /max-width:650px/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /tb-audit-mode-picker/);
});

test("audit opens a dedicated report route and renders visual detailed findings", () => {
  assert.match(component, /window\.open\("\/report\?reportId=/);
  assert.match(component, /path === "\/report"/);
  assert.match(component, /SEO audit report/);
  assert.match(component, /DETAILED FINDINGS/);
  assert.match(component, /PAGE CHECK SCORE/);
  assert.match(component, /targetbud-report-/);
});
