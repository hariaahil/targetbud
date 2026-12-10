import { createHash } from "node:crypto";

const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const timeout = (ms = 12000) => AbortSignal.timeout(ms);

function normalizeResults(rows, provider) {
  return (Array.isArray(rows) ? rows : []).slice(0, 20).map((r, i) => {
    const link = r.link || r.url;
    let host = "";
    try { host = new URL(link).hostname.replace(/^www\./, ""); } catch {}
    return {
      position: Number(r.position || r.rank || r.global_rank || i + 1),
      title: String(r.title || "").slice(0, 500),
      url: String(link || "").slice(0, 2048),
      domain: host,
      snippet: String(r.snippet || r.description || r.content || "").slice(0, 1200),
      provider
    };
  }).filter(r => r.url.startsWith("https://") || r.url.startsWith("http://"));
}

async function redisCommand(command) {
  if (!redisUrl || !redisToken) {
    if ((process.env.TARGETBUD_ENV === "production" || process.env.VERCEL_ENV === "production")) throw new Error("SERP usage controls are unavailable.");
    return null;
  }
  const response = await fetch(redisUrl.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + redisToken, "Content-Type": "application/json" },
    body: JSON.stringify([command]),
    signal: timeout(3000)
  });
  if (!response.ok) throw new Error("SERP usage controls are unavailable.");
  const data = await response.json();
  return data?.[0]?.result ?? null;
}

async function reserveMonthly(provider, limit) {
  const month = new Date().toISOString().slice(0, 7);
  const key = "targetbud:serp:monthly:" + provider + ":" + month;
  const count = Number(await redisCommand(["INCR", key]));
  if (!Number.isFinite(count)) throw new Error("SERP usage controls are unavailable.");
  if (count === 1) await redisCommand(["EXPIRE", key, 60 * 60 * 24 * 40]);
  if (count > limit) {
    await redisCommand(["DECR", key]);
    return false;
  }
  return true;
}

async function rateLimit(req) {
  const rawIp = String(req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  const ipHash = createHash("sha256").update(rawIp).digest("hex").slice(0, 32);
  const key = "targetbud:serp:ip:" + ipHash + ":" + new Date().toISOString().slice(0, 10);
  const count = Number(await redisCommand(["INCR", key]));
  if (!Number.isFinite(count)) return null;
  if (count === 1) await redisCommand(["EXPIRE", key, 60 * 60 * 30]);
  return count <= 3;
}

async function brightData(query, country, language, device) {
  const apiKey = process.env.BRIGHTDATA_API_KEY, zone = process.env.BRIGHTDATA_SERP_ZONE;
  if (!apiKey || !zone) return null;
  const searchUrl = new URL("https://www.google.com/search");
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("brd_json", "1");
  searchUrl.searchParams.set("gl", country);
  searchUrl.searchParams.set("hl", language);
  searchUrl.searchParams.set("brd_mobile", device === "mobile" ? "1" : "0");
  const response = await fetch("https://api.brightdata.com/request", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ zone, url: searchUrl.toString(), format: "raw" }),
    signal: timeout(18000)
  });
  if (!response.ok) throw new Error("Bright Data SERP returned HTTP " + response.status + ".");
  const data = await response.json();
  return { provider: "Bright Data", results: normalizeResults(data.organic, "Bright Data"), relatedSearches: (data.related_searches || []).slice(0, 10), peopleAlsoAsk: (data.people_also_ask || []).slice(0, 8).map(x => x.question || x.title).filter(Boolean), totalResults: data.general?.results_cnt ?? null };
}

async function serpApi(query, country, language, device) {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) return null;
  const endpoint = new URL("https://serpapi.com/search.json");
  for (const [k, v] of Object.entries({ engine: "google", q: query, gl: country, hl: language, device, num: "20", api_key: apiKey })) endpoint.searchParams.set(k, v);
  const response = await fetch(endpoint, { signal: timeout(18000) });
  if (!response.ok) throw new Error("SerpApi returned HTTP " + response.status + ".");
  const data = await response.json();
  if (data.error) throw new Error("SerpApi: " + String(data.error).slice(0, 240));
  return { provider: "SerpApi", results: normalizeResults(data.organic_results, "SerpApi"), relatedSearches: (data.related_searches || []).slice(0, 10).map(x => x.query || x), peopleAlsoAsk: (data.related_questions || []).slice(0, 8).map(x => x.question).filter(Boolean), totalResults: data.search_information?.total_results ?? null };
}

async function searxng(query, country, language) {
  const base = process.env.SEARXNG_BASE_URL;
  if (!base) return null;
  const endpoint = new URL("/search", base);
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("format", "json");
  endpoint.searchParams.set("language", language + "-" + country.toUpperCase());
  endpoint.searchParams.set("pageno", "1");
  const response = await fetch(endpoint, { headers: process.env.SEARXNG_API_KEY ? { Authorization: "Bearer " + process.env.SEARXNG_API_KEY } : {}, signal: timeout(12000) });
  if (!response.ok) throw new Error("SearXNG returned HTTP " + response.status + ".");
  const data = await response.json();
  return { provider: "SearXNG", results: normalizeResults(data.results, "SearXNG"), relatedSearches: (data.suggestions || []).slice(0, 10), peopleAlsoAsk: [], totalResults: data.number_of_results ?? null, note: "Metasearch results; not an exact Google ranking position." };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed." }); }
  try {
    const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
    if (query.length < 2 || query.length > 160) return res.status(400).json({ error: "Enter a keyword between 2 and 160 characters." });
    const country = /^[a-z]{2}$/i.test(req.body?.country || "") ? req.body.country.toLowerCase() : "in";
    const language = /^[a-z]{2}$/i.test(req.body?.language || "") ? req.body.language.toLowerCase() : "en";
    const device = req.body?.device === "mobile" ? "mobile" : "desktop";
    const allowed = await rateLimit(req);
    if (allowed === null) return res.status(503).json({ error: "SERP usage controls are temporarily unavailable." });
    if (!allowed) return res.status(429).json({ error: "SERP daily limit reached. Try again tomorrow." });

    const providers = [
      { name: "brightdata", limit: Number(process.env.SERP_BRIGHTDATA_MONTHLY_LIMIT || 5000), run: () => brightData(query, country, language, device) },
      { name: "serpapi", limit: Number(process.env.SERP_SERPAPI_MONTHLY_LIMIT || 250), run: () => serpApi(query, country, language, device) },
      { name: "searxng", limit: Number(process.env.SERP_SEARXNG_MONTHLY_LIMIT || 1000), run: () => searxng(query, country, language) }
    ];
    const errors = [];
    for (const provider of providers) {
      const configured = provider.name === "brightdata" ? !!(process.env.BRIGHTDATA_API_KEY && process.env.BRIGHTDATA_SERP_ZONE) : provider.name === "serpapi" ? !!process.env.SERPAPI_API_KEY : !!process.env.SEARXNG_BASE_URL;
      if (!configured) continue;
      const reserved = await reserveMonthly(provider.name, provider.limit);
      if (!reserved) { errors.push(provider.name + " monthly allowance reached"); continue; }
      try {
        const result = await provider.run();
        if (!result) continue;
        const target = String(req.body?.targetDomain || "").toLowerCase().replace(/^www\./, "");
        const matched = target ? result.results.find(x => x.domain === target || x.domain.endsWith("." + target)) : null;
        return res.status(200).json({ query, country, language, device, checkedAt: new Date().toISOString(), provider: result.provider, resultCount: result.results.length, matchedPosition: matched?.position ?? null, matchedUrl: matched?.url ?? null, ...result });
      } catch (error) {
        errors.push(provider.name + ": " + String(error.message || "provider unavailable").slice(0, 180));
      }
    }
    return res.status(503).json({ error: "No SERP provider could return results.", details: errors, setup: "Configure Bright Data, SerpApi or a self-hosted SearXNG instance. Monthly provider limits are enforced server-side." });
  } catch (error) {
    return res.status(503).json({ error: error.message || "SERP search is temporarily unavailable." });
  }
}
