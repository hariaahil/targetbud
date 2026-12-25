import { attributes, decode, meta } from "./page-analyzer.js";

const MAX_URL_LENGTH = 2048;
const MAX_HTML_BYTES = 1_500_000;
const MAX_SCREENSHOT_BYTES = 900_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 8_000;
const USER_AGENT = "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)";

export const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
export const MOBILE_VIEWPORT = { width: 390, height: 844 };

export function validatePublicUrl(raw) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > MAX_URL_LENGTH) {
    throw new Error("Enter a valid website URL.");
  }
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("Enter a complete URL, such as https://example.com.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Only public HTTP or HTTPS website URLs are supported.");
  }
  if (
    url.port &&
    !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))
  ) {
    throw new Error("Only standard HTTP and HTTPS ports are supported.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (
    !host ||
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test") ||
    host.endsWith(".invalid") ||
    host.endsWith(".example") ||
    host.endsWith(".onion") ||
    host.endsWith(".arpa") ||
    /^[0-9.]+$/.test(host) ||
    host.includes(":")
  ) {
    throw new Error("Only publicly accessible domain names can be analyzed.");
  }
  url.hash = "";
  return url;
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function detectImageMime(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

function normalizeBase64Image(value, fallbackMime = "image/jpeg") {
  if (typeof value !== "string" || !value.trim()) return { dataUrl: null, omitted: false };
  const trimmed = value.trim();
  const dataUriMatch = trimmed.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (dataUriMatch) {
    const mime = dataUriMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : dataUriMatch[1].toLowerCase();
    const cleaned = dataUriMatch[2].replace(/\s+/g, "");
    const approxBytes = Math.floor((cleaned.length * 3) / 4);
    if (approxBytes > MAX_SCREENSHOT_BYTES) return { dataUrl: null, omitted: true };
    return { dataUrl: `data:${mime};base64,${cleaned}`, omitted: false };
  }
  if (/^[A-Za-z0-9+/=\s]{64,}$/.test(trimmed)) {
    const cleaned = trimmed.replace(/\s+/g, "");
    const approxBytes = Math.floor((cleaned.length * 3) / 4);
    if (approxBytes > MAX_SCREENSHOT_BYTES) return { dataUrl: null, omitted: true };
    return { dataUrl: `data:${fallbackMime};base64,${cleaned}`, omitted: false };
  }
  return { dataUrl: null, omitted: false };
}

export async function extractScreenshotDataUrl(response) {
  if (!response) return { dataUrl: null, omitted: false };

  if (response instanceof Uint8Array) {
    if (response.byteLength > MAX_SCREENSHOT_BYTES) return { dataUrl: null, omitted: true };
    const mime = detectImageMime(response);
    if (!mime) return { dataUrl: null, omitted: false };
    return { dataUrl: `data:${mime};base64,${bytesToBase64(response)}`, omitted: false };
  }

  if (response instanceof ArrayBuffer) {
    return extractScreenshotDataUrl(new Uint8Array(response));
  }

  if (typeof response?.arrayBuffer === "function") {
    const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
    if (contentType.startsWith("image/")) {
      const buf = new Uint8Array(await response.arrayBuffer());
      if (buf.byteLength > MAX_SCREENSHOT_BYTES) return { dataUrl: null, omitted: true };
      const mime = detectImageMime(buf) || (contentType.includes("png") ? "image/png" : contentType.includes("webp") ? "image/webp" : "image/jpeg");
      return { dataUrl: `data:${mime};base64,${bytesToBase64(buf)}`, omitted: false };
    }
    if (contentType.includes("json")) {
      const payload = await response.json().catch(() => null);
      return extractScreenshotFromPayload(payload);
    }
    // Some runtimes omit content-type on binary quickAction screenshot responses.
    const buf = new Uint8Array(await response.arrayBuffer());
    const mime = detectImageMime(buf);
    if (mime) {
      if (buf.byteLength > MAX_SCREENSHOT_BYTES) return { dataUrl: null, omitted: true };
      return { dataUrl: `data:${mime};base64,${bytesToBase64(buf)}`, omitted: false };
    }
    try {
      const payload = JSON.parse(new TextDecoder().decode(buf));
      return extractScreenshotFromPayload(payload);
    } catch {
      return { dataUrl: null, omitted: false };
    }
  }

  return extractScreenshotFromPayload(response);
}

export function extractScreenshotFromPayload(payload) {
  if (!payload) return { dataUrl: null, omitted: false };
  if (typeof payload === "string") return normalizeBase64Image(payload);
  if (typeof payload !== "object") return { dataUrl: null, omitted: false };
  const candidates = [
    payload.screenshot,
    payload.image,
    payload.result?.screenshot,
    payload.result?.image,
    payload.data?.screenshot,
    payload.data?.image,
    payload.result
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const res = normalizeBase64Image(candidate);
      if (res.dataUrl || res.omitted) return res;
    }
  }
  return { dataUrl: null, omitted: false };
}

export function extractRenderedHtmlFromPayload(payload) {
  if (typeof payload === "string" && /<(?:!doctype\s+html|html|head|body)\b/i.test(payload)) {
    return payload.slice(0, MAX_HTML_BYTES);
  }
  if (!payload || typeof payload !== "object") return null;
  const candidates = [
    payload.html,
    payload.content,
    payload.result,
    payload.result?.html,
    payload.result?.content,
    payload.data?.html,
    payload.data?.content,
    payload.data?.result
  ];
  const found = candidates.find(
    value => typeof value === "string" && /<(?:!doctype\s+html|html|head|body)\b/i.test(value)
  );
  return found ? found.slice(0, MAX_HTML_BYTES) : null;
}

export function extractRenderSnapshot(rawHtml, pageUrl) {
  const html = String(rawHtml || "").replace(/<!--[\s\S]*?-->/g, " ");
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decode(titleMatch[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim() : "";
  const description = meta(html, "name", "description") || "";
  const robots = meta(html, "name", "robots") || "";
  const viewport = meta(html, "name", "viewport") || "";
  const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map(m => decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map(m => m[0])
    .find(tag => (attributes(tag).rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical = canonicalTag ? attributes(canonicalTag).href || "" : "";

  const jsonLdCount = [...html.matchAll(/<script\b([^>]*)>/gi)].filter(match => {
    const type = (attributes("<script " + match[1] + ">").type || "").toLowerCase().split(";")[0].trim();
    return type === "application/ld+json";
  }).length;

  const text = html
    .replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<noscript\b[\s\S]*?<\/noscript>|<svg\b[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  const wordCount = text ? (text.match(/[\p{L}\p{N}]{2,}/gu) || []).length : 0;

  let origin = "";
  try { origin = new URL(pageUrl).origin; } catch {}
  const internalLinks = new Set();
  if (origin) {
    for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)) {
      const raw = (match[1] || match[2] || match[3] || "").trim();
      if (!raw || raw.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
      try {
        const target = new URL(raw, pageUrl);
        if (target.origin === origin && ["http:", "https:"].includes(target.protocol)) {
          target.hash = "";
          internalLinks.add(target.toString());
        }
      } catch {}
    }
  }

  return {
    title,
    description,
    h1Count: h1Matches.length,
    h1: h1Matches[0] || "",
    canonical,
    robots,
    viewport: viewport ? "Present" : "Missing",
    wordCount,
    internalLinks: internalLinks.size,
    jsonLdCount
  };
}

export function compareRenderSnapshots(before, after) {
  const rows = [
    ["title", "Title tag", before.title || "—", after.title || "—"],
    ["description", "Meta description", before.description || "—", after.description || "—"],
    ["h1Count", "H1 headings", before.h1Count, after.h1Count],
    ["canonical", "Canonical URL", before.canonical || "—", after.canonical || "—"],
    ["robots", "Robots meta", before.robots || "None", after.robots || "None"],
    ["wordCount", "Visible words", before.wordCount, after.wordCount],
    ["internalLinks", "Internal links", before.internalLinks, after.internalLinks],
    ["jsonLdCount", "JSON-LD blocks", before.jsonLdCount, after.jsonLdCount],
    ["viewport", "Mobile viewport", before.viewport, after.viewport]
  ];
  const fields = rows.map(([field, label, b, a]) => ({
    field,
    label,
    before: b,
    after: a,
    changed: String(b) !== String(a)
  }));
  const differences = fields.filter(row => row.changed);

  const wordGap = before.wordCount < 100 && after.wordCount >= 200;
  const criticalMetaMissing =
    (!before.title && Boolean(after.title)) ||
    (!before.h1Count && after.h1Count > 0) ||
    (!before.canonical && Boolean(after.canonical));
  const hydrationGap = Boolean(wordGap || criticalMetaMissing);

  const hydrationNote = hydrationGap
    ? "Important content or SEO tags appear only after JavaScript runs. Some AI crawlers and fast scrapers may miss them without server-side rendering."
    : differences.length > 0
      ? "Minor differences were found after JavaScript ran, while core SEO signals are available in the initial HTML."
      : "Initial server HTML and the JavaScript-rendered DOM match across key SEO fields.";

  return { fields, differences, hasDifferences: differences.length > 0, hydrationGap, hydrationNote };
}

async function fetchRawHtml(rawUrl, requestSignal) {
  let current = validatePublicUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    const response = await fetch(current.toString(), {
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
      current = validatePublicUrl(new URL(location, current).toString());
      continue;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      await response.body?.cancel();
      throw new Error("The URL did not return an HTML page.");
    }
    const reader = response.body?.getReader();
    if (!reader) return { html: "", url: current.toString(), status: response.status };
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_HTML_BYTES) {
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
    return { html: new TextDecoder().decode(bytes), url: current.toString(), status: response.status };
  }
  throw new Error("Unable to retrieve this page.");
}

async function callSnapshot(env, targetUrl) {
  const response = await env.BROWSER.quickAction("snapshot", {
    url: targetUrl,
    formats: ["content", "screenshot"],
    viewport: DESKTOP_VIEWPORT,
    gotoOptions: { waitUntil: "networkidle2", timeout: 10_000 },
    screenshotOptions: { type: "jpeg", quality: 72 }
  });
  if (response?.ok === false || Number(response?.status) >= 400) {
    const err = new Error("Snapshot request unsuccessful.");
    err.status = Number(response?.status) || 500;
    throw err;
  }
  const browserMsUsed = Number(response?.headers?.get?.("X-Browser-Ms-Used") || 0) || null;
  let payload = response;
  if (typeof response?.text === "function") {
    const raw = await response.text();
    try { payload = JSON.parse(raw); } catch { payload = raw; }
  }
  return {
    html: extractRenderedHtmlFromPayload(payload),
    screenshot: extractScreenshotFromPayload(payload),
    browserMsUsed
  };
}

async function callContent(env, targetUrl) {
  const response = await env.BROWSER.quickAction("content", {
    url: targetUrl,
    gotoOptions: { waitUntil: "networkidle2", timeout: 10_000 },
    rejectResourceTypes: ["media", "font"]
  });
  if (response?.ok === false || Number(response?.status) >= 400) {
    throw new Error("Content render unsuccessful.");
  }
  const browserMsUsed = Number(response?.headers?.get?.("X-Browser-Ms-Used") || 0) || null;
  let payload = response;
  if (typeof response?.text === "function") {
    const raw = await response.text();
    try { payload = JSON.parse(raw); } catch { payload = raw; }
  }
  return {
    html: extractRenderedHtmlFromPayload(payload),
    browserMsUsed
  };
}

async function callScreenshot(env, targetUrl, viewport) {
  try {
    const snapResponse = await env.BROWSER.quickAction("snapshot", {
      url: targetUrl,
      formats: ["screenshot"],
      viewport,
      gotoOptions: { waitUntil: "networkidle2", timeout: 9_000 },
      screenshotOptions: { type: "jpeg", quality: 70 }
    });
    if (Number(snapResponse?.status) === 429) {
      return { dataUrl: null, omitted: false, rateLimited: true, browserMsUsed: null };
    }
    if (snapResponse?.ok !== false && Number(snapResponse?.status || 200) < 400) {
      const browserMsUsed = Number(snapResponse?.headers?.get?.("X-Browser-Ms-Used") || 0) || null;
      let payload = snapResponse;
      if (typeof snapResponse?.text === "function") {
        const raw = await snapResponse.text();
        try { payload = JSON.parse(raw); } catch { payload = raw; }
      }
      const extracted = extractScreenshotFromPayload(payload);
      if (extracted.dataUrl || extracted.omitted) {
        return { ...extracted, browserMsUsed };
      }
    }
  } catch {}

  const response = await env.BROWSER.quickAction("screenshot", {
    url: targetUrl,
    viewport,
    gotoOptions: { waitUntil: "networkidle2", timeout: 9_000 }
  });
  if (Number(response?.status) === 429) {
    return { dataUrl: null, omitted: false, rateLimited: true, browserMsUsed: null };
  }
  if (response?.ok === false || Number(response?.status) >= 400) {
    return { dataUrl: null, omitted: false, browserMsUsed: null };
  }
  const browserMsUsed = Number(response?.headers?.get?.("X-Browser-Ms-Used") || 0) || null;
  const result = await extractScreenshotDataUrl(response);
  return { ...result, browserMsUsed };
}

export async function runBrowserCheck({
  url,
  env,
  signal,
  viewportMode = "desktop",
  includeMobile = false,
  includeScreenshots = true,
  rawHtmlOverride = null,
  rawUrlOverride = null
}) {
  const validated = validatePublicUrl(url);
  if (typeof env?.BROWSER?.quickAction !== "function") {
    return {
      available: false,
      status: "not_measured",
      url: validated.toString(),
      reason: "Live browser preview isn't available on this deployment right now."
    };
  }
  if (signal?.aborted) {
    throw new DOMException("Browser check cancelled.", "AbortError");
  }

  const startedAt = Date.now();

  // Dedicated mobile capture uses a single Quick Action call to stay within Free plan rate limits.
  if (viewportMode === "mobile") {
    try {
      const mob = await callScreenshot(env, validated.toString(), MOBILE_VIEWPORT);
      if (mob.rateLimited) {
        return {
          available: false,
          status: "cooldown",
          url: validated.toString(),
          durationMs: Date.now() - startedAt,
          reason: "The headless browser is cooling down (1 request every 10 seconds). Please try again in a moment."
        };
      }
      return {
        available: Boolean(mob.dataUrl),
        status: mob.dataUrl ? "measured" : "not_measured",
        viewport: "mobile",
        url: validated.toString(),
        durationMs: Date.now() - startedAt,
        browserMsUsed: mob.browserMsUsed || null,
        screenshots: {
          mobile: mob.dataUrl,
          mobileOmitted: Boolean(mob.omitted)
        },
        reason: mob.dataUrl
          ? null
          : mob.omitted
            ? "Screenshot exceeded the inline size limit and was omitted."
            : "The mobile screenshot could not be captured for this page right now."
      };
    } catch {
      return {
        available: false,
        status: "not_measured",
        viewport: "mobile",
        url: validated.toString(),
        durationMs: Date.now() - startedAt,
        reason: "The mobile screenshot could not be captured for this page right now."
      };
    }
  }

  let rawHtml = rawHtmlOverride;
  let finalUrl = rawUrlOverride || validated.toString();

  if (typeof rawHtml !== "string") {
    const fetched = await fetchRawHtml(validated.toString(), signal);
    rawHtml = fetched.html;
    finalUrl = fetched.url;
  }

  // Re-validate final redirect target before handing it to the headless browser.
  const safeFinalUrl = validatePublicUrl(finalUrl).toString();
  let renderedHtml = null;
  let desktopScreenshot = { dataUrl: null, omitted: false };
  let mobileScreenshot = { dataUrl: null, omitted: false };
  let browserMsUsed = 0;

  try {
    const snap = await callSnapshot(env, safeFinalUrl);
    renderedHtml = snap.html;
    if (includeScreenshots) desktopScreenshot = snap.screenshot;
    if (snap.browserMsUsed) browserMsUsed += snap.browserMsUsed;
  } catch (snapError) {
    if (snapError?.status === 429) {
      return {
        available: false,
        status: "cooldown",
        url: safeFinalUrl,
        durationMs: Date.now() - startedAt,
        reason: "The headless browser is cooling down (1 request every 10 seconds). Please try again in a moment."
      };
    }
    // Fallback to separate content + screenshot calls if snapshot isn't supported.
    try {
      const content = await callContent(env, safeFinalUrl);
      renderedHtml = content.html;
      if (content.browserMsUsed) browserMsUsed += content.browserMsUsed;
    } catch {
      return {
        available: false,
        status: "not_measured",
        url: safeFinalUrl,
        durationMs: Date.now() - startedAt,
        reason: "The target site could not be rendered in a headless browser. It may block automated browsers or time out."
      };
    }
  }

  if (includeScreenshots && !desktopScreenshot.dataUrl && !desktopScreenshot.omitted && !signal?.aborted) {
    try {
      const desk = await callScreenshot(env, safeFinalUrl, DESKTOP_VIEWPORT);
      desktopScreenshot = { dataUrl: desk.dataUrl, omitted: desk.omitted };
      if (desk.browserMsUsed) browserMsUsed += desk.browserMsUsed;
    } catch {}
  }

  if (includeScreenshots && includeMobile && !signal?.aborted) {
    try {
      const mob = await callScreenshot(env, safeFinalUrl, MOBILE_VIEWPORT);
      mobileScreenshot = { dataUrl: mob.dataUrl, omitted: mob.omitted };
      if (mob.browserMsUsed) browserMsUsed += mob.browserMsUsed;
    } catch {}
  }

  if (!renderedHtml) {
    return {
      available: false,
      status: "not_measured",
      url: safeFinalUrl,
      durationMs: Date.now() - startedAt,
      reason: "No rendered HTML was returned for this page."
    };
  }

  const before = extractRenderSnapshot(rawHtml, safeFinalUrl);
  const after = extractRenderSnapshot(renderedHtml, safeFinalUrl);
  const comparison = compareRenderSnapshots(before, after);

  return {
    available: true,
    status: "measured",
    url: safeFinalUrl,
    checkedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    browserMsUsed: browserMsUsed || null,
    desktopViewport: DESKTOP_VIEWPORT,
    mobileViewport: MOBILE_VIEWPORT,
    screenshots: {
      desktop: desktopScreenshot.dataUrl,
      mobile: mobileScreenshot.dataUrl,
      desktopOmitted: Boolean(desktopScreenshot.omitted),
      mobileOmitted: Boolean(mobileScreenshot.omitted)
    },
    before,
    after,
    fields: comparison.fields,
    differences: comparison.differences,
    hasDifferences: comparison.hasDifferences,
    hydrationGap: comparison.hydrationGap,
    hydrationNote: comparison.hydrationNote
  };
}
