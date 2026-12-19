import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCrawlUrl, parseRobotsRules, robotsAllows } from "./deep-audit.js";

test("crawl URL normalization removes fragments and common tracking parameters", () => {
  assert.equal(
    normalizeCrawlUrl("https://Example.com/products?utm_source=newsletter&id=4#details"),
    "https://example.com/products?id=4"
  );
});

test("robots parser selects the crawler-specific group over wildcard rules", () => {
  const rules = parseRobotsRules([
    "User-agent: *",
    "Disallow: /private",
    "User-agent: TargetBudSEOAnalyzer",
    "Allow: /private/public",
    "Disallow: /private"
  ].join("\n"));
  assert.equal(robotsAllows("/private/public/item", rules), true);
  assert.equal(robotsAllows("/private/item", rules), false);
  assert.equal(robotsAllows("/public", rules), true);
});

test("robots matching supports wildcard and end-anchor rules", () => {
  const rules = parseRobotsRules("User-agent: *\nDisallow: /*?preview=1$");
  assert.equal(robotsAllows("/page?preview=1", rules), false);
  assert.equal(robotsAllows("/page?preview=1&x=2", rules), true);
});

test("robots allow wins over disallow when equally specific", () => {
  const rules = parseRobotsRules("User-agent: *\nDisallow: /assets/\nAllow: /assets/public/");
  assert.equal(robotsAllows("/assets/private/a.css", rules), false);
  assert.equal(robotsAllows("/assets/public/a.css", rules), true);
});
