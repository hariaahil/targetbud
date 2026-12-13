import test from "node:test";
import assert from "node:assert/strict";
import { getAppForHost } from "../siteforge-host-routing.js";

test("routes the new public SiteForge domain to SiteForge", () => {
  assert.equal(getAppForHost("site.targetbud.com"), "siteforge");
});

test("keeps the existing SiteForge domain working", () => {
  assert.equal(getAppForHost("siteforge.targetbud.com"), "siteforge");
});

test("keeps the TargetBud apex and www domains on the marketing homepage", () => {
  assert.equal(getAppForHost("targetbud.com"), "targetbud");
  assert.equal(getAppForHost("www.targetbud.com"), "targetbud");
});

test("normalizes case and a trailing DNS dot", () => {
  assert.equal(getAppForHost("SITE.TARGETBUD.COM."), "siteforge");
});
