import test from "node:test";
import assert from "node:assert/strict";
import { buildSeoActionPlan } from "./seo-action-plan.js";

test("prioritizes missing titles and H1s as high priority", () => {
  const plan = buildSeoActionPlan({ crawl: { pages: [{ url: "https://example.com/", title: "", description: "", h1: [], canonical: "", imagesMissingAlt: 2, wordCount: 40 }] } });
  assert.equal(plan.counts.high, 2);
  assert.ok(plan.items.find(x => x.id === "title-missing"));
  assert.ok(plan.items.find(x => x.id === "h1-missing"));
});

test("deduplicates repeated site-wide findings and retains affected URLs", () => {
  const plan = buildSeoActionPlan({ crawl: { pages: [
    { url: "https://example.com/a", title: "", description: "", h1: [], canonical: "", imagesMissingAlt: 0, wordCount: 100 },
    { url: "https://example.com/b", title: "", description: "", h1: [], canonical: "", imagesMissingAlt: 0, wordCount: 100 }
  ] } });
  const title = plan.items.find(x => x.id === "title-missing");
  assert.equal(plan.items.filter(x => x.id === "title-missing").length, 1);
  assert.deepEqual(title.affectedUrls, ["https://example.com/a", "https://example.com/b"]);
});

test("reports duplicate metadata, crawl failures and mobile performance", () => {
  const plan = buildSeoActionPlan({
    crawl: { pages: [], failedPages: [{ url: "https://example.com/missing", status: 404 }] },
    duplicates: { titles: [{ urls: ["https://example.com/a", "https://example.com/b"] }], descriptions: [] },
    performance: { scores: { performance: 42 } }
  });
  assert.ok(plan.items.some(x => x.id === "duplicate-titles" && x.priority === "high"));
  assert.ok(plan.items.some(x => x.id === "crawl-failures" && x.priority === "high"));
  assert.ok(plan.items.some(x => x.id === "mobile-performance" && x.priority === "high"));
});

test("returns an empty plan for an empty report and caps output", () => {
  assert.equal(buildSeoActionPlan({}).total, 0);
  const pages = Array.from({ length: 60 }, (_, i) => ({ url: "https://example.com/" + i, title: "", description: "", h1: [], canonical: "", imagesMissingAlt: 1, wordCount: 20 }));
  assert.ok(buildSeoActionPlan({ crawl: { pages } }).items.length <= 40);
});
