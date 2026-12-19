import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const component = await readFile(path.join(root, "../TargetBudHome.jsx"), "utf8");
const html = await readFile(path.join(root, "../index.html"), "utf8");

test("homepage communicates TargetBud's practical digital marketing purpose", () => {
  assert.match(component, /DIGITAL MARKETING, MADE PRACTICAL/);
  assert.match(component, /Audit your website, improve on-page content/);
  assert.match(component, /MAKE YOUR NEXT MOVE COUNT/);
  assert.match(html, /Build a website, improve search visibility and explore practical digital marketing tools with TargetBud/);
});

test("homepage links to the live SEO Analyzer and tools directory", () => {
  assert.match(component, /https:\/\/insights\.targetbud\.com\//);
  assert.match(component, /href="\/tools"/);
  assert.match(component, /Open SEO Workspace/);
});

test("homepage lists only tools available in production", () => {
  const toolCatalog = component.slice(component.indexOf("const tools = ["), component.indexOf("const posts = ["));
  assert.equal((toolCatalog.match(/"Available now"/g) || []).length, 3);
  assert.doesNotMatch(component, /Coming soon/);
  assert.doesNotMatch(component, /Keyword Research|Competitor Analysis|Backlink Explorer|Rank Tracking/);
  assert.match(component, /In the roadmap/);
});

test("homepage navigation and interactive tool filters have accessible controls", () => {
  assert.match(component, /aria-label="Main navigation"/);
  assert.match(component, /aria-expanded=\{menuOpen\}/);
  assert.match(component, /type="button"/);
});

test("homepage includes responsive and reduced-motion styling", async () => {
  const css = await readFile(path.join(root, "../targetbud-home.css"), "utf8");
  assert.match(css, /max-width:650px/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
});
