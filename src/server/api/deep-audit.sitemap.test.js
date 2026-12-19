import test from "node:test";
import assert from "node:assert/strict";
import { decodeSitemapXml, parseSitemapDocument, normalizeCrawlUrl, isLikelyPageUrl } from "./deep-audit.js";

test("decodes named and numeric XML entities in sitemap locations", () => {
  assert.equal(decodeSitemapXml("https://example.com/a?x=1&amp;y=2"), "https://example.com/a?x=1&y=2");
  assert.equal(decodeSitemapXml("caf&#233; &#x1F680;"), "café 🚀");
});

test("parses a sitemap URL set and normalizes fragments and duplicates", () => {
  const xml = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/a&amp;b#section</loc></url><url><loc>https://example.com/a&amp;b</loc></url></urlset>';
  const result = parseSitemapDocument(xml, "https://example.com/sitemap.xml", "https://example.com");
  assert.equal(result.type, "urlset");
  assert.deepEqual(result.locations, ["https://example.com/a&b"]);
  assert.equal(result.invalidCount, 0);
});

test("parses namespaced sitemap indexes", () => {
  const xml = '<sm:sitemapindex xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9"><sm:sitemap><sm:loc>https://example.com/child.xml</sm:loc></sm:sitemap></sm:sitemapindex>';
  const result = parseSitemapDocument(xml, "https://example.com/sitemap.xml", "https://example.com");
  assert.equal(result.type, "index");
  assert.deepEqual(result.locations, ["https://example.com/child.xml"]);
});

test("rejects cross-origin, non-http and credential-bearing sitemap locations", () => {
  const xml = '<urlset><url><loc>https://evil.example/steal</loc></url><url><loc>file:///etc/passwd</loc></url><url><loc>https://user:pass@example.com/private</loc></url><url><loc>https://example.com/ok</loc></url></urlset>';
  const result = parseSitemapDocument(xml, "https://example.com/sitemap.xml", "https://example.com");
  assert.deepEqual(result.locations, ["https://example.com/ok"]);
  assert.equal(result.invalidCount, 3);
});

test("rejects documents without exactly one recognized sitemap root", () => {
  assert.equal(parseSitemapDocument("<html/>", "https://example.com/sitemap.xml", "https://example.com").type, "invalid");
  assert.equal(parseSitemapDocument("<urlset/><sitemapindex/>", "https://example.com/sitemap.xml", "https://example.com").type, "invalid");
});


test("normalizes fragments and tracking parameters but preserves functional query values", () => {
  assert.equal(
    normalizeCrawlUrl("https://example.com/products?id=42&utm_source=newsletter&gclid=abc#reviews", "https://example.com/", "https://example.com"),
    "https://example.com/products?id=42"
  );
  assert.equal(
    normalizeCrawlUrl("https://example.com/search?q=red+shoes&page=2", "https://example.com/", "https://example.com"),
    "https://example.com/search?q=red+shoes&page=2"
  );
});

test("deduplicates URLs that differ only by fragments or tracking parameters", () => {
  const base = "https://example.com/";
  const origin = "https://example.com";
  const first = normalizeCrawlUrl("/category?utm_campaign=spring#top", base, origin);
  const second = normalizeCrawlUrl("https://example.com/category#bottom", base, origin);
  assert.equal(first, second);
});

test("rejects cross-origin, credential-bearing and non-HTTP crawl URLs", () => {
  const origin = "https://example.com";
  assert.equal(normalizeCrawlUrl("https://evil.example/page", origin, origin), null);
  assert.equal(normalizeCrawlUrl("https://user:pass@example.com/page", origin, origin), null);
  assert.equal(normalizeCrawlUrl("javascript:alert(1)", origin, origin), null);
});

test("filters obvious non-page assets without rejecting extensionless or query-based pages", () => {
  for (const path of ["/image.webp", "/document.pdf", "/app.js", "/styles.css", "/archive.zip", "/font.woff2"]) {
    assert.equal(isLikelyPageUrl("https://example.com" + path), false, path);
  }
  assert.equal(isLikelyPageUrl("https://example.com/products/42"), true);
  assert.equal(isLikelyPageUrl("https://example.com/search?q=manual.pdf"), true);
  assert.equal(isLikelyPageUrl("https://example.com/download"), true);
});
