import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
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

test("SiteForge host overrides TargetBud homepage metadata", async () => {
  const source = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  assert.match(source, /SiteForge — AI Website Builder \| TargetBud/);
  assert.match(source, /https:\/\/site\.targetbud\.com\//);
  assert.match(source, /meta\[name="description"\]/);
});
