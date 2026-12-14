import { acquire, connect } from "@cloudflare/playwright";
import { DurableObject } from "cloudflare:workers";
import {
  isAllowedHost,
  isDangerousClick,
  isSafePublicUrl,
  isSensitiveField,
  normalizeAllowedDomain
} from "./security.js";

function asError(error) {
  return error instanceof Error ? error.message : String(error);
}

function toBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export class BrowserSession extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.actionQueue = Promise.resolve();
  }

  async fetch(request) {
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ ok: false, error: "Invalid JSON request." }, { status: 400 });
    }

    const run = () => this.runAction(String(body.action || ""), body.args || {});
    const pending = this.actionQueue.then(run, run);
    this.actionQueue = pending.catch(() => {});
    try {
      const result = await pending;
      return Response.json({ ok: true, result });
    } catch (error) {
      return Response.json({ ok: false, error: asError(error) }, { status: 400 });
    }
  }

  async withPage(callback, initialUrl = "") {
    let allowedDomains = await this.ctx.storage.get("allowedDomains") || [];
    let sessionId = await this.ctx.storage.get("sessionId");
    let browser = null;

    if (!allowedDomains.length && initialUrl) {
      const initialHost = new URL(initialUrl).hostname;
      allowedDomains = [normalizeAllowedDomain(initialHost)];
      await this.ctx.storage.put("allowedDomains", allowedDomains);
    }
    if (!allowedDomains.length) {
      throw new Error("No browser session is open. Call browser_navigate first.");
    }
    if (initialUrl && !isAllowedHost(new URL(initialUrl).hostname, allowedDomains)) {
      throw new Error("This domain is not allowed yet. Call browser_add_domains with the public hostname first.");
    }

    if (sessionId) {
      try {
        browser = await connect(this.env.BROWSER, sessionId);
      } catch {
        await this.ctx.storage.delete("sessionId");
        sessionId = null;
      }
    }

    if (!browser) {
      const browserDomains = allowedDomains.flatMap((domain) => [domain, "*." + domain]);
      const acquired = await acquire(this.env.BROWSER, {
        keepAlive: 60000,
        guardrails: {
          allowedDomains: browserDomains.slice(0, 50),
          allowedDomainSets: ["common-cdns"]
        }
      });
      sessionId = acquired.sessionId;
      await this.ctx.storage.put("sessionId", sessionId);
      browser = await connect(this.env.BROWSER, sessionId);
    }

    try {
      const contexts = browser.contexts();
      const context = contexts[0] || await browser.newContext();
      await context.unroute("**/*").catch(() => {});
      await context.route("**/*", async (route) => {
        const requestUrl = route.request().url();
        let allowed = false;
        try {
          const parsed = new URL(requestUrl);
          allowed = isSafePublicUrl(requestUrl) && isAllowedHost(parsed.hostname, allowedDomains);
        } catch {
          allowed = false;
        }
        if (allowed) {
          await route.continue();
        } else {
          await route.abort("blockedbyclient");
        }
      });

      const pages = context.pages();
      const page = pages[0] || await context.newPage();
      if (page.url() === "about:blank") {
        const lastUrl = await this.ctx.storage.get("lastUrl");
        if (lastUrl && isSafePublicUrl(lastUrl) && isAllowedHost(new URL(lastUrl).hostname, allowedDomains)) {
          await page.goto(lastUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
        }
      }
      return await callback({ browser, context, page, sessionId });
    } finally {
      // This disconnects the Playwright client but deliberately preserves the
      // Browser Run session so the next MCP call can continue in the same tab.
      await browser.close().catch(() => {});
    }
  }

  async runAction(action, args) {
    if (action === "status") {
      const sessionId = await this.ctx.storage.get("sessionId");
      const lastUrl = await this.ctx.storage.get("lastUrl");
      if (!sessionId) return { active: false, lastUrl: lastUrl || null };
      const session = await this.env.BROWSER.getSession(sessionId).catch(() => null);
      return {
        active: Boolean(session),
        lastUrl: lastUrl || null,
        expiresAfterIdleMs: 60000
      };
    }

    if (action === "allow_domains") {
      const requested = Array.isArray(args.domains) ? args.domains : [];
      const normalized = requested.map(normalizeAllowedDomain);
      const current = await this.ctx.storage.get("allowedDomains") || [];
      const merged = [...new Set([...current, ...normalized])];
      if (merged.length > 20) throw new Error("A browser session can allow at most 20 site domains.");
      const lastUrl = await this.ctx.storage.get("lastUrl");
      const oldSessionId = await this.ctx.storage.get("sessionId");
      if (oldSessionId) await this.env.BROWSER.closeSession(oldSessionId).catch(() => {});
      await this.ctx.storage.delete("sessionId");
      await this.ctx.storage.put("allowedDomains", merged);
      let restored = null;
      if (lastUrl && isSafePublicUrl(lastUrl) && isAllowedHost(new URL(lastUrl).hostname, merged)) {
        restored = await this.withPage(async ({ page }) => {
          await page.goto(lastUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
          await this.ctx.storage.put("lastUrl", page.url());
          return { url: page.url(), title: await page.title() };
        }, lastUrl);
      }
      return { allowedDomains: merged, sessionReset: Boolean(oldSessionId), restored };
    }

    if (action === "close") {
      const sessionId = await this.ctx.storage.get("sessionId");
      if (sessionId) {
        await this.env.BROWSER.closeSession(sessionId).catch(() => {});
      }
      await this.ctx.storage.delete("sessionId");
      await this.ctx.storage.delete("lastUrl");
      return { closed: Boolean(sessionId), allowedDomains: await this.ctx.storage.get("allowedDomains") || [] };
    }

    if (action === "usage") {
      const limits = await this.env.BROWSER.limits();
      return {
        activeSessions: limits.activeSessions?.length ?? null,
        maxConcurrentSessions: limits.maxConcurrentSessions ?? null,
        allowedBrowserAcquisitions: limits.allowedBrowserAcquisitions ?? null,
        timeUntilNextAllowedAcquisitionMs: limits.timeUntilNextAllowedBrowserAcquisition ?? null
      };
    }

    if (action === "live_view") {
      const sessionId = await this.ctx.storage.get("sessionId");
      if (!sessionId) throw new Error("No browser session is open. Navigate to a website first.");
      const targets = await this.env.BROWSER.devtools.listTargets(sessionId, {
        liveViewUrlExpiresInMs: 300000
      });
      const target = targets.find((item) => item.type === "page");
      if (!target) throw new Error("No active browser tab was found.");
      const view = await this.env.BROWSER.getLiveView(sessionId, {
        targetId: target.id,
        mode: "tab"
      });
      return {
        url: view.url || view.devtoolsFrontendUrl || view.liveViewUrl,
        expiresInSeconds: 300
      };
    }

    return this.withPage(async ({ page }) => {
      if (action === "navigate") {
        const url = String(args.url || "");
        if (!isSafePublicUrl(url)) {
          throw new Error("Only public HTTP and HTTPS websites are allowed. Local, private and credential-bearing URLs are blocked.");
        }
        if (await this.ctx.storage.get("sessionId")) {
          const allowed = await this.ctx.storage.get("allowedDomains") || [];
          if (!isAllowedHost(new URL(url).hostname, allowed)) {
            throw new Error("This domain is not allowed yet. Call browser_add_domains with the public hostname first.");
          }
        }
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
        await this.ctx.storage.put("lastUrl", page.url());
        return { url: page.url(), title: await page.title() };
      }

      if (action === "snapshot") {
        const [title, url, text, elements] = await Promise.all([
          page.title(),
          page.url(),
          page.locator("body").innerText({ timeout: 8000 }).catch(() => ""),
          page.locator("a,button,input,textarea,select,[role='button']").evaluateAll((nodes) =>
            nodes.slice(0, 100).map((node) => ({
              tag: node.tagName.toLowerCase(),
              type: node.getAttribute("type") || "",
              role: node.getAttribute("role") || "",
              text: (node.innerText || node.getAttribute("aria-label") || node.getAttribute("placeholder") || "").trim().slice(0, 120),
              ariaLabel: node.getAttribute("aria-label") || "",
              placeholder: node.getAttribute("placeholder") || "",
              href: node.tagName === "A" ? node.href : "",
              disabled: Boolean(node.disabled)
            }))
          ).catch(() => [])
        ]);
        return { title, url, text: text.slice(0, 12000), elements };
      }

      if (action === "click") {
        const selector = String(args.selector || "");
        if (!selector || selector.length > 500) throw new Error("Provide a CSS or Playwright text selector (maximum 500 characters).");
        const target = page.locator(selector).first();
        const meta = await target.evaluate((node) => ({
          tag: node.tagName.toLowerCase(),
          type: node.getAttribute("type") || "",
          role: node.getAttribute("role") || "",
          text: (node.innerText || node.value || "").trim().slice(0, 180),
          ariaLabel: node.getAttribute("aria-label") || "",
          title: node.getAttribute("title") || "",
          href: node.tagName === "A" ? node.href : ""
        }));
        if (isDangerousClick(meta)) {
          throw new Error("This action is blocked because it may submit, publish, purchase, delete, send or change account access. Use the Live View link for a manually approved action.");
        }
        if (meta.href && !meta.href.startsWith("#") && !isSafePublicUrl(meta.href)) {
          throw new Error("This link target is not a permitted public HTTP or HTTPS URL.");
        }
        await target.click({ timeout: 10000 });
        await page.waitForTimeout(250).catch(() => {});
        await this.ctx.storage.put("lastUrl", page.url());
        return { clicked: meta.text || meta.ariaLabel || selector, url: page.url(), title: await page.title() };
      }

      if (action === "fill") {
        const selector = String(args.selector || "");
        const value = String(args.value ?? "");
        if (!selector || selector.length > 500) throw new Error("Provide a CSS or Playwright text selector (maximum 500 characters).");
        if (value.length > 2000) throw new Error("Text value is too long (maximum 2,000 characters).");
        const target = page.locator(selector).first();
        const meta = await target.evaluate((node) => ({
          tag: node.tagName.toLowerCase(),
          type: node.getAttribute("type") || "",
          name: node.getAttribute("name") || "",
          id: node.id || "",
          autocomplete: node.getAttribute("autocomplete") || "",
          placeholder: node.getAttribute("placeholder") || "",
          ariaLabel: node.getAttribute("aria-label") || ""
        }));
        if (isSensitiveField(meta)) {
          throw new Error("Sensitive fields such as passwords, email, phone, payment, verification and secret inputs cannot be filled by this MCP. Use Live View for manual entry.");
        }
        await target.fill(value, { timeout: 10000 });
        return { filled: selector, characters: value.length };
      }

      if (action === "press") {
        const selector = String(args.selector || "");
        const key = String(args.key || "");
        const allowed = new Set(["Tab", "Escape", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End", "PageDown", "PageUp", "Enter"]);
        if (!selector || selector.length > 500) throw new Error("Provide a CSS or Playwright text selector (maximum 500 characters).");
        if (!allowed.has(key)) throw new Error("That key is not allowed. Use navigation keys or Enter in a search field.");
        const target = page.locator(selector).first();
        const meta = await target.evaluate((node) => ({
          tag: node.tagName.toLowerCase(),
          type: node.getAttribute("type") || "",
          name: node.getAttribute("name") || "",
          autocomplete: node.getAttribute("autocomplete") || ""
        }));
        if (key === "Enter" && !(meta.tag === "input" && meta.type === "search")) {
          throw new Error("Enter is only allowed in a search input so this tool cannot submit a form.");
        }
        await target.press(key, { timeout: 10000 });
        return { pressed: key, selector };
      }

      if (action === "screenshot") {
        const bytes = await page.screenshot({ type: "png", fullPage: false });
        return { mimeType: "image/png", base64: toBase64(bytes), url: page.url() };
      }

      throw new Error("Unknown browser action.");
    }, action === "navigate" ? String(args.url || "") : "");
  }
}