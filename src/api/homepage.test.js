import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const component = await readFile(path.join(root, "../TargetBudHome.jsx"), "utf8");
const html = await readFile(path.join(root, "../index.html"), "utf8");

test("homepage communicates TargetBud's digital marketing purpose", () => {
  assert.match(component, /DIGITAL MARKETING, MADE PRACTICAL/);
  assert.match(component, /Make your next/);
  assert.match(component, /growth move/);
  assert.match(html, /Practical Digital Marketing Tools/);
});

test("homepage links to the live SEO Analyzer and tools directory", () => {
  assert.match(component, /https:\/\/seo\.targetbud\.com\//);
  assert.match(component, /href="\/tools"/);
  assert.match(component, /Open SEO Analyzer/);
});

test("homepage labels upcoming tools honestly", () => {
  assert.match(component, /Coming soon/);
  assert.match(component, /no placeholder tools pretending to be live/);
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
