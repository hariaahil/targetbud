import { attributes, decode, meta } from "./page-analyzer.js";
import { evaluateAiBotsMatrix, isRobotsAllowed, parseRobotsRules } from "./robots.js";

const PROBE_TIMEOUT_MS = 3_500;
const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "you", "your", "from", "have", "are", "was", "were",
  "will", "can", "all", "not", "but", "our", "out", "use", "get", "has", "had", "its", "more", "most",
  "how", "why", "what", "when", "where", "who", "into", "over", "than", "then", "also", "just", "only",
  "may", "should", "could", "would", "about", "there", "their", "they", "them", "been", "being", "some",
  "each", "very", "such", "here", "make", "like", "know", "need", "page", "site", "website", "http", "https"
]);

const SCHEMA_RULES = {
  Organization: { required: ["name", "url"], recommended: ["logo", "contactPoint", "sameAs", "description"] },
  LocalBusiness: { required: ["name", "address"], recommended: ["telephone", "url", "openingHours", "priceRange", "image"] },
  WebSite: { required: ["name", "url"], recommended: ["potentialAction", "description", "publisher"] },
  WebPage: { required: ["name", "url"], recommended: ["description", "isPartOf", "dateModified"] },
  Article: { required: ["headline", "author", "datePublished"], recommended: ["image", "dateModified", "publisher", "description"] },
  NewsArticle: { required: ["headline", "author", "datePublished"], recommended: ["image", "dateModified", "publisher"] },
  BlogPosting: { required: ["headline", "author", "datePublished"], recommended: ["image", "dateModified", "publisher", "mainEntityOfPage"] },
  Product: { required: ["name", "offers"], recommended: ["image", "description", "sku", "brand", "aggregateRating"] },
  SoftwareApplication: { required: ["name", "applicationCategory"], recommended: ["operatingSystem", "offers", "description", "aggregateRating", "screenshot"] },
  BreadcrumbList: { required: ["itemListElement"], recommended: [] },
  FAQPage: { required: ["mainEntity"], recommended: [] },
  Person: { required: ["name"], recommended: ["url", "jobTitle", "sameAs", "image"] },
  Event: { required: ["name", "startDate", "location"], recommended: ["description", "image", "offers"] }
};

function stripComments(html) {
  return String(rawOrEmpty(html)).replace(/<!--[\s\S]*?-->/g, " ");
}
function rawOrEmpty(v) {
  return v == null ? "" : String(v);
}

function visibleTextFromHtml(html) {
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
  return decode(
    body
      .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(?:br|hr|p|div|li|h[1-6]|section|article|header|footer|tr|td|th)\b[^>]*>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
  ).replace(/\s+/g, " ").trim();
}

export function extractTopKeywords(text, limit = 10) {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(w => w.length >= 3 && !/^\d+$/.test(w) && !STOP_WORDS.has(w));
  const counts = new Map();
  for (const word of words) counts.set(word, (counts.get(word) || 0) + 1);
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([term, count]) => ({ term, count, density: words.length ? Number(((count / words.length) * 100).toFixed(2)) : 0 }));
}

export function detectTechStack(html, headers) {
  const tags = [];
  const add = (name, category) => {
    if (!tags.some(item => item.name === name)) tags.push({ name, category });
  };
  const h = key => String(headers?.get?.(key) || "").toLowerCase();
  const server = h("server");
  const poweredBy = h("x-powered-by");
  const source = String(html || "");

  if (h("cf-ray") || h("cf-cache-status") || server.includes("cloudflare")) add("Cloudflare", "Server & CDN");
  if (h("x-vercel-id") || server.includes("vercel")) add("Vercel", "Server & CDN");
  if (h("x-nf-request-id") || server.includes("netlify")) add("Netlify", "Server & CDN");
  if (server.includes("nginx")) add("Nginx", "Server & CDN");
  if (server.includes("apache")) add("Apache", "Server & CDN");
  if (server.includes("microsoft-iis")) add("IIS", "Server & CDN");
  if (h("x-fastly-request-id") || h("via").includes("fastly")) add("Fastly", "Server & CDN");

  if (/wp-content|wp-includes|name=["']generator["'][^>]*wordpress/i.test(source)) add("WordPress", "CMS & Platform");
  if (/cdn\.shopify\.com|shopify\.theme/i.test(source) || h("x-shopid")) add("Shopify", "CMS & Platform");
  if (/webflow\.com|data-wf-site/i.test(source)) add("Webflow", "CMS & Platform");
  if (/static\.wixstatic\.com|wix\.com/i.test(source)) add("Wix", "CMS & Platform");
  if (/squarespace\.com|static1\.squarespace/i.test(source)) add("Squarespace", "CMS & Platform");
  if (/__NEXT_DATA__|_next\/static/i.test(source)) add("Next.js", "Framework");
  if (/__NUXT__|_nuxt\//i.test(source)) add("Nuxt", "Framework");
  if (/id=["'](?:root|app)["'][^>]*>\s*<\/div>/i.test(source) && /<script[^>]*type=["']module["']/i.test(source)) add("SPA (Client-Rendered)", "Framework");
  if (poweredBy.includes("express")) add("Express", "Framework");
  if (poweredBy.includes("php")) add("PHP", "Runtime");

  if (/googletagmanager\.com\/gtm\.js/i.test(source)) add("Google Tag Manager", "Analytics & Tracking");
  if (/googletagmanager\.com\/gtag\/js|google-analytics\.com/i.test(source)) add("Google Analytics", "Analytics & Tracking");
  if (/static\.cloudflareinsights\.com/i.test(source)) add("Cloudflare Web Analytics", "Analytics & Tracking");
  if (/plausible\.io\/js/i.test(source)) add("Plausible", "Analytics & Tracking");
  if (/pagead2\.googlesyndication\.com/i.test(source)) add("Google AdSense", "Advertising");

  const primaryHost =
    tags.find(t => ["Cloudflare", "Vercel", "Netlify", "Nginx", "Apache"].includes(t.name))?.name ||
    tags.find(t => ["WordPress", "Shopify", "Next.js"].includes(t.name))?.name ||
    "Generic";
  return { primaryHost, technologies: tags };
}

function snippetForHeader(host, headerName, headerValue) {
  if (host === "Cloudflare") {
    return `Cloudflare Dashboard → Rules → Transform Rules → Modify Response Header\nSet static header:\n  Header name:  ${headerName}\n  Value:        ${headerValue}`;
  }
  if (host === "Vercel") {
    return `// vercel.json\n{\n  "headers": [{\n    "source": "/(.*)",\n    "headers": [{ "key": "${headerName}", "value": "${headerValue}" }]\n  }]\n}`;
  }
  if (host === "Netlify") {
    return `# _headers\n/*\n  ${headerName}: ${headerValue}`;
  }
  if (host === "Nginx") {
    return `add_header ${headerName} "${headerValue}" always;`;
  }
  if (host === "Apache") {
    return `Header always set ${headerName} "${headerValue}"`;
  }
  return `${headerName}: ${headerValue}`;
}

export function buildLlmsTxtTemplate(url, title, description) {
  let host = "example.com";
  let origin = "https://example.com";
  try {
    const parsed = new URL(url);
    host = parsed.hostname;
    origin = parsed.origin;
  } catch {}
  const siteName = (title || host).split(/[|\-–—]/)[0].trim() || host;
  const summary = description || `Official website for ${siteName}.`;
  return `# ${siteName}\n\n> ${summary}\n\n## Key Pages\n\n- [Home](${origin}/): Primary landing page.\n- [About](${origin}/about): Who we are and what we do.\n- [Contact](${origin}/contact): Support and enquiries.\n`;
}

function parseSchemaDetails(html) {
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(match => (attributes("<script " + match[1] + ">").type || "").toLowerCase().split(";")[0].trim() === "application/ld+json");
  const items = [];
  const rawBlocks = [];
  const typesFound = new Set();
  let invalidCount = 0;

  for (const block of blocks) {
    const raw = block[2].trim();
    rawBlocks.push(raw.slice(0, 12_000));
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") { invalidCount++; continue; }
      const visit = node => {
        if (Array.isArray(node)) { node.forEach(visit); return; }
        if (!node || typeof node !== "object") return;
        const rawTypes = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
        for (const t of rawTypes) {
          if (typeof t !== "string") continue;
          const localType = t.split("/").pop().split("#").pop();
          typesFound.add(localType);
          const rule = SCHEMA_RULES[localType];
          if (rule) {
            const presentRequired = rule.required.filter(k => node[k] != null && node[k] !== "");
            const missingRequired = rule.required.filter(k => node[k] == null || node[k] === "");
            const presentRecommended = rule.recommended.filter(k => node[k] != null && node[k] !== "");
            const missingRecommended = rule.recommended.filter(k => node[k] == null || node[k] === "");
            items.push({
              type: localType,
              id: node["@id"] || "",
              presentRequired,
              missingRequired,
              presentRecommended,
              missingRecommended
            });
          } else {
            items.push({
              type: localType,
              id: node["@id"] || "",
              presentRequired: [],
              missingRequired: [],
              presentRecommended: [],
              missingRecommended: []
            });
          }
        }
        if (Array.isArray(node["@graph"])) visit(node["@graph"]);
      };
      visit(parsed);
    } catch {
      invalidCount++;
    }
  }
  return { totalBlocks: blocks.length, invalidCount, types: [...typesFound], items, rawBlocks: rawBlocks.slice(0, 5) };
}

async function queryDohTxt(name, requestSignal) {
  try {
    const signal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(PROBE_TIMEOUT_MS)]) : AbortSignal.timeout(PROBE_TIMEOUT_MS);
    const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`, {
      headers: { accept: "application/dns-json" },
      signal
    });
    if (!response.ok) return { ok: false, records: [] };
    const data = await response.json();
    const records = (data.Answer || [])
      .filter(a => a.type === 16 && typeof a.data === "string")
      .map(a => a.data.replace(/^"|"$/g, "").replace(/"\s+"/g, ""));
    return { ok: true, records };
  } catch {
    return { ok: false, records: [] };
  }
}

async function queryDohCaa(name, requestSignal) {
  try {
    const signal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(PROBE_TIMEOUT_MS)]) : AbortSignal.timeout(PROBE_TIMEOUT_MS);
    const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=CAA`, {
      headers: { accept: "application/dns-json" },
      signal
    });
    if (!response.ok) return { ok: false, records: [] };
    const data = await response.json();
    const records = (data.Answer || [])
      .filter(a => a.type === 257 && typeof a.data === "string")
      .map(a => a.data);
    return { ok: true, records };
  } catch {
    return { ok: false, records: [] };
  }
}

async function safeProbe(url, headers = {}, requestSignal, method = "GET") {
  try {
    const signal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(PROBE_TIMEOUT_MS)]) : AbortSignal.timeout(PROBE_TIMEOUT_MS);
    const response = await fetch(url, { method, redirect: "manual", headers, signal });
    const status = response.status;
    let body = "";
    if (method === "GET" && status >= 200 && status < 300) {
      const reader = response.body?.getReader();
      if (reader) {
        const chunks = [];
        let size = 0;
        try {
          while (size < 64_000) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            chunks.push(value);
          }
          if (size >= 64_000) await reader.cancel();
        } finally {
          reader.releaseLock();
        }
        const bytes = new Uint8Array(Math.min(size, 64_000));
        let offset = 0;
        for (const c of chunks) {
          const slice = c.byteLength + offset > bytes.byteLength ? c.subarray(0, bytes.byteLength - offset) : c;
          bytes.set(slice, offset);
          offset += slice.byteLength;
          if (offset >= bytes.byteLength) break;
        }
        body = new TextDecoder().decode(bytes);
      }
    } else {
      await response.body?.cancel();
    }
    return { ok: true, status, body, contentType: response.headers.get("content-type") || "", location: response.headers.get("location") || "" };
  } catch {
    return { ok: false, status: 0, body: "", contentType: "", location: "" };
  }
}

function registrableHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^www\./, "");
  return host;
}

export async function runOriginProbes(finalUrl, requestSignal, { runLiveAiProbe = true, runDns = true, runSoft404 = true, existingRobotsText = null, existingRobotsStatus = null } = {}) {
  const parsed = new URL(finalUrl);
  const origin = parsed.origin;
  const host = registrableHost(parsed.hostname);

  const tasks = [];
  if (existingRobotsText !== null) {
    tasks.push(Promise.resolve({ key: "robots", result: { ok: true, status: existingRobotsStatus ?? 200, body: existingRobotsText } }));
  } else {
    tasks.push(safeProbe(origin + "/robots.txt", { "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)" }, requestSignal).then(result => ({ key: "robots", result })));
  }
  tasks.push(safeProbe(origin + "/llms.txt", { "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)" }, requestSignal).then(result => ({ key: "llms", result })));
  tasks.push(safeProbe(origin + "/.well-known/security.txt", { "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)" }, requestSignal).then(result => ({ key: "securityTxt", result })));

  if (runSoft404) {
    const missingUrl = `${origin}/targetbud-nonexistent-check-${Date.now().toString(36)}`;
    tasks.push(safeProbe(missingUrl, { "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)" }, requestSignal, "GET").then(result => ({ key: "soft404", result })));
  }
  if (runLiveAiProbe) {
    const aiBots = [
      { agent: "GPTBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2; +https://openai.com/gptbot)" },
      { agent: "ClaudeBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)" },
      { agent: "PerplexityBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)" }
    ];
    for (const bot of aiBots) {
      tasks.push(
        safeProbe(finalUrl, { "user-agent": bot.ua, accept: "text/html,application/xhtml+xml;q=0.9" }, requestSignal, "HEAD")
          .then(result => ({ key: "ai:" + bot.agent, bot: bot.agent, result }))
      );
    }
  }
  if (runDns && host.includes(".")) {
    tasks.push(queryDohTxt(host, requestSignal).then(result => ({ key: "spf", result })));
    tasks.push(queryDohTxt("_dmarc." + host, requestSignal).then(result => ({ key: "dmarc", result })));
    tasks.push(queryDohCaa(host, requestSignal).then(result => ({ key: "caa", result })));
  }

  const settled = await Promise.all(tasks);
  const out = { robots: null, llms: null, securityTxt: null, soft404: null, aiFirewall: [], spf: null, dmarc: null, caa: null };
  for (const item of settled) {
    if (item.key.startsWith("ai:")) out.aiFirewall.push({ agent: item.bot, ok: item.result.ok, status: item.result.status });
    else out[item.key] = item.result;
  }
  return out;
}

export function buildExtendedReport({ rawHtml, url, headers, status, redirectCount = 0, timingMs = null, probes = {}, sitemapInfo = null }) {
  const html = stripComments(rawHtml);
  const htmlBytes = new TextEncoder().encode(rawOrEmpty(rawHtml)).byteLength;
  const parsedUrl = new URL(url);
  const origin = parsedUrl.origin;
  const path = parsedUrl.pathname + parsedUrl.search;
  const stack = detectTechStack(rawHtml, headers);
  const host = stack.primaryHost;
  const h = name => String(headers?.get?.(name) || "");

  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decode(titleMatch[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ") : "";
  const description = meta(html, "name", "description");
  const robotsMeta = meta(html, "name", "robots");
  const viewport = meta(html, "name", "viewport");
  const charsetMeta = /<meta\b[^>]*charset\s*=/i.test(html);
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] || "";
  const htmlLang = attributes(htmlTag).lang || "";
  const hasDoctype = /^\s*<!doctype\s+html\b/i.test(rawOrEmpty(rawHtml));
  const canonicalTags = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => attributes(m[0])).filter(t => (t.rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical = canonicalTags[0]?.href || "";
  let canonicalResolved = "";
  try { canonicalResolved = canonical ? new URL(canonical, url).toString() : ""; } catch {}
  const ogTitle = meta(html, "property", "og:title");
  const ogDescription = meta(html, "property", "og:description");
  const ogImage = meta(html, "property", "og:image");
  const ogUrl = meta(html, "property", "og:url");
  const twitterCard = meta(html, "name", "twitter:card");
  const twitterTitle = meta(html, "name", "twitter:title");
  const twitterImage = meta(html, "name", "twitter:image");
  const bingVerify = meta(html, "name", "msvalidate.01");
  const faviconTag = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => attributes(m[0])).find(t => (t.rel || "").toLowerCase().split(/\s+/).some(r => r === "icon" || r === "shortcut"));
  const hreflangTags = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => attributes(m[0])).filter(t => (t.rel || "").toLowerCase().split(/\s+/).includes("alternate") && t.hreflang);

  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => ({ level: Number(m[1]), text: decode(m[2].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim() }));
  const h1Count = headings.filter(x => x.level === 1).length;
  const h2Count = headings.filter(x => x.level === 2).length;
  const headingSkip = headings.some((item, idx) => idx > 0 && item.level > headings[idx - 1].level + 1);

  const visibleText = visibleTextFromHtml(html);
  const words = visibleText ? visibleText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const readingTimeMin = wordCount ? Math.max(1, Math.ceil(wordCount / 200)) : 0;
  const paragraphCount = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].filter(m => m[1].replace(/<[^>]*>/g, "").trim().length > 20).length;
  const textToHtmlRatio = htmlBytes ? Number(((new TextEncoder().encode(visibleText).byteLength / htmlBytes) * 100).toFixed(1)) : 0;
  const topKeywords = extractTopKeywords(visibleText, 10);

  const imgTags = [...html.matchAll(/<img\b([^>]*)>/gi)];
  const images = imgTags.map(m => {
    const attrs = attributes(m[0]);
    const hasAltAttr = Object.hasOwn(attrs, "alt") || /\balt(?:\s*=\s*|\s|>|\/)/i.test(m[1] || "");
    return {
      src: attrs.src || "",
      hasAlt: hasAltAttr,
      hasDims: Boolean(attrs.width && attrs.height),
      lazy: (attrs.loading || "").toLowerCase() === "lazy",
      modern: /\.(?:webp|avif)(?:$|\?|#)/i.test(attrs.src || "")
    };
  });
  const missingAltCount = images.filter(i => !i.hasAlt).length;
  const missingDimCount = images.filter(i => !i.hasDims).length;
  const legacyImgCount = images.filter(i => i.src && !i.modern && !/^data:image\/svg/i.test(i.src)).length;
  const lazyImgCount = images.filter(i => i.lazy).length;

  const anchorTags = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  let internalLinks = 0, externalLinks = 0, tabnabRisk = 0, emptyLinkCount = 0, genericAnchorCount = 0;
  let hasAbout = false, hasContact = false, hasPrivacy = false;
  const socialLinksFound = new Set();
  for (const m of anchorTags) {
    const attrs = attributes("<a " + m[1] + ">");
    const href = (attrs.href || "").trim();
    const anchorText = decode(m[2].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
    const hasAria = Boolean((attrs["aria-label"] || "").trim() || (attrs.title || "").trim() || /<img\b[^>]*alt=["'][^"']+["']/i.test(m[2]));
    if (!anchorText && !hasAria && href && !href.startsWith("#")) emptyLinkCount++;
    if (/^(?:click here|read more|here|learn more|more)$/i.test(anchorText)) genericAnchorCount++;
    const rel = (attrs.rel || "").toLowerCase().split(/\s+/);
    if ((attrs.target || "").toLowerCase() === "_blank" && !rel.includes("noopener") && !rel.includes("noreferrer")) tabnabRisk++;
    if (!href || /^(mailto:|tel:|javascript:|data:|#)/i.test(href)) continue;
    try {
      const target = new URL(href, url);
      if (target.origin === origin) {
        internalLinks++;
        if (/\/about\b/i.test(target.pathname)) hasAbout = true;
        if (/\/contact\b/i.test(target.pathname)) hasContact = true;
        if (/\/privacy/i.test(target.pathname)) hasPrivacy = true;
      } else {
        externalLinks++;
        if (/facebook\.com|instagram\.com|twitter\.com|x\.com|linkedin\.com|youtube\.com|threads\.net|threads\.com|tiktok\.com|github\.com/i.test(target.hostname)) {
          socialLinksFound.add(target.hostname.replace(/^www\./, ""));
        }
      }
    } catch {}
  }

  const schemaDetails = parseSchemaDetails(html);
  const spaShell = (wordCount < 60 && /<div\b[^>]*id=["'](?:root|app|__next|__nuxt)["']/i.test(html)) || stack.technologies.some(t => t.name === "SPA (Client-Rendered)");
  const hasFaq = /<details\b/i.test(html) || schemaDetails.types.includes("FAQPage") || /\bfaq\b|frequently asked questions/i.test(visibleText);
  const hasListsOrTables = /<(?:ul|ol|table)\b/i.test(html);
  const hasFreshnessSignal = /datePublished|dateModified|article:modified_time|article:published_time|<time\b/i.test(rawOrEmpty(rawHtml));
  const hasOrgWithSameAs = /"sameAs"\s*:/i.test(rawOrEmpty(rawHtml)) && schemaDetails.types.includes("Organization");

  const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map(m => ({ attrs: attributes("<script " + m[1] + ">"), bodyLen: m[2].length }));
  const externalScripts = scriptTags.filter(s => s.attrs.src);
  const renderBlockingScripts = externalScripts.filter(s => !("defer" in s.attrs) && !("async" in s.attrs) && (s.attrs.type || "").toLowerCase() !== "module");
  const missingSriScripts = externalScripts.filter(s => {
    try { return new URL(s.attrs.src, url).origin !== origin && !s.attrs.integrity; } catch { return false; }
  });
  const thirdPartyScripts = externalScripts.filter(s => {
    try { return new URL(s.attrs.src, url).origin !== origin; } catch { return false; }
  });
  const inlineScriptBytes = scriptTags.filter(s => !s.attrs.src).reduce((sum, s) => sum + s.bodyLen, 0);
  const inlineStyleBytes = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].reduce((sum, m) => sum + m[1].length, 0);
  const preloadCount = [...html.matchAll(/<link\b[^>]*>/gi)].filter(m => (attributes(m[0]).rel || "").toLowerCase().split(/\s+/).includes("preload")).length;
  const preconnectCount = [...html.matchAll(/<link\b[^>]*>/gi)].filter(m => /(?:preconnect|dns-prefetch)/i.test(attributes(m[0]).rel || "")).length;
  const hasFontDisplay = /font-display\s*:\s*swap/i.test(rawOrEmpty(rawHtml));
  const hasDocumentWrite = /document\.write\s*\(/i.test(rawOrEmpty(rawHtml));
  const deprecatedTags = [...html.matchAll(/<(?:center|font|marquee|blink|frameset|frame)\b/gi)].length;
  const domElementEstimate = [...html.matchAll(/<[a-z][a-z0-9-]*(?:\s|>|\/)/gi)].length;
  const titleTagCount = [...html.matchAll(/<title\b/gi)].length;
  const descTagCount = [...html.matchAll(/<meta\b[^>]*>/gi)].filter(m => (attributes(m[0]).name || "").toLowerCase() === "description").length;
  const mixedContent = parsedUrl.protocol === "https:" && /(?:src|href)\s*=\s*["']http:\/\/[^"']+\.(?:js|css|png|jpe?g|webp|gif|svg|woff2?)/i.test(html);

  // Accessibility checks (HTML-level)
  const inputs = [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)].filter(m => {
    const type = (attributes(m[0]).type || "").toLowerCase();
    return !["hidden", "submit", "button", "reset", "image"].includes(type);
  });
  const labelForSet = new Set([...html.matchAll(/<label\b[^>]*for\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]));
  const unlabeledInputs = inputs.filter(m => {
    const a = attributes(m[0]);
    return !(a["aria-label"] || a["aria-labelledby"] || a.title || (a.id && labelForSet.has(a.id)));
  }).length;
  const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];
  const unnamedButtons = buttons.filter(m => {
    const a = attributes("<button " + m[1] + ">");
    const txt = decode(m[2].replace(/<[^>]*>/g, " ")).trim();
    return !txt && !a["aria-label"] && !a["aria-labelledby"] && !a.title;
  }).length;
  const iframes = [...html.matchAll(/<iframe\b([^>]*)>/gi)];
  const untitledIframes = iframes.filter(m => !attributes(m[0]).title && !attributes(m[0])["aria-label"]).length;
  const allIds = [...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  const duplicateIds = allIds.length - new Set(allIds).size;
  const positiveTabindex = [...html.matchAll(/\btabindex\s*=\s*["']?([1-9]\d*)["']?/gi)].length;
  const zoomBlocked = /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0)?\b/i.test(viewport);
  const autoplayMedia = [...html.matchAll(/<(?:video|audio)\b[^>]*\bautoplay\b(?![^>]*\bmuted\b)[^>]*>/gi)].length;
  const hasMainLandmark = /<main\b|role=["']main["']/i.test(html);
  const hasSkipLink = /<a\b[^>]*href=["']#(?:main|content|main-content)[^"']*["']/i.test(html);
  const hiddenFocusable = [...html.matchAll(/<[^>]*aria-hidden=["']true["'][^>]*\b(?:href|tabindex=["']0["'])/gi)].length;
  const insecureForms = [...html.matchAll(/<form\b[^>]*action=["']http:\/\//gi)].length;

  // Robots + AI crawlers
  const robotsText = probes.robots?.ok && probes.robots.status >= 200 && probes.robots.status < 300 ? probes.robots.body || "" : "";
  const robotsFound = probes.robots?.ok && probes.robots.status >= 200 && probes.robots.status < 300;
  const aiBotsMatrix = evaluateAiBotsMatrix(robotsText, path);
  const aiFirewall = Array.isArray(probes.aiFirewall) ? probes.aiFirewall : [];
  const aiFirewallBlocked = aiFirewall.filter(b => b.ok && (b.status === 401 || b.status === 403 || b.status === 429 || b.status === 451));
  const llmsFound = probes.llms?.ok && probes.llms.status >= 200 && probes.llms.status < 300 && (probes.llms.body || "").trim().length > 10;
  const securityTxtFound = probes.securityTxt?.ok && probes.securityTxt.status >= 200 && probes.securityTxt.status < 300;
  const soft404Detected = probes.soft404?.ok && probes.soft404.status === 200 && /text\/html/i.test(probes.soft404.contentType || "");

  // Security headers
  const hsts = h("strict-transport-security");
  const csp = h("content-security-policy");
  const xfo = h("x-frame-options");
  const xcto = h("x-content-type-options");
  const referrerPolicy = h("referrer-policy");
  const permissionsPolicy = h("permissions-policy");
  const coop = h("cross-origin-opener-policy");
  const corp = h("cross-origin-resource-policy");
  const serverHeader = h("server");
  const poweredByHeader = h("x-powered-by");
  const encoding = h("content-encoding");
  const cacheControl = h("cache-control");
  const xRobots = h("x-robots-tag");
  const setCookie = h("set-cookie");
  const securityHeaderCount = [hsts, csp, xfo, xcto, referrerPolicy, permissionsPolicy].filter(Boolean).length;

  // DNS-over-HTTPS email security
  const spfRecord = probes.spf?.ok ? probes.spf.records.find(r => /^v=spf1\b/i.test(r)) || "" : null;
  const dmarcRecord = probes.dmarc?.ok ? probes.dmarc.records.find(r => /^v=dmarc1\b/i.test(r)) || "" : null;
  const caaRecords = probes.caa?.ok ? probes.caa.records : null;

  const categories = [];
  const actionCandidates = [];
  const makeCheck = ({ key, category, name, status, severity, summary, whyItMatters, howToFix, codeSnippet, evidence = {}, effort = "easy", impact = "medium" }) => {
    const check = { key, category, name, status, severity, summary, whyItMatters, howToFix, codeSnippet: codeSnippet || "", evidence };
    if (status === "warn" || status === "bad") {
      actionCandidates.push({
        key,
        category,
        title: name,
        status,
        severity,
        impact: status === "bad" ? "high" : impact,
        effort,
        quickWin: effort === "easy" && (status === "bad" || impact === "high" || impact === "medium"),
        stackSpecific: Boolean(codeSnippet && host !== "Generic"),
        stackName: host,
        summary,
        whyItMatters,
        howToFix,
        codeSnippet: codeSnippet || "",
        evidence
      });
    }
    return check;
  };

  // 1. Technical SEO
  const technicalChecks = [
    makeCheck({
      key: "https", category: "technical", name: "HTTPS / SSL Connection",
      status: parsedUrl.protocol === "https:" ? "good" : "bad", severity: parsedUrl.protocol === "https:" ? "pass" : "high",
      summary: parsedUrl.protocol === "https:" ? "Page served over HTTPS." : "Page uses unencrypted HTTP.",
      whyItMatters: "HTTPS protects visitor privacy, prevents tampering, and is a confirmed Google page-experience signal.",
      howToFix: "Install a TLS certificate and permanently redirect all HTTP URLs to HTTPS.",
      impact: "high", effort: "medium", evidence: { Protocol: parsedUrl.protocol.replace(":", "").toUpperCase(), URL: url }
    }),
    makeCheck({
      key: "http_status", category: "technical", name: "HTTP Status Code",
      status: status >= 200 && status < 300 ? "good" : status >= 300 && status < 400 ? "warn" : "bad",
      severity: status >= 200 && status < 300 ? "pass" : status < 400 ? "medium" : "high",
      summary: `Final response returned HTTP ${status}.`,
      whyItMatters: "Important indexable pages should return HTTP 200 so search engines can crawl and keep them in search results.",
      howToFix: "Fix server/routing errors for 4xx/5xx pages and remove unnecessary redirects.",
      impact: "high", effort: "easy", evidence: { "HTTP Status": String(status), Redirects: String(redirectCount) }
    }),
    makeCheck({
      key: "server_fetch_time", category: "technical", name: "Server Response Time (TTFB-like)",
      status: timingMs == null ? "not_measured" : timingMs <= 800 ? "good" : timingMs <= 1800 ? "warn" : "bad",
      severity: timingMs == null ? "info" : timingMs <= 800 ? "pass" : timingMs <= 1800 ? "low" : "medium",
      summary: timingMs == null ? "Server fetch duration was not measured." : `HTML fetched from server in ${(timingMs / 1000).toFixed(2)}s (not full browser LCP).`,
      whyItMatters: "Slow initial HTML responses delay both visitors and search engine crawlers.",
      howToFix: "Enable edge caching or CDN caching, optimize backend queries, and keep HTML responses lean.",
      impact: "medium", effort: "medium", evidence: { "Server fetch": timingMs == null ? "—" : `${timingMs} ms`, Note: "Does not measure browser Core Web Vitals" }
    }),
    makeCheck({
      key: "robots_txt", category: "technical", name: "robots.txt Availability",
      status: probes.robots ? (robotsFound ? "good" : "warn") : "not_measured",
      severity: robotsFound ? "pass" : probes.robots ? "low" : "info",
      summary: robotsFound ? "A readable robots.txt file was found." : "No readable robots.txt found at origin root.",
      whyItMatters: "robots.txt declares crawler access guidelines and helps search engines discover your XML sitemap.",
      howToFix: "Publish a /robots.txt file listing your Sitemap URL and any paths crawlers should skip.",
      codeSnippet: `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml`,
      impact: "low", effort: "easy", evidence: { URL: origin + "/robots.txt", Status: probes.robots ? String(probes.robots.status || "unreachable") : "not checked" }
    }),
    makeCheck({
      key: "canonical_tag", category: "technical", name: "Canonical Tag",
      status: canonicalTags.length === 1 && canonicalResolved ? "good" : canonicalTags.length > 1 ? "bad" : "warn",
      severity: canonicalTags.length === 1 && canonicalResolved ? "pass" : canonicalTags.length > 1 ? "high" : "low",
      summary: canonicalTags.length > 1 ? `Multiple canonical tags found (${canonicalTags.length}).` : canonicalResolved ? `Canonical: ${canonicalResolved}` : "No canonical link tag found.",
      whyItMatters: "Canonical tags tell search engines which URL is the preferred version to consolidate duplicate or tracking-parameter variants.",
      howToFix: "Include exactly one self-referencing or preferred absolute <link rel=\"canonical\"> in <head>.",
      codeSnippet: `<link rel="canonical" href="${url}" />`,
      impact: "medium", effort: "easy", evidence: { Count: String(canonicalTags.length), Value: canonicalResolved || "Missing" }
    }),
    makeCheck({
      key: "mobile_viewport", category: "technical", name: "Mobile Viewport Meta",
      status: viewport ? "good" : "warn", severity: viewport ? "pass" : "medium",
      summary: viewport ? "Responsive viewport meta tag detected." : "Missing mobile viewport meta tag.",
      whyItMatters: "Without a viewport meta tag, mobile browsers render desktop layouts zoomed out.",
      howToFix: "Add a standard responsive viewport tag inside <head>.",
      codeSnippet: `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
      impact: "high", effort: "easy", evidence: { Content: viewport || "Missing" }
    }),
    makeCheck({
      key: "url_structure", category: "technical", name: "URL Structure",
      status: parsedUrl.pathname === parsedUrl.pathname.toLowerCase() && !parsedUrl.pathname.includes(" ") ? "good" : "warn",
      severity: parsedUrl.pathname === parsedUrl.pathname.toLowerCase() && !parsedUrl.pathname.includes(" ") ? "pass" : "low",
      summary: parsedUrl.pathname === parsedUrl.pathname.toLowerCase() && !parsedUrl.pathname.includes(" ") ? "Clean lowercase URL path without spaces." : "URL path contains uppercase characters or spaces.",
      whyItMatters: "Consistent lowercase URLs reduce accidental duplicates and are easier to share.",
      howToFix: "Standardize URLs to lowercase hyphenated slugs and 301-redirect older variants.",
      impact: "low", effort: "medium", evidence: { Path: parsedUrl.pathname, Length: `${url.length} chars` }
    }),
    makeCheck({
      key: "compression", category: "technical", name: "Compression (GZIP / Brotli)",
      status: /(?:br|gzip)/i.test(encoding) ? "good" : "warn", severity: /(?:br|gzip)/i.test(encoding) ? "pass" : "low",
      summary: encoding ? `Content-Encoding: ${encoding}` : "No gzip or Brotli Content-Encoding header observed.",
      whyItMatters: "Text compression dramatically reduces HTML transfer size and improves load speed.",
      howToFix: "Enable Brotli or gzip compression at your CDN or origin server.",
      impact: "medium", effort: "easy", evidence: { "Content-Encoding": encoding || "Not present" }
    }),
    makeCheck({
      key: "cache_control", category: "technical", name: "Cache-Control Header",
      status: cacheControl ? "good" : "warn", severity: cacheControl ? "pass" : "low",
      summary: cacheControl ? `Cache-Control: ${cacheControl}` : "No Cache-Control header observed.",
      whyItMatters: "Explicit caching directives help browsers and CDNs reuse responses safely and accurately.",
      howToFix: "Set an intentional Cache-Control header based on content freshness.",
      codeSnippet: snippetForHeader(host, "Cache-Control", "public, max-age=3600, s-maxage=86400"),
      impact: "low", effort: "easy", evidence: { "Cache-Control": cacheControl || "Missing" }
    }),
    makeCheck({
      key: "x_robots_tag", category: "technical", name: "X-Robots-Tag Header",
      status: /(?:^|[,\s])noindex(?:$|[,\s])/i.test(xRobots) ? "warn" : "good",
      severity: /(?:^|[,\s])noindex(?:$|[,\s])/i.test(xRobots) ? "medium" : "pass",
      summary: xRobots ? `X-Robots-Tag: ${xRobots}` : "No X-Robots-Tag header blocking indexing.",
      whyItMatters: "Header-level noindex prevents search engines from indexing a page even when HTML meta robots allows it.",
      howToFix: "Remove noindex from X-Robots-Tag if this page should appear in search results.",
      impact: "high", effort: "easy", evidence: { "X-Robots-Tag": xRobots || "None" }
    }),
    makeCheck({
      key: "html5_doctype", category: "technical", name: "HTML5 Doctype",
      status: hasDoctype ? "good" : "warn", severity: hasDoctype ? "pass" : "low",
      summary: hasDoctype ? "Valid HTML5 doctype declared." : "Missing <!doctype html> declaration.",
      whyItMatters: "Without an HTML5 doctype, browsers may fall back to quirks mode layout rendering.",
      howToFix: "Start every HTML document with <!doctype html>.",
      codeSnippet: "<!doctype html>",
      impact: "low", effort: "easy", evidence: { Present: hasDoctype ? "Yes" : "No" }
    }),
    makeCheck({
      key: "redirect_count", category: "technical", name: "Redirect Chain",
      status: redirectCount > 1 ? "warn" : "good", severity: redirectCount > 1 ? "medium" : "pass",
      summary: redirectCount === 0 ? "No redirects required." : redirectCount === 1 ? "Single redirect followed." : `${redirectCount} redirects followed before final response.`,
      whyItMatters: "Multi-hop redirect chains add latency and waste crawl budget.",
      howToFix: "Point internal links and redirects directly to the final destination URL.",
      impact: "medium", effort: "easy", evidence: { "Redirect Hops": String(redirectCount) }
    }),
    makeCheck({
      key: "robots_meta", category: "technical", name: "Robots Meta Directive",
      status: /(?:^|[,\s])noindex(?:$|[,\s])/i.test(robotsMeta) ? "warn" : "good",
      severity: /(?:^|[,\s])noindex(?:$|[,\s])/i.test(robotsMeta) ? "high" : "pass",
      summary: robotsMeta ? `meta robots: "${robotsMeta}".` : "Indexable (no restrictive meta robots tag).",
      whyItMatters: "An accidental noindex tag removes the page from search results entirely.",
      howToFix: "Confirm index/noindex intent for this page and remove noindex if it should rank.",
      impact: "high", effort: "easy", evidence: { Content: robotsMeta || "Not specified (defaults to index, follow)" }
    }),
    makeCheck({
      key: "hreflang", category: "technical", name: "Hreflang Annotations",
      status: "good", severity: "pass",
      summary: hreflangTags.length ? `${hreflangTags.length} hreflang alternate(s) declared.` : "No hreflang tags (only needed for multilingual sites).",
      whyItMatters: "Helps search engines serve the matching language/region URL when multiple translations exist.",
      howToFix: "Add reciprocal hreflang links only if this page has translated or regional versions.",
      impact: "low", effort: "easy", evidence: { Count: String(hreflangTags.length) }
    })
  ];
  categories.push({ id: "technical", label: "Technical & Indexing", description: "Crawlability, indexing rules, canonical URLs, HTTPS, redirects, and server headers.", checks: technicalChecks });

  // 2. On-Page SEO
  const onPageChecks = [
    makeCheck({
      key: "title_tag", category: "onpage", name: "Title Tag",
      status: !title ? "bad" : title.length >= 30 && title.length <= 60 ? "good" : "warn",
      severity: !title ? "high" : title.length >= 30 && title.length <= 60 ? "pass" : "low",
      summary: !title ? "Page is missing a <title> tag." : `${title.length} characters (guideline: 30–60 chars).`,
      whyItMatters: "The title tag is the primary clickable heading shown in search results and browser tabs.",
      howToFix: "Write a clear, unique title describing the page topic with the key phrase near the start.",
      codeSnippet: `<title>Primary Topic – Clear Benefit | Brand</title>`,
      impact: "high", effort: "easy", evidence: { "Current Title": title || "Missing", Length: `${title.length} chars`, "Guideline": "30–60 chars" }
    }),
    makeCheck({
      key: "meta_description", category: "onpage", name: "Meta Description",
      status: !description ? "warn" : description.length >= 70 && description.length <= 160 ? "good" : "warn",
      severity: !description ? "medium" : description.length >= 70 && description.length <= 160 ? "pass" : "low",
      summary: !description ? "Meta description is missing." : `${description.length} characters (guideline: 70–160 chars).`,
      whyItMatters: "A specific description helps searchers decide to click when shown as a search snippet.",
      howToFix: "Add a unique 1–2 sentence summary explaining what the visitor will learn or do on this page.",
      codeSnippet: `<meta name="description" content="Concise summary of this page's value (70–160 characters)." />`,
      impact: "medium", effort: "easy", evidence: { Description: description || "Missing", Length: `${description.length} chars`, Guideline: "70–160 chars" }
    }),
    makeCheck({
      key: "h1_heading", category: "onpage", name: "H1 Heading",
      status: h1Count === 1 ? "good" : "warn", severity: h1Count === 1 ? "pass" : h1Count === 0 ? "high" : "low",
      summary: h1Count === 0 ? "No <h1> heading found in initial HTML." : h1Count === 1 ? "One clear <h1> heading found." : `${h1Count} <h1> headings found.`,
      whyItMatters: "A single descriptive H1 communicates the main subject immediately to visitors, screen readers, and crawlers.",
      howToFix: "Use one clear <h1> representing the page title (rendered in server HTML when possible).",
      impact: "high", effort: "easy", evidence: { "H1 Count": String(h1Count), "First H1": headings.find(x => x.level === 1)?.text || "None" }
    }),
    makeCheck({
      key: "heading_hierarchy", category: "onpage", name: "Heading Hierarchy (H2–H6)",
      status: headingSkip ? "warn" : h2Count === 0 && wordCount > 250 ? "warn" : "good",
      severity: headingSkip || (h2Count === 0 && wordCount > 250) ? "low" : "pass",
      summary: headingSkip ? "Heading levels skip one or more ranks (e.g., H1 → H3)." : h2Count === 0 ? "No H2 subheadings found." : `${h2Count} H2 headings with logical progression.`,
      whyItMatters: "Clean heading outlines make long pages scannable for readers, assistive tech, and AI answer engines.",
      howToFix: "Organize major sections with H2 and subsections with H3 without skipping levels.",
      impact: "low", effort: "easy", evidence: { "Total Headings": String(headings.length), "H2 Count": String(h2Count), "Skipped Level": headingSkip ? "Yes" : "No" }
    }),
    makeCheck({
      key: "image_alt", category: "onpage", name: "Image Alt Attributes",
      status: missingAltCount === 0 ? "good" : "warn", severity: missingAltCount === 0 ? "pass" : "medium",
      summary: images.length === 0 ? "No images found in HTML." : missingAltCount === 0 ? `All ${images.length} image(s) have alt attributes.` : `${missingAltCount} of ${images.length} image(s) are missing alt attributes.`,
      whyItMatters: "Alt text helps screen readers and image search understand meaningful visual content.",
      howToFix: "Add concise descriptive alt text to informative images and empty alt=\"\" to decorative images.",
      impact: "medium", effort: "easy", evidence: { Images: String(images.length), "Missing Alt": String(missingAltCount) }
    }),
    makeCheck({
      key: "image_dimensions", category: "onpage", name: "Image Dimensions Declared",
      status: missingDimCount === 0 ? "good" : "warn", severity: missingDimCount === 0 ? "pass" : "low",
      summary: images.length === 0 ? "No images to check." : missingDimCount === 0 ? "All images declare width & height." : `${missingDimCount} of ${images.length} image(s) omit explicit width/height.`,
      whyItMatters: "Explicit image dimensions reserve layout space and prevent Cumulative Layout Shift (CLS).",
      howToFix: "Add numeric width and height attributes (or CSS aspect-ratio) to <img> tags.",
      impact: "low", effort: "easy", evidence: { "Missing Dimensions": String(missingDimCount) }
    }),
    makeCheck({
      key: "modern_images", category: "onpage", name: "Modern Image Formats (WebP/AVIF)",
      status: legacyImgCount === 0 ? "good" : "warn", severity: legacyImgCount === 0 ? "pass" : "low",
      summary: images.length === 0 ? "No raster images detected." : legacyImgCount === 0 ? "Images use modern or vector formats." : `${legacyImgCount} image(s) appear to use legacy PNG/JPEG/GIF formats.`,
      whyItMatters: "WebP and AVIF typically cut image weight significantly compared with older formats.",
      howToFix: "Serve optimized WebP or AVIF versions via <picture> or CDN image optimization.",
      impact: "low", effort: "medium", evidence: { "Legacy Format Count": String(legacyImgCount) }
    }),
    makeCheck({
      key: "lazy_loading", category: "onpage", name: "Image Lazy Loading",
      status: images.length <= 2 || lazyImgCount > 0 ? "good" : "warn", severity: images.length <= 2 || lazyImgCount > 0 ? "pass" : "low",
      summary: images.length <= 2 ? "Few images on page; lazy loading optional." : lazyImgCount > 0 ? `${lazyImgCount} of ${images.length} images use loading="lazy".` : "No images use loading=\"lazy\".",
      whyItMatters: "Deferring below-the-fold images speeds up initial page rendering.",
      howToFix: "Add loading=\"lazy\" to off-screen images (keep hero/LCP image eager).",
      impact: "low", effort: "easy", evidence: { "Lazy Images": String(lazyImgCount), "Total Images": String(images.length) }
    }),
    makeCheck({
      key: "internal_linking", category: "onpage", name: "Internal & External Linking",
      status: internalLinks > 0 ? "good" : "warn", severity: internalLinks > 0 ? "pass" : "medium",
      summary: `${internalLinks} internal link(s) and ${externalLinks} external link(s) found in HTML.`,
      whyItMatters: "HTML links help crawlers discover related pages and pass context across your site.",
      howToFix: "Link to relevant internal pages using descriptive anchor text.",
      impact: "medium", effort: "easy", evidence: { "Internal Links": String(internalLinks), "External Links": String(externalLinks) }
    }),
    makeCheck({
      key: "duplicate_head_tags", category: "onpage", name: "Duplicate Head Tags",
      status: titleTagCount > 1 || descTagCount > 1 ? "bad" : "good", severity: titleTagCount > 1 || descTagCount > 1 ? "high" : "pass",
      summary: titleTagCount > 1 || descTagCount > 1 ? `Duplicates found (${titleTagCount} titles, ${descTagCount} descriptions).` : "No duplicate <title> or meta description tags.",
      whyItMatters: "Duplicate metadata tags send conflicting signals about which snippet to display.",
      howToFix: "Keep exactly one <title> and one <meta name=\"description\"> per HTML page.",
      impact: "high", effort: "easy", evidence: { "Title Tags": String(titleTagCount), "Description Tags": String(descTagCount) }
    })
  ];
  categories.push({ id: "onpage", label: "On-Page SEO", description: "Titles, meta descriptions, headings, images, and link signals on this page.", checks: onPageChecks });

  // 3. AI Search Readiness (GEO / AEO)
  const blockedAiBots = aiBotsMatrix.filter(b => !b.allowed);
  const aiChecks = [
    makeCheck({
      key: "ai_robots_matrix", category: "ai", name: "AI Crawler Access (robots.txt)",
      status: blockedAiBots.length === 0 ? "good" : blockedAiBots.length <= 3 ? "warn" : "bad",
      severity: blockedAiBots.length === 0 ? "pass" : blockedAiBots.length <= 3 ? "low" : "medium",
      summary: blockedAiBots.length === 0 ? `All ${aiBotsMatrix.length} tracked AI & search bots are allowed by robots.txt.` : `${blockedAiBots.length} of ${aiBotsMatrix.length} bots disallowed: ${blockedAiBots.map(b => b.agent).join(", ")}.`,
      whyItMatters: "Blocking AI search crawlers (like OAI-SearchBot, Claude-SearchBot, or PerplexityBot) can prevent your pages from being cited in AI answers.",
      howToFix: "Allow search-oriented bots in robots.txt if you want AI search visibility; keep training-only bots separate if desired.",
      impact: "medium", effort: "easy", evidence: { "Allowed": `${aiBotsMatrix.length - blockedAiBots.length}/${aiBotsMatrix.length}`, "Blocked": blockedAiBots.map(b => b.agent).join(", ") || "None" }
    }),
    makeCheck({
      key: "ai_firewall", category: "ai", name: "AI Crawler Firewall Probe",
      status: aiFirewall.length === 0 ? "not_measured" : aiFirewallBlocked.length === 0 ? "good" : "warn",
      severity: aiFirewall.length === 0 ? "info" : aiFirewallBlocked.length === 0 ? "pass" : "medium",
      summary: aiFirewall.length === 0 ? "Live AI user-agent probe was not run." : aiFirewallBlocked.length === 0 ? `Live HEAD probes accepted for ${aiFirewall.length} AI bot user-agents.` : `Firewall/WAF rejected: ${aiFirewallBlocked.map(b => `${b.agent} (${b.status})`).join(", ")}.`,
      whyItMatters: "Even with an open robots.txt, WAF/bot-protection rules can block AI crawlers at the edge.",
      howToFix: "Check your CDN/WAF bot-fight rules if you want verified AI search crawlers to access public pages.",
      impact: "medium", effort: "medium", evidence: Object.fromEntries(aiFirewall.map(b => [b.agent, b.ok ? `HTTP ${b.status}` : "Unreachable"]))
    }),
    makeCheck({
      key: "llms_txt", category: "ai", name: "llms.txt (AI Site Summary)",
      status: probes.llms ? (llmsFound ? "good" : "warn") : "not_measured",
      severity: llmsFound ? "pass" : probes.llms ? "low" : "info",
      summary: llmsFound ? "Valid /llms.txt summary found." : "No /llms.txt file found at origin root.",
      whyItMatters: "An emerging convention that gives AI assistants a concise, markdown map of your most important public pages.",
      howToFix: "Publish a clean /llms.txt file at your domain root summarizing your core pages and docs.",
      codeSnippet: buildLlmsTxtTemplate(url, title, description),
      impact: "low", effort: "easy", evidence: { URL: origin + "/llms.txt", Status: probes.llms ? String(probes.llms.status || "unreachable") : "not checked" }
    }),
    makeCheck({
      key: "ai_readable_html", category: "ai", name: "AI-Readable Content (No JS Required)",
      status: spaShell ? "bad" : wordCount >= 100 ? "good" : "warn",
      severity: spaShell ? "high" : wordCount >= 100 ? "pass" : "medium",
      summary: spaShell ? `Only ${wordCount} words in server HTML — JavaScript app shell detected.` : `${wordCount} readable words found in raw server HTML.`,
      whyItMatters: "Most AI retrieval bots and many crawlers do not execute client-side JavaScript. Empty SPA shells appear blank to them.",
      howToFix: "Pre-render key marketing/content routes (SSR/SSG or edge HTML injection) so full text appears in initial HTML.",
      impact: "high", effort: "hard", evidence: { "Raw HTML Words": String(wordCount), "SPA Shell Detected": spaShell ? "Yes" : "No" }
    }),
    makeCheck({
      key: "ai_snippet_controls", category: "ai", name: "Snippet & Index Controls",
      status: /(?:^|[,\s])(?:nosnippet|noindex)(?:$|[,\s])/i.test(robotsMeta + "," + xRobots) ? "warn" : "good",
      severity: /(?:^|[,\s])(?:nosnippet|noindex)(?:$|[,\s])/i.test(robotsMeta + "," + xRobots) ? "medium" : "pass",
      summary: /(?:^|[,\s])(?:nosnippet|noindex)(?:$|[,\s])/i.test(robotsMeta + "," + xRobots) ? "A noindex or nosnippet directive restricts snippets/citations." : "No nosnippet or noindex restrictions detected.",
      whyItMatters: "nosnippet and noindex directives prevent both search snippets and AI answer citations.",
      howToFix: "Remove nosnippet/noindex on public pages you want surfaced in search and AI answers.",
      impact: "high", effort: "easy", evidence: { "Meta Robots": robotsMeta || "None", "X-Robots-Tag": xRobots || "None" }
    }),
    makeCheck({
      key: "ai_entity_clarity", category: "ai", name: "Entity Clarity (Organization + sameAs)",
      status: hasOrgWithSameAs ? "good" : "warn", severity: hasOrgWithSameAs ? "pass" : "low",
      summary: hasOrgWithSameAs ? "Organization schema with sameAs profile links detected." : "Missing Organization schema with sameAs identity links.",
      whyItMatters: "Linking your Organization JSON-LD to official social profiles helps engines disambiguate your brand.",
      howToFix: "Add Organization JSON-LD including name, url, logo, and sameAs social profile URLs.",
      impact: "low", effort: "easy", evidence: { "Organization Schema": schemaDetails.types.includes("Organization") ? "Yes" : "No", "sameAs Present": /"sameAs"\s*:/i.test(rawOrEmpty(rawHtml)) ? "Yes" : "No" }
    }),
    makeCheck({
      key: "ai_qa_content", category: "ai", name: "Q&A / FAQ Structure",
      status: hasFaq ? "good" : "warn", severity: hasFaq ? "pass" : "low",
      summary: hasFaq ? "FAQ / expandable Q&A signals detected." : "No FAQ section or FAQPage schema detected.",
      whyItMatters: "Direct question-and-answer blocks are easier for search snippets and AI tools to extract accurately.",
      howToFix: "Add a concise FAQ answering genuine visitor questions using clear headings or <details> elements.",
      impact: "low", effort: "easy", evidence: { "FAQ Signal": hasFaq ? "Detected" : "Not detected" }
    }),
    makeCheck({
      key: "ai_extractable_structure", category: "ai", name: "Extractable Structure (Lists & Tables)",
      status: hasListsOrTables && h2Count > 0 ? "good" : "warn", severity: hasListsOrTables && h2Count > 0 ? "pass" : "low",
      summary: hasListsOrTables && h2Count > 0 ? "Structured headings and lists/tables detected." : "Limited HTML list, table, or H2 structure.",
      whyItMatters: "Well-structured lists, tables, and subheadings improve comprehension and citation accuracy.",
      howToFix: "Break dense paragraphs into bulleted lists, step lists, or comparison tables where helpful.",
      impact: "low", effort: "easy", evidence: { "Lists/Tables": hasListsOrTables ? "Yes" : "No", "H2 Count": String(h2Count) }
    }),
    makeCheck({
      key: "ai_freshness", category: "ai", name: "Content Freshness Signals",
      status: hasFreshnessSignal ? "good" : "warn", severity: hasFreshnessSignal ? "pass" : "low",
      summary: hasFreshnessSignal ? "Published or modified date signal found." : "No visible <time> or datePublished/dateModified metadata found.",
      whyItMatters: "Clear dates help users and answer engines judge whether content is up to date.",
      howToFix: "Display real publication/revision dates with <time datetime=\"...\"> and matching JSON-LD fields.",
      impact: "low", effort: "easy", evidence: { "Date Signal": hasFreshnessSignal ? "Present" : "Not detected" }
    }),
    makeCheck({
      key: "ai_trust_signals", category: "ai", name: "Trust Pages (About, Contact, Privacy)",
      status: hasAbout && hasContact && hasPrivacy ? "good" : "warn", severity: hasAbout && hasContact && hasPrivacy ? "pass" : "low",
      summary: `Links found — About: ${hasAbout ? "yes" : "no"}, Contact: ${hasContact ? "yes" : "no"}, Privacy: ${hasPrivacy ? "yes" : "no"}.`,
      whyItMatters: "Easy-to-find publisher identity, contact, and policy links strengthen site trustworthiness.",
      howToFix: "Ensure About, Contact, and Privacy Policy links appear in your site navigation or footer.",
      impact: "low", effort: "easy", evidence: { About: hasAbout ? "Linked" : "Not seen", Contact: hasContact ? "Linked" : "Not seen", Privacy: hasPrivacy ? "Linked" : "Not seen" }
    }),
    makeCheck({
      key: "bing_verification", category: "ai", name: "Bing Webmaster Verification Tag",
      status: bingVerify ? "good" : "warn", severity: bingVerify ? "pass" : "low",
      summary: bingVerify ? "Bing verification meta tag found." : "No msvalidate.01 meta tag detected (DNS verification may still exist).",
      whyItMatters: "Bing powers Microsoft Copilot and other AI search indexes; verifying helps monitor indexing.",
      howToFix: "Verify your site in Bing Webmaster Tools via meta tag or DNS (or import from Google Search Console).",
      impact: "low", effort: "easy", evidence: { "Meta Tag": bingVerify ? "Present" : "Not present" }
    })
  ];
  const aiScored = aiChecks.filter(c => c.status !== "not_measured");
  const aiPassed = aiScored.filter(c => c.status === "good").length;
  const aiPercent = aiScored.length ? Math.round((aiPassed / aiScored.length) * 100) : 0;
  const botAllowed = agent => aiBotsMatrix.find(b => b.agent === agent)?.allowed ?? true;
  const engineReadiness = [
    { name: "ChatGPT", ok: botAllowed("OAI-SearchBot") && botAllowed("ChatGPT-User") && !spaShell },
    { name: "Claude", ok: botAllowed("Claude-SearchBot") && botAllowed("Claude-User") && !spaShell },
    { name: "Perplexity", ok: botAllowed("PerplexityBot") && !spaShell },
    { name: "Google AI / Gemini", ok: botAllowed("Googlebot") && !spaShell },
    { name: "Copilot", ok: botAllowed("Bingbot") && !spaShell }
  ];
  categories.push({ id: "ai", label: "AI Search (GEO)", description: "Whether AI answer engines and crawlers can access, read, and cite this page.", checks: aiChecks });

  // 4. Schema
  const schemaChecks = [
    makeCheck({
      key: "schema_presence", category: "schema", name: "Structured Data (JSON-LD)",
      status: schemaDetails.totalBlocks > 0 ? "good" : "warn", severity: schemaDetails.totalBlocks > 0 ? "pass" : "low",
      summary: schemaDetails.totalBlocks > 0 ? `${schemaDetails.totalBlocks} JSON-LD block(s) detected: ${schemaDetails.types.join(", ") || "untyped"}.` : "No JSON-LD structured data found.",
      whyItMatters: "Structured data helps search engines understand entities, articles, products, and software offers.",
      howToFix: "Add accurate Schema.org JSON-LD matching the visible content of this page.",
      impact: "low", effort: "medium", evidence: { Blocks: String(schemaDetails.totalBlocks), Types: schemaDetails.types.join(", ") || "None" }
    }),
    makeCheck({
      key: "schema_json_valid", category: "schema", name: "JSON-LD Syntax Validity",
      status: schemaDetails.invalidCount > 0 ? "bad" : "good", severity: schemaDetails.invalidCount > 0 ? "high" : "pass",
      summary: schemaDetails.totalBlocks === 0 ? "No JSON-LD blocks to validate." : schemaDetails.invalidCount > 0 ? `${schemaDetails.invalidCount} invalid JSON-LD block(s).` : "All JSON-LD blocks parse as valid JSON.",
      whyItMatters: "Malformed JSON prevents search engines from reading any schema inside that block.",
      howToFix: "Fix trailing commas, quotes, or brackets so every JSON-LD block parses cleanly.",
      impact: "high", effort: "easy", evidence: { Invalid: String(schemaDetails.invalidCount), Total: String(schemaDetails.totalBlocks) }
    })
  ];
  for (const item of schemaDetails.items) {
    if (item.missingRequired.length || item.missingRecommended.length) {
      schemaChecks.push(makeCheck({
        key: "schema_fields_" + item.type.toLowerCase(), category: "schema", name: `${item.type} Schema Fields`,
        status: item.missingRequired.length ? "bad" : "warn", severity: item.missingRequired.length ? "medium" : "low",
        summary: item.missingRequired.length ? `Missing required: ${item.missingRequired.join(", ")}.` : `Missing recommended: ${item.missingRecommended.join(", ")}.`,
        whyItMatters: "Complete Schema.org properties reduce ambiguity and better reflect the content on the page.",
        howToFix: `Add accurate values for ${[...item.missingRequired, ...item.missingRecommended].join(", ")} to your ${item.type} entity.`,
        impact: item.missingRequired.length ? "medium" : "low", effort: "easy",
        evidence: { Present: [...item.presentRequired, ...item.presentRecommended].join(", ") || "None", Missing: [...item.missingRequired, ...item.missingRecommended].join(", ") }
      }));
    }
  }
  categories.push({ id: "schema", label: "Structured Data", description: "JSON-LD markup, syntax validity, and recommended Schema.org properties.", checks: schemaChecks });

  // 5. Social & Meta
  const ogPresent = [ogTitle, ogDescription, ogImage, ogUrl].filter(Boolean).length;
  const socialChecks = [
    makeCheck({
      key: "og_tags", category: "social", name: "Open Graph Tags",
      status: ogPresent === 4 ? "good" : ogPresent >= 2 ? "warn" : "warn", severity: ogPresent === 4 ? "pass" : "medium",
      summary: `${ogPresent} of 4 core Open Graph tags present.`,
      whyItMatters: "Open Graph tags control how your page looks when shared on Facebook, LinkedIn, WhatsApp, and Slack.",
      howToFix: "Add og:title, og:description, og:url, and og:image tags in <head>.",
      codeSnippet: `<meta property="og:title" content="${title || "Page title"}" />\n<meta property="og:description" content="${description || "Page summary"}" />\n<meta property="og:url" content="${url}" />\n<meta property="og:image" content="${origin}/og-image.png" />`,
      impact: "medium", effort: "easy", evidence: { "og:title": ogTitle || "Missing", "og:description": ogDescription || "Missing", "og:url": ogUrl || "Missing", "og:image": ogImage || "Missing" }
    }),
    makeCheck({
      key: "og_image", category: "social", name: "Social Share Image (og:image)",
      status: ogImage ? "good" : "warn", severity: ogImage ? "pass" : "medium",
      summary: ogImage ? `Share image set: ${ogImage}` : "No og:image found for rich link previews.",
      whyItMatters: "Links shared with a crisp 1200×630 preview image earn noticeably stronger visual engagement.",
      howToFix: "Create a 1200×630 PNG/JPEG preview image and reference it with an absolute HTTPS og:image URL.",
      codeSnippet: `<meta property="og:image" content="${origin}/og-image.png" />`,
      impact: "medium", effort: "easy", evidence: { "og:image": ogImage || "Missing" }
    }),
    makeCheck({
      key: "twitter_card", category: "social", name: "Twitter / X Card Tags",
      status: twitterCard ? "good" : "warn", severity: twitterCard ? "pass" : "low",
      summary: twitterCard ? `twitter:card set to "${twitterCard}".` : "No twitter:card meta tag found.",
      whyItMatters: "Controls card layout (large image vs summary) when links are shared on X.",
      howToFix: "Add twitter:card, twitter:title, and twitter:image tags in <head>.",
      codeSnippet: `<meta name="twitter:card" content="summary_large_image" />`,
      impact: "low", effort: "easy", evidence: { "twitter:card": twitterCard || "Missing", "twitter:title": twitterTitle || "Fallback", "twitter:image": twitterImage || "Fallback" }
    }),
    makeCheck({
      key: "favicon", category: "social", name: "Favicon",
      status: faviconTag?.href ? "good" : "warn", severity: faviconTag?.href ? "pass" : "low",
      summary: faviconTag?.href ? `Favicon declared: ${faviconTag.href}` : "No favicon link tag found.",
      whyItMatters: "Favicons appear in browser tabs, bookmarks, and mobile search results.",
      howToFix: "Add a <link rel=\"icon\"> pointing to an SVG or PNG favicon.",
      codeSnippet: `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
      impact: "low", effort: "easy", evidence: { Favicon: faviconTag?.href || "Missing" }
    }),
    makeCheck({
      key: "social_profiles", category: "social", name: "Social Profile Links",
      status: socialLinksFound.size > 0 ? "good" : "warn", severity: socialLinksFound.size > 0 ? "pass" : "low",
      summary: socialLinksFound.size > 0 ? `Linked social profiles: ${[...socialLinksFound].join(", ")}.` : "No external social profile links detected in HTML.",
      whyItMatters: "Linking verified brand profiles helps visitors and engines connect your web presence.",
      howToFix: "Add links to your official social profiles in your footer.",
      impact: "low", effort: "easy", evidence: { Profiles: [...socialLinksFound].join(", ") || "None" }
    })
  ];
  categories.push({ id: "social", label: "Social & Sharing", description: "How your page appears in search snippets, social shares, browser tabs, and brand links.", checks: socialChecks });

  // 6. Content Quality
  const contentChecks = [
    makeCheck({
      key: "content_length", category: "content", name: "Content Length (Raw HTML)",
      status: wordCount >= 250 ? "good" : wordCount >= 80 ? "warn" : "bad",
      severity: wordCount >= 250 ? "pass" : wordCount >= 80 ? "low" : "medium",
      summary: `${wordCount} words in server HTML (~${readingTimeMin} min read).`,
      whyItMatters: "Pages with very little readable HTML text struggle to communicate context to readers and non-JS crawlers.",
      howToFix: "Ensure primary page content is rendered in HTML and clearly answers the visitor's intent.",
      impact: "medium", effort: "medium", evidence: { Words: String(wordCount), "Reading Time": `${readingTimeMin} min`, "Text/HTML Ratio": `${textToHtmlRatio}%` }
    }),
    makeCheck({
      key: "paragraph_structure", category: "content", name: "Paragraph Structure",
      status: paragraphCount >= 2 ? "good" : "warn", severity: paragraphCount >= 2 ? "pass" : "low",
      summary: `${paragraphCount} substantive paragraph(s) found in HTML.`,
      whyItMatters: "Well-paced paragraphs improve readability on both desktop and mobile screens.",
      howToFix: "Break copy into focused 2–4 sentence <p> blocks.",
      impact: "low", effort: "easy", evidence: { Paragraphs: String(paragraphCount) }
    })
  ];
  categories.push({ id: "content", label: "Content Quality", description: "Readable body text, depth, and paragraph structure available in server HTML.", checks: contentChecks });

  // 7. Accessibility (HTML-level)
  const a11yChecks = [
    makeCheck({
      key: "a11y_form_labels", category: "accessibility", name: "Form Field Labels",
      status: unlabeledInputs === 0 ? "good" : "warn", severity: unlabeledInputs === 0 ? "pass" : "medium",
      summary: inputs.length === 0 ? "No form inputs in raw HTML." : unlabeledInputs === 0 ? "All form inputs have labels." : `${unlabeledInputs} of ${inputs.length} input(s) lack a visible label or aria-label.`,
      whyItMatters: "Screen readers announce form inputs using their associated <label> or aria-label.",
      howToFix: "Pair every input with <label htmlFor=\"...\"> matching the input id, or add aria-label.",
      impact: "medium", effort: "easy", evidence: { Inputs: String(inputs.length), Unlabeled: String(unlabeledInputs) }
    }),
    makeCheck({
      key: "a11y_button_names", category: "accessibility", name: "Button Accessible Names",
      status: unnamedButtons === 0 ? "good" : "warn", severity: unnamedButtons === 0 ? "pass" : "medium",
      summary: unnamedButtons === 0 ? "All buttons expose readable text or aria-label." : `${unnamedButtons} button(s) lack an accessible name.`,
      whyItMatters: "Icon-only buttons without aria-label are announced simply as 'button' by screen readers.",
      howToFix: "Add concise aria-label attributes to icon-only buttons.",
      impact: "medium", effort: "easy", evidence: { "Unnamed Buttons": String(unnamedButtons) }
    }),
    makeCheck({
      key: "a11y_link_text", category: "accessibility", name: "Descriptive Link Text",
      status: emptyLinkCount === 0 && genericAnchorCount === 0 ? "good" : "warn", severity: emptyLinkCount > 0 ? "medium" : genericAnchorCount > 0 ? "low" : "pass",
      summary: emptyLinkCount || genericAnchorCount ? `${emptyLinkCount} empty link(s) and ${genericAnchorCount} generic anchor(s) (e.g. 'click here').` : "Links contain descriptive text or labels.",
      whyItMatters: "Descriptive anchors clarify destinations for both screen-reader users and search engines.",
      howToFix: "Replace vague labels like 'click here' with text describing the linked destination.",
      impact: "low", effort: "easy", evidence: { "Empty Links": String(emptyLinkCount), "Generic Anchors": String(genericAnchorCount) }
    }),
    makeCheck({
      key: "a11y_zoom", category: "accessibility", name: "Pinch-to-Zoom Allowed",
      status: zoomBlocked ? "bad" : "good", severity: zoomBlocked ? "medium" : "pass",
      summary: zoomBlocked ? "Viewport restricts zooming (user-scalable=no or maximum-scale=1)." : "Pinch-to-zoom is allowed.",
      whyItMatters: "Blocking zoom creates a major barrier for low-vision mobile users (WCAG 1.4.4).",
      howToFix: "Remove user-scalable=no and maximum-scale=1 from the viewport meta tag.",
      impact: "medium", effort: "easy", evidence: { Viewport: viewport || "Not set" }
    }),
    makeCheck({
      key: "a11y_iframe_titles", category: "accessibility", name: "Iframe Titles",
      status: untitledIframes === 0 ? "good" : "warn", severity: untitledIframes === 0 ? "pass" : "low",
      summary: iframes.length === 0 ? "No iframes in raw HTML." : untitledIframes === 0 ? "All iframes declare a title." : `${untitledIframes} iframe(s) lack a title attribute.`,
      whyItMatters: "Iframe titles help screen-reader users understand embedded content before entering it.",
      howToFix: "Add a meaningful title=\"...\" attribute to every <iframe>.",
      impact: "low", effort: "easy", evidence: { Iframes: String(iframes.length), Untitled: String(untitledIframes) }
    }),
    makeCheck({
      key: "a11y_unique_ids", category: "accessibility", name: "Unique Element IDs",
      status: duplicateIds === 0 ? "good" : "warn", severity: duplicateIds === 0 ? "pass" : "low",
      summary: duplicateIds === 0 ? "No duplicate HTML id attributes detected." : `${duplicateIds} duplicate id value(s) detected.`,
      whyItMatters: "Duplicate IDs break label associations and aria-labelledby references.",
      howToFix: "Ensure every id attribute appears only once per document.",
      impact: "low", effort: "easy", evidence: { "Duplicate IDs": String(duplicateIds) }
    }),
    makeCheck({
      key: "a11y_tabindex", category: "accessibility", name: "Keyboard Tab Order",
      status: positiveTabindex === 0 ? "good" : "warn", severity: positiveTabindex === 0 ? "pass" : "low",
      summary: positiveTabindex === 0 ? "No positive tabindex anti-patterns found." : `${positiveTabindex} element(s) use tabindex > 0.`,
      whyItMatters: "Positive tabindex disrupts natural DOM keyboard navigation order.",
      howToFix: "Use DOM order and tabindex=\"0\" or \"-1\" instead of positive numbers.",
      impact: "low", effort: "easy", evidence: { "Positive tabindex": String(positiveTabindex) }
    }),
    makeCheck({
      key: "a11y_hidden_focusable", category: "accessibility", name: "Hidden Focusable Elements",
      status: hiddenFocusable === 0 ? "good" : "warn", severity: hiddenFocusable === 0 ? "pass" : "low",
      summary: hiddenFocusable === 0 ? "No aria-hidden focusable elements detected." : `${hiddenFocusable} aria-hidden element(s) appear focusable.`,
      whyItMatters: "Focusable elements hidden from assistive tech trap keyboard users on invisible controls.",
      howToFix: "Add tabindex=\"-1\" or inert to elements hidden via aria-hidden=\"true\".",
      impact: "low", effort: "easy", evidence: { Count: String(hiddenFocusable) }
    }),
    makeCheck({
      key: "a11y_autoplay", category: "accessibility", name: "Autoplay Media",
      status: autoplayMedia === 0 ? "good" : "warn", severity: autoplayMedia === 0 ? "pass" : "low",
      summary: autoplayMedia === 0 ? "No unmuted autoplay video/audio detected." : `${autoplayMedia} media element(s) autoplay without muted.`,
      whyItMatters: "Unexpected audio interferes with screen readers and startles visitors.",
      howToFix: "Add the muted attribute or let visitors start playback manually.",
      impact: "low", effort: "easy", evidence: { Count: String(autoplayMedia) }
    }),
    makeCheck({
      key: "a11y_landmarks", category: "accessibility", name: "Landmarks & Skip Link",
      status: hasMainLandmark && hasSkipLink ? "good" : "warn", severity: hasMainLandmark && hasSkipLink ? "pass" : "low",
      summary: `Main landmark: ${hasMainLandmark ? "yes" : "no"} · Skip link: ${hasSkipLink ? "yes" : "no"}.`,
      whyItMatters: "Landmarks and skip links let keyboard users jump straight to primary content.",
      howToFix: "Wrap main content in <main id=\"main-content\"> and place a skip link at the top of <body>.",
      codeSnippet: `<a class="skip-link" href="#main-content">Skip to main content</a>`,
      impact: "low", effort: "easy", evidence: { "<main>": hasMainLandmark ? "Yes" : "No", "Skip link": hasSkipLink ? "Yes" : "No" }
    }),
    makeCheck({
      key: "html_lang", category: "accessibility", name: "HTML Language Attribute",
      status: htmlLang ? "good" : "warn", severity: htmlLang ? "pass" : "low",
      summary: htmlLang ? `Document language set to "${htmlLang}".` : "Missing lang attribute on <html>.",
      whyItMatters: "Screen readers rely on the lang attribute for accurate pronunciation and localization.",
      howToFix: "Set lang=\"en\" (or the page's primary BCP-47 language tag) on <html>.",
      codeSnippet: `<html lang="en">`,
      impact: "low", effort: "easy", evidence: { lang: htmlLang || "Missing" }
    })
  ];
  categories.push({ id: "accessibility", label: "Accessibility", description: "HTML landmarks, labels, keyboard focus, language, and assistive-tech signals.", checks: a11yChecks });

  // 8. Code & Performance (static)
  const devChecks = [
    makeCheck({
      key: "html_size", category: "developer", name: "HTML Document Size",
      status: htmlBytes <= 200_000 ? "good" : htmlBytes <= 500_000 ? "warn" : "bad",
      severity: htmlBytes <= 200_000 ? "pass" : htmlBytes <= 500_000 ? "low" : "medium",
      summary: `Raw HTML size is ${(htmlBytes / 1024).toFixed(1)} KB.`,
      whyItMatters: "Bloated HTML slows down parsing, TTFB, and mobile rendering.",
      howToFix: "Move large inline scripts, styles, or SVG payloads into cacheable external assets.",
      impact: "low", effort: "medium", evidence: { "HTML Bytes": `${htmlBytes} B` }
    }),
    makeCheck({
      key: "dev_charset", category: "developer", name: "Character Encoding (charset)",
      status: charsetMeta ? "good" : "warn", severity: charsetMeta ? "pass" : "low",
      summary: charsetMeta ? "UTF-8/charset meta declaration present." : "No <meta charset> declaration found.",
      whyItMatters: "Explicit UTF-8 prevents garbled characters and ensures fast parser handling.",
      howToFix: "Place <meta charset=\"UTF-8\" /> near the top of <head>.",
      codeSnippet: `<meta charset="UTF-8" />`,
      impact: "low", effort: "easy", evidence: { Declared: charsetMeta ? "Yes" : "No" }
    }),
    makeCheck({
      key: "dev_preload", category: "developer", name: "Resource Hints (preload)",
      status: preloadCount > 0 ? "good" : "warn", severity: preloadCount > 0 ? "pass" : "low",
      summary: preloadCount > 0 ? `${preloadCount} preload hint(s) found.` : "No <link rel=\"preload\"> hints detected.",
      whyItMatters: "Preloading critical fonts or hero images speeds up first render.",
      howToFix: "Preload only your 1–2 most critical above-the-fold assets.",
      impact: "low", effort: "easy", evidence: { "Preload Hints": String(preloadCount) }
    }),
    makeCheck({
      key: "dev_preconnect", category: "developer", name: "DNS-Prefetch / Preconnect",
      status: preconnectCount > 0 || thirdPartyScripts.length === 0 ? "good" : "warn", severity: preconnectCount > 0 || thirdPartyScripts.length === 0 ? "pass" : "low",
      summary: preconnectCount > 0 ? `${preconnectCount} preconnect/dns-prefetch hint(s) found.` : thirdPartyScripts.length === 0 ? "No third-party scripts requiring preconnect." : "Third-party scripts found without preconnect hints.",
      whyItMatters: "Preconnect warms up TLS handshakes to important third-party origins earlier.",
      howToFix: "Add <link rel=\"preconnect\"> only for critical external origins.",
      impact: "low", effort: "easy", evidence: { "Preconnect Hints": String(preconnectCount), "3rd-party Scripts": String(thirdPartyScripts.length) }
    }),
    makeCheck({
      key: "dev_script_loading", category: "developer", name: "Script Loading (defer / async)",
      status: renderBlockingScripts.length === 0 ? "good" : "warn", severity: renderBlockingScripts.length === 0 ? "pass" : "medium",
      summary: renderBlockingScripts.length === 0 ? "No classic render-blocking external scripts found." : `${renderBlockingScripts.length} script(s) load without defer/async/module.`,
      whyItMatters: "Render-blocking scripts pause HTML parsing and delay visible page content.",
      howToFix: "Add defer, async, or type=\"module\" to non-critical <script> tags.",
      impact: "medium", effort: "easy", evidence: { "Blocking Scripts": String(renderBlockingScripts.length), "Total External": String(externalScripts.length) }
    }),
    makeCheck({
      key: "dev_inline_assets", category: "developer", name: "Inline Scripts & Styles Size",
      status: inlineScriptBytes + inlineStyleBytes <= 50_000 ? "good" : "warn", severity: inlineScriptBytes + inlineStyleBytes <= 50_000 ? "pass" : "low",
      summary: `${((inlineScriptBytes + inlineStyleBytes) / 1024).toFixed(1)} KB inline JS/CSS in HTML.`,
      whyItMatters: "Large inline blocks cannot be cached separately across page navigations.",
      howToFix: "Extract bulky inline scripts/styles into cacheable external files.",
      impact: "low", effort: "medium", evidence: { "Inline JS": `${(inlineScriptBytes / 1024).toFixed(1)} KB`, "Inline CSS": `${(inlineStyleBytes / 1024).toFixed(1)} KB` }
    }),
    makeCheck({
      key: "dev_third_party_scripts", category: "developer", name: "Third-Party Scripts",
      status: thirdPartyScripts.length <= 5 ? "good" : "warn", severity: thirdPartyScripts.length <= 5 ? "pass" : "low",
      summary: `${thirdPartyScripts.length} external third-party script(s) found in HTML.`,
      whyItMatters: "Heavy third-party scripts increase main-thread work, network requests, and privacy exposure.",
      howToFix: "Audit and remove unused trackers, tags, or ad scripts.",
      impact: "medium", effort: "medium", evidence: { Count: String(thirdPartyScripts.length) }
    }),
    makeCheck({
      key: "dev_dom_estimate", category: "developer", name: "HTML Element Count (Raw)",
      status: domElementEstimate <= 1500 ? "good" : "warn", severity: domElementEstimate <= 1500 ? "pass" : "low",
      summary: `~${domElementEstimate} HTML opening tags in raw response (not post-JS DOM).`,
      whyItMatters: "Excessive DOM size slows layout, style calculation, and JS interactivity.",
      howToFix: "Simplify deeply nested wrapper divs and paginate large lists.",
      impact: "low", effort: "medium", evidence: { "Raw Tag Count": String(domElementEstimate) }
    }),
    makeCheck({
      key: "dev_font_display", category: "developer", name: "Font Display Strategy",
      status: !/@font-face/i.test(rawOrEmpty(rawHtml)) || hasFontDisplay ? "good" : "warn",
      severity: !/@font-face/i.test(rawOrEmpty(rawHtml)) || hasFontDisplay ? "pass" : "low",
      summary: hasFontDisplay ? "font-display: swap detected in inline CSS." : !/@font-face/i.test(rawOrEmpty(rawHtml)) ? "No inline @font-face rules found (external CSS not fetched)." : "Inline @font-face lacks font-display: swap.",
      whyItMatters: "font-display: swap prevents invisible text while custom web fonts download.",
      howToFix: "Add font-display: swap; inside your @font-face declarations.",
      impact: "low", effort: "easy", evidence: { "Inline swap": hasFontDisplay ? "Yes" : "Not detected" }
    }),
    makeCheck({
      key: "dev_deprecated", category: "developer", name: "Deprecated HTML & document.write",
      status: !hasDocumentWrite && deprecatedTags === 0 ? "good" : "warn", severity: !hasDocumentWrite && deprecatedTags === 0 ? "pass" : "low",
      summary: !hasDocumentWrite && deprecatedTags === 0 ? "No deprecated tags or document.write() detected." : `Deprecated tags: ${deprecatedTags} · document.write: ${hasDocumentWrite ? "yes" : "no"}.`,
      whyItMatters: "Obsolete tags and document.write() hurt performance and modern browser compatibility.",
      howToFix: "Replace deprecated layout tags with modern CSS and replace document.write() with standard DOM APIs.",
      impact: "low", effort: "easy", evidence: { "Deprecated Tags": String(deprecatedTags), "document.write": hasDocumentWrite ? "Detected" : "No" }
    })
  ];
  categories.push({ id: "developer", label: "Code & Performance", description: "HTML weight, script loading, resource hints, fonts, and clean markup practices.", checks: devChecks });

  // 9. Security & Email DNS
  const securityChecks = [
    makeCheck({
      key: "mixed_content", category: "security", name: "Mixed Content",
      status: mixedContent ? "bad" : "good", severity: mixedContent ? "high" : "pass",
      summary: mixedContent ? "Insecure http:// subresource reference detected on an HTTPS page." : "No insecure http:// subresource references detected.",
      whyItMatters: "Browsers block or warn on mixed HTTP resources loaded by HTTPS pages.",
      howToFix: "Update asset URLs to HTTPS or protocol-relative/root-relative paths.",
      impact: "high", effort: "easy", evidence: { "Mixed Content": mixedContent ? "Detected" : "None" }
    }),
    makeCheck({
      key: "sec_hsts", category: "security", name: "Strict-Transport-Security (HSTS)",
      status: hsts ? "good" : "warn", severity: hsts ? "pass" : "medium",
      summary: hsts ? `HSTS active: ${hsts}` : "Missing Strict-Transport-Security header.",
      whyItMatters: "HSTS instructs browsers to only connect over HTTPS, preventing downgrade attacks.",
      howToFix: "Add an HSTS response header once HTTPS is enabled across the site.",
      codeSnippet: snippetForHeader(host, "Strict-Transport-Security", "max-age=31536000; includeSubDomains"),
      impact: "medium", effort: "easy", evidence: { Header: hsts || "Missing" }
    }),
    makeCheck({
      key: "sec_csp", category: "security", name: "Content-Security-Policy (CSP)",
      status: csp ? "good" : "warn", severity: csp ? "pass" : "medium",
      summary: csp ? "Content-Security-Policy header present." : "No Content-Security-Policy header found.",
      whyItMatters: "CSP reduces XSS and unwanted third-party script injection risks.",
      howToFix: "Start with a Content-Security-Policy-Report-Only header, then enforce strict script/frame sources.",
      codeSnippet: snippetForHeader(host, "Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"),
      impact: "medium", effort: "medium", evidence: { Header: csp ? csp.slice(0, 120) : "Missing" }
    }),
    makeCheck({
      key: "sec_xfo", category: "security", name: "X-Frame-Options (Clickjacking)",
      status: xfo || /frame-ancestors/i.test(csp) ? "good" : "warn", severity: xfo || /frame-ancestors/i.test(csp) ? "pass" : "medium",
      summary: xfo ? `X-Frame-Options: ${xfo}` : /frame-ancestors/i.test(csp) ? "Protected by CSP frame-ancestors." : "Missing X-Frame-Options header.",
      whyItMatters: "Prevents malicious sites from embedding your pages inside invisible iframes for clickjacking.",
      howToFix: "Set X-Frame-Options: SAMEORIGIN (or CSP frame-ancestors 'self').",
      codeSnippet: snippetForHeader(host, "X-Frame-Options", "SAMEORIGIN"),
      impact: "medium", effort: "easy", evidence: { Header: xfo || "Missing" }
    }),
    makeCheck({
      key: "sec_xcto", category: "security", name: "X-Content-Type-Options",
      status: xcto.toLowerCase().includes("nosniff") ? "good" : "warn", severity: xcto.toLowerCase().includes("nosniff") ? "pass" : "low",
      summary: xcto ? `X-Content-Type-Options: ${xcto}` : "Missing X-Content-Type-Options: nosniff.",
      whyItMatters: "Stops browsers from MIME-sniffing responses into executable scripts.",
      howToFix: "Return X-Content-Type-Options: nosniff on all responses.",
      codeSnippet: snippetForHeader(host, "X-Content-Type-Options", "nosniff"),
      impact: "low", effort: "easy", evidence: { Header: xcto || "Missing" }
    }),
    makeCheck({
      key: "sec_referrer", category: "security", name: "Referrer-Policy",
      status: referrerPolicy ? "good" : "warn", severity: referrerPolicy ? "pass" : "low",
      summary: referrerPolicy ? `Referrer-Policy: ${referrerPolicy}` : "No Referrer-Policy header set.",
      whyItMatters: "Limits sensitive URL paths/query strings from leaking to third-party sites.",
      howToFix: "Set Referrer-Policy: strict-origin-when-cross-origin.",
      codeSnippet: snippetForHeader(host, "Referrer-Policy", "strict-origin-when-cross-origin"),
      impact: "low", effort: "easy", evidence: { Header: referrerPolicy || "Missing" }
    }),
    makeCheck({
      key: "sec_permissions", category: "security", name: "Permissions-Policy",
      status: permissionsPolicy ? "good" : "warn", severity: permissionsPolicy ? "pass" : "low",
      summary: permissionsPolicy ? `Permissions-Policy: ${permissionsPolicy.slice(0, 100)}` : "No Permissions-Policy header set.",
      whyItMatters: "Explicitly disables unused browser APIs like camera, microphone, or geolocation.",
      howToFix: "Add a minimal Permissions-Policy header denying unused features.",
      codeSnippet: snippetForHeader(host, "Permissions-Policy", "camera=(), microphone=(), geolocation=()"),
      impact: "low", effort: "easy", evidence: { Header: permissionsPolicy || "Missing" }
    }),
    makeCheck({
      key: "sec_coop_corp", category: "security", name: "COOP / CORP Headers",
      status: coop && corp ? "good" : "warn", severity: coop && corp ? "pass" : "low",
      summary: `COOP: ${coop || "missing"} · CORP: ${corp || "missing"}`,
      whyItMatters: "Cross-origin isolation headers protect against side-channel attacks from other origins.",
      howToFix: "Evaluate adding Cross-Origin-Opener-Policy: same-origin if compatible with popups/auth.",
      impact: "low", effort: "medium", evidence: { COOP: coop || "Missing", CORP: corp || "Missing" }
    }),
    makeCheck({
      key: "sec_server_disclosure", category: "security", name: "Server / Tech Version Disclosure",
      status: /\d+\.\d+/.test(serverHeader) || poweredByHeader ? "warn" : "good",
      severity: /\d+\.\d+/.test(serverHeader) || poweredByHeader ? "low" : "pass",
      summary: /\d+\.\d+/.test(serverHeader) || poweredByHeader ? `Exposed version info — Server: ${serverHeader || "none"}, X-Powered-By: ${poweredByHeader || "none"}` : "No detailed server version numbers exposed.",
      whyItMatters: "Detailed version banners help attackers match known software vulnerabilities.",
      howToFix: "Strip X-Powered-By and hide exact version numbers in server responses.",
      impact: "low", effort: "easy", evidence: { Server: serverHeader || "Hidden", "X-Powered-By": poweredByHeader || "Hidden" }
    }),
    makeCheck({
      key: "sec_cookies", category: "security", name: "Cookie Security Flags",
      status: !setCookie ? "good" : /secure/i.test(setCookie) && /httponly/i.test(setCookie) && /samesite/i.test(setCookie) ? "good" : "warn",
      severity: !setCookie || (/secure/i.test(setCookie) && /httponly/i.test(setCookie) && /samesite/i.test(setCookie)) ? "pass" : "medium",
      summary: !setCookie ? "No Set-Cookie headers on this HTML response." : "Inspect Secure, HttpOnly, and SameSite flags on cookies.",
      whyItMatters: "Missing cookie flags increase session hijacking and CSRF risks.",
      howToFix: "Set Secure; HttpOnly; SameSite=Lax on authentication and sensitive cookies.",
      impact: "medium", effort: "easy", evidence: { "Set-Cookie": setCookie ? "Present" : "None" }
    }),
    makeCheck({
      key: "sec_sri", category: "security", name: "Subresource Integrity (SRI)",
      status: missingSriScripts.length === 0 ? "good" : "warn", severity: missingSriScripts.length === 0 ? "pass" : "low",
      summary: thirdPartyScripts.length === 0 ? "No third-party scripts requiring SRI." : missingSriScripts.length === 0 ? "All third-party scripts include integrity hashes." : `${missingSriScripts.length} third-party script(s) lack SRI integrity attributes.`,
      whyItMatters: "SRI ensures static CDN scripts have not been altered unexpectedly (note: dynamic analytics tags cannot use static SRI).",
      howToFix: "Add integrity=\"sha384-...\" and crossorigin=\"anonymous\" to pinned versioned CDN libraries.",
      impact: "low", effort: "easy", evidence: { "Missing SRI": String(missingSriScripts.length) }
    }),
    makeCheck({
      key: "sec_tabnabbing", category: "security", name: "Reverse Tabnabbing (target=_blank)",
      status: tabnabRisk === 0 ? "good" : "warn", severity: tabnabRisk === 0 ? "pass" : "low",
      summary: tabnabRisk === 0 ? "No risky target=\"_blank\" links missing rel=\"noopener\"." : `${tabnabRisk} target=\"_blank\" link(s) omit rel=\"noopener\".`,
      whyItMatters: "Older browsers allow opened tabs to access window.opener unless rel=\"noopener noreferrer\" is set.",
      howToFix: "Add rel=\"noopener noreferrer\" to external links with target=\"_blank\".",
      impact: "low", effort: "easy", evidence: { "Unprotected Links": String(tabnabRisk) }
    }),
    makeCheck({
      key: "sec_forms", category: "security", name: "Form Action Security",
      status: insecureForms === 0 ? "good" : "bad", severity: insecureForms === 0 ? "pass" : "high",
      summary: insecureForms === 0 ? "No insecure http:// form actions detected." : `${insecureForms} form(s) submit to http://.`,
      whyItMatters: "Submitting form data over plain HTTP exposes user input in transit.",
      howToFix: "Update all <form action> URLs to HTTPS.",
      impact: "high", effort: "easy", evidence: { "Insecure Forms": String(insecureForms) }
    }),
    makeCheck({
      key: "sec_security_txt", category: "security", name: "security.txt Disclosure File",
      status: probes.securityTxt ? (securityTxtFound ? "good" : "warn") : "not_measured",
      severity: securityTxtFound ? "pass" : probes.securityTxt ? "low" : "info",
      summary: securityTxtFound ? "Published /.well-known/security.txt found." : "No /.well-known/security.txt found.",
      whyItMatters: "Gives security researchers a standard contact address to report vulnerabilities responsibly.",
      howToFix: "Create /.well-known/security.txt with Contact and Expires fields.",
      codeSnippet: `Contact: mailto:security@${registrableHost(parsedUrl.hostname)}\nExpires: 2027-12-31T23:59:59.000Z`,
      impact: "low", effort: "easy", evidence: { URL: origin + "/.well-known/security.txt", Status: probes.securityTxt ? String(probes.securityTxt.status || "unreachable") : "not checked" }
    }),
    makeCheck({
      key: "sec_soft404", category: "security", name: "Custom 404 Status Handling",
      status: !probes.soft404 ? "not_measured" : soft404Detected ? "warn" : "good",
      severity: !probes.soft404 ? "info" : soft404Detected ? "medium" : "pass",
      summary: !probes.soft404 ? "404 probe not run." : soft404Detected ? "Non-existent test URL returned HTTP 200 HTML (soft 404)." : `Non-existent test URL returned HTTP ${probes.soft404.status}.`,
      whyItMatters: "Returning HTTP 200 for missing URLs wastes crawl budget and can cause soft-404 warnings in search consoles.",
      howToFix: "Return an actual HTTP 404 status for unknown routes instead of serving the homepage with 200.",
      impact: "medium", effort: "medium", evidence: { "Probe Status": probes.soft404 ? String(probes.soft404.status || "error") : "not run" }
    }),
    makeCheck({
      key: "dns_spf", category: "security", name: "Email DNS: SPF Record",
      status: spfRecord === null ? "not_measured" : spfRecord ? "good" : "warn",
      severity: spfRecord === null ? "info" : spfRecord ? "pass" : "low",
      summary: spfRecord === null ? "DNS TXT lookup unavailable." : spfRecord ? `SPF found: ${spfRecord.slice(0, 90)}` : "No SPF TXT record found.",
      whyItMatters: "SPF helps receiving mail servers verify which hosts may send email for your domain.",
      howToFix: "Add a TXT record starting with v=spf1 authorizing your real email providers.",
      impact: "low", effort: "easy", evidence: { SPF: spfRecord === null ? "Unavailable" : spfRecord || "Missing" }
    }),
    makeCheck({
      key: "dns_dmarc", category: "security", name: "Email DNS: DMARC Policy",
      status: dmarcRecord === null ? "not_measured" : dmarcRecord ? "good" : "warn",
      severity: dmarcRecord === null ? "info" : dmarcRecord ? "pass" : "low",
      summary: dmarcRecord === null ? "DMARC DNS lookup unavailable." : dmarcRecord ? `DMARC found: ${dmarcRecord.slice(0, 90)}` : "No _dmarc TXT record found.",
      whyItMatters: "DMARC protects your domain brand from email spoofing and phishing.",
      howToFix: "Add a _dmarc TXT record starting with v=DMARC1; p=none; (then tighten to quarantine/reject).",
      codeSnippet: `Host: _dmarc.${registrableHost(parsedUrl.hostname)}\nType: TXT\nValue: v=DMARC1; p=quarantine; rua=mailto:dmarc@${registrableHost(parsedUrl.hostname)}`,
      impact: "low", effort: "easy", evidence: { DMARC: dmarcRecord === null ? "Unavailable" : dmarcRecord || "Missing" }
    }),
    makeCheck({
      key: "dns_caa", category: "security", name: "TLS DNS: CAA Record",
      status: caaRecords === null ? "not_measured" : caaRecords.length > 0 ? "good" : "warn",
      severity: caaRecords === null ? "info" : caaRecords.length > 0 ? "pass" : "low",
      summary: caaRecords === null ? "CAA DNS lookup unavailable." : caaRecords.length > 0 ? `${caaRecords.length} CAA record(s) found.` : "No CAA DNS record restricting certificate authorities.",
      whyItMatters: "CAA records specify which certificate authorities are allowed to issue SSL certificates for your domain.",
      howToFix: "Publish CAA DNS records matching your TLS provider(s).",
      impact: "low", effort: "easy", evidence: { CAA: caaRecords === null ? "Unavailable" : caaRecords.join("; ") || "None" }
    })
  ];
  categories.push({ id: "security", label: "Security & DNS", description: "HTTPS safety, mixed content, HTTP security headers, cookies, and domain DNS records.", checks: securityChecks });

  // 10. Sitemaps (when supplied)
  const sitemapChecks = [];
  if (sitemapInfo) {
    sitemapChecks.push(
      makeCheck({
        key: "sitemap_xml", category: "sitemaps", name: "XML Sitemap Availability",
        status: sitemapInfo.found ? "good" : "warn", severity: sitemapInfo.found ? "pass" : "low",
        summary: sitemapInfo.found ? `${sitemapInfo.totalUrls ?? 0} URL(s) discovered across ${sitemapInfo.sourcesChecked ?? 1} source(s).` : "No valid XML sitemap discovered.",
        whyItMatters: "Sitemaps help search engines discover all important canonical URLs quickly.",
        howToFix: "Publish /sitemap.xml and declare its URL inside robots.txt.",
        codeSnippet: `Sitemap: ${origin}/sitemap.xml`,
        impact: "medium", effort: "easy", evidence: { "URLs Found": String(sitemapInfo.totalUrls ?? 0), Sources: String(sitemapInfo.sourcesChecked ?? 0) }
      })
    );
    const hasSitemapDirective = /^\s*Sitemap\s*:/im.test(robotsText);
    sitemapChecks.push(
      makeCheck({
        key: "robots_sitemap_directive", category: "sitemaps", name: "robots.txt Sitemap Declaration",
        status: hasSitemapDirective ? "good" : "warn", severity: hasSitemapDirective ? "pass" : "low",
        summary: hasSitemapDirective ? "Sitemap directive declared in robots.txt." : "No Sitemap directive found in robots.txt.",
        whyItMatters: "Declaring the sitemap in robots.txt ensures every standards-compliant crawler finds it automatically.",
        howToFix: "Add Sitemap: " + origin + "/sitemap.xml to robots.txt.",
        codeSnippet: `Sitemap: ${origin}/sitemap.xml`,
        impact: "low", effort: "easy", evidence: { Declared: hasSitemapDirective ? "Yes" : "No" }
      })
    );
    categories.push({ id: "sitemaps", label: "Sitemaps", description: "XML sitemap availability and declaration inside robots.txt.", checks: sitemapChecks });
  }

  // Category scores (transparent passed / measured ratio — never fabricated!)
  const categorySummaries = categories.map(cat => {
    const passed = cat.checks.filter(c => c.status === "good").length;
    const warnings = cat.checks.filter(c => c.status === "warn").length;
    const errors = cat.checks.filter(c => c.status === "bad").length;
    const notMeasured = cat.checks.filter(c => c.status === "not_measured").length;
    const measured = passed + warnings + errors;
    const passRate = measured ? Math.round((passed / measured) * 100) : null;
    return { id: cat.id, label: cat.label, description: cat.description || "", passed, warnings, errors, notMeasured, total: cat.checks.length, measured, passRate, checks: cat.checks };
  });

  const allChecks = categories.flatMap(c => c.checks);
  const totalPassed = allChecks.filter(c => c.status === "good").length;
  const totalWarnings = allChecks.filter(c => c.status === "warn").length;
  const totalErrors = allChecks.filter(c => c.status === "bad").length;
  const totalNotMeasured = allChecks.filter(c => c.status === "not_measured").length;
  const totalMeasured = totalPassed + totalWarnings + totalErrors;
  const overallPassRate = totalMeasured ? Math.round((totalPassed / totalMeasured) * 100) : null;

  const impactWeight = { high: 0, medium: 1, low: 2 };
  const effortWeight = { easy: 0, medium: 1, hard: 2 };
  const actionPlan = actionCandidates.sort((a, b) =>
    (a.status === "bad" ? 0 : 1) - (b.status === "bad" ? 0 : 1) ||
    (impactWeight[a.impact] ?? 2) - (impactWeight[b.impact] ?? 2) ||
    (effortWeight[a.effort] ?? 2) - (effortWeight[b.effort] ?? 2) ||
    a.title.localeCompare(b.title)
  );

  return {
    version: 2,
    stack,
    timingMs,
    htmlBytes,
    securityHeaderCount,
    summary: {
      total: allChecks.length,
      measured: totalMeasured,
      passed: totalPassed,
      warnings: totalWarnings,
      errors: totalErrors,
      notMeasured: totalNotMeasured,
      passRate: overallPassRate,
      quickWins: actionPlan.filter(i => i.quickWin).length,
      actionItems: actionPlan.length
    },
    kpis: {
      timingMs,
      htmlBytes,
      wordCount,
      readingTimeMin,
      imageCount: images.length,
      internalLinks,
      externalLinks,
      httpStatus: status
    },
    contentStats: { wordCount, readingTimeMin, paragraphCount, textToHtmlRatio, headingCount: headings.length },
    headings: headings.slice(0, 40),
    topKeywords,
    searchableText: visibleText.slice(0, 20_000),
    serpPreview: {
      title: title || parsedUrl.hostname,
      url,
      displayUrl: parsedUrl.hostname + (parsedUrl.pathname === "/" ? "" : parsedUrl.pathname),
      description: description || (visibleText.length <= 155 ? visibleText : visibleText.slice(0, 155).replace(/\s+\S*$/, "") + "…")
    },
    socialPreview: {
      title: ogTitle || twitterTitle || title || parsedUrl.hostname,
      description: ogDescription || description || (visibleText.length <= 140 ? visibleText : visibleText.slice(0, 140).replace(/\s+\S*$/, "") + "…"),
      image: ogImage || twitterImage || "",
      url: ogUrl || url,
      siteName: parsedUrl.hostname,
      cardType: twitterCard || "summary"
    },
    aiReadiness: {
      score: aiPercent,
      passed: aiPassed,
      measured: aiScored.length,
      engines: engineReadiness,
      bots: aiBotsMatrix,
      firewall: aiFirewall,
      llmsFound,
      llmsTemplate: buildLlmsTxtTemplate(url, title, description),
      spaShell,
      rawWordCount: wordCount
    },
    schemaDetails,
    categories: categorySummaries,
    actionPlan
  };
}
