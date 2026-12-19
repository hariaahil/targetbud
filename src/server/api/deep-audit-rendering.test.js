import test from "node:test";
import assert from "node:assert/strict";
import { extractBrowserRunHtml } from "./deep-audit.js";

test("extracts rendered HTML from a Browser Run result string", () => {
  assert.equal(extractBrowserRunHtml({ success: true, result: "<html><head></head><body>ok</body></html>" }), "<html><head></head><body>ok</body></html>");
});
test("extracts rendered HTML from result.html and result.content", () => {
  assert.equal(extractBrowserRunHtml({ result: { html: "<!doctype html><html></html>" } }), "<!doctype html><html></html>");
  assert.equal(extractBrowserRunHtml({ result: { content: "<html><body>rendered</body></html>" } }), "<html><body>rendered</body></html>");
});
test("rejects markdown or non-HTML payloads as rendered HTML", () => {
  assert.equal(extractBrowserRunHtml({ result: "# Heading" }), null);
  assert.equal(extractBrowserRunHtml({ result: { markdown: "# Heading" } }), null);
});
