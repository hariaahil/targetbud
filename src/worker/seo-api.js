import { analyzeHtml, attributes, decode, meta } from "./page-analyzer.js";
import { handleLegacyApi } from "./legacy-adapter.js";
import { discoverSitemap } from "./sitemap-discovery.js";
import { crawlTargetBud } from "./site-crawl.js";
import { parseRobotsRules, isRobotsAllowed as robotsAllows } from "./robots.js";
import { buildExtendedReport, runOriginProbes } from "./extended-checks.js";
import { runBrowserCheck } from "./browser-checks.js";
import { discoverOrganicKeywords } from "./organic-keywords.js";
import { inspectPageData, traceRedirects, testRobotsTxt, generateSitemapData } from "./seo-tools.js";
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
      await response.body?.cancel();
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

async function discoverSitemaps(origin, robotsText, requestSignal) {
  const references = [...String(robotsText || "").matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map(match => match[1]);
  const queue = [origin + "/sitemap.xml", ...references];
  const seen = new Set(), urls = new Set();
  let documentsChecked = 0, validDocuments = 0, failedDocuments = 0, firstValidUrl = "";
  while (queue.length && documentsChecked < 8 && urls.size < 5000) {
    let sitemapUrl;
    try { sitemapUrl = new URL(queue.shift(), origin); if (sitemapUrl.origin !== origin || !["http:","https:"].includes(sitemapUrl.protocol)) continue; sitemapUrl.hash = ""; }
    catch { continue; }
    const normalized = sitemapUrl.toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized); documentsChecked += 1;
    let response;
    try { response = await fetchTextFile(normalized, requestSignal); } catch { failedDocuments += 1; continue; }
    if (response.status < 200 || response.status >= 300) { failedDocuments += 1; continue; }
    const isIndex = /<sitemapindex\b/i.test(response.body), isUrlSet = /<urlset\b/i.test(response.body);
    if (!isIndex && !isUrlSet) { failedDocuments += 1; continue; }
    validDocuments += 1;
    if (!firstValidUrl) firstValidUrl = normalized;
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
  return { valid: validDocuments > 0, url: firstValidUrl || (origin + "/sitemap.xml"), documentsChecked, validDocuments, failedDocuments, discoveredUrlCount: urls.size };
}

async function technicalAudit(rawUrl, requestSignal) {
  const auditStartedAt = Date.now();
  const page = await safeGet(rawUrl, MAX_HTML_BYTES, requestSignal);
  const origin = new URL(page.url).origin;
  const pageAudit = analyzeHtml(page.html, page.url, page.headers, page.status);
  const originResponseMs = Date.now() - auditStartedAt;
  const robotsUrl = origin + "/robots.txt";
  const robotsResult = await fetchTextFile(robotsUrl, requestSignal).catch(() => null);
  const robots = robotsResult && robotsResult.status >= 200 && robotsResult.status < 300 ? robotsResult : null;
  const robotsRules = parseRobotsRules(robots?.body || "");
  const sitemap = await discoverSitemaps(origin, robots?.body || "", requestSignal);
  const links = extractInternalLinks(page.html, page.url);
  const blockedLinks = [];
  const allowedLinks = [];
  for (const link of links) {
    try {
      const target = new URL(link);
      if (!robotsAllows(target.pathname + target.search, robotsRules)) blockedLinks.push({ url: link, status: 0, ok: false, blocked: true });
      else allowedLinks.push(link);
    } catch {}
  }
  const fetchedResults = await Promise.all(allowedLinks.map(async link => {
    try { const result = await fetchTextFile(link, requestSignal); return { url: link, status: result.status, ok: result.status >= 200 && result.status < 400 }; }
    catch { return { url: link, status: 0, ok: false, error: "Could not fetch" }; }
  }));
  const linkResults = [...blockedLinks, ...fetchedResults];
  const home = new URL(page.url);
  const homepageAllowed = robotsAllows(home.pathname + home.search, robotsRules);
  const brokenLinks = fetchedResults.filter(link => !link.ok);
  const redirectChain = Number(page.redirectCount || 0);
  const cacheControl = page.headers.get("cache-control") || "";
  const contentEncoding = page.headers.get("content-encoding") || "";
  const urlPath = new URL(page.url).pathname;
  const cleanUrlPath = urlPath === urlPath.toLowerCase() && !urlPath.includes(" ");
  const checks = [
    { name:"HTTPS / SSL", issueKey:"https", status:new URL(page.url).protocol==="https:"?"good":"warn", severity:new URL(page.url).protocol==="https:"?null:"warning", affectedPageCount:new URL(page.url).protocol==="https:"?0:1, detail:new URL(page.url).protocol==="https:"?"The page was retrieved over HTTPS. Certificate expiry and chain quality are not independently measured.":"The final page uses HTTP rather than HTTPS." },
    { name:"Page load speed", issueKey:"page_load_speed", status:"not_measured", severity:null, affectedPageCount:0, detail:"A real browser-based load measurement was not collected. The server fetch completed in "+originResponseMs+" ms; this is not equivalent to browser load time or Core Web Vitals." },
    { name:"robots.txt", issueKey:"robots_file", status:robots?"good":"warn", severity:robots?null:"notice", affectedPageCount:robots?0:1, detail:robots?"robots.txt returned HTTP "+robots.status+".":"robots.txt was not available at the origin root. Crawling is not automatically blocked when robots.txt is absent." },
    { name:"Canonical tag", issueKey:"canonical_url", status:pageAudit.page.canonical?"good":"warn", severity:pageAudit.page.canonical?null:"notice", affectedPageCount:pageAudit.page.canonical?0:1, detail:pageAudit.page.canonical?"Canonical target: "+pageAudit.page.canonical:"No canonical link was found. Add one when the page has a preferred URL; absence is not automatically an indexing error." },
    { name:"Mobile viewport meta", issueKey:"mobile_viewport", status:pageAudit.page.viewport?"good":"warn", severity:pageAudit.page.viewport?null:"warning", affectedPageCount:pageAudit.page.viewport?0:1, detail:pageAudit.page.viewport?"A mobile viewport declaration was found.":"No viewport meta declaration was found." },
    { name:"URL structure", issueKey:"url_structure", status:cleanUrlPath?"good":"warn", severity:cleanUrlPath?null:"notice", affectedPageCount:cleanUrlPath?0:1, detail:cleanUrlPath?"The URL path uses lowercase characters and contains no spaces.":"The URL path contains uppercase characters or spaces; review consistency. This is a heuristic." },
    { name:"HTTP status code", issueKey:"http_status", status:page.status>=200&&page.status<400?"good":"bad", severity:page.status>=400?"error":null, affectedPageCount:page.status>=400?1:0, detail:"Final response returned HTTP "+page.status+"." },
    { name:"Compression (GZIP/Brotli)", issueKey:"compression", status:/(?:br|gzip)/i.test(contentEncoding)?"good":"warn", severity:/(?:br|gzip)/i.test(contentEncoding)?null:"notice", affectedPageCount:/(?:br|gzip)/i.test(contentEncoding)?0:1, detail:contentEncoding?"Content-Encoding: "+contentEncoding:"No gzip or Brotli Content-Encoding was observed." },
    { name:"Cache-Control header", issueKey:"cache_control", status:cacheControl?"good":"warn", severity:cacheControl?null:"notice", affectedPageCount:cacheControl?0:1, detail:cacheControl?"Cache-Control: "+cacheControl:"No Cache-Control response header was observed." },
    { name:"X-Robots-Tag header", issueKey:"x_robots_tag", status:"good", severity:null, affectedPageCount:0, detail:page.headers.get("x-robots-tag")?"X-Robots-Tag: "+page.headers.get("x-robots-tag"):"No X-Robots-Tag header was sent; no additional header-level robots directive was observed." },
    { name:"Redirect chain", issueKey:"redirect_chain", status:redirectChain>1?"warn":"good", severity:redirectChain>1?"warning":null, affectedPageCount:redirectChain>1?1:0, detail:redirectChain>1?redirectChain+" redirects were followed. Reduce unnecessary redirect hops.":redirectChain===1?"One redirect was followed to the final URL; this is not treated as a chain.":"No redirect was needed." },
    { name:"Robots directives", issueKey:"robots_blocking", status:!homepageAllowed?"bad":blockedLinks.length?"warn":"good", severity:!homepageAllowed?"error":blockedLinks.length?"warning":null, affectedPageCount:blockedLinks.length+(homepageAllowed?0:1), detail:!homepageAllowed?"The Googlebot rules disallow the audited page: "+page.url:blockedLinks.length?blockedLinks.length+" of "+linkResults.length+" sampled internal URLs are disallowed for Googlebot and were not fetched.":"The audited page and sampled internal URLs are not blocked by Googlebot-specific or wildcard rules found in robots.txt." },
    { name:"XML sitemap", issueKey:"xml_sitemap", status:sitemap.valid?"good":"warn", severity:sitemap.valid?null:"notice", affectedPageCount:sitemap.valid?0:1, detail:sitemap.valid?sitemap.validDocuments+" valid sitemap document(s) checked; "+sitemap.discoveredUrlCount+" same-origin URLs discovered.":"No valid same-origin sitemap document was discovered from /sitemap.xml or the Sitemap directives in robots.txt." },
    { name:"Internal link sample", issueKey:"internal_links", status:brokenLinks.length?"warn":"good", severity:brokenLinks.length?"warning":null, affectedPageCount:brokenLinks.length, detail:fetchedResults.length+" same-origin links sampled; "+brokenLinks.length+" could not be fetched successfully. This is a sample, not a full-site broken-link count." }
  ];
  return {
    checkedAt:new Date().toISOString(),
    page:{status:page.status,finalUrl:page.url,redirectCount:redirectChain},
    robots:{status:robots?.status||0,url:robotsUrl,found:!!robots,directivesChecked:robotsRules.length,homepageAllowed,blockedSampleCount:blockedLinks.length},
    sitemap:{status:sitemap.valid?200:0,url:sitemap.url,valid:sitemap.valid,documentsChecked:sitemap.documentsChecked,validDocuments:sitemap.validDocuments,failedDocuments:sitemap.failedDocuments,discoveredUrlCount:sitemap.discoveredUrlCount},
    links:linkResults,checks
  };
}

async function fetchTextFile(rawUrl, requestSignal) {
  let url = parseTarget(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    const response = await fetch(url.toString(), {
      method: "GET", redirect: "manual",
      headers: { "user-agent": USER_AGENT, accept: "text/plain,application/xml,text/html;q=0.8,*/*;q=0.2" },
      signal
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

async function runSinglePageAnalysis(targetUrl, requestSignal, { extended = false, onStage = null } = {}) {
  const emit = stage => { if (typeof onStage === "function") onStage(stage); };
  emit({ stage: "fetch", label: "Fetching page HTML & headers", percent: 12 });
  const startedAt = Date.now();
  const page = await safeGet(targetUrl, MAX_HTML_BYTES, requestSignal);
  const timingMs = Date.now() - startedAt;

  emit({ stage: "onpage", label: "Checking on-page SEO & content", percent: 30 });
  const baseAudit = analyzeHtml(page.html, page.url, page.headers, page.status);
  if (!extended) return baseAudit;

  emit({ stage: "probes", label: "Checking robots.txt, AI crawlers, llms.txt & DNS", percent: 55 });
  const origin = new URL(page.url).origin;
  const [probes, sitemapSummary] = await Promise.all([
    runOriginProbes(page.url, requestSignal, { runLiveAiProbe: true, runDns: true, runSoft404: true }),
    discoverSitemaps(origin, "", requestSignal).catch(() => null)
  ]);

  let finalSitemap = sitemapSummary;
  if (probes.robots?.ok && probes.robots.body && /^\s*Sitemap:/im.test(probes.robots.body)) {
    finalSitemap = await discoverSitemaps(origin, probes.robots.body, requestSignal).catch(() => sitemapSummary);
  }
  const sitemapInfo = finalSitemap ? {
    found: Boolean(finalSitemap.valid),
    url: finalSitemap.url || (origin + "/sitemap.xml"),
    totalUrls: finalSitemap.discoveredUrlCount || 0,
    sourcesChecked: finalSitemap.documentsChecked || 0
  } : null;

  emit({ stage: "analysis", label: "Evaluating AI search, schema, accessibility & security", percent: 82 });
  const extendedReport = buildExtendedReport({
    rawHtml: page.html,
    url: page.url,
    headers: page.headers,
    status: page.status,
    redirectCount: page.redirectCount || 0,
    timingMs,
    probes,
    sitemapInfo
  });

  emit({ stage: "score", label: "Building prioritized action plan", percent: 96 });
  return { ...baseAudit, extended: extendedReport };
}

export async function handleSeoApi(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/analyze" && url.pathname !== "/api/technical" && url.pathname !== "/api/sitemap-discovery" && url.pathname !== "/api/site-crawl" && url.pathname !== "/api/browser-check" && url.pathname !== "/api/organic-keywords" && url.pathname !== "/api/seo-tool") {
    return handleLegacyApi(request, env, ctx);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return json({ error: error.message }, error.status || 400); }
  try {
    if (!await checkRateLimit(request, env, url.pathname)) return json({ error: "Too many requests. Please wait and try again." }, 429);
    if (url.pathname === "/api/seo-tool") {
      const action = String(body?.action || "").trim();
      if (action === "inspect-page") {
        const raw = /^https?:\/\//i.test(String(body?.url || "").trim())
          ? String(body.url).trim()
          : `https://${String(body?.url || "").trim()}`;
        const page = await safeGet(raw, MAX_HTML_BYTES, request.signal);
        return json(inspectPageData(page.html, page.url, page.headers, page.status));
      }
      if (action === "redirect-check") {
        const raw = /^https?:\/\//i.test(String(body?.url || "").trim())
          ? String(body.url).trim()
          : `https://${String(body?.url || "").trim()}`;
        return json(await traceRedirects(raw, request.signal, { parseTargetImpl: parseTarget }));
      }
      if (action === "robots-test") {
        return json(await testRobotsTxt({
          domain: body?.domain ?? body?.url,
          userAgent: body?.userAgent || "Googlebot",
          testPath: body?.testPath || "/",
          customRobotsTxt: body?.customRobotsTxt || ""
        }, request.signal, { parseTargetImpl: parseTarget }));
      }
      if (action === "sitemap-generate") {
        return json(await generateSitemapData(body?.domain ?? body?.url, request.signal));
      }
      return json({ error: "Unsupported SEO tool action." }, 400);
    }
    if (url.pathname === "/api/organic-keywords") {
      const result = await discoverOrganicKeywords({
        domain: body?.domain ?? body?.url,
        country: body?.country || "in",
        device: body?.device || "desktop",
        searchEngine: body?.searchEngine || "google",
        refresh: Boolean(body?.refresh)
      }, env, request.signal);
      return json(result);
    }
    if (url.pathname === "/api/browser-check") {
      const target = parseTarget(body?.url);
      const result = await runBrowserCheck({
        url: target.toString(),
        env,
        signal: request.signal,
        viewportMode: body?.viewport === "mobile" ? "mobile" : "desktop",
        includeMobile: Boolean(body?.includeMobile),
        includeScreenshots: body?.includeScreenshots !== false
      });
      return json(result);
    }
    if (url.pathname === "/api/sitemap-discovery") {
      const result = await discoverSitemap(body?.domain ?? body?.url, request.signal);
      const { rules = [], rawText: _rawText, ...publicRobots } = result.robots || {};
      return json({ ...result, robots: { ...publicRobots, rulesChecked: rules.length } });
    }
    if (url.pathname === "/api/site-crawl") {
      const result = await crawlTargetBud(body?.domain ?? body?.url, request.signal, { extendedProbes: Boolean(body?.extendedProbes) });
      return json(result);
    }
    if (url.pathname === "/api/analyze") {
      const target = parseTarget(body?.url);
      const wantStream = Boolean(body?.stream);
      const wantExtended = wantStream || Boolean(body?.extended);
      if (wantStream) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const send = obj => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
            try {
              const result = await runSinglePageAnalysis(target.toString(), request.signal, {
                extended: true,
                onStage: info => send({ type: "stage", ...info })
              });
              send({ type: "result", data: result });
            } catch (error) {
              const message = error?.name === "TimeoutError" || error?.name === "AbortError"
                ? "The website took too long to respond. Please try again."
                : error.message || "Unable to analyze this website.";
              send({ type: "error", error: message });
            } finally {
              controller.close();
            }
          }
        });
        return new Response(stream, {
          status: 200,
          headers: {
            "content-type": "application/x-ndjson; charset=utf-8",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer"
          }
        });
      }
      return json(await runSinglePageAnalysis(target.toString(), request.signal, { extended: wantExtended }));
    }
    const target = parseTarget(body?.url);
    return json(await technicalAudit(target.toString(), request.signal));
  } catch (error) {
    const message = error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "The website took too long to respond. Please try again."
      : error.message || "Unable to analyze this website.";
    const status = /publicly accessible|Only public|Only standard|Only Google search|Enter a valid|standard ports|public HTTP\(S\) domains|website domain|valid domain|complete URL|valid website URL|canonical https|No valid same-domain URLs|credentials|redirected too many|HTTP \d+|did not return an HTML|exceeds the analysis size|unsupported URL/i.test(message) ? 400 : 502;
    return json({ error: message }, status);
  }
}
