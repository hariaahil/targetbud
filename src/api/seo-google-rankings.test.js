import test from "node:test";
import assert from "node:assert/strict";
import { aggregateSearchConsoleQueryRows, getSearchConsoleDateRanges } from "../server/api/seo-google.js";

test("Search Console date ranges exclude the latest three incomplete days", () => {
  const ranges = getSearchConsoleDateRanges(7, new Date("2026-12-26T18:00:00.000Z"));
  assert.equal(ranges.startDate, "2026-12-17");
  assert.equal(ranges.endDate, "2026-12-23");
  assert.equal(ranges.previousStartDate, "2026-12-10");
  assert.equal(ranges.previousEndDate, "2026-12-16");
});

test("Search Console date ranges normalize unsupported periods to 28 days", () => {
  const ranges = getSearchConsoleDateRanges(45, new Date("2026-12-26T00:00:00.000Z"));
  assert.equal(ranges.days, 28);
  assert.equal(ranges.endDate, "2026-12-23");
});

test("Search Console query rows combine clicks and impressions with impression-weighted position", () => {
  const rows = aggregateSearchConsoleQueryRows([
    { keys: ["digital growth agency"], clicks: 2, impressions: 10, ctr: 0.2, position: 8 },
    { keys: ["digital growth agency"], clicks: 1, impressions: 30, ctr: 0.033, position: 12 },
    { keys: ["seo agency"], clicks: 4, impressions: 20, ctr: 0.2, position: 5 }
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].query, "digital growth agency");
  assert.equal(rows[0].clicks, 3);
  assert.equal(rows[0].impressions, 40);
  assert.equal(rows[0].position, 11);
  assert.equal(rows[0].ctr, 0.075);
  assert.equal(rows[1].query, "seo agency");
});

test("Search Console query aggregation ignores blank query strings", () => {
  assert.deepEqual(aggregateSearchConsoleQueryRows([{ keys: [""], clicks: 3, impressions: 5, position: 4 }]), []);
});
