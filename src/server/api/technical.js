import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { createHash } from "node:crypto";

const MAX_BYTES = 600_000;
const TIMEOUT_MS = 6000;
const MAX_LINKS = 8;
const MAX_REQUESTS = 24;
const rateBuckets = new Map();
let activeAudits = 0;

function publicIp(ip, family) {
  if (family === 4) {
    const p = ip.split(".").map(Number);
    if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a,b,c] = p;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0) || (a === 192 && b === 0 && c === 2));
  }
  const v = ip.toLowerCase().split("%")[0];
  return family === 6 && /^[23][0-9a-f]{3}:/.test(v) &&
    !v.startsWith("2001:db8:") && !v.startsWith("2001:10:") && !v.startsWith("2002:");
}

async function resolveHost(host) {
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) throw new Error("Non-public host");
  const literal = net.isIP(host);
  const records = literal ? [{ address: host, family: literal }] : await dns.lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some(r => !publicIp(r.address, r.family))) throw new Error("Non-public address");
  return records;
}

function request(url, records) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const chosen = records[0];
    const req = transport.request(url, {
      method: "GET",
      headers: { "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)", accept: "text/html,text/plain,application/xml,*/*;q=0.5" },
      lookup: (_host, options, callback) => options?.all
        ? callback(null, records.map(r => ({ address: r.address, family: r.family })))
        : callback(null, chosen.address, chosen.family),
      servername: net.isIP(url.hostname) ? undefined : url.hostname,
      timeout: TIMEOUT_MS
    }, response => {
      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error("Response too large"));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({ status: response.statusCode || 0, headers: response.headers, body: Buffer.concat(chunks).toString("utf8") }));
      response.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    req.end();
  });
}

async function safeGet(raw) {
  let url = new URL(raw);
  for (let hop = 0; hop <= 3; hop++) {
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))) {
      throw new Error("Unsupported URL");
    }
    const records = await resolveHost(url.hostname);
    const result = await request(url, records);
    if ([301,302,303,307,308].includes(result.status)) {
      if (!result.headers.location || hop === 3) throw new Error("Too many or invalid redirects");
      url = new URL(result.headers.location, url);
      continue;
    }
    return { ...result, finalUrl: url.toString() };
  }
  throw new Error("Unable to fetch URL");
}

function extractLinks(html, base) {
  const found = new Set();
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)) {
    const raw = (match[1] || match[2] || match[3] || "").trim();
    if (!raw || raw.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    try {
      const url = new URL(raw, base);
      if (url.origin === new URL(base).origin && ["http:", "https:"].includes(url.protocol)) {
        url.hash = "";
        found.add(url.toString());
      }
    } catch {}
    if (found.size >= MAX_LINKS) break;
  }
  return [...found];
}

async function rateLimit(ip) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    const key = "targetbud:seo:technical:" + createHash("sha256").update(ip).digest("hex");
    try {
      const response = await fetch(redisUrl.replace(/\/$/, "") + "/pipeline", {
        method: "POST",
        headers: { Authorization: "Bearer " + redisToken, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", key], ["EXPIRE", key, 60]]),
        signal: AbortSignal.timeout(2500)
      });
      if (!response.ok) return null;
      const result = await response.json();
      const count = Number(result?.[0]?.result);
      return Number.isFinite(count) ? count <= MAX_REQUESTS : null;
    } catch { return null; }
  }
  if (process.env.VERCEL_ENV === "production") return null;
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) if (bucket.resetAt <= now) rateBuckets.delete(key);
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= MAX_REQUESTS) return false;
  bucket.count += 1;
  return true;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const forwarded = String(req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ip = forwarded || req.socket?.remoteAddress || "unknown";
  const allowed = await rateLimit(ip);
  if (allowed === null) return res.status(503).json({ error: "The technical analyzer is temporarily unavailable." });
  if (!allowed) return res.status(429).json({ error: "Too many technical audits. Please wait a minute and try again." });
  if (activeAudits >= 2) return res.status(503).json({ error: "The technical analyzer is busy. Please try again shortly." });
  activeAudits += 1;
  try {
    const raw = req.body?.url;
    if (typeof raw !== "string" || raw.length > 2048) return res.status(400).json({ error: "Enter a valid website URL." });
    let input;
    try { input = new URL(raw); } catch { return res.status(400).json({ error: "Enter a complete website URL." }); }
    if (!["http:", "https:"].includes(input.protocol)) return res.status(400).json({ error: "Only HTTP and HTTPS URLs are supported." });

    const page = await safeGet(input.toString());
    const origin = new URL(page.finalUrl).origin;
    const robotsUrl = origin + "/robots.txt";
    const sitemapUrl = origin + "/sitemap.xml";
    const [robotsResult, sitemapResult] = await Promise.allSettled([safeGet(robotsUrl), safeGet(sitemapUrl)]);
    const robots = robotsResult.status === "fulfilled" ? robotsResult.value : null;
    const sitemap = sitemapResult.status === "fulfilled" ? sitemapResult.value : null;
    const robotsText = robots?.body || "";
    const sitemapText = sitemap?.body || "";
    const sitemapRefs = [...robotsText.matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map(m => m[1]);
    const sitemapValid = !!sitemap && sitemap.status >= 200 && sitemap.status < 300 &&
      /<\?xml|<urlset|<sitemapindex/i.test(sitemapText);
    const links = extractLinks(page.body, page.finalUrl);
    const linkResults = [];
    for (const link of links) {
      try {
        const result = await safeGet(link);
        linkResults.push({ url: link, status: result.status, ok: result.status >= 200 && result.status < 400 });
      } catch (error) {
        linkResults.push({ url: link, status: 0, ok: false, error: error.message === "Request timed out" ? "Timed out" : "Could not fetch" });
      }
    }
    const checks = [
      { name: "Page HTTP status", status: page.status >= 200 && page.status < 300 ? "good" : "bad", detail: "Final response returned HTTP " + page.status + "." },
      { name: "HTTPS", status: new URL(page.finalUrl).protocol === "https:" ? "good" : "warn", detail: new URL(page.finalUrl).protocol === "https:" ? "The final page uses HTTPS." : "The final page uses HTTP, not HTTPS." },
      { name: "Redirect destination", status: page.finalUrl.replace(/\/$/, "") === input.toString().replace(/\/$/, "") ? "good" : "warn", detail: page.finalUrl === input.toString() ? "No redirect was needed." : "The page resolves to " + page.finalUrl },
      { name: "robots.txt", status: robots && robots.status === 200 ? "good" : "warn", detail: robots ? "robots.txt returned HTTP " + robots.status + "." : "robots.txt could not be retrieved." },
      { name: "XML sitemap", status: sitemapValid ? "good" : "warn", detail: sitemapValid ? "A sitemap.xml file with sitemap markup was found." : sitemap ? "sitemap.xml returned content that did not look like a valid sitemap." : "No sitemap.xml was found at the site root." },
      { name: "Internal link sample", status: linkResults.some(x => !x.ok) ? "warn" : "good", detail: linkResults.length + " same-origin links sampled; " + linkResults.filter(x => !x.ok).length + " could not be fetched successfully." }
    ];
    return res.status(200).json({
      checkedAt: new Date().toISOString(),
      page: { status: page.status, finalUrl: page.finalUrl },
      robots: { status: robots?.status || 0, url: robotsUrl, found: !!robots, sitemapReferences: sitemapRefs },
      sitemap: { status: sitemap?.status || 0, url: sitemapUrl, valid: sitemapValid, discoveredSitemaps: sitemapRefs },
      links: linkResults,
      checks
    });
  } catch (error) {
    const message = error.message || "Unknown error";
    const status = /non-public|unsupported URL|credentials|invalid redirect/i.test(message) ? 400 : 502;
    return res.status(status).json({ error: "Technical audit could not complete: " + message });
  } finally {
    activeAudits = Math.max(0, activeAudits - 1);
  }
}
