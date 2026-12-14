import test from "node:test";
import assert from "node:assert/strict";
import { isAccountQuotaError, parseAssistantPayload, sanitizeSitePatch, selectFreeModelCandidates } from "../server/api/siteforge-ai.js";

test("free model discovery excludes paid and non-chat model entries", () => {
  const models = [
    { id: "vendor/coder:free", pricing: { prompt: "0", completion: "0" } },
    { id: "vendor/embed:free", pricing: { prompt: "0", completion: "0" } },
    { id: "vendor/paid-coder", pricing: { prompt: "0.1", completion: "0.2" } },
    { id: "vendor/nemotron:free", pricing: { prompt: "0", completion: "0" } }
  ];
  assert.deepEqual([...selectFreeModelCandidates(models)].sort(), ["vendor/coder:free", "vendor/nemotron:free"].sort());
});

test("site patch sanitization only permits safe section types and plain text fields", () => {
  const patch = sanitizeSitePatch({
    pages: [{
      title: "Home",
      slug: "home",
      sections: [
        { type: "hero", content: { heading: "Hello", body: "Welcome", customHtml: "<script>alert(1)</script>" }, style: { backgroundColor: "#ffffff", textColor: "red" } },
        { type: "custom_html", content: { body: "<script>bad()</script>" } }
      ]
    }]
  });
  assert.equal(patch.pages.length, 1);
  assert.equal(patch.pages[0].sections.length, 1);
  assert.deepEqual(patch.pages[0].sections[0].content, { heading: "Hello", body: "Welcome" });
  assert.deepEqual(patch.pages[0].sections[0].style, { backgroundColor: "#ffffff" });
});

test("assistant JSON output extracts reply, context and website patch", () => {
  const payload = parseAssistantPayload(JSON.stringify({
    reply: "I've drafted your home page.",
    contextSummary: "Build a modern bakery website with a warm palette.",
    taskState: { next: "Review the home page" },
    sitePatch: { pages: [{ title: "Home", slug: "home", sections: [{ type: "hero", content: { heading: "Fresh every morning" } }] }] }
  }));
  assert.equal(payload.reply, "I've drafted your home page.");
  assert.equal(payload.contextSummary, "Build a modern bakery website with a warm palette.");
  assert.equal(payload.sitePatch.pages[0].sections[0].type, "hero");
});

test("non-JSON model output remains usable as a normal assistant reply", () => {
  const payload = parseAssistantPayload("I can help you build a bakery website.");
  assert.equal(payload.reply, "I can help you build a bakery website.");
  assert.equal(payload.sitePatch, null);
});

test("global free quota errors stop retries but provider-specific limits can fall back", () => {
  assert.equal(isAccountQuotaError({ status: 429, message: "Daily free request limit exceeded" }), true);
  assert.equal(isAccountQuotaError({ status: 429, provider: "provider-a", message: "Rate limit reached" }), false);
  assert.equal(isAccountQuotaError({ status: 503, message: "Provider unavailable" }), false);
});
