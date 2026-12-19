import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { createHash } from "node:crypto";

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 4;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 12;
const rateBuckets = new Map();
let activeScans = 0;
const MAX_CONCURRENT_SCANS = 4;

function isPublicIPv4(ip) {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a,b] = p;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0));
}

function isPublicIPv6(ip) {
  const value = ip.toLowerCase().split("%")[0];
  // Permit global unicast only; reject loopback, unspecified, ULA, link-local,
  // multicast, IPv4-mapped and documentation ranges.
  if (!/^[23][0-9a-f]{3}:/.test(value)) return false;
  if (value.startsWith("2001:db8:") || value.startsWith("2001:10:")) return false;
  if (value.startsWith("2002:")) return false;
  return !value.startsWith("::ffff:");
}

function isPublicAddress(address, family) {
  return family === 4 ? isPublicIPv4(address) : family === 6 ? isPublicIPv6(address) : false;
}

async function resolvePublic(hostname) {
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("Only publicly accessible websites can be analyzed.");
  }
  hostname = hostname.replace(/^\\[|\\]$/g, "");
  const literalFamily = net.isIP(hostname);
  const records = literalFamily
    ? [{ address: hostname, family: literalFamily }]
    : await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some(record => !isPublicAddress(record.address, record.family))) {
    throw new Error("This website resolves to a non-public network address and cannot be analyzed.");
  }
  return records;
}

function requestPinned(url, records) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const chosen = records[0];
    const req = transport.request(url, {
      method: "GET",
      headers: {
        "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)",
        accept: "text/html,application/xhtml+xml;q=0.9"
      },
      lookup: (_hostname, options, callback) => {
        if (options?.all) callback(null, records.map(item => ({ address: item.address, family: item.family })));
        else callback(null, chosen.address, chosen.family);
      },
      servername: net.isIP(url.hostname) ? undefined : url.hostname,
      timeout: TIMEOUT_MS
    }, response => {
      const chunks = [];
      let bytes = 0;
      response.on("data", chunk => {
        bytes += chunk.length;
        if (bytes > MAX_BYTES) {
          req.destroy(new Error("The page exceeds the 1.5 MB analysis limit."));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => resolve({
        status: response.statusCode || 0,
        headers: response.headers,
        body: Buffer.concat(chunks).toString("utf8")
      }));
      response.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("The website took too long to respond.")));
    req.on("error", reject);
    req.end();
  });
}

async function fetchPublicPage(rawUrl) {
  let url = new URL(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))) {
      throw new Error("Only public HTTP or HTTPS website URLs are supported.");
    }
    const records = await resolvePublic(url.hostname);
    const response = await requestPinned(url, records);
    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.location;
      if (!location) throw new Error("The website returned an invalid redirect.");
      if (hop === MAX_REDIRECTS) throw new Error("The website redirected too many times.");
      url = new URL(location, url);
      continue;
    }
    if (response.status < 200 || response.status >= 300) throw new Error("Website returned HTTP " + response.status + ".");
    const contentType = String(response.headers["content-type"] || "");
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      throw new Error("The URL did not return an HTML page.");
    }
    return { html: response.body, url: url.toString(), headers: response.headers };
  }
  throw new Error("Unable to retrieve this page.");
}

function decode(value) {
  return value.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).trim();
}
function getAttribute(tag, key) {
  const attributes = [...tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
  const found = attributes.find(item => item[1].toLowerCase() === key.toLowerCase());
  return found ? decode(found[2] ?? found[3] ?? "") : "";
}
function metaTags(html) { return [...html.matchAll(/<meta\b[^>]*>/gi)].map(match => match[0]); }
function getMeta(html, key, value) {
  for (const tag of metaTags(html)) {
    if (getAttribute(tag, key).toLowerCase() === value) return getAttribute(tag, "content");
  }
  return "";
}
function getTitle(html) {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decode(match[1].replace(/<[^>]*>/g," ")).replace(/\s+/g," ") : "";
}
async function rateLimit(ip) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    const key = "targetbud:seo:rate:" + createHash("sha256").update(ip).digest("hex");
    try {
      const response = await fetch(redisUrl.replace(/\\/$/, "") + "/pipeline", {
        method: "POST",
        headers: { Authorization: "Bearer " + redisToken, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", key], ["EXPIRE", key, 60]]),
        signal: AbortSignal.timeout(2500)
      });
      if (!response.ok) return null;
      const result = await response.json();
      const count = Number(result?.[0]?.result);
      if (!Number.isFinite(count)) return null;
      return count <= MAX_REQUESTS;
    } catch { return null; }
  }
  if (process.env.VERCEL_ENV === "production") return null;
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) if (bucket.resetAt <= now) rateBuckets.delete(key);
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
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
  if (allowed === null) return res.status(503).json({ error: "The analyzer is temporarily unavailable. Please try again shortly." });
  if (!allowed) return res.status(429).json({ error: "Too many scans. Please wait a minute and try again." });
  if (activeScans >= MAX_CONCURRENT_SCANS) return res.status(503).json({ error: "The analyzer is busy. Please try again in a moment." });
  activeScans += 1;
  try {
    const raw = req.body?.url;
    if (typeof raw !== "string" || raw.length > 2048) return res.status(400).json({ error: "Enter a valid website URL." });
    let parsed;
    try { parsed = new URL(raw); } catch { return res.status(400).json({ error: "Enter a complete URL, such as https://example.com." }); }
    if (!["http:", "https:"].includes(parsed.protocol)) return res.status(400).json({ error: "Only HTTP and HTTPS URLs are supported." });
    const { html, url, headers: responseHeaders } = await fetchPublicPage(parsed.toString());
    const title = getTitle(html);
    const description = getMeta(html, "name", "description");
    const robots = getMeta(html, "name", "robots");
    const ogTitle = getMeta(html, "property", "og:title");
    const ogDescription = getMeta(html, "property", "og:description");
    const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
    const canonicalTag = html.match(/<link\b[^>]*>/gi)?.find(tag =>
      getAttribute(tag, "rel").toLowerCase().split(/\s+/).includes("canonical"));
    const canonical = canonicalTag ? getAttribute(canonicalTag, "href") : "";
    const images = [...html.matchAll(/<img\b([^>]*)>/gi)];
    const missingAlt = images.filter(match => !/\salt\s*=/i.test(match[1])).length;
    const viewport = !!getMeta(html, "name", "viewport");
    const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] || "";
    const htmlLang = getAttribute(htmlTag, "lang");
    const h2Count = [...html.matchAll(/<h2\b/gi)].length;
    const structuredData = /<script\b[^>]*type=["\x27]application\/ld\+json["\x27][^>]*>/i.test(html);
    const noindex = /noindex/i.test(robots) || /noindex/i.test(String(responseHeaders["x-robots-tag"] || ""));
    const checks = [
      { name:"Page title", status:title.length >= 10 && title.length <= 60 ? "good" : title ? "warn" : "bad", detail:title ? "A title is present. Aim for a clear title around 50–60 characters." : "Add a descriptive HTML title." },
      { name:"Meta description", status:description.length >= 70 && description.length <= 160 ? "good" : description ? "warn" : "bad", detail:description ? "A description is present. Keep it useful and concise." : "Add a unique meta description." },
      { name:"H1 heading", status:h1.length === 1 ? "good" : h1.length ? "warn" : "bad", detail:h1.length === 1 ? "One primary H1 was found." : h1.length ? "Multiple H1 headings found; check the page hierarchy." : "Add a clear H1 heading." },
      { name:"Canonical URL", status:canonical ? "good" : "warn", detail:canonical ? "A canonical link is present." : "Consider adding a canonical URL." },
      { name:"Robots directive", status:noindex ? "warn" : "good", detail:noindex ? "A noindex directive was detected. Confirm this is intentional." : "No noindex directive was detected." },
      { name:"Open Graph title", status:ogTitle ? "good" : "warn", detail:ogTitle ? "Social sharing title found." : "Add og:title for social previews." },
      { name:"Open Graph description", status:ogDescription ? "good" : "warn", detail:ogDescription ? "Social sharing description found." : "Add og:description for social previews." },
      { name:"Mobile viewport", status:viewport ? "good" : "bad", detail:viewport ? "A mobile viewport declaration was found." : "Add a responsive viewport meta tag." },
      { name:"Image alt text", status:missingAlt === 0 ? "good" : "warn", detail:images.length ? missingAlt + " of " + images.length + " images are missing an alt attribute." : "No images were found in the returned HTML." },
      { name:"Structured data", status:structuredData ? "good" : "warn", detail:structuredData ? "JSON-LD structured data was found." : "No JSON-LD structured data was detected." },
      { name:"HTML language", status:htmlLang ? "good" : "warn", detail:htmlLang ? "The document language is set to " + htmlLang + "." : "Set a valid lang attribute on the html element." }
    ];
    return res.status(200).json({
      url, checkedAt:new Date().toISOString(), checks,
      page:{ title, description, h1Count:h1.length, imageCount:images.length, imagesWithoutAlt:missingAlt,
        canonical, robots:robots || "Not specified", ogTitle, ogDescription, viewport, htmlLang, h2Count, structuredData, responseRobots:String(responseHeaders["x-robots-tag"] || "") }
    });
  } catch (error) {
    const message = error.message || "Unable to analyze this website.";
    const status = /public|allowed|redirect|URL|HTTP|HTML|too long|1.5 MB|network address/i.test(message) ? 400 : 502;
    return res.status(status).json({ error:message });
  } finally {
    activeScans = Math.max(0, activeScans - 1);
  }
}