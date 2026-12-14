import { createClient } from "@supabase/supabase-js";

const MAX_MESSAGE = 8000;
const MAX_HISTORY = 24;
const SAFE_SECTION_TYPES = new Set([
  "announcement", "header", "hero", "rich_text", "image_text", "features",
  "gallery", "testimonials", "faq", "cta", "contact", "products", "footer"
]);
const CONTENT_KEYS = [
  "eyebrow", "heading", "body", "text", "description", "buttonLabel",
  "brand", "phone", "address", "hours", "mapUrl", "imageAlt", "items"
];

export function selectFreeModelCandidates(models, limit = 10) {
  if (!Array.isArray(models)) return [];
  const eligible = models.filter((model) => {
    const id = String(model?.id || "");
    const promptPrice = Number(model?.pricing?.prompt);
    const completionPrice = Number(model?.pricing?.completion);
    return id.endsWith(":free")
      && promptPrice === 0
      && completionPrice === 0
      && !/(embed|embedding|rerank|transcrib|audio|tts|image|video|toolcall)/i.test(id);
  });
  const rank = (model) => {
    const id = String(model?.id || "").toLowerCase();
    const context = Number(model?.context_length || 0);
    let score = 0;
    if (/(qwen.*coder|coder.*qwen|deepseek.*(v3|r1|coder)|codestral|devstral)/i.test(id)) score += 100;
    else if (/(qwen|deepseek|kimi|glm|mistral|nemotron)/i.test(id)) score += 80;
    else if (/(llama|gemma|phi)/i.test(id)) score += 65;
    else score += 40;
    if (context >= 64000) score += 12;
    else if (context >= 32000) score += 7;
    if (model?.top_provider?.is_moderated === false) score += 1;
    return score;
  };
  return eligible
    .sort((a, b) => rank(b) - rank(a) || String(a.id).localeCompare(String(b.id)))
    .slice(0, limit)
    .map((model) => model.id);
}

function safeText(value, max = 2000) {
  return typeof value === "string" ? value.replace(/\u0000/g, "").trim().slice(0, max) : "";
}

function safeSlug(value, fallback) {
  const slug = safeText(value, 80).toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return slug.length >= 2 ? slug : fallback;
}

function safeContent(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result = {};
  for (const key of CONTENT_KEYS) {
    const field = value[key];
    if (key === "items" && Array.isArray(field)) {
      result.items = field.slice(0, 12).map((item) => {
        if (typeof item === "string") return safeText(item, 240);
        if (!item || typeof item !== "object" || Array.isArray(item)) return "";
        return {
          title: safeText(item.title, 120),
          description: safeText(item.description, 300),
          label: safeText(item.label, 80)
        };
      }).filter(Boolean);
    } else if (typeof field === "string") {
      result[key] = safeText(field, key === "body" || key === "description" ? 1800 : 500);
    }
  }
  if (result.mapUrl && !/^https:\/\//i.test(result.mapUrl)) delete result.mapUrl;
  return result;
}

function safeStyle(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result = {};
  for (const key of ["backgroundColor", "textColor"]) {
    if (typeof value[key] === "string" && /^#[0-9a-f]{6}$/i.test(value[key])) result[key] = value[key];
  }
  return result;
}

export function sanitizeSitePatch(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.pages)) return null;
  const pages = value.pages.slice(0, 4).map((page, index) => {
    if (!page || typeof page !== "object") return null;
    const title = safeText(page.title, 100) || (index === 0 ? "Home" : `Page ${index + 1}`);
    const slug = index === 0 && (!page.slug || page.slug === "/")
      ? "home"
      : safeSlug(page.slug, safeSlug(title, `page-${index + 1}`));
    const sections = (Array.isArray(page.sections) ? page.sections : [])
      .slice(0, 10)
      .filter((section) => section && SAFE_SECTION_TYPES.has(section.type))
      .map((section, sectionIndex) => ({
        type: section.type,
        content: safeContent(section.content),
        style: safeStyle(section.style),
        sort_order: sectionIndex
      }));
    return {
      title,
      slug,
      seo: {
        title: safeText(page.seo?.title, 160) || title,
        description: safeText(page.seo?.description, 320)
      },
      sections
    };
  }).filter((page) => page && page.sections.length > 0);
  return pages.length ? { pages } : null;
}

export function parseAssistantPayload(raw) {
  const text = safeText(raw, 20000);
  const candidate = text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  try {
    const parsed = JSON.parse(candidate);
    return {
      reply: safeText(parsed.reply, 12000) || "I've prepared an update for your website.",
      contextSummary: safeText(parsed.contextSummary, 6000),
      taskState: parsed.taskState && typeof parsed.taskState === "object" && !Array.isArray(parsed.taskState) ? parsed.taskState : {},
      sitePatch: sanitizeSitePatch(parsed.sitePatch)
    };
  } catch {
    return { reply: text, contextSummary: "", taskState: {}, sitePatch: null };
  }
}

async function fetchJson(url, options, timeoutMs = 35000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverFreeModels() {
  try {
    const { response, data } = await fetchJson("https://openrouter.ai/api/v1/models", { method: "GET" }, 10000);
    if (!response.ok) return [];
    return selectFreeModelCandidates(data?.data, 10);
  } catch {
    return [];
  }
}

async function requestOpenRouter(apiKey, model, messages) {
  const { response, data } = await fetchJson("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://site.targetbud.com",
      "X-Title": "SiteForge"
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.35,
      max_tokens: 4500
    })
  });
  if (!response.ok) {
    const message = safeText(data?.error?.message || data?.message || response.statusText, 500);
    const error = new Error(message || "OpenRouter request failed");
    error.status = response.status;
    error.provider = safeText(data?.error?.metadata?.provider_name || data?.error?.metadata?.provider, 80);
    throw error;
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("The model returned an empty response.");
  return { content, model: data?.model || model, usage: data?.usage || null };
}

export function isAccountQuotaError(error) {
  if (error?.status === 402) return true;
  if (error?.status !== 429) return false;
  if (error.provider || /provider/i.test(error.message || "")) return false;
  return /daily free request limit|free request limit|daily limit|account quota|free plan quota|requests per day|account limit|insufficient credits|quota exceeded/i.test(error.message || "");
}

function buildSystemPrompt(session, active) {
  const summary = safeText(session.context_summary, 6000);
  const state = JSON.stringify(session.context_state || {}).slice(0, 8000);
  return [
    "You are SiteForge, a practical AI website designer and builder assistant.",
    "Return exactly one JSON object and no Markdown fences. Required keys: reply (string), contextSummary (string), taskState (object), sitePatch (object or null).",
    "When the user asks to create or change website content, return sitePatch with pages: [{title, slug, seo:{title,description}, sections:[{type,content,style}]}].",
    "Allowed section types: announcement, header, hero, rich_text, image_text, features, gallery, testimonials, faq, cta, contact, products, footer.",
    "Use plain text content only. Never generate HTML, JavaScript, scripts, event handlers, embeds, or executable code. Do not include raw HTML.",
    "Use only these content keys: eyebrow, heading, body, text, description, buttonLabel, brand, phone, address, hours, mapUrl, imageAlt, items. items may be short strings or objects with title, description, label.",
    "Use optional style keys backgroundColor and textColor with six-digit hex values only.",
    "For a first-time website build, create a complete multi-page website in one response, not just a home page. Choose 3 to 4 useful pages based on the business: usually Home, About, Services or Products/Menu, and Contact. For an online store use Home, Shop, About, Contact; for a restaurant use Home, Menu, Our Story, Contact. Do not add irrelevant pages.",
    "Give every page a deliberate structure with 4 to 7 useful sections, a clear hierarchy, persuasive but natural copy, strong calls to action, and a consistent visual direction. The home page must feel finished and premium, not like a wireframe or generic template.",
    "Create realistic, specific copy from the user's brief. Never invent factual claims, addresses, phone numbers, prices, awards, customer reviews, opening hours or business history. Where essential business facts are missing, use clearly editable prompts such as 'Add your phone number' rather than fabricated details.",
    "Use the first page as the main landing page. Add SEO title and description for every page. Use style colors consistently across sections and keep text readable with strong contrast.",
    "Limit the patch to 4 pages and 10 sections per page. When the user asks for a new site, default to the complete multi-page build described above; only make a single-page site if the user explicitly asks for one.",
    "Do not claim a change was applied. The user must review and click Apply design before it is saved.",
    "Keep contextSummary useful for another model to continue: site goal, decisions, completed work, pending work and next action. Keep it concise.",
    `Current website: ${safeText(active.name, 120)} (store id ${active.id}).`,
    summary ? `Previous handoff summary: ${summary}` : "No previous handoff summary exists.",
    `Saved task state: ${state}`
  ].join("\n");
}

export default async function handler(req, res, runtimeEnv = process.env) {
  if (req.method === "GET") {
    return res.status(200).json({
      provider: "OpenRouter",
      mode: "free-models-only",
      configured: Boolean(runtimeEnv.OPENROUTER_API_KEY),
      fallback: "Automatically retries other verified $0 :free models. Paid models are never selected."
    });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  const authHeader = req.headers.authorization || "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!accessToken) return res.status(401).json({ error: "Please sign in again to use SiteForge AI." });

  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
  const sessionId = safeText(body.sessionId, 80);
  const tenantId = safeText(body.tenantId, 80);
  const storeId = safeText(body.storeId, 80);
  const message = safeText(body.message, MAX_MESSAGE);
  if (!sessionId || !tenantId || !storeId || !message) {
    return res.status(400).json({ error: "A website, AI conversation and message are required." });
  }

  const supabaseUrl = runtimeEnv.VITE_SUPABASE_URL || runtimeEnv.SUPABASE_URL;
  const supabaseKey = runtimeEnv.VITE_SUPABASE_PUBLISHABLE_KEY || runtimeEnv.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return res.status(503).json({ error: "SiteForge database configuration is unavailable." });

  const db = createClient(supabaseUrl, supabaseKey, { global: { headers: { Authorization: authHeader } } });
  const { data: authData, error: authError } = await db.auth.getUser(accessToken);
  if (authError || !authData?.user) return res.status(401).json({ error: "Your session could not be verified. Please sign in again." });

  const { data: session, error: sessionError } = await db.from("siteforge_ai_sessions")
    .select("id,tenant_id,store_id,context_summary,context_state,status")
    .eq("id", sessionId).eq("tenant_id", tenantId).eq("store_id", storeId).maybeSingle();
  if (sessionError || !session || session.status !== "active") {
    return res.status(404).json({ error: "This AI conversation is unavailable for the selected website." });
  }

  const { data: active, error: storeError } = await db.from("stores")
    .select("id,name,tenant_id").eq("id", storeId).eq("tenant_id", tenantId).maybeSingle();
  if (storeError || !active) return res.status(404).json({ error: "The selected website could not be found." });

  const { data: history } = await db.from("siteforge_ai_messages")
    .select("role,content").eq("session_id", sessionId)
    .order("created_at", { ascending: false }).limit(MAX_HISTORY);
  const messages = [
    { role: "system", content: buildSystemPrompt(session, active) },
    ...(history || []).reverse().filter((item) => ["user", "assistant"].includes(item.role))
      .map((item) => ({ role: item.role, content: safeText(item.content, 5000) })),
    { role: "user", content: message }
  ];

  const { error: insertUserError } = await db.from("siteforge_ai_messages").insert({
    session_id: sessionId, tenant_id: tenantId, store_id: storeId,
    role: "user", content: message, status: "complete"
  });
  if (insertUserError) return res.status(403).json({ error: "Your message could not be saved. Check your website editing permissions." });

  const now = new Date().toISOString();
  await db.from("siteforge_ai_sessions").update({ last_message_at: now, updated_at: now }).eq("id", sessionId);

  const apiKey = runtimeEnv.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Your message is saved, but the free AI provider is not connected yet. The SiteForge AI provider is not configured yet. Please try again later.",
      saved: true,
      code: "AI_PROVIDER_NOT_CONFIGURED"
    });
  }

  const attempts = [];
  const discoveredModels = await discoverFreeModels();
  const modelQueue = [...new Set([...discoveredModels, "openrouter/free"])];
  let result = null;
  let lastError = null;
  for (const model of modelQueue) {
    try {
      result = await requestOpenRouter(apiKey, model, messages);
      attempts.push({ model: result.model, status: "success" });
      break;
    } catch (error) {
      lastError = error;
      attempts.push({ model, status: "failed", reason: safeText(error.message, 240), httpStatus: error.status || null });
      if (isAccountQuotaError(error)) break;
    }
  }

  if (!result && !isAccountQuotaError(lastError)) {
    const fallbackModels = await discoverFreeModels();
    for (const model of fallbackModels) {
      if (attempts.some((attempt) => attempt.model === model)) continue;
      try {
        result = await requestOpenRouter(apiKey, model, messages);
        attempts.push({ model: result.model, status: "success" });
        break;
      } catch (error) {
        lastError = error;
        attempts.push({ model, status: "failed", reason: safeText(error.message, 240), httpStatus: error.status || null });
        if (isAccountQuotaError(error)) break;
      }
    }
  }

  if (!result) {
    const { error: sessionUpdateError } = await db.from("siteforge_ai_sessions").update({
      context_state: {
        ...(session.context_state || {}),
        providerAttempts: attempts,
        nextAction: "Retry when a free model becomes available. The saved conversation is ready to resume."
      },
      updated_at: new Date().toISOString()
    }).eq("id", sessionId);
    return res.status(503).json({
      error: isAccountQuotaError(lastError)
        ? "The OpenRouter free quota is exhausted or temporarily rate-limited. Your message and conversation context are saved; retry later and SiteForge will resume from here."
        : "All currently available free models are busy. Your message and conversation context are saved; retry shortly to continue.",
      saved: true,
      attempts,
      code: "FREE_MODELS_UNAVAILABLE"
    });
  }

  const payload = parseAssistantPayload(result.content);
  const contextSummary = payload.contextSummary || safeText(session.context_summary, 6000) || `Website ${active.name}: ${message.slice(0, 400)}`;
  const contextState = {
    ...(session.context_state || {}),
    taskState: payload.taskState,
    pendingSitePatch: payload.sitePatch,
    providerAttempts: attempts,
    lastProvider: "OpenRouter",
    lastModel: result.model,
    checkpointAt: now,
    nextAction: payload.sitePatch ? "Review the proposed website design and apply it when ready." : "Continue the conversation with the saved context."
  };

  const { error: assistantInsertError } = await db.from("siteforge_ai_messages").insert({
    session_id: sessionId, tenant_id: tenantId, store_id: storeId,
    role: "assistant", content: payload.reply, provider: "OpenRouter", model: result.model,
    status: "complete",
    metadata: { sitePatch: payload.sitePatch, attempts, taskState: payload.taskState, contextSummary }
  });
  if (assistantInsertError) return res.status(500).json({ error: "The AI reply was generated but could not be saved. Your prompt remains in the conversation." });

  const { error: updateError } = await db.from("siteforge_ai_sessions").update({
    ...(session.context_summary ? {} : { title: safeText(message, 100) || "AI website build" }),
    context_summary: contextSummary,
    context_state: contextState,
    last_message_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }).eq("id", sessionId);
  if (updateError) return res.status(500).json({ error: "The reply was saved, but the context checkpoint could not be updated." });

  return res.status(200).json({
    reply: payload.reply,
    provider: "OpenRouter",
    model: result.model,
    attempts,
    sitePatch: payload.sitePatch,
    contextSummary
  });
}
