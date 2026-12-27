import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const NEW_TOOL_PATHS = [
  "/free-tools/meta-tag-checker",
  "/free-tools/keyword-density-checker",
  "/free-tools/serp-snippet-preview",
  "/free-tools/robots-txt-tester",
  "/free-tools/sitemap-generator",
  "/free-tools/heading-analyzer",
  "/free-tools/canonical-checker",
  "/free-tools/internal-link-analyzer",
  "/free-tools/redirect-checker",
  "/free-tools/schema-generator"
];

test("all 10 new SEO tools are listed in TargetBudTools, routed in TargetBudHome, and indexed in worker", async () => {
  const tools = await readFile(path.join(root, "../TargetBudTools.jsx"), "utf8");
  const home = await readFile(path.join(root, "../TargetBudHome.jsx"), "utf8");
  const worker = await readFile(path.join(root, "../worker/index.js"), "utf8");
  const seoTools = await readFile(path.join(root, "../SeoFreeTools.jsx"), "utf8");

  for (const toolPath of NEW_TOOL_PATHS) {
    assert.ok(tools.includes(toolPath), `Missing tool card for ${toolPath}`);
    assert.ok(home.includes(toolPath), `Missing route for ${toolPath} in TargetBudHome.jsx`);
    assert.ok(worker.includes(toolPath), `Missing SSR metadata/sitemap entry for ${toolPath} in worker/index.js`);
  }

  for (const componentName of [
    "MetaTagCheckerPage",
    "KeywordDensityCheckerPage",
    "SerpSnippetPreviewPage",
    "RobotsTxtTesterPage",
    "SitemapGeneratorPage",
    "HeadingAnalyzerPage",
    "CanonicalCheckerPage",
    "InternalLinkAnalyzerPage",
    "RedirectCheckerPage",
    "SchemaGeneratorPage"
  ]) {
    assert.ok(seoTools.includes(`export function ${componentName}`), `Missing export ${componentName}`);
    assert.ok(home.includes(componentName), `Missing usage of ${componentName} in TargetBudHome.jsx`);
  }
});
