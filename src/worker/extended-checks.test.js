import test from "node:test";
import assert from "node:assert/strict";
import { buildExtendedReport, detectTechStack, extractTopKeywords, buildLlmsTxtTemplate } from "./extended-checks.js";

test("detects Cloudflare stack and tailors header snippets in action plan", () => {
  const headers = new Headers({
    "content-type": "text/html; charset=utf-8",
    "cf-ray": "abc123-BOM",
    "content-encoding": "br"
  });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Example SEO Guide</title></head><body><main><h1>Example</h1><p>Useful guide content repeated for keyword checks and seo guide quality evaluation.</p></main></body></html>`;
  const report = buildExtendedReport({
    rawHtml: html,
    url: "https://example.com/",
    headers,
    status: 200,
    timingMs: 240,
    probes: {
      robots: { ok: true, status: 200, body: "User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml" },
      llms: { ok: true, status: 404, body: "" },
      securityTxt: { ok: true, status: 404, body: "" },
      soft404: { ok: true, status: 404, contentType: "text/html" },
      aiFirewall: [{ agent: "GPTBot", ok: true, status: 200 }],
      spf: { ok: true, records: ["v=spf1 include:_spf.google.com ~all"] },
      dmarc: { ok: true, records: [] },
      caa: { ok: true, records: [] }
    },
    sitemapInfo: { found: true, totalUrls: 5, sourcesChecked: 1 }
  });
  assert.equal(report.stack.primaryHost, "Cloudflare");
  const hstsAction = report.actionPlan.find(item => item.key === "sec_hsts");
  assert.ok(hstsAction, "missing HSTS should appear in action plan");
  assert.equal(hstsAction.stackSpecific, true);
  assert.match(hstsAction.codeSnippet, /Cloudflare Dashboard/);
  assert.equal(report.summary.total > 60, true);
  assert.equal(report.aiReadiness.bots.length, 13);
  assert.equal(report.aiReadiness.spaShell, false);
  const spaReport = buildExtendedReport({
    rawHtml: '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>',
    url: "https://spa.example/",
    headers: new Headers({ "content-type": "text/html" }),
    status: 200,
    probes: {}
  });
  assert.equal(spaReport.aiReadiness.spaShell, true);
  assert.ok(report.categories.some(c => c.id === "accessibility"));
  assert.ok(report.categories.some(c => c.id === "security"));
  assert.ok(report.categories.some(c => c.id === "sitemaps"));
  assert.equal(report.serpPreview.title, "Example SEO Guide");
});

test("detects schema required and recommended fields and extracts raw JSON-LD", () => {
  const html = `<!doctype html><html lang="en"><head>
    <title>Software App</title>
    <script type="application/ld+json; charset=utf-8">{"@context":"https://schema.org","@type":"Organization","name":"Acme","url":"https://acme.example"}</script>
  </head><body><main><h1>Acme</h1></main></body></html>`;
  const report = buildExtendedReport({
    rawHtml: html,
    url: "https://acme.example/",
    headers: new Headers({ "content-type": "text/html" }),
    status: 200,
    probes: {}
  });
  assert.deepEqual(report.schemaDetails.types, ["Organization"]);
  assert.equal(report.schemaDetails.invalidCount, 0);
  const org = report.schemaDetails.items[0];
  assert.deepEqual(org.presentRequired, ["name", "url"]);
  assert.ok(org.missingRecommended.includes("sameAs"));
  assert.equal(report.schemaDetails.rawBlocks.length, 1);
});

test("extractTopKeywords and detectTechStack and buildLlmsTxtTemplate work cleanly", () => {
  const keywords = extractTopKeywords("seo audit tool free seo audit checklist website seo audit", 5);
  assert.equal(keywords[0].term, "audit");
  assert.equal(keywords[0].count, 3);
  const stack = detectTechStack('<div id="root"></div><script type="module" src="/app.js"></script>', new Headers({ server: "nginx" }));
  assert.equal(stack.primaryHost, "Nginx");
  assert.ok(stack.technologies.some(t => t.name === "SPA (Client-Rendered)"));
  const llms = buildLlmsTxtTemplate("https://targetbud.com/", "TargetBud | Free SEO", "Free SEO audit.");
  assert.match(llms, /# TargetBud/);
  assert.match(llms, /https:\/\/targetbud\.com\//);
});

test("extended report places checks in the right user-facing categories with descriptions", () => {
  const report = buildExtendedReport({
    rawHtml: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="index,follow"><title>Guide</title></head><body><main><h1>Guide</h1><p>Useful guide content repeated for checks.</p></main></body></html>`,
    url: "https://example.com/",
    headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
    status: 200,
    timingMs: 120,
    probes: {}
  });
  const byId = Object.fromEntries(report.categories.map(cat => [cat.id, cat]));
  const keys = id => byId[id].checks.map(check => check.key);
  assert.ok(keys("technical").includes("robots_meta"));
  assert.ok(keys("technical").includes("hreflang"));
  assert.ok(keys("accessibility").includes("html_lang"));
  assert.ok(keys("developer").includes("html_size"));
  assert.ok(keys("security").includes("mixed_content"));
  assert.ok(!keys("content").includes("robots_meta"));
  assert.ok(!keys("content").includes("mixed_content"));
  assert.ok(!keys("content").includes("html_size"));
  assert.ok(!keys("social").includes("html_lang"));
  assert.ok(!keys("social").includes("hreflang"));
  assert.ok(report.categories.every(cat => cat.description && cat.description.length > 10));
});

