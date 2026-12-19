import { createSign } from "node:crypto";

async function assertPublic(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))) {
    throw new Error("Only public HTTP(S) URLs on standard ports are supported.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example") || host.endsWith(".onion") || host.endsWith(".arpa") ||
      /^[0-9.]+$/.test(host) || host.includes(":")) {
    throw new Error("Only publicly accessible domain names can be analyzed.");
  }
  return url;
}
function b64(value) { return Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url"); }
async function googleAccessToken() {
  const raw = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  const account = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const header = b64({ alg: "RS256", typ: "JWT" });
  const claim = b64({ iss: account.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: account.token_uri || "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 });
  const unsigned = header + "." + claim;
  const signer = createSign("RSA-SHA256"); signer.update(unsigned); signer.end();
  const assertion = unsigned + "." + signer.sign(account.private_key).toString("base64url");
  const response = await fetch(account.token_uri || "https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Google authorization failed (" + response.status + ").");
  return (await response.json()).access_token;
}
async function searchConsole(url) {
  const token = await googleAccessToken();
  if (!token) return { configured: false, message: "Connect a Google Search Console service account to see verified search queries, clicks, impressions and average position." };
  const property = process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL || url.origin + "/";
  const end = new Date(Date.now() - 4 * 86400000), start = new Date(Date.now() - 35 * 86400000);
  const fmt = d => d.toISOString().slice(0, 10);
  const endpoint = "https://searchconsole.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(property) + "/searchAnalytics/query";
  const response = await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ startDate: fmt(start), endDate: fmt(end), dimensions: ["query"], rowLimit: 50, dataState: "final" }), signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("Search Console returned HTTP " + response.status + ". Confirm the service account has access to the configured property.");
  const data = await response.json();
  return { configured: true, property, startDate: fmt(start), endDate: fmt(end), rows: (data.rows || []).map(r => ({ query: r.keys?.[0] || "", clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 })) };
}
async function urlInspection(url) {
  const token = await googleAccessToken();
  if (!token) return { configured: false, message: "Google URL Inspection requires the same authorized Search Console service account." };
  const property = process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL || url.origin + "/";
  const response = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ inspectionUrl: url.toString(), siteUrl: property, languageCode: "en-US" }), signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("URL Inspection returned HTTP " + response.status + ". Confirm the property and URL inspection API access.");
  const d = await response.json(), x = d.inspectionResult || {};
  return { configured: true, property, verdict: x.indexStatusResult?.verdict || null, coverageState: x.indexStatusResult?.coverageState || null, indexingState: x.indexStatusResult?.indexingState || null, robotsTxtState: x.indexStatusResult?.robotsTxtState || null, pageFetchState: x.indexStatusResult?.pageFetchState || null, googleCanonical: x.indexStatusResult?.googleCanonical || null, userCanonical: x.indexStatusResult?.userCanonical || null, lastCrawlTime: x.indexStatusResult?.lastCrawlTime || null, mobileUsability: x.mobileUsabilityResult?.verdict || null, richResults: (x.richResultsResult?.detectedItems || []).map(v => ({ type: v.richResultType, items: v.items?.length || 0 })) };
}
async function dataForSeo(path, body) {
  const login = process.env.DATAFORSEO_LOGIN, password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) return null;
  const response = await fetch("https://api.dataforseo.com" + path, { method: "POST", headers: { Authorization: "Basic " + Buffer.from(login + ":" + password).toString("base64"), "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("SEO data provider returned HTTP " + response.status + ".");
  const payload = await response.json();
  if (payload.status_code && payload.status_code !== 20000) throw new Error("SEO data provider: " + (payload.status_message || payload.status_code));
  return payload;
}
async function keywordResearch(keywords) {
  if (!process.env.DATAFORSEO_LOGIN || !process.env.DATAFORSEO_PASSWORD) return { configured: false, message: "Keyword volume and competition estimates require a connected keyword-data provider. The current crawler's topic terms are not search-volume data." };
  const terms = [...new Set((Array.isArray(keywords) ? keywords : []).filter(x => typeof x === "string").map(x => x.trim()).filter(x => x.length >= 2 && x.length <= 80))].slice(0, 8);
  if (!terms.length) return { configured: true, rows: [], message: "No suitable topic terms were found on the sampled pages." };
  const payload = [{ keywords: terms, location_code: Number(process.env.DATAFORSEO_LOCATION_CODE || 2356), language_code: process.env.DATAFORSEO_LANGUAGE_CODE || "en" }];
  const [volumeResult, difficultyResult] = await Promise.allSettled([
    dataForSeo("/v3/keyword_data/google_ads/search_volume/live", payload),
    dataForSeo("/v3/dataforseo_labs/google/keyword_difficulty/live", payload)
  ]);
  if (volumeResult.status === "rejected") throw volumeResult.reason;
  const volumeRows = volumeResult.value?.tasks?.[0]?.result || [];
  const difficultyRows = difficultyResult.status === "fulfilled" ? (difficultyResult.value?.tasks?.[0]?.result || []) : [];
  const difficultyMap = new Map(difficultyRows.map(x => [x.keyword, x.keyword_difficulty ?? null]));
  return { configured: true, rows: volumeRows.map(x => ({ keyword: x.keyword, searchVolume: x.search_volume ?? null, competition: x.competition ?? null, competitionIndex: x.competition_index ?? null, keywordDifficulty: difficultyMap.get(x.keyword) ?? null, cpc: x.cpc ?? null, monthlySearches: x.monthly_searches || [] })), difficultyAvailable: difficultyResult.status === "fulfilled" };
}
async function backlinkSummary(host) {
  if (!process.env.DATAFORSEO_LOGIN || !process.env.DATAFORSEO_PASSWORD) return { configured: false, message: "Backlink metrics require a connected backlink-data provider." };
  const data = await dataForSeo("/v3/backlinks/summary/live", [{ target: host, include_subdomains: true, backlinks_status_type: "all" }]);
  const x = data?.tasks?.[0]?.result?.[0] || {};
  return { configured: true, target: host, rank: x.rank ?? null, backlinks: x.backlinks ?? null, referringDomains: x.referring_domains ?? null, referringIps: x.referring_ips ?? null, brokenBacklinks: x.broken_backlinks ?? null };
}
const requestBuckets = new Map();
async function rateLimit(req) {
  if (req.cloudflareRateLimitApplied) return true;
  const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim();
  const redis=process.env.UPSTASH_REDIS_REST_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN;
  if(redis&&token){try{const key="targetbud:seo:enhancements:"+Buffer.from(ip).toString("base64url").slice(0,80);const r=await fetch(redis.replace(/\/$/,"")+"/pipeline",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify([["INCR",key],["EXPIRE",key,60]]),signal:AbortSignal.timeout(2500)});if(!r.ok)return null;const d=await r.json();const n=Number(d?.[0]?.result);return Number.isFinite(n)?n<=6:null}catch{return null}}
  if((process.env.TARGETBUD_ENV==="production"||process.env.VERCEL_ENV==="production"))return null;
  const now=Date.now();for(const [k,v] of requestBuckets)if(v.until<=now)requestBuckets.delete(k);
  const b=requestBuckets.get(ip);if(!b||b.until<=now){requestBuckets.set(ip,{n:1,until:now+60000});return true}if(b.n>=6)return false;b.n++;return true;
}
async function renderWithBrowserless(_url) {
  // Disabled on Workers until the browser provider confirms public-only egress.
  return { configured: false, message: "Remote browser rendering is disabled until provider-side SSRF protections are verified." };
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed." }); }
  const allowed=await rateLimit(req);if(allowed===null)return res.status(503).json({error:"Enhanced integrations are temporarily unavailable."});if(!allowed)return res.status(429).json({error:"Advanced audit limit reached. Try again in a minute."});
  try {
    const raw = req.body?.url;
    if (typeof raw !== "string" || raw.length > 2048) return res.status(400).json({ error: "Enter a valid URL." });
    const url = await assertPublic(raw);
    const keywords = req.body?.keywords;
    const results = await Promise.allSettled([renderWithBrowserless(url), searchConsole(url), urlInspection(url), keywordResearch(keywords), backlinkSummary(url.hostname)]);
    const names = ["rendered", "searchConsole", "urlInspection", "keywords", "backlinks"];
    const output = {};
    results.forEach((r, i) => { output[names[i]] = r.status === "fulfilled" ? r.value : { configured: !!(i === 0 ? process.env.BROWSERLESS_TOKEN : (i === 1 || i === 2) ? process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON : process.env.DATAFORSEO_LOGIN), error: r.reason?.message || "Integration unavailable." }; });
    return res.status(200).json({ checkedAt: new Date().toISOString(), ...output });
  } catch (error) { return res.status(400).json({ error: error.message || "Unable to run enhanced SEO integrations." }); }
}
