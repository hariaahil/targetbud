import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

test("Organic Keyword Explorer UI exposes required fields, table columns, and controls", async () => {
  const ui = await readFile(path.join(root, "../OrganicKeywordExplorer.jsx"), "utf8");
  assert.match(ui, /Organic Keyword <em>Explorer<\/em>/);
  assert.match(ui, /Discover keywords where any website ranks in Google&apos;s organic search results\./);
  assert.match(ui, /Website domain or URL/);
  assert.match(ui, /Search engine/);
  assert.match(ui, /value="google"/);
  assert.match(ui, /Country/);
  assert.match(ui, /value="in".*India|label: "India"/s);
  assert.match(ui, /Device/);
  assert.match(ui, /value="desktop"/);
  assert.match(ui, /Maximum results/);
  assert.match(ui, /Discover Keywords/);
  assert.match(ui, /\/api\/organic-keywords/);
  assert.match(ui, /<th>Keyword<\/th>/);
  assert.match(ui, /<th>Google Position<\/th>/);
  assert.match(ui, /<th>Ranking URL<\/th>/);
  assert.match(ui, /<th>Domain<\/th>/);
  assert.match(ui, /<th>Checked<\/th>/);
  assert.match(ui, /Sort position:/);
  assert.match(ui, /Refresh results/);
  assert.match(ui, /Export CSV/);
  assert.match(ui, /No verified Top 10 rankings found/);
  assert.match(ui, /Candidate keywords checked/);
});

test("Organic Keyword Explorer route is wired in TargetBudHome, TargetBudTools, and worker/index.js", async () => {
  const home = await readFile(path.join(root, "../TargetBudHome.jsx"), "utf8");
  const tools = await readFile(path.join(root, "../TargetBudTools.jsx"), "utf8");
  const worker = await readFile(path.join(root, "../worker/index.js"), "utf8");

  assert.ok(home.includes('"/free-tools/organic-keyword-explorer"'));
  assert.ok(home.includes("<OrganicKeywordExplorerPage />"));
  assert.ok(tools.includes('"/free-tools/organic-keyword-explorer"'));
  assert.ok(tools.includes("Organic Keyword Explorer"));
  assert.ok(worker.includes('"/free-tools/organic-keyword-explorer"'));
});
