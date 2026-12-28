import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAuditHost,
  loadCachedSiteCrawl,
  saveCachedSiteCrawl,
  saveCrawlSnapshot,
  compareCrawlRecords
} from "../src/site-audit-storage.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

test("normalizeAuditHost normalizes scheme, www, and case", () => {
  assert.equal(normalizeAuditHost("https://WWW.Example.COM/path"), "example.com");
  assert.equal(normalizeAuditHost("example.com"), "example.com");
  assert.equal(normalizeAuditHost(""), "");
});

test("saveCachedSiteCrawl and loadCachedSiteCrawl restore the last audit across www variants", () => {
  const storage = createMemoryStorage();
  const crawl = {
    origin: "https://www.example.com",
    checkedAt: "2026-12-28T10:00:00.000Z",
    summary: { crawled: 12, discovered: 15, failedChecks: 2, warningChecks: 3 },
    pages: [{ url: "https://www.example.com/", status: 200 }]
  };
  assert.equal(saveCachedSiteCrawl(crawl, storage), true);
  const loaded = loadCachedSiteCrawl("https://example.com", storage);
  assert.equal(loaded.checkedAt, crawl.checkedAt);
  assert.equal(loaded.summary.crawled, 12);
});

test("compareCrawlRecords compares snapshots in chronological order regardless of selection order", () => {
  const storage = createMemoryStorage();
  const olderCrawl = {
    origin: "https://example.com",
    checkedAt: "2026-12-27T10:00:00.000Z",
    summary: { crawled: 10, discovered: 10, failedChecks: 3, warningChecks: 2 },
    siteAudit: {
      issues: [
        { issueKey: "missing_meta", name: "Missing meta description", bad: 2, warn: 0, affectedPageCount: 2 },
        { issueKey: "short_title", name: "Short title", bad: 0, warn: 3, affectedPageCount: 3 }
      ]
    }
  };
  const newerCrawl = {
    origin: "https://example.com",
    checkedAt: "2026-12-28T10:00:00.000Z",
    summary: { crawled: 14, discovered: 14, failedChecks: 1, warningChecks: 1 },
    siteAudit: {
      issues: [
        { issueKey: "short_title", name: "Short title", bad: 0, warn: 1, affectedPageCount: 1 },
        { issueKey: "missing_h1", name: "Missing H1", bad: 1, warn: 0, affectedPageCount: 1 }
      ]
    }
  };
  saveCrawlSnapshot(olderCrawl, 72, storage);
  saveCrawlSnapshot(newerCrawl, 86, storage);

  const recOlder = { url: "https://example.com", checkedAt: olderCrawl.checkedAt, score: 72 };
  const recNewer = { url: "https://example.com", checkedAt: newerCrawl.checkedAt, score: 86 };

  // Pass newer first, older second to verify chronological normalization
  const diff = compareCrawlRecords(recNewer, recOlder, storage);
  assert.equal(diff.scoreOlder, 72);
  assert.equal(diff.scoreNewer, 86);
  assert.equal(diff.scoreDelta, 14);
  assert.equal(diff.crawledDelta, 4);
  assert.equal(diff.errorsDelta, -2);
  assert.equal(diff.warningsDelta, -1);
  assert.equal(diff.fixedIssues.length, 1);
  assert.equal(diff.fixedIssues[0].title, "Missing meta description");
  assert.equal(diff.newIssues.length, 1);
  assert.equal(diff.newIssues[0].title, "Missing H1");
  assert.equal(diff.changedIssues.length, 1);
  assert.equal(diff.changedIssues[0].beforeCount, 3);
  assert.equal(diff.changedIssues[0].afterCount, 1);
});

test("compareCrawlRecords falls back to summary lines when crawl snapshots are absent", () => {
  const storage = createMemoryStorage();
  const older = {
    url: "https://example.com",
    checkedAt: "2026-12-27T10:00:00.000Z",
    score: 70,
    summary: "Meta description: Missing on 2 pages\nH1 heading: Good"
  };
  const newer = {
    url: "https://example.com",
    checkedAt: "2026-12-28T10:00:00.000Z",
    score: 85,
    summary: "Meta description: Good\nH1 heading: Good"
  };
  const diff = compareCrawlRecords(older, newer, storage);
  assert.equal(diff.hasSnapshots, false);
  assert.equal(diff.scoreDelta, 15);
  assert.equal(diff.fixedIssues.length, 1);
  assert.equal(diff.newIssues.length, 1);
  assert.equal(diff.unchangedCount, 1);
});
