import { handleLegacyApi } from "./legacy-adapter.js";
import { discoverSitemap } from "./sitemap-discovery.js";
import { crawlWebsite } from "./website-crawl.js";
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
  let redirectCount = 0;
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
      redirectCount += 1;
      continue;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      throw new Error("The URL did not return an HTML page.");
    }
    const html = await readLimited(response, maxBytes);
    return { html, url: url.toString(), status: response.status, headers: response.headers, redirectCount };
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
    { name:"Page HTTP status", issueKey:"http_status", status:status>=200&&status<400?"good":"bad", severity:status>=400?"error":null, affectedPageCount:1, detail:"Final response returned HTTP "+status+"." },
    { name:"Page title", issueKey:"page_title", status:!title?"bad":title.length<10||title.length>60?"warn":"good", severity:!title?"error":title.length<10||title.length>60?"notice":null, affectedPageCount:1, detail:!title?"Add a descriptive HTML title.":"Title detected ("+title.length+" characters). Length is a display guideline, not a fixed Google ranking threshold." },
    { name:"Meta description", issueKey:"meta_description", status:!description?"warn":description.length<70||description.length>160?"warn":"good", severity:!description?"warning":description.length<70||description.length>160?"notice":null, affectedPageCount:1, detail:!description?"Add a useful page-specific description. Search engines may generate their own snippets.":"Description detected ("+description.length+" characters). Snippet length varies by query and device; this is a writing guideline, not a strict ranking threshold." },
    { name:"H1 heading", issueKey:"h1_heading", status:h1.length===0?"warn":h1.length>1?"warn":"good", severity:h1.length===0?"warning":h1.length>1?"notice":null, affectedPageCount:1, detail:h1.length===0?"No H1 heading was found in the returned HTML.":h1.length>1?h1.length+" H1 headings were found. Review the page hierarchy and make the main topic clear.":"One H1 heading was found." },
    { name:"Canonical URL", issueKey:"canonical_url", status:canonical?"good":"warn", severity:canonical?null:"notice", affectedPageCount:1, detail:canonical?"A canonical link is present. Its target should still be reviewed.":"No canonical link was found. Add one when the page needs a preferred URL; it is not mandatory for every page." },
    { name:"Robots directive", issueKey:"robots_noindex", status:noindex?"warn":"good", severity:noindex?"warning":null, affectedPageCount:1, detail:noindex?"A noindex directive was detected. Confirm that search engines should exclude this page.":"No noindex directive was detected in the HTML meta tag or response header." },
    { name:"Open Graph title", issueKey:"open_graph_title", status:ogTitle?"good":"warn", severity:ogTitle?null:"notice", affectedPageCount:1, detail:ogTitle?"Social sharing title found.":"No og:title was found. This affects social previews rather than being a direct search ranking requirement." },
    { name:"Open Graph description", issueKey:"open_graph_description", status:ogDescription?"good":"warn", severity:ogDescription?null:"notice", affectedPageCount:1, detail:ogDescription?"Social sharing description found.":"No og:description was found. This is a social-preview recommendation." },
    { name:"Mobile viewport", issueKey:"mobile_viewport", status:viewport?"good":"warn", severity:viewport?null:"warning", affectedPageCount:1, detail:viewport?"A mobile viewport declaration was found.":"Add a responsive mobile viewport meta tag." },
    { name:"Image alt text", issueKey:"image_alt", status:missingAlt===0?"good":"warn", severity:missingAlt===0?null:"warning", affectedPageCount:1, detail:images.length?missingAlt+" of "+images.length+" images are missing an alt attribute. Empty alt text is valid for decorative images.":"No images were found in the returned HTML." },
    { name:"Structured data", issueKey:"structured_data", status:structuredData?"good":"warn", severity:structuredData?null:"notice", affectedPageCount:1, detail:structuredData?"JSON-LD structured data was detected. Detection does not mean the markup is valid or eligible for a rich result.":"No JSON-LD structured data was detected. Structured data is useful when relevant, but not required on every page." },
    { name:"HTML language", issueKey:"html_language", status:htmlLang?"good":"warn", severity:htmlLang?null:"notice", affectedPageCount:1, detail:htmlLang?"The document language is set to "+htmlLang+".":"No html lang attribute was found. Add the primary document language for accessibility and language identification." }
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

function parseRobotsRules(text, agent = "Googlebot") {
  const groups = [];
  let current = null;
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.split("#", 1)[0].trim();
    const separator = line.indexOf(":");
    if (!line || separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent" && value) {
      if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current && value) current.rules.push({ allow: key === "allow", path: value });
  }
  const exact = groups.filter(group => group.agents.includes(agent.toLowerCase()));
  const selected = exact.length ? exact : groups.filter(group => group.agents.includes("*"));
  return selected.flatMap(group => group.rules);
}
function robotsRuleMatches(pattern, path) {
  const terminal = pattern.endsWith("$");
  const value = terminal ? pattern.slice(0, -1) : pattern;
  let expression = "^";
  for (const character of value) {
    if (character === "*") expression += ".*";
    else if ("\\.[]{}()+-^$?|".includes(character)) expression += "\\" + character;
    else expression += character;
  }
  try { return new RegExp(expression + (terminal ? "$" : "")).test(path); } catch { return false; }
}
function robotsAllows(path, rules) {
  let winner = null;
  for (const rule of rules) {
    if (!robotsRuleMatches(rule.path, path)) continue;
    if (!winner || rule.path.length > winner.path.length ||
        (rule.path.length === winner.path.length && rule.allow && !winner.allow)) winner = rule;
  }
  return !winner || winner.allow;
}
async function discoverSitemaps(origin, robotsText) {
  const references = [...String(robotsText || "").matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map(match => match[1]);
  const queue = [origin + "/sitemap.xml", ...references];
  const seen = new Set(), urls = new Set();
  let documentsChecked = 0, validDocuments = 0, failedDocuments = 0;
  while (queue.length && documentsChecked < 8 && urls.size < 5000) {
    let sitemapUrl;
    try { sitemapUrl = new URL(queue.shift(), origin); if (sitemapUrl.origin !== origin || !["http:","https:"].includes(sitemapUrl.protocol)) continue; sitemapUrl.hash = ""; }
    catch { continue; }
    const normalized = sitemapUrl.toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized); documentsChecked += 1;
    let response;
    try { response = await fetchTextFile(normalized); } catch { failedDocuments += 1; continue; }
    if (response.status < 200 || response.status >= 300) { failedDocuments += 1; continue; }
    const isIndex = /<sitemapindex\b/i.test(response.body), isUrlSet = /<urlset\b/i.test(response.body);
    if (!isIndex && !isUrlSet) { failedDocuments += 1; continue; }
    validDocuments += 1;
    for (const match of response.body.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)) {
      const loc = decode(match[1].replace(/<[^>]+>/g, "").trim());
      try {
        const target = new URL(loc, normalized);
        if (target.origin !== origin || !["http:","https:"].includes(target.protocol)) continue;
        target.hash = "";
        if (isIndex) { if (!seen.has(target.toString()) && queue.length < 20) queue.push(target.toString()); }
        else urls.add(target.toString());
      } catch {}
      if (urls.size >= 5000) break;
    }
  }
  return { valid: validDocuments > 0, documentsChecked, validDocuments, failedDocuments, discoveredUrlCount: urls.size };
}

async function technicalAudit(rawUrl) {
  const page = await safeGet(rawUrl);
  const origin = new URL(page.url).origin;
  const robotsUrl = origin + "/robots.txt";
  const robotsResult = await fetchTextFile(robotsUrl).catch(() => null);
  const robots = robotsResult && robotsResult.status >= 200 && robotsResult.status < 300 ? robotsResult : null;
  const robotsRules = parseRobotsRules(robots?.body || "");
  const sitemap = await discoverSitemaps(origin, robots?.body || "");
  const links = extractInternalLinks(page.html, page.url);
  const linkResults = await Promise.all(links.map(async link => {
    try { const result = await fetchTextFile(link); return { url: link, status: result.status, ok: result.status >= 200 && result.status < 400 }; }
    catch { return { url: link, status: 0, ok: false, error: "Could not fetch" }; }
  }));
  const home = new URL(page.url);
  const homepageAllowed = robotsAllows(home.pathname + home.search, robotsRules);
  const blockedLinks = linkResults.filter(link => {
    try { const target = new URL(link.url); return !robotsAllows(target.pathname + target.search, robotsRules); }
    catch { return false; }
  });
  const brokenLinks = linkResults.filter(link => !link.ok);
  const redirectChain = Number(page.redirectCount || 0);
  const checks = [
    { name:"HTTPS", issueKey:"https", status:home.protocol==="https:"?"good":"warn", severity:home.protocol==="https:"?null:"warning", affectedPageCount:1, detail:home.protocol==="https:"?"The final page uses HTTPS.":"The final page uses HTTP, not HTTPS." },
    { name:"Redirect chain", issueKey:"redirect_chain", status:redirectChain>1?"warn":"good", severity:redirectChain>1?"warning":null, affectedPageCount:1, detail:redirectChain>1?redirectChain+" redirects were followed. Reduce unnecessary redirect hops.":redirectChain===1?"One redirect was followed to the final URL; this is not treated as a chain.":"No redirect was needed." },
    { name:"robots.txt", issueKey:"robots_file", status:robots?"good":"warn", severity:robots?null:"notice", affectedPageCount:1, detail:robots?"robots.txt returned HTTP "+robots.status+".":"robots.txt was not available at the origin root. Without a robots file, crawling is not automatically blocked." },
    { name:"Robots directives", issueKey:"robots_blocking", status:!homepageAllowed?"bad":blockedLinks.length?"warn":"good", severity:!homepageAllowed?"error":blockedLinks.length?"warning":null, affectedPageCount:blockedLinks.length+(homepageAllowed?0:1), detail:!homepageAllowed?"The Googlebot rules disallow the audited page: "+page.url:blockedLinks.length?blockedLinks.length+" of "+linkResults.length+" sampled internal URLs are disallowed for Googlebot.":"The audited page and sampled internal URLs are not blocked by Googlebot-specific or wildcard rules found in robots.txt." },
    { name:"XML sitemap", issueKey:"xml_sitemap", status:sitemap.valid?"good":"warn", severity:sitemap.valid?null:"notice", affectedPageCount:1, detail:sitemap.valid?sitemap.validDocuments+" valid sitemap document(s) checked; "+sitemap.discoveredUrlCount+" same-origin URLs discovered.":"No valid same-origin sitemap document was discovered from /sitemap.xml or the Sitemap directives in robots.txt." },
    { name:"Internal link sample", issueKey:"internal_links", status:brokenLinks.length?"warn":"good", severity:brokenLinks.length?"warning":null, affectedPageCount:brokenLinks.length, detail:linkResults.length+" same-origin links sampled; "+brokenLinks.length+" could not be fetched successfully. This is a sample, not a full-site broken-link count." }
  ];
  return {
    checkedAt:new Date().toISOString(),
    page:{status:page.status,finalUrl:page.url,redirectCount:redirectChain},
    robots:{status:robots?.status||0,url:robotsUrl,found:!!robots,directivesChecked:robotsRules.length,homepageAllowed,blockedSampleCount:blockedLinks.length},
    sitemap:{status:sitemap.valid?200:0,url:robotsUrl,valid:sitemap.valid,documentsChecked:sitemap.documentsChecked,validDocuments:sitemap.validDocuments,failedDocuments:sitemap.failedDocuments,discoveredUrlCount:sitemap.discoveredUrlCount},
    links:linkResults,checks
  };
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
  if (url.pathname !== "/api/analyze" && url.pathname !== "/api/technical" && url.pathname !== "/api/sitemap-discovery" && url.pathname !== "/api/website-crawl") {
    return handleLegacyApi(request, env, ctx);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return json({ error: error.message }, error.status || 400); }
  try {
    if (!await checkRateLimit(request, env, url.pathname)) return json({ error: "Too many requests. Please wait and try again." }, 429);
    if (url.pathname === "/api/sitemap-discovery") {
      const result = await discoverSitemap(body?.domain ?? body?.url);
      return json(result);
    }
    if (url.pathname === "/api/website-crawl") {
      if (!Array.isArray(body?.urls) || body.urls.length > 10000) return json({ error: "Run sitemap discovery first and provide its URL list." }, 400);
      const result = await crawlWebsite(body?.domain, body.urls, { maxPages: body?.maxPages, signal: request.signal });
      return json(result);
    }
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
    const status = /publicly accessible|Only public|standard ports|public HTTP\(S\) domains|website domain|valid domain|complete URL|valid website URL|credentials|redirected too many|HTTP \d+|did not return an HTML|exceeds the analysis size|unsupported URL/i.test(message) ? 400 : 502;
    return json({ error: message }, status);
  }
}
