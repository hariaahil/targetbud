import test from "node:test";
import assert from "node:assert/strict";
import {
  constantTimeEqual,
  escapeHtml,
  getCookie,
  isDangerousClick,
  isSafePublicUrl,
  isSensitiveField
} from "../src/security.js";

test("HTML escaping removes executable markup", () => {
  assert.equal(escapeHtml("<script a='x'>&"), "&lt;script a=&#39;x&#39;&gt;&amp;");
});

test("cookie parser reads exact cookie names", () => {
  assert.equal(getCookie("a=1; TB_CSRF=abc-123; b=2", "TB_CSRF"), "abc-123");
  assert.equal(getCookie("TB_CSRF2=wrong", "TB_CSRF"), "");
});

test("constant-time comparison handles equal and unequal values", () => {
  assert.equal(constantTimeEqual("aabb", "aabb"), true);
  assert.equal(constantTimeEqual("aabb", "aabc"), false);
  assert.equal(constantTimeEqual("short", "longer"), false);
});

test("public URL validation accepts ordinary HTTP and HTTPS", () => {
  assert.equal(isSafePublicUrl("https://example.com/path"), true);
  assert.equal(isSafePublicUrl("http://www.cloudflare.com"), true);
});

test("public URL validation blocks local, private and credential-bearing targets", () => {
  for (const url of [
    "http://localhost",
    "http://app.localhost",
    "http://127.0.0.1",
    "http://127.1",
    "http://10.0.0.5",
    "http://172.20.1.1",
    "http://192.168.1.2",
    "http://169.254.169.254/latest/meta-data",
    "http://metadata.google.internal",
    "http://[::1]/",
    "ftp://example.com",
    "https://user:pass@example.com"
  ]) {
    assert.equal(isSafePublicUrl(url), false, url);
  }
});

test("sensitive inputs are blocked", () => {
  assert.equal(isSensitiveField({ type: "password" }), true);
  assert.equal(isSensitiveField({ type: "email" }), true);
  assert.equal(isSensitiveField({ name: "credit_card_number" }), true);
  assert.equal(isSensitiveField({ autocomplete: "one-time-code" }), true);
  assert.equal(isSensitiveField({ type: "search", name: "q" }), false);
});

test("destructive and authenticated controls are blocked", () => {
  assert.equal(isDangerousClick({ type: "submit", text: "Continue" }), true);
  assert.equal(isDangerousClick({ text: "Place order" }), true);
  assert.equal(isDangerousClick({ text: "Sign in" }), true);
  assert.equal(isDangerousClick({ text: "Delete account" }), true);
  assert.equal(isDangerousClick({ text: "Save changes" }), true);
  assert.equal(isDangerousClick({ text: "Log out" }), true);
  assert.equal(isDangerousClick({ href: "/account/delete" }), true);
  assert.equal(isDangerousClick({ text: "Open menu" }), false);
  assert.equal(isDangerousClick({ text: "View pricing" }), false);
});

test("domain allowlist accepts valid public hostnames only", async () => {
  const { normalizeAllowedDomain, isAllowedHost } = await import("../src/security.js");
  assert.equal(normalizeAllowedDomain("Docs.Example.com"), "docs.example.com");
  assert.equal(isAllowedHost("api.docs.example.com", ["example.com"]), true);
  assert.equal(isAllowedHost("example.net", ["example.com"]), false);
  assert.throws(() => normalizeAllowedDomain("localhost"));
  assert.throws(() => normalizeAllowedDomain("127.0.0.1"));
  assert.throws(() => normalizeAllowedDomain("*.example.com"));
});
