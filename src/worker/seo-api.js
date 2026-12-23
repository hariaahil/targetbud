import { analyzeHtml, attributes, decode, meta } from "./page-analyzer.js";
import { handleLegacyApi } from "./legacy-adapter.js";
import { discoverSitemap } from "./sitemap-discovery.js";
import { crawlTargetBud } from "./site-crawl.js";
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
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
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

async function safeGet(rawUrl, maxBytes = MAX_HTML_BYTES, requestSignal) {
  let url = parseTarget(rawUrl);
  let redirectCount = 0;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    const response = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml;q=0.9"
      },
      signal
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
  const auditStartedAt = Date.now();
  const page = await safeGet(rawUrl);
  const origin = new URL(page.url).origin;
  const pageAudit = analyzeHtml(page.html, page.url, page.headers, page.status);
  const originResponseMs = Date.now() - auditStartedAt;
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
  const cacheControl = page.headers.get("cache-control") || "";
  const contentEncoding = page.headers.get("content-encoding") || "";
  const urlPath = new URL(page.url).pathname;
  const cleanUrlPath = urlPath === urlPath.toLowerCase() && !urlPath.includes(" ");
  const checks = [
    { name:"HTTPS / SSL", issueKey:"https", status:new URL(page.url).protocol==="https:"?"good":"warn", severity:new URL(page.url).protocol==="https:"?null:"warning", affectedPageCount:1, detail:new URL(page.url).protocol==="https:"?"The page was retrieved over HTTPS. Certificate expiry and chain quality are not independently measured.":"The final page uses HTTP rather than HTTPS." },
    { name:"Page load speed", issueKey:"page_load_speed", status:"not_measured", severity:null, affectedPageCount:0, detail:"A real browser-based load measurement was not collected. The server fetch completed in "+originResponseMs+" ms; this is not equivalent to browser load time or Core Web Vitals." },
    { name:"robots.txt", issueKey:"robots_file", status:robots?"good":"warn", severity:robots?null:"notice", affectedPageCount:robots?0:1, detail:robots?"robots.txt returned HTTP "+robots.status+".":"robots.txt was not available at the origin root. Crawling is not automatically blocked when robots.txt is absent." },
    { name:"Canonical tag", issueKey:"canonical_url", status:pageAudit.page.canonical?"good":"warn", severity:pageAudit.page.canonical?null:"notice", affectedPageCount:pageAudit.page.canonical?0:1, detail:pageAudit.page.canonical?"Canonical target: "+pageAudit.page.canonical:"No canonical link was found. Add one when the page has a preferred URL; absence is not automatically an indexing error." },
    { name:"Mobile viewport meta", issueKey:"mobile_viewport", status:pageAudit.page.viewport?"good":"warn", severity:pageAudit.page.viewport?null:"warning", affectedPageCount:pageAudit.page.viewport?0:1, detail:pageAudit.page.viewport?"A mobile viewport declaration was found.":"No viewport meta declaration was found." },
    { name:"URL structure", issueKey:"url_structure", status:cleanUrlPath?"good":"warn", severity:cleanUrlPath?null:"notice", affectedPageCount:cleanUrlPath?0:1, detail:cleanUrlPath?"The URL path uses lowercase characters and contains no spaces.":"The URL path contains uppercase characters or spaces; review consistency. This is a heuristic." },
    { name:"HTTP status code", issueKey:"http_status", status:page.status>=200&&page.status<400?"good":"bad", severity:page.status>=400?"error":null, affectedPageCount:page.status>=400?1:0, detail:"Final response returned HTTP "+page.status+"." },
    { name:"Compression (GZIP/Brotli)", issueKey:"compression", status:/(?:br|gzip)/i.test(contentEncoding)?"good":"warn", severity:/(?:br|gzip)/i.test(contentEncoding)?null:"notice", affectedPageCount:/(?:br|gzip)/i.test(contentEncoding)?0:1, detail:contentEncoding?"Content-Encoding: "+contentEncoding:"No gzip or Brotli Content-Encoding was observed." },
    { name:"Cache-Control header", issueKey:"cache_control", status:cacheControl?"good":"warn", severity:cacheControl?null:"notice", affectedPageCount:cacheControl?0:1, detail:cacheControl?"Cache-Control: "+cacheControl:"No Cache-Control response header was observed." },
    { name:"X-Robots-Tag header", issueKey:"x_robots_tag", status:"good", severity:null, affectedPageCount:0, detail:page.headers.get("x-robots-tag")?"X-Robots-Tag: "+page.headers.get("x-robots-tag"):"No X-Robots-Tag header was sent; no additional header-level robots directive was observed." },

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
  if (url.pathname !== "/api/analyze" && url.pathname !== "/api/technical" && url.pathname !== "/api/sitemap-discovery" && url.pathname !== "/api/site-crawl") {
    return handleLegacyApi(request, env, ctx);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return json({ error: error.message }, error.status || 400); }
  try {
    if (!await checkRateLimit(request, env, url.pathname)) return json({ error: "Too many requests. Please wait and try again." }, 429);
    if (url.pathname === "/api/sitemap-discovery") {
      const result = await discoverSitemap(body?.domain ?? body?.url, request.signal);
      const { rules = [], ...publicRobots } = result.robots || {};
      return json({ ...result, robots: { ...publicRobots, rulesChecked: rules.length } });
    }
    if (url.pathname === "/api/site-crawl") {
      const result = await crawlTargetBud(body?.domain ?? body?.url, request.signal);
      return json(result);
    }
    if (url.pathname === "/api/analyze") {
      const target = parseTarget(body?.url);
      const page = await safeGet(target.toString(), MAX_HTML_BYTES, request.signal);
      return json(analyzeHtml(page.html, page.url, page.headers, page.status));
    }
    const target = parseTarget(body?.url);
    return json(await technicalAudit(target.toString()));
  } catch (error) {
    const message = error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "The website took too long to respond. Please try again."
      : error.message || "Unable to analyze this website.";
    const status = /publicly accessible|Only public|standard ports|public HTTP\(S\) domains|website domain|valid domain|complete URL|valid website URL|canonical https|No valid same-domain URLs|credentials|redirected too many|HTTP \d+|did not return an HTML|exceeds the analysis size|unsupported URL/i.test(message) ? 400 : 502;
    return json({ error: message }, status);
  }
}
