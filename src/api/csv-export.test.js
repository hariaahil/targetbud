import test from "node:test";
import assert from "node:assert/strict";
import { buildCsv, csvCell } from "../csv-export.js";

test("CSV cells quote values and escape embedded quotes", () => {
  assert.equal(csvCell('A "quoted" title'), '"A ""quoted"" title"');
});

test("CSV export neutralizes formula-leading and whitespace-prefixed cells", () => {
  const csv = buildCsv([
    ["URL", "Title", "Other"],
    ["https://example.com/", '=HYPERLINK("https://evil.example","click")', "  @SUM(A1:A2)"],
    ["normal", "+1+1", "-1+2"]
  ]);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"'  @SUM/);
  assert.match(csv, /"'+1\+1"/);
  assert.match(csv, /"'-1\+2"/);
  assert.ok(csv.includes("\\r\\n"));
});
