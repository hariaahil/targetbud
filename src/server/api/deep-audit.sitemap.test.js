import test from "node:test";
import assert from "node:assert/strict";
import { decodeSitemapXml, parseSitemapDocument } from "./deep-audit.js";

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
