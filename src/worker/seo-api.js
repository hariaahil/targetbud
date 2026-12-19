import { handleLegacyApi } from "./legacy-adapter.js";
const MAX_URL_LENGTH = 2048;
const MAX_HTML_BYTES = 1_500_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 8_000;
const USER_AGENT = "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    }
  });
}

function parseTarget(raw) {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) {
    throw new Error("Enter a valid website URL.");
  }
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a complete URL, such as https://example.com."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Only public HTTP or HTTPS website URLs are supported.");
  }
  if (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) {
    throw new Error("Only standard HTTP and HTTPS ports are supported.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example") || host.endsWith(".onion") || host.endsWith(".arpa") ||
      /^[0-9.]+$/.test(host) || host.includes(":")) {
    throw new Error("Only publicly accessible domain names can be analyzed.");
  }
  url.hash = "";
  return url;
}

async function readLimited(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("The website response exceeds the analysis size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

async function safeGet(rawUrl, maxBytes = MAX_HTML_BYTES) {
  let url = parseTarget(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml;q=0.9"
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === MAX_REDIRECTS) throw new Error("The website redirected too many times.");
      url = parseTarget(new URL(location, url).toString());
      continue;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      throw new Error("The URL did not return an HTML page.");
    }
    const html = await readLimited(response, maxBytes);
    return { html, url: url.toString(), status: response.status, headers: response.headers };
  }
  throw new Error("Unable to retrieve this page.");
}

function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
}

function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    result[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return result;
}

function meta(html, key, value) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if ((attrs[key] || "").toLowerCase() === value) return attrs.content || "";
  }
  return "";
}

function analyzeHtml(html, url, headers, status) {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decode(titleMatch[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ") : "";
  const description = meta(html, "name", "description");
  const robots = meta(html, "name", "robots");
  const ogTitle = meta(html, "property", "og:title");
  const ogDescription = meta(html, "property", "og:description");
  const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  const h2Count = [...html.matchAll(/<h2\b/gi)].length;
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => m[0])
    .find(tag => (attributes(tag).rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical = canonicalTag ? attributes(canonicalTag).href || "" : "";
  const images = [...html.matchAll(/<img\b([^>]*)>/gi)];
  const missingAlt = images.filter(match => !Object.hasOwn(attributes(match[0]), "alt")).length;
  const viewport = !!meta(html, "name", "viewport");
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] || "";
  const htmlLang = attributes(htmlTag).lang || "";
  const structuredData = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>/i.test(html);
  const noindex = /noindex/i.test(robots) || /noindex/i.test(headers.get("x-robots-tag") || "");
  const checks = [
    { name: "Page HTTP status", status: status >= 200 && status < 400 ? "good" : "bad", detail: "Final response returned HTTP " + status + "." },
    { name: "Page title", status: title.length >= 10 && title.length <= 60 ? "good" : title ? "warn" : "bad", detail: title ? "A title is present. Aim for a clear title around 50–60 characters." : "Add a descriptive HTML title." },
    { name: "Meta description", status: description.length >= 70 && description.length <= 160 ? "good" : description ? "warn" : "bad", detail: description ? "A description is present. Keep it useful and concise." : "Add a unique meta description." },
    { name: "H1 heading", status: h1.length === 1 ? "good" : h1.length ? "warn" : "bad", detail: h1.length === 1 ? "One primary H1 was found." : h1.length ? "Multiple H1 headings found; check the page hierarchy." : "Add a clear H1 heading." },
    { name: "Canonical URL", status: canonical ? "good" : "warn", detail: canonical ? "A canonical link is present." : "Consider adding a canonical URL." },
    { name: "Robots directive", status: noindex ? "warn" : "good", detail: noindex ? "A noindex directive was detected. Confirm this is intentional." : "No noindex directive was detected." },
    { name: "Open Graph title", status: ogTitle ? "good" : "warn", detail: ogTitle ? "Social sharing title found." : "Add og:title for social previews." },
    { name: "Open Graph description", status: ogDescription ? "good" : "warn", detail: ogDescription ? "Social sharing description found." : "Add og:description for social previews." },
    { name: "Mobile viewport", status: viewport ? "good" : "bad", detail: viewport ? "A mobile viewport declaration was found." : "Add a responsive viewport meta tag." },
    { name: "Image alt text", status: missingAlt === 0 ? "good" : "warn", detail: images.length ? missingAlt + " of " + images.length + " images are missing an alt attribute." : "No images were found in the returned HTML." },
    { name: "Structured data", status: structuredData ? "good" : "warn", detail: structuredData ? "JSON-LD structured data was found." : "No JSON-LD structured data was detected." },
    { name: "HTML language", status: htmlLang ? "good" : "warn", detail: htmlLang ? "The document language is set to " + htmlLang + "." : "Set a valid lang attribute on the html element." }
  ];
  return {
    url, checkedAt: new Date().toISOString(), checks,
    page: { status, title, description, h1Count: h1.length, imageCount: images.length, imagesWithoutAlt: missingAlt,
      canonical, robots: robots || "Not specified", ogTitle, ogDescription, viewport, htmlLang, h2Count,
      structuredData, responseRobots: headers.get("x-robots-tag") || "" }
  };
}

function extractInternalLinks(html, base, limit = 8) {
  const origin = new URL(base).origin;
  const found = new Set();
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)) {
    const raw = (match[1] || match[2] || match[3] || "").trim();
    if (!raw || raw.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    try {
      const target = parseTarget(new URL(raw, base).toString());
      if (target.origin === origin) { found.add(target.toString()); if (found.size >= limit) break; }
    } catch {}
  }
  return [...found];
}

async function technicalAudit(rawUrl) {
  const page = await safeGet(rawUrl);
  const origin = new URL(page.url).origin;
  const robotsUrl = origin + "/robots.txt";
  const sitemapUrl = origin + "/sitemap.xml";
  const [robotsResult, sitemapResult] = await Promise.allSettled([
    fetchTextFile(robotsUrl), fetchTextFile(sitemapUrl)
  ]);
  const robots = robotsResult.status === "fulfilled" ? robotsResult.value : null;
  const sitemap = sitemapResult.status === "fulfilled" ? sitemapResult.value : null;
  const sitemapRefs = (robots?.body || "").match(/^\s*Sitemap:\s*(\S+)/gim) || [];
  const sitemapValid = !!sitemap && sitemap.status === 200 && /<\?xml|<urlset|<sitemapindex/i.test(sitemap.body);
  const links = extractInternalLinks(page.html, page.url);
  const linkResults = await Promise.all(links.map(async link => {
    try {
      const result = await fetchTextFile(link);
      return { url: link, status: result.status, ok: result.status >= 200 && result.status < 400 };
    } catch {
      return { url: link, status: 0, ok: false, error: "Could not fetch" };
    }
  }));
  const checks = [
    { name: "Page HTTP status", status: page.status >= 200 && page.status < 400 ? "good" : "bad", detail: "Final response returned HTTP " + page.status + "." },
    { name: "HTTPS", status: new URL(page.url).protocol === "https:" ? "good" : "warn", detail: new URL(page.url).protocol === "https:" ? "The final page uses HTTPS." : "The final page uses HTTP, not HTTPS." },
    { name: "Redirect destination", status: page.url.replace(/\/$/, "") === rawUrl.replace(/\/$/, "") ? "good" : "warn", detail: "The page resolves to " + page.url },
    { name: "robots.txt", status: robots?.status === 200 ? "good" : "warn", detail: robots ? "robots.txt returned HTTP " + robots.status + "." : "robots.txt could not be retrieved." },
    { name: "XML sitemap", status: sitemapValid ? "good" : "warn", detail: sitemapValid ? "A sitemap.xml file with sitemap markup was found." : "No valid sitemap.xml was found at the site root." },
    { name: "Internal link sample", status: linkResults.some(x => !x.ok) ? "warn" : "good", detail: linkResults.length + " same-origin links sampled; " + linkResults.filter(x => !x.ok).length + " could not be fetched successfully." }
  ];
  return { checkedAt: new Date().toISOString(), page: { status: page.status, finalUrl: page.url },
    robots: { status: robots?.status || 0, url: robotsUrl, found: !!robots, sitemapReferences: sitemapRefs.map(x => x.replace(/^\s*Sitemap:\s*/i, "")) },
    sitemap: { status: sitemap?.status || 0, url: sitemapUrl, valid: sitemapValid },
    links: linkResults, checks };
}

async function fetchTextFile(rawUrl) {
  let url = parseTarget(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url.toString(), {
      method: "GET", redirect: "manual",
      headers: { "user-agent": USER_AGENT, accept: "text/plain,application/xml,text/html;q=0.8,*/*;q=0.2" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === MAX_REDIRECTS) throw new Error("Redirect limit exceeded.");
      url = parseTarget(new URL(location, url).toString());
      continue;
    }
    const body = await readLimited(response, 600_000);
    return { status: response.status, body };
  }
  throw new Error("Unable to fetch resource.");
}

async function readJsonBody(request, maxBytes = 8192) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body is required.");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        const error = new Error("Request body is too large.");
        error.status = 413;
        throw error;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new Error("Request body must be valid JSON."); }
}

async function checkRateLimit(request, env, path) {
  if (!env.SEO_RATE_LIMITER) return false;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const { success } = await env.SEO_RATE_LIMITER.limit({ key: ip + ":" + path });
  return success;
}

export async function handleSeoApi(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/analyze" && url.pathname !== "/api/technical") {
    return handleLegacyApi(request, env, ctx);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return json({ error: error.message }, error.status || 400); }
  try {
    if (!await checkRateLimit(request, env, url.pathname)) return json({ error: "Too many requests. Please wait and try again." }, 429);
    if (url.pathname === "/api/analyze") {
      const target = parseTarget(body?.url);
      const page = await safeGet(target.toString());
      return json(analyzeHtml(page.html, page.url, page.headers, page.status));
    }
    const target = parseTarget(body?.url);
    return json(await technicalAudit(target.toString()));
  } catch (error) {
    const message = error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "The website took too long to respond. Please try again."
      : error.message || "Unable to analyze this website.";
    const status = /publicly accessible|Only public|standard ports|complete URL|valid website URL|credentials|redirected too many|HTTP \d+|did not return an HTML|exceeds the analysis size|unsupported URL/i.test(message) ? 400 : 502;
    return json({ error: message }, status);
  }
}
