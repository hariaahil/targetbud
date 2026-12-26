import test from "node:test";
import assert from "node:assert/strict";
import insightsWorker from "./insights-index.js";

test("Insights workers.dev requests are served as the Insights hostname", async () => {
  let assetRequestUrl = "";
  const response = await insightsWorker.fetch(
    new Request("https://targetbud-insights.thari6262.workers.dev/", {
      headers: { accept: "text/html" }
    }),
    {
      ASSETS: {
        fetch: async request => {
          assetRequestUrl = request.url;
          return new Response("<!doctype html><html><head></head><body>Insights</body></html>", {
            headers: { "content-type": "text/html; charset=utf-8" }
          });
        }
      }
    },
    {}
  );

  assert.equal(new URL(assetRequestUrl).hostname, "insights.targetbud.com");
  assert.equal(new URL(assetRequestUrl).pathname, "/seo-analyzer");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});
