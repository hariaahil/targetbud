export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[char]);
}

export function getCookie(header, name) {
  if (!header) return "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }
  return "";
}

export function constantTimeEqual(leftValue, rightValue) {
  const left = String(leftValue ?? "");
  const right = String(rightValue ?? "");
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let i = 0; i < length; i += 1) {
    difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return difference === 0;
}

function isPrivateIPv4(host) {
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part))) return false;
  const octets = parts.map(Number);
  if (octets.some((part) => part < 0 || part > 255)) return true;
  const [a, b, c] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

const COMMON_CDN_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "unpkg.com",
  "ajax.googleapis.com",
  "static.cloudflareinsights.com",
  "cdn.shopify.com",
  "images.unsplash.com",
  "images.ctfassets.net",
  "cdn.sanity.io",
  "use.typekit.net",
  "p.typekit.net",
  "www.googletagmanager.com",
  "www.google-analytics.com"
]);

export function normalizeAllowedDomain(value) {
  const host = String(value ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (
    host.length > 253 ||
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
    !isSafePublicUrl("https://" + host)
  ) {
    throw new Error("Only valid public DNS hostnames can be added to the browser allowlist.");
  }
  return host;
}

export function isAllowedHost(value, allowedDomains = []) {
  const host = String(value ?? "").toLowerCase().replace(/\.$/, "");
  if (COMMON_CDN_HOSTS.has(host)) return true;
  return allowedDomains.some((domain) => {
    const allowed = String(domain).toLowerCase().replace(/\.$/, "");
    return host === allowed || host.endsWith("." + allowed);
  });
}

export function isSafePublicUrl(value) {
  let url;
  try {
    url = new URL(String(value));
  } catch {
    return false;
  }

  if (!["http:", "https:"].includes(url.protocol)) return false;
  if (url.username || url.password) return false;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) return false;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test") ||
    host === "metadata" ||
    host === "metadata.google.internal"
  ) return false;

  // Block IPv6 literals entirely; this avoids loopback, link-local and ULA bypasses.
  if (host.includes(":")) return false;
  // IP literals and single-label intranet names are deliberately blocked.
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false;
  if (!host.includes(".")) return false;
  if (isPrivateIPv4(host)) return false;

  return true;
}

export function isSensitiveField(meta = {}) {
  const type = String(meta.type || "").toLowerCase();
  const descriptor = [
    meta.name, meta.id, meta.autocomplete, meta.placeholder, meta.ariaLabel
  ].filter(Boolean).join(" ").toLowerCase().replace(/[_-]+/g, " ");

  if (["password", "hidden", "file", "email", "tel"].includes(type)) return true;
  return /\b(password|passcode|secret|token|otp|one[\s._-]*time[\s._-]*code|verification[\s._-]*code|credit[\s._-]*card|cc[\s._-]*number|cvv|cvc|ssn|social[\s._-]*security|bank|routing|account[\s._-]*number|email|phone|telephone)\b/i.test(descriptor);
}

export function isDangerousClick(meta = {}) {
  const type = String(meta.type || "").toLowerCase();
  const role = String(meta.role || "").toLowerCase();
  const label = [meta.text, meta.ariaLabel, meta.title].filter(Boolean).join(" ").trim();

  if (type === "submit" || role === "submit") return true;
  if (meta.href && /\b(delete|remove|logout|signout|unsubscribe|cancel|payment|checkout|purchase|transfer|publish|submit)\b/i.test(String(meta.href))) return true;
  return /\b(submit|pay|payment|purchase|buy now|add to cart|checkout|place order|delete|remove|send|transfer|publish|confirm|book now|sign in|log in|login|log out|logout|sign out|register|create account|subscribe|unsubscribe|cancel|save changes|update settings|apply changes|withdraw|place bid)\b/i.test(label);
}

export async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}