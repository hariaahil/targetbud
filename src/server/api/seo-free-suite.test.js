import test from "node:test";
import assert from "node:assert/strict";
import handler from "./seo-suite.js";

async function call(body) {
  let status = 200;
  let payload = null;
  const req = {
    method: "POST",
    url: "https://insights.targetbud.com/api/seo-suite",
    headers: {},
    socket: { remoteAddress: "127.0.0.1" },
    body
  };
  const res = {
    setHeader() { return this; },
    status(code) { status = code; return this; },
    json(value) { payload = value; return this; }
  };
  await handler(req, res);
  return { status, payload };
}

test("free-keyword-overview works without DataForSEO credentials", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  delete process.env.DATAFORSEO_LOGIN;
  t.after(() => { if (login !== undefined) process.env.DATAFORSEO_LOGIN = login; });

  const result = await call({ action: "free-keyword-overview", keyword: "best seo audit tool" });
  assert.equal(result.status, 200);
  assert.equal(result.payload.mode, "free-first-party");
  assert.equal(result.payload.intent, "Commercial");
  assert.equal(result.payload.thirdPartyMetrics.comingSoon, true);
  assert.ok(result.payload.variations.length >= 8);
});

test("free-keyword-magic filters ideas by intent and include/exclude terms", async () => {
  const result = await call({
    action: "free-keyword-magic",
    keyword: "website crawler",
    filters: { include: "free", intent: "commercial" }
  });
  assert.equal(result.status, 200);
  assert.ok(result.payload.rows.length >= 1);
  assert.ok(result.payload.rows.every(r => r.keyword.includes("free")));
});

test("free-compare-domains and free-content-gap extract and compare live HTML signals", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const u = String(url);
    const html = u.includes("competitor.com")
      ? `<html><head><title>Competitor Marketing Platform</title><meta name="description" content="Marketing analytics and automation software."></head><body><h1>Competitor Marketing Platform</h1><p>marketing automation marketing analytics growth software</p><a href="https://partner.org">Partner</a></body></html>`
      : `<html><head><title>Example SEO Tool</title><meta name="description" content="Free SEO audit tool."></head><body><h1>Example SEO Tool</h1><p>seo audit seo audit keyword checker</p></body></html>`;
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  });

  const comp = await call({ action: "free-compare-domains", domain: "example.com", competitor: "competitor.com" });
  assert.equal(comp.status, 200);
  assert.equal(comp.payload.primary.domain, "example.com");
  assert.equal(comp.payload.competitor.domain, "competitor.com");
  assert.ok(comp.payload.competitorOnlyKeywords.some(k => k.keyword.includes("marketing")));

  const gap = await call({ action: "free-content-gap", domain: "example.com", competitor: "competitor.com" });
  assert.equal(gap.status, 200);
  assert.ok(gap.payload.keywordGaps.some(k => k.keyword.includes("marketing")));
});

test("free-organic-research rejects private/localhost URLs", async () => {
  const result = await call({ action: "free-organic-research", domain: "http://127.0.0.1/admin" });
  assert.equal(result.status, 400);
  assert.match(result.payload.error, /Private or reserved/);
});
