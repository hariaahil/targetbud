import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

test("Insights branding refresh stays scoped to the Insights app", async () => {
  const css = await readFile(resolve(here, "../src/seo-analyzer.css"), "utf8");
  assert.match(css, /\.seo-insights\s*\{/);
  assert.match(css, /--tb-navy:\s*#10294b/i);
  assert.match(css, /--tb-orange:\s*#f85620/i);
  assert.match(css, /\.seo-brand::before[\s\S]*?url\("\/favicon\.svg"\)/);
  assert.match(css, /\.seo-sidebar > button\.active/);
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /\.seo-insights \.seo-workspace-main/);
  assert.doesNotMatch(css, /(^|[\n}])\s*body\s*\{/);
});
