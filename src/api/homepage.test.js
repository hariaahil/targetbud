import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const component = await readFile(path.join(root, "../TargetBudHome.jsx"), "utf8");
const home = component.slice(component.indexOf("function Home()"), component.indexOf("function ReportPage()"));
const report = component.slice(component.indexOf("function ReportPage()"), component.indexOf("const legal = {"));
const html = await readFile(path.join(root, "../index.html"), "utf8");

test("homepage is focused on the free public website SEO audit", () => {
  assert.ok(component.includes("Free Website SEO Audit. Find Issues. Know What to Fix."));
  assert.ok(component.includes("Run free SEO audit"));
  assert.ok(component.includes("WHAT THE SEO CHECKER REVIEWS"));
  assert.ok(component.includes("HOW IT WORKS"));
  assert.ok(html.includes("Free Website SEO Audit & SEO Checker | TargetBud"));
  assert.match(html, /isCloudflarePreviewHost/);
  assert.match(html, /endsWith\("\.workers\.dev"\)/);
  assert.match(html, /endsWith\("\.pages\.dev"\)/);
  assert.ok(html.includes('"@type": "SoftwareApplication"'));
  assert.ok(html.includes('"price": "0"'));
});

test("homepage targets free SEO audit and checker search intent with accurate scope", async () => {
  assert.match(home, /free SEO checker/i);
  assert.match(home, /technical SEO/i);
  assert.match(home, /up to 100 pages/i);
  assert.match(home, /50 sitemap documents and 10,000 sitemap URLs/i);
  assert.match(home, /External links are recorded but not fetched/i);
  assert.match(home, /Does TargetBud show my Google rankings, keyword data, backlinks or website speed/);
  const worker = await readFile(path.join(root, "../worker/index.js"), "utf8");
  assert.ok(worker.includes('title: "Free Website SEO Audit & SEO Checker | TargetBud"'));
  assert.ok(worker.includes('"/": "Free Website SEO Audit. Find Issues. Know What to Fix."'));
});

test("homepage exposes only the requested primary navigation", () => {
  assert.ok(component.includes('<a href="/" onClick={closeMenu}>Home</a>'));
  assert.ok(component.includes('<a href="/about" onClick={closeMenu}>About us</a>'));
  assert.ok(component.includes('<a href="/contact" onClick={closeMenu}>Contact us</a>'));
  assert.ok(component.includes('<a href="/blog" onClick={closeMenu}>Blogs</a>'));
  assert.doesNotMatch(component, /href="#how-it-works"|href="#checks"|href="#faq"/);
  assert.doesNotMatch(component, /Open SiteForge|Browser MCP|Keyword Research|Backlink Explorer|Rank Tracking|Coming soon/);
});

test("homepage always starts a website crawl with one shared URL input", () => {
  assert.doesNotMatch(home, /name="audit-mode" value="single"|Check one page|single-page|Direct URL Analysis|mode=single|one page|Choose what to check|page or finds pages|auditMode|setAuditMode/i);
  assert.match(home, /name="audit-mode" value="sitemap"/);
  assert.match(home, /Check my website/);
  assert.match(home, /checked readOnly/);
  assert.match(home, /Enter your website URL/);
  assert.match(home, /placeholder="https:\/\/example\.com"/);
  assert.match(home, /mode=sitemap/);
  assert.match(home, /onSubmit={handleSearch}/);
  assert.match(home, /window\.location\.assign\(reportUrl\)/);
  assert.doesNotMatch(home, /window\.open\(/);
  assert.doesNotMatch(home, /FULL WEBSITE SEO AUDIT|SITE-WIDE FINDINGS|PAGE-BY-PAGE RESULTS|PAGE CHECK SCORE|DETAILED FINDINGS|fetch\("\/api\//);
  assert.match(home, /tb-stage-hero-art/);
  assert.match(home, /Illustration of report sections · Not live audit data/);
  assert.match(report, /const mode = "sitemap"/);
  assert.match(report, /const endpoint = "\/api\/site-crawl"/);
  assert.match(report, /const body = \{ domain: normalizedUrl, extendedProbes: true \}/);
  assert.doesNotMatch(report, /\/api\/analyze|Page SEO Audit Report|PAGE CHECK SCORE|mode=single/);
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
  assert.match(component, /aria-label={menuOpen \? "Close navigation menu" : "Open navigation menu"}/);
  assert.match(component, /aria-expanded={menuOpen}/);
  assert.match(css, /\.header nav\.nav-open\{display:flex!important\}/);
  assert.match(css, /\.header \.menu\{display:inline-flex/);
});

test("report page is website-crawl only, including legacy report URLs", () => {
  assert.match(report, /Website SEO Audit Report/);
  assert.match(report, /Discovering robots\.txt, sitemaps & homepage/);
  assert.match(report, /\/api\/site-crawl/);
  assert.doesNotMatch(report, /\/api\/analyze|Page SEO Audit Report|PAGE CHECK SCORE|singleSection|mode=single/);
  assert.match(report, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(report, /target\.protocol/);
});
