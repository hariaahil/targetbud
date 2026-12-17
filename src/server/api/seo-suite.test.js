import test from "node:test";
import assert from "node:assert/strict";
import handler from "./seo-suite.js";

function responseFor(result) {
  return new Response(JSON.stringify({
    status_code: 20000,
    tasks: [{ status_code: 20000, result }]
  }), { status: 200, headers: { "content-type": "application/json" } });
}

async function call(body) {
  let status = 200;
  let payload = null;
  const headers = {};
  const req = {
    method: "POST",
    url: "https://seo.targetbud.com/api/seo-suite",
    headers: {},
    socket: { remoteAddress: "127.0.0.1" },
    body
  };
  const res = {
    setHeader(name, value) { headers[name] = value; return this; },
    status(code) { status = code; return this; },
    json(value) { payload = value; return this; }
  };
  await handler(req, res);
  return { status, payload, headers };
}

test("domain overview combines position buckets into cumulative top 3 and top 10 totals", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(String(url), /domain_rank_overview\/live$/);
    return responseFor([{ items: [{ metrics: {
      organic: { count: 40, etv: 1200, pos_1: 3, pos_2_3: 4, pos_4_10: 8, pos_11_20: 10, pos_21_30: 5, pos_31_40: 4, pos_41_50: 3, pos_51_60: 2, pos_61_70: 1 },
      paid: { count: 2, etv: 20 }
    } }] }]);
  });
  const result = await call({ action: "domain-overview", domain: "https://www.example.com" });
  assert.equal(result.status, 200);
  assert.equal(result.payload.domain, "example.com");
  assert.equal(result.payload.organic.top1, 3);
  assert.equal(result.payload.organic.top3, 7);
  assert.equal(result.payload.organic.top10, 15);
  assert.equal(result.payload.organic.top20, 25);
  assert.equal(result.payload.organic.estimatedTraffic, 1200);
});

test("keyword overview reads keyword metrics and monthly history from the returned keyword item", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(String(url), /keyword_overview\/live$/);
    return responseFor([{ items: [{
      keyword: "website seo",
      keyword_info: { search_volume: 880, cpc: 1.25, competition: 0.42, competition_level: "MEDIUM", monthly_searches: [{ year: 2026, month: 11, search_volume: 880 }] },
      keyword_properties: { keyword_difficulty: 34 },
      search_intent_info: { main_intent: "informational" }
    }] }]);
  });
  const result = await call({ action: "keyword-overview", keyword: "website seo" });
  assert.equal(result.status, 200);
  assert.equal(result.payload.searchVolume, 880);
  assert.equal(result.payload.difficulty, 34);
  assert.equal(result.payload.intent, "informational");
  assert.equal(result.payload.monthlySearches[0].search_volume, 880);
});

test("keyword gap requests competitor rankings that the selected domain does not rank for", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(String(url), /domain_intersection\/live$/);
    const [task] = JSON.parse(init.body);
    assert.equal(task.target1, "competitor.com");
    assert.equal(task.target2, "example.com");
    assert.equal(task.intersections, false);
    return responseFor([{ items: [{
      keyword_data: { keyword: "competitor keyword", keyword_info: { search_volume: 140 }, keyword_properties: { keyword_difficulty: 27 } },
      first_domain_serp_element: { rank_group: 4, url: "https://competitor.com/page" }
    }] }]);
  });
  const result = await call({ action: "content-gap", domain: "example.com", competitor: "competitor.com" });
  assert.equal(result.status, 200);
  assert.equal(result.payload.keywordGaps[0].keyword, "competitor keyword");
  assert.equal(result.payload.keywordGaps[0].competitorPosition, 4);
});

test("DataForSEO task-level failures are returned as provider errors", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({
    status_code: 20000,
    tasks: [{ status_code: 40501, status_message: "Invalid test request", result: [] }]
  }), { status: 200 }));
  const result = await call({ action: "domain-overview", domain: "example.com" });
  assert.equal(result.status, 400);
  assert.match(result.payload.error, /Invalid test request/);
});

test("organic research maps keyword difficulty and intent from keyword_data and excludes paid rows", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).endsWith("/domain_rank_overview/live")) {
      return responseFor([{ items: [{ metrics: { organic: { count: 12, etv: 55, pos_1: 1, pos_2_3: 2, pos_4_10: 3 }, paid: { count: 1, etv: 4 } } }] }]);
    }
    assert.match(String(url), /ranked_keywords\/live$/);
    const [task] = JSON.parse(init.body);
    assert.deepEqual(task.item_types, ["organic"]);
    return responseFor([{ items: [{
      keyword_data: {
        keyword: "organic example",
        keyword_info: { search_volume: 320, cpc: 0.8 },
        keyword_properties: { keyword_difficulty: 29 },
        search_intent_info: { main_intent: "commercial" }
      },
      ranked_serp_element: { serp_item: { type: "organic", rank_group: 6, url: "https://example.com/page", etv: 16 } }
    }] }]);
  });
  const result = await call({ action: "organic-research", domain: "example.com" });
  assert.equal(result.status, 200);
  assert.equal(result.payload.organic.top3, 3);
  assert.equal(result.payload.organic.top10, 6);
  assert.equal(result.payload.keywords[0].difficulty, 29);
  assert.equal(result.payload.keywords[0].intent, "commercial");
  assert.equal(result.payload.keywords[0].position, 6);
  assert.equal(result.payload.keywords[0].estimatedTraffic, 16);
});

test("competitor discovery uses full-domain metrics, not intersection-only metrics", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  t.mock.method(globalThis, "fetch", async () => responseFor([{ items: [{
    domain: "competitor.com",
    avg_position: 12.4,
    intersections: 33,
    metrics: { organic: { count: 33, etv: 15 } },
    full_domain_metrics: { organic: { count: 520, etv: 2400, pos_1: 18 } }
  }] }]));
  const result = await call({ action: "competitors", domain: "example.com" });
  assert.equal(result.status, 200);
  assert.equal(result.payload.competitors[0].keywordCount, 520);
  assert.equal(result.payload.competitors[0].estimatedTraffic, 2400);
  assert.equal(result.payload.competitors[0].positionOneKeywords, 18);
  assert.equal(result.payload.competitors[0].avgPosition, 12.4);
  assert.equal(result.payload.competitors[0].intersectingKeywords, 33);
});

test("domain overview uses only the summary endpoint and does not request ranked keywords", async (t) => {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  t.after(() => {
    if (login === undefined) delete process.env.DATAFORSEO_LOGIN; else process.env.DATAFORSEO_LOGIN = login;
    if (password === undefined) delete process.env.DATAFORSEO_PASSWORD; else process.env.DATAFORSEO_PASSWORD = password;
  });
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    requests++;
    assert.match(String(url), /domain_rank_overview\/live$/);
    return responseFor([{ items: [{ metrics: { organic: { count: 9, etv: 41, pos_1: 1, pos_2_3: 1, pos_4_10: 2 }, paid: { count: 0, etv: 0 } } }] }]);
  });
  const result = await call({ action: "domain-overview", domain: "example.com" });
  assert.equal(result.status, 200);
  assert.equal(requests, 1);
  assert.equal(result.payload.organic.estimatedTraffic, 41);
  assert.equal(result.payload.keywords, undefined);
});
