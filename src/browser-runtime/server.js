import http from "node:http";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { chromium } from "playwright";

const PORT = Number(process.env.PORT || 8787);
const TOKEN = process.env.BROWSER_RUNTIME_TOKEN;
const MAX_SESSIONS = Math.max(1, Number(process.env.MAX_SESSIONS || 3));
const IDLE_MS = Math.max(15000, Number(process.env.SESSION_IDLE_MS || 60000));
const sessions = new Map();
const usedNonces = new Map();
const IDENTITY_SECRET = process.env.TARGETBUD_IDENTITY_SECRET;
if (!IDENTITY_SECRET || IDENTITY_SECRET.length < 32) throw new Error("TARGETBUD_IDENTITY_SECRET must be set to at least 32 characters.");

function verifyWorkerRequest(req, rawBody, pathname) {
  const user = String(req.headers["x-targetbud-user"] || "");
  const timestamp = String(req.headers["x-targetbud-timestamp"] || "");
  const nonce = String(req.headers["x-targetbud-nonce"] || "");
  const signature = String(req.headers["x-targetbud-signature"] || "");
  if (!user || user.length > 128 || !/^\\d{13}$/.test(timestamp) || Math.abs(Date.now() - Number(timestamp)) > 60000 || !/^[a-f0-9]{32}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const key = createHash("sha256").update(user).digest("hex");
  if (pathname !== "/session/" + key) return false;
  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  const canonical = user + "\\n" + ["POST", pathname, timestamp, nonce, bodyHash].join("\\n");
  const expected = createHmac("sha256", IDENTITY_SECRET).update(canonical).digest();
  let supplied; try { supplied = Buffer.from(signature, "hex"); } catch { return false; }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  const replayKey = user + ":" + nonce;
  if (usedNonces.has(replayKey)) return false;
  usedNonces.set(replayKey, Date.now());
  if (usedNonces.size > 10000) for (const [k, t] of usedNonces) if (Date.now() - t > 120000) usedNonces.delete(k);
  return true;
}

if (!TOKEN || TOKEN.length < 32) {
  throw new Error("BROWSER_RUNTIME_TOKEN must be set to at least 32 characters.");
}

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

function safePublicUrl(value) {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") ||
        h === "metadata.google.internal" || /^\d{1,3}(\.\d{1,3}){3}$/.test(h) ||
        h.includes(":")) return false;
    return !/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
  } catch { return false; }
}

function safeSelector(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 500) throw new Error("A valid selector (max 500 characters) is required.");
  return value;
}

async function bodyOf(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) throw new Error("Request body too large.");
  }
  return raw ? JSON.parse(raw) : {};
}

async function getSession(key) {
  let s = sessions.get(key);
  if (s && s.browser.isConnected()) {
    s.touched = Date.now();
    return s;
  }
  if (sessions.size >= MAX_SESSIONS) throw new Error("Browser capacity reached. Close an idle session or increase MAX_SESSIONS.");
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext();
  const page = await context.newPage();
  s = { browser, context, page, touched: Date.now(), domains: new Set() };
  sessions.set(key, s);
  browser.on("disconnected", () => sessions.delete(key));
  return s;
}

async function action(key, data) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("Invalid session key.");
  if (data.action === "close") {
    const old = sessions.get(key);
    if (old) { await old.browser.close().catch(() => {}); sessions.delete(key); }
    return { closed: Boolean(old) };
  }
  if (data.action === "status") {
    const s = sessions.get(key);
    return { active: Boolean(s?.browser.isConnected()), lastUrl: s?.page.url() || null, maxConcurrentSessions: MAX_SESSIONS };
  }
  if (data.action === "usage") {
    return { activeSessions: sessions.size, maxConcurrentSessions: MAX_SESSIONS, idleTimeoutMs: IDLE_MS };
  }
  const s = await getSession(key);
  const page = s.page;
  if (data.action === "navigate") {
    if (!safePublicUrl(data.url)) throw new Error("Only public HTTP/HTTPS destinations are allowed.");
    const host = new URL(data.url).hostname;
    if (s.domains.size && ![...s.domains].some(d => host === d || host.endsWith("." + d))) throw new Error("Domain is not allowed. Add it first.");
    s.domains.add(host);
    await page.goto(data.url, { waitUntil: "domcontentloaded", timeout: 25000 });
    return { url: page.url(), title: await page.title() };
  }
  if (data.action === "allow_domains") {
    const domains = Array.isArray(data.domains) ? data.domains : [];
    for (const d of domains) {
      const host = String(d).toLowerCase().trim();
      if (!/^(?=.{1,253}$)[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || host.includes("..")) throw new Error("Invalid public DNS domain.");
      s.domains.add(host);
    }
    return { allowedDomains: [...s.domains] };
  }
  if (data.action === "snapshot") {
    const [title, url, text, elements] = await Promise.all([
      page.title(), page.url(),
      page.locator("body").innerText({ timeout: 8000 }).catch(() => ""),
      page.locator("a,button,input,textarea,select,[role='button']").evaluateAll(nodes => nodes.slice(0,100).map(n => ({
        tag:n.tagName.toLowerCase(), type:n.getAttribute("type")||"", role:n.getAttribute("role")||"",
        text:(n.innerText||n.getAttribute("aria-label")||n.getAttribute("placeholder")||"").trim().slice(0,120),
        ariaLabel:n.getAttribute("aria-label")||"", placeholder:n.getAttribute("placeholder")||"",
        href:n.tagName==="A"?n.href:"", disabled:Boolean(n.disabled)
      }))).catch(() => [])
    ]);
    return { title, url, text: text.slice(0,12000), elements };
  }
  if (data.action === "screenshot") return { mimeType:"image/png", base64:(await page.screenshot({type:"png"})).toString("base64"), url:page.url() };
  if (data.action === "click") {
    const selector = safeSelector(data.selector);
    const target = page.locator(selector).first();
    const meta = await target.evaluate(n => ({tag:n.tagName.toLowerCase(),type:n.getAttribute("type")||"",text:(n.innerText||n.value||"").trim(),ariaLabel:n.getAttribute("aria-label")||"",href:n.tagName==="A"?n.href:""}));
    if (/submit|delete|remove|purchase|buy|pay|publish|send|logout|sign out/i.test([meta.text,meta.ariaLabel,meta.type].join(" "))) throw new Error("Potentially destructive or account-changing click blocked.");
    if (meta.href && meta.href !== "#" && !safePublicUrl(meta.href)) throw new Error("Unsafe link destination blocked.");
    await target.click({timeout:10000});
    return {clicked:meta.text||meta.ariaLabel||selector,url:page.url(),title:await page.title()};
  }
  if (data.action === "fill") {
    const selector = safeSelector(data.selector), value = String(data.value ?? "");
    if (value.length > 2000) throw new Error("Value too long.");
    const target = page.locator(selector).first();
    const meta = await target.evaluate(n => ({type:n.getAttribute("type")||"",name:n.getAttribute("name")||"",id:n.id||"",autocomplete:n.getAttribute("autocomplete")||"",placeholder:n.getAttribute("placeholder")||"",ariaLabel:n.getAttribute("aria-label")||""}));
    if (/password|email|tel|phone|otp|one-time|payment|card|secret|token/i.test(Object.values(meta).join(" "))) throw new Error("Sensitive fields are blocked.");
    await target.fill(value,{timeout:10000});
    return {filled:selector,characters:value.length};
  }
  if (data.action === "press") {
    const selector = safeSelector(data.selector), key = String(data.key||"");
    if (!["Tab","Escape","ArrowDown","ArrowUp","ArrowLeft","ArrowRight","Home","End","PageDown","PageUp","Enter"].includes(key)) throw new Error("Key not allowed.");
    const target = page.locator(selector).first();
    const meta = await target.evaluate(n => ({tag:n.tagName.toLowerCase(),type:n.getAttribute("type")||""}));
    if (key === "Enter" && !(meta.tag === "input" && meta.type === "search")) throw new Error("Enter is only allowed in a search input.");
    await target.press(key,{timeout:10000});
    return {pressed:key,selector};
  }
  throw new Error("Unknown browser action.");
}

const server = http.createServer(async (req,res) => {
  if (req.method === "GET" && req.url === "/health") return json(res,200,{ok:true,service:"TargetBud self-hosted Playwright runtime",provider:"local-playwright"});
  if (req.headers.authorization !== "Bearer " + TOKEN) return json(res,401,{error:"Unauthorized"});
  if (req.method !== "POST" || !/^\\/session\\/[a-f0-9]{64}$/.test(req.url || "")) return json(res,404,{error:"Not found"});
  try {
    const data = await bodyOf(req);
    if (!verifyWorkerRequest(req, JSON.stringify(data), req.url)) return json(res,401,{error:"Invalid or replayed Worker signature."});
    const key = req.url.split("/")[2];
    return json(res,200,{ok:true,result:await action(key,data)});
  } catch (error) { return json(res,400,{ok:false,error:error instanceof Error?error.message:String(error)}); }
});

const cleanup = setInterval(async () => {
  const now = Date.now();
  for (const [key,s] of sessions) if (now-s.touched > IDLE_MS) {
    await s.browser.close().catch(()=>{});
    sessions.delete(key);
  }
}, 10000);
cleanup.unref();
server.listen(PORT,"0.0.0.0",()=>process.stdout.write("TargetBud browser runtime listening on "+PORT+"\n"));
