import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePublicUrl,
  extractRenderSnapshot,
  compareRenderSnapshots,
  extractScreenshotFromPayload,
  runBrowserCheck
} from "./browser-checks.js";

test("validatePublicUrl blocks private, local, credential, and non-standard port targets", () => {
  assert.throws(() => validatePublicUrl("http://localhost/"));
  assert.throws(() => validatePublicUrl("http://127.0.0.1/"));
  assert.throws(() => validatePublicUrl("https://user:pass@example.com/"));
  assert.throws(() => validatePublicUrl("https://example.com:8443/"));
  assert.throws(() => validatePublicUrl("https://internal.local/"));
  assert.equal(validatePublicUrl("https://example.com/page#section").toString(), "https://example.com/page");
});

test("compareRenderSnapshots flags SPA hydration gaps accurately", () => {
  const rawHtml = `<!doctype html><html><head><title></title></head><body><div id="root"></div></body></html>`;
  const renderedHtml = `<!doctype html><html><head>
    <title>Loaded SPA Page</title>
    <meta name="description" content="Rendered description">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="canonical" href="https://example.com/">
  </head><body><h1>Hello Rendered World</h1><p>${"search engine content ".repeat(110)}</p><a href="/about">About</a></body></html>`;
  const before = extractRenderSnapshot(rawHtml, "https://example.com/");
  const after = extractRenderSnapshot(renderedHtml, "https://example.com/");
  const diff = compareRenderSnapshots(before, after);
  assert.equal(diff.hydrationGap, true);
  assert.equal(diff.hasDifferences, true);
  assert.ok(diff.differences.some(d => d.field === "title"));
  assert.ok(diff.differences.some(d => d.field === "h1Count"));
  assert.ok(diff.differences.some(d => d.field === "wordCount"));
});

test("extractScreenshotFromPayload accepts safe data URLs and drops oversized screenshots", () => {
  const tiny = "data:image/jpeg;base64," + "A".repeat(80);
  assert.equal(extractScreenshotFromPayload({ screenshot: tiny }).dataUrl, tiny);
  const huge = "data:image/png;base64," + "A".repeat(1_400_000);
  const dropped = extractScreenshotFromPayload({ screenshot: huge });
  assert.equal(dropped.dataUrl, null);
  assert.equal(dropped.omitted, true);
});

test("runBrowserCheck returns clean not_measured state when BROWSER binding is missing", async () => {
  const res = await runBrowserCheck({ url: "https://example.com/", env: {}, rawHtmlOverride: "<html></html>" });
  assert.equal(res.available, false);
  assert.equal(res.status, "not_measured");
  assert.doesNotMatch(res.reason, /env\.|binding|wrangler|secret|API_KEY/i);
});

test("runBrowserCheck uses snapshot quickAction for desktop HTML + screenshot and mobile screenshot", async () => {
  const calls = [];
  const tinyJpegB64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]).toString("base64");
  const env = {
    BROWSER: {
      async quickAction(action, opts) {
        calls.push({ action, viewport: opts.viewport });
        if (action === "snapshot" && opts.formats?.includes("content")) {
          return new Response(JSON.stringify({
            html: "<html><head><title>Example</title></head><body><h1>Example</h1><p>Hello world</p></body></html>",
            screenshot: `data:image/jpeg;base64,${tinyJpegB64}`
          }), { status: 200, headers: { "content-type": "application/json", "X-Browser-Ms-Used": "900" } });
        }
        return new Response(JSON.stringify({
          screenshot: `data:image/jpeg;base64,${tinyJpegB64}`
        }), {
          status: 200,
          headers: { "content-type": "application/json", "X-Browser-Ms-Used": "600" }
        });
      }
    }
  };
  const res = await runBrowserCheck({
    url: "https://example.com/",
    env,
    includeMobile: true,
    rawHtmlOverride: "<html><head><title>Example</title></head><body><h1>Example</h1><p>Hello world</p></body></html>"
  });
  assert.equal(res.available, true);
  assert.equal(res.status, "measured");
  assert.equal(res.hasDifferences, false);
  assert.equal(res.hydrationGap, false);
  assert.ok(res.screenshots.desktop?.startsWith("data:image/jpeg;base64,"));
  assert.ok(res.screenshots.mobile?.startsWith("data:image/jpeg;base64,"));
  assert.equal(res.browserMsUsed, 1500);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].action, "snapshot");
  assert.equal(calls[1].action, "snapshot");
  assert.equal(calls[1].viewport.width, 390);
});

test("runBrowserCheck handles dedicated mobile viewportMode and HTTP 429 cooldown cleanly", async () => {
  const tinyJpegB64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]).toString("base64");
  const mobileRes = await runBrowserCheck({
    url: "https://example.com/",
    viewportMode: "mobile",
    env: {
      BROWSER: {
        async quickAction(action, opts) {
          assert.equal(action, "snapshot");
          assert.equal(opts.viewport.width, 390);
          return new Response(JSON.stringify({ screenshot: `data:image/jpeg;base64,${tinyJpegB64}` }), {
            status: 200,
            headers: { "content-type": "application/json" }
          });
        }
      }
    }
  });
  assert.equal(mobileRes.available, true);
  assert.equal(mobileRes.viewport, "mobile");
  assert.ok(mobileRes.screenshots.mobile?.startsWith("data:image/jpeg;base64,"));

  const cooldownRes = await runBrowserCheck({
    url: "https://example.com/",
    viewportMode: "mobile",
    env: {
      BROWSER: {
        async quickAction() {
          return new Response("Too many requests", { status: 429 });
        }
      }
    }
  });
  assert.equal(cooldownRes.available, false);
  assert.equal(cooldownRes.status, "cooldown");
  assert.match(cooldownRes.reason, /10 seconds/i);
});

test("runBrowserCheck falls back to content + screenshot when snapshot fails", async () => {
  const env = {
    BROWSER: {
      async quickAction(action) {
        if (action === "snapshot") throw new Error("not supported");
        if (action === "content") {
          return new Response("<html><head><title>Fallback</title></head><body><h1>Fallback</h1></body></html>", { status: 200 });
        }
        return new Response("not-an-image", { status: 500 });
      }
    }
  };
  const res = await runBrowserCheck({
    url: "https://example.com/",
    env,
    includeMobile: false,
    rawHtmlOverride: "<html><head><title>Fallback</title></head><body><h1>Fallback</h1></body></html>"
  });
  assert.equal(res.available, true);
  assert.equal(res.after.title, "Fallback");
  assert.equal(res.screenshots.desktop, null);
});
