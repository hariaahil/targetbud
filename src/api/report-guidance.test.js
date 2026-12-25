import test from "node:test";
import assert from "node:assert/strict";
import { getIssueGuidance, buildBusinessSummary, buildDeveloperBrief } from "../report-guidance.js";

test("getIssueGuidance returns plain-English impact and developer fix for known keys", () => {
  const compression = getIssueGuidance("compression");
  assert.match(compression.why, /faster/i);
  assert.match(compression.devFix, /Brotli|GZIP/i);

  const fallback = getIssueGuidance("unknown_key");
  assert.ok(fallback.why.length > 10);
  assert.ok(fallback.devFix.length > 10);
});

test("buildBusinessSummary summarizes crawl errors, warnings, and clean results accurately", () => {
  const errSummary = buildBusinessSummary({
    mode: "sitemap",
    summary: { analyzed: 10, failedChecks: 2, warningChecks: 5, brokenLinks: 1, orphanPages: 0 },
    extended: { aiReadiness: { spaShell: true } }
  });
  assert.equal(errSummary.tone, "is-err");
  assert.match(errSummary.headline, /2 failed checks/);
  assert.match(errSummary.headline, /1 broken internal link/);

  const warnSummary = buildBusinessSummary({
    mode: "sitemap",
    summary: { analyzed: 13, failedChecks: 0, warningChecks: 20, brokenLinks: 0, orphanPages: 0 },
    extended: { aiReadiness: { spaShell: true } }
  });
  assert.equal(warnSummary.tone, "is-warn");
  assert.match(warnSummary.headline, /13 analyzed pages/);
  assert.match(warnSummary.text, /JavaScript/);

  const singleOk = buildBusinessSummary({
    mode: "single",
    extended: { summary: { errors: 0, warnings: 0, quickWins: 0 } }
  });
  assert.equal(singleOk.tone, "is-ok");
});

test("buildDeveloperBrief generates structured Markdown brief for developers", () => {
  const brief = buildDeveloperBrief({
    mode: "sitemap",
    url: "https://example.com",
    result: {
      domain: "example.com",
      summary: { analyzed: 5, passedChecks: 100, warningChecks: 3, failedChecks: 1, brokenLinks: 0, orphanPages: 1 },
      siteAudit: {
        issues: [
          { issueKey: "compression", name: "Compression (GZIP/Brotli)", bad: 0, warn: 5, checked: 5, examples: [{ url: "https://example.com/" }] }
        ]
      }
    },
    extended: {
      actionPlan: [{ title: "Enable compression", impact: "high", effort: "low", summary: "No gzip/br", howToFix: "Enable Brotli" }]
    }
  });
  assert.match(brief, /TargetBud SEO Summary for Developer Team/);
  assert.match(brief, /Compression \(GZIP\/Brotli\)/);
  assert.match(brief, /Enable compression/);
});
