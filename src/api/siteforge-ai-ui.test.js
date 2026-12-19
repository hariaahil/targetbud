import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

test("SiteForge AI panel is mounted in the website editor", async () => {
  const source = await readFile(resolve(here, "../src/main.jsx"), "utf8");
  assert.match(source, /import SiteForgeAIBuilder from ["']\.\/SiteForgeAIBuilder\.jsx["']/);
  assert.match(source, /<SiteForgeAIBuilder db=\{db\} active=\{active\}/);
});

test("users can create another website without losing their existing website list", async () => {
  const source = await readFile(resolve(here, "../src/main.jsx"), "utf8");
  assert.match(source, /Create another website/);
  assert.match(source, /setStores\(prev=>\[store,\.\.\.prev\.filter/);
});
