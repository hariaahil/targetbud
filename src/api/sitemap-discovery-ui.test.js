import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("public homepage exposes a separate on-demand sitemap discovery action and result states", async () => {
  const source = await readFile(new URL("../TargetBudHome.jsx", import.meta.url), "utf8");
  assert.match(source, /Discover sitemap URLs/);
  assert.match(source, /api\/sitemap-discovery/);
  assert.match(source, /Sitemap discovery/);
  assert.match(source, /sitemapResult\.urls\.map/);
  assert.match(source, /sitemapResult\.errors\.map/);
  assert.match(source, /isDiscoveringSitemap/);
});
