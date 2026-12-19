import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage exposes an explicit on-demand site crawl with cancellation and page results", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  assert.match(source, /const handleSiteCrawl = async/);
  assert.match(source, /new AbortController/);
  assert.ok(source.includes("signal: controller.signal"));
  assert.match(source, /Run full-site crawl \(targetbud\.com\)/);
  assert.match(source, /api\/site-crawl/);
  assert.match(source, /Cancel crawl/);
  assert.match(source, /crawlResult\.pages\.map/);
  assert.match(source, /canonical duplicates/);
});
