import test from "node:test";
import assert from "node:assert/strict";
import { scoreAudit, summarizeAudit } from "../seo-scoring.js";

test("notices and unavailable measurements do not reduce Site Health", () => {
  const result = summarizeAudit([
    { name: "Missing hreflang", status: "warn", severity: "notice" },
    { name: "PageSpeed API", status: "warn", severity: "unavailable" },
    { name: "Canonical", status: "good" }
  ], 8);
  assert.equal(result.score, 100);
  assert.equal(result.notices, 1);
  assert.equal(result.notMeasured, 1);
  assert.equal(result.passedChecks, 1);
});
test("errors have greater impact than warnings", () => {
  const warning = scoreAudit({ checks: [{ name: "Broken link", status: "warn", severity: "warning", affectedPageCount: 1 }], crawl: { pageCount: 8 } });
  const error = scoreAudit({ checks: [{ name: "Blocked homepage", status: "bad", severity: "error", affectedPageCount: 1 }], crawl: { pageCount: 8 } });
  assert.ok(error < warning);
});
test("duplicate sources for one issue type are grouped", () => {
  const one = summarizeAudit([{ name: "Duplicate titles", issueKey: "duplicate_titles", status: "warn", severity: "warning", affectedPageCount: 3 }], 8);
  const repeated = summarizeAudit([
    { name: "Duplicate titles", issueKey: "duplicate_titles", status: "warn", severity: "warning", affectedPageCount: 3 },
    { name: "Duplicate titles (second source)", issueKey: "duplicate_titles", status: "warn", severity: "warning", affectedPageCount: 2 }
  ], 8);
  assert.equal(repeated.warnings, 1);
  assert.equal(repeated.score, one.score);
});
test("issues affecting more crawled pages have more impact", () => {
  const onePage = scoreAudit({ checks: [{ name: "Broken links", status: "warn", severity: "warning", affectedPageCount: 1 }], crawl: { pageCount: 8 } });
  const allPages = scoreAudit({ checks: [{ name: "Broken links", status: "warn", severity: "warning", affectedPageCount: 8 }], crawl: { pageCount: 8 } });
  assert.ok(allPages < onePage);
});
test("legacy statuses have safe severity defaults", () => {
  assert.ok(scoreAudit([{ name: "Old error", status: "bad" }]) < scoreAudit([{ name: "Old warning", status: "warn" }]));
  assert.equal(scoreAudit([]), 100);
});
