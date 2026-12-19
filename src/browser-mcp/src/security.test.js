import test from "node:test";
import assert from "node:assert/strict";
import {
  isAllowedHost,
  isDangerousClick,
  isSafePublicUrl,
  isSensitiveField,
  normalizeAllowedDomain
} from "./security.js";

test("allows public HTTP and HTTPS URLs", () => {
  assert.equal(isSafePublicUrl("https://example.com/path"), true);
  assert.equal(isSafePublicUrl("http://news.example.org"), true);
});

test("blocks private, local and unsupported URL targets", () => {
  for (const url of [
    "http://localhost",
    "http://127.0.0.1",
    "http://192.168.1.10",
    "http://10.0.0.2",
    "http://169.254.169.254",
    "http://service.internal",
    "file:///etc/passwd",
    "https://user:pass@example.com",
    "http://[::1]"
  ]) assert.equal(isSafePublicUrl(url), false, url);
});

test("normalizes valid public domains and rejects IP literals", () => {
  assert.equal(normalizeAllowedDomain("Example.COM."), "example.com");
  assert.throws(() => normalizeAllowedDomain("127.0.0.1"));
  assert.throws(() => normalizeAllowedDomain("localhost"));
});

test("matches only the allowed domain and its subdomains", () => {
  assert.equal(isAllowedHost("shop.example.com", ["example.com"]), true);
  assert.equal(isAllowedHost("example.com.evil.test", ["example.com"]), false);
});

test("identifies sensitive fields", () => {
  assert.equal(isSensitiveField({ type: "password" }), true);
  assert.equal(isSensitiveField({ name: "otp_code" }), true);
  assert.equal(isSensitiveField({ type: "text", name: "search" }), false);
});

test("blocks destructive and account-changing clicks", () => {
  assert.equal(isDangerousClick({ text: "Delete account" }), true);
  assert.equal(isDangerousClick({ type: "submit" }), true);
  assert.equal(isDangerousClick({ text: "Read more" }), false);
});
