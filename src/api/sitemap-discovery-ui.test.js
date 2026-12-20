import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("public homepage routes its shared Search action to the selected sitemap crawl mode", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  assert.match(source, /name="audit-mode" value="single"/);
  assert.match(source, /name="audit-mode" value="sitemap"/);
  assert.match(source, /Crawl Sitemap/);
  assert.match(source, /onSubmit={handleSearch}/);
  assert.match(source, /if \(auditMode === "sitemap"\)/);
  assert.match(source, /fetch\("\/api\/site-crawl"/);
  assert.match(source, /crawlResult\.pages\.map/);
  assert.match(source, /Cancel crawl/);
  assert.doesNotMatch(source, /Preview sitemap URLs|api\/sitemap-discovery/);
});
