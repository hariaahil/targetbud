import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

test("SEO Analyzer declares state before effects that read state in dependency arrays", async () => {
  const source = await readFile(resolve(here, "../src/SeoAnalyzer.jsx"), "utf8");
  const component = source.slice(source.indexOf("export default function SeoAnalyzer(){"));
  const firstEffect = component.indexOf("useEffect(");
  const firstState = component.indexOf("useState(");
  assert.notEqual(firstEffect, -1, "SEO Analyzer should register effects");
  assert.notEqual(firstState, -1, "SEO Analyzer should declare state");
  assert.ok(firstState < firstEffect, "state declarations must run before effects and their dependency arrays");
  assert.match(component, /\[audit\]\);/);
  assert.match(component, /\[session\?\.access_token\]\);/);
});

test("crawl jobs do not call undeclared recurring-schedule state or handlers", async () => {
  const source = await readFile(resolve(here, "../src/SeoCrawlJobs.jsx"), "utf8");
  assert.doesNotMatch(source, /setSchedules\s*\(/);
  assert.doesNotMatch(source, /\bfrequency\b/);
});
