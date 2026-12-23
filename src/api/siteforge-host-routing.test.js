import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
import { getAppForHost, isSiteForgeComingSoonHost, isSeoComingSoonHost } from "../siteforge-host-routing.js";
import { chooseStore } from "../src/siteforge-store-routing.js";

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

test("routes the isolated SiteForge Cloudflare preview hostname to SiteForge", () => {
  assert.equal(getAppForHost("siteforge-branding-preview-targetbud1.thari6262.workers.dev"), "siteforge");
});

test("SiteForge host overrides TargetBud homepage metadata", async () => {
  const source = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  assert.match(source, /SiteForge Coming Soon/);
  assert.match(source, /https:\/\/site\.targetbud\.com\//);
  assert.match(source, /meta\[name="description"\]/);
});

test("SiteForge keeps the TargetBud favicon, theme color and noindex metadata", async () => {
  const source = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  assert.match(source, /https:\/\/targetbud\.com\/favicon\.svg/);
  assert.match(source, /#10294B/);
  assert.match(source, /noindex, nofollow/);
});

test("SiteForge landing and navigation keep the Coming Soon banner with the real TargetBud logo", async () => {
  const app = await readFile(resolve(here, "../src/main.jsx"), "utf8");
  const css = await readFile(resolve(here, "../siteforge-brand.css"), "utf8");
  assert.match(app, /siteforge-coming-soon-banner/);
  assert.match(app, /https:\/\/targetbud\.com\/favicon\.svg/);
  assert.match(app, /brand-wordmark/);
  assert.match(css, /@keyframes targetbud-logo-float/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /--sf-ink:\s*#10294B/);
  assert.match(css, /--sf-lime:\s*#F85620/);
});

test("SiteForge builder exports a component and safely handles unavailable browser storage", async () => {
  const source = await readFile(resolve(here, "../src/main.jsx"), "utf8");
  assert.match(source, /export default App;/);
  assert.match(source, /function safeStorageGet/);
  assert.match(source, /function safeStorageSet/);
  assert.match(source, /function safeStorageRemove/);
  assert.equal([...source.matchAll(/localStorage\./g)].length, 3);
  assert.doesNotMatch(source, /createRoot/);
});

test("SiteForge entrypoint catches import and render failures with debug-only details", async () => {
  const source = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  assert.match(source, /SiteForgeErrorBoundary/);
  assert.match(source, /new URLSearchParams\(window\.location\.search\)\.get\("debug"\) === "1"/);
  assert.match(source, /import\("\.\/src\/main\.jsx"\)/);
});

test("SiteForge panel stylesheet is loaded by the host entrypoint, not the lazy app chunk", async () => {
  const app = await readFile(resolve(here, "../src/main.jsx"), "utf8");
  const entry = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  assert.doesNotMatch(app, /import["']\.\/style\.css["']/);
  assert.match(entry, /import ["']\.\/src\/style\.css["']/);
});

test("public storefront grants expose only display fields and keep internal product cost private", async () => {
  const sql = await readFile(resolve(here, "../supabase/siteforge-public-content-column-grants.sql"), "utf8");
  assert.match(sql, /GRANT SELECT \(id, tenant_id, name, slug, status, theme_config\)[\s\S]*?public\.stores TO anon/);
  assert.match(sql, /GRANT SELECT \(id, tenant_id, store_id, title, description, images, seo, status\)[\s\S]*?public\.products TO anon/);
  assert.match(sql, /GRANT SELECT \(id, tenant_id, product_id, title, price_minor, is_default\)[\s\S]*?public\.product_variants TO anon/);
  assert.doesNotMatch(sql, /GRANT SELECT \([^)]*cost_minor/i);
});

test("builder deep links select the requested website rather than the first workspace", () => {
  const stores = [{ id: "store-a" }, { id: "store-b" }];
  assert.equal(chooseStore(stores, "store-b", "store-a").id, "store-b");
  assert.equal(chooseStore(stores, null, "store-b").id, "store-b");
  assert.equal(chooseStore(stores, null, null).id, "store-a");
  assert.equal(chooseStore(stores, "missing-store", "store-a"), null);
  assert.equal(chooseStore([], null, null), null);
});

test("unauthenticated builder access returns to the requested builder after login", async () => {
  const source = await readFile(resolve(here, "../src/main.jsx"), "utf8");
  assert.match(source, /go\("\/login\?next="\+encodeURIComponent\(path\)\)/);
  assert.match(source, /next&&next\.startsWith\("\/builder\/")\?next:"\/dashboard"/);
});

test("only the exact site.targetbud.com hostname gets the SiteForge empty coming-soon slate", async () => {
  assert.equal(isSiteForgeComingSoonHost("site.targetbud.com"), true);
  assert.equal(isSiteForgeComingSoonHost("SITE.TARGETBUD.COM."), true);
  assert.equal(isSiteForgeComingSoonHost("siteforge.targetbud.com"), false);
  assert.equal(isSiteForgeComingSoonHost("targetbud.com"), false);
  assert.equal(isSiteForgeComingSoonHost("www.targetbud.com"), false);
  assert.equal(isSiteForgeComingSoonHost("insights.targetbud.com"), false);
  assert.equal(isSiteForgeComingSoonHost("seo.targetbud.com"), false);
  const entry = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  const page = await readFile(resolve(here, "../src/SiteForgeComingSoon.jsx"), "utf8");
  const css = await readFile(resolve(here, "../siteforge-brand.css"), "utf8");
  assert.match(entry, /isComingSoonOnlyHost/);
  assert.match(entry, /import\("\.\/src\/SiteForgeComingSoon\.jsx"\)/);
  assert.match(page, /SiteForge is coming soon/);
  assert.match(page, /siteforge-coming-soon-banner/);
  assert.match(css, /\.siteforge-empty-slate/);
});

test("only the exact seo.targetbud.com hostname gets the SEO coming-soon slate", async () => {
  assert.equal(isSeoComingSoonHost("seo.targetbud.com"), true);
  assert.equal(isSeoComingSoonHost("SEO.TARGETBUD.COM."), true);
  assert.equal(isSeoComingSoonHost("targetbud.com"), false);
  assert.equal(isSeoComingSoonHost("www.targetbud.com"), false);
  assert.equal(isSeoComingSoonHost("site.targetbud.com"), false);
  assert.equal(isSeoComingSoonHost("insights.targetbud.com"), false);
  assert.equal(isSeoComingSoonHost("siteforge.targetbud.com"), false);
  const entry = await readFile(resolve(here, "../targetbud-entry.jsx"), "utf8");
  const page = await readFile(resolve(here, "../src/SeoComingSoon.jsx"), "utf8");
  assert.match(entry, /isSeoComingSoonOnlyHost/);
  assert.match(entry, /import\("\.\/src\/SeoComingSoon\.jsx"\)/);
  assert.match(page, /SEO tools are coming soon/);
  assert.match(page, /SEO TOOLS BY TARGETBUD/);
});

test("other SiteForge aliases continue to load the full builder", () => {
  assert.equal(isSiteForgeComingSoonHost("siteforge.targetbud.com"), false);
  assert.equal(getAppForHost("siteforge.targetbud.com"), "siteforge");
  assert.equal(isSiteForgeComingSoonHost("siteforge-branding-preview-targetbud1.thari6262.workers.dev"), false);
  assert.equal(getAppForHost("siteforge-branding-preview-targetbud1.thari6262.workers.dev"), "siteforge");
});
