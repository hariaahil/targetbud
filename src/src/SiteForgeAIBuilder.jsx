import React, { useEffect, useState } from "react";

const SECTION_TYPES = new Set([
  "announcement", "header", "hero", "rich_text", "image_text", "features",
  "gallery", "testimonials", "faq", "cta", "contact", "products", "footer"
]);

export default function SiteForgeAIBuilder({ db, active, initialPrompt = "", onInitialPromptHandled, onApplied }) {
  const [sessions, setSessions] = useState([]);
  const [currentId, setCurrentId] = useState("");
  const [messages, setMessages] = useState([]);
  const [prompt, setPrompt] = useState("");
  const [pendingPatch, setPendingPatch] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [providerReady, setProviderReady] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [initialPromptHandled, setInitialPromptHandled] = useState(false);

  const currentSession = sessions.find((item) => item.id === currentId) || null;

  async function createSession({ carryContext = false } = {}) {
    const source = currentSession;
    const { data, error: createError } = await db.from("siteforge_ai_sessions").insert({
      tenant_id: active.tenant_id,
      store_id: active.id,
      title: carryContext ? `Continue: ${active.name}` : `AI build: ${active.name}`,
      context_summary: carryContext ? (source?.context_summary || "") : "",
      context_state: carryContext ? (source?.context_state || {}) : {}
    }).select("id,tenant_id,store_id,title,context_summary,context_state,status,last_message_at").single();
    if (createError) throw createError;
    setSessions((previous) => [data, ...previous]);
    setCurrentId(data.id);
    setMessages([]);
    setPendingPatch(data.context_state?.pendingSitePatch || null);
    setError("");
    return data;
  }

  async function loadSessions() {
    setCurrentId("");
    setMessages([]);
    setPendingPatch(null);
    setLoading(true);
    setError("");
    try {
      const { data, error: loadError } = await db.from("siteforge_ai_sessions")
        .select("id,tenant_id,store_id,title,context_summary,context_state,status,last_message_at")
        .eq("tenant_id", active.tenant_id).eq("store_id", active.id)
        .order("last_message_at", { ascending: false });
      if (loadError) throw loadError;
      const list = data || [];
      setSessions(list);
      if (list.length) {
        const selected = list[0];
        setCurrentId(selected.id);
        setPendingPatch(selected.context_state?.pendingSitePatch || null);
      } else {
        const created = await createSession();
        setCurrentId(created.id);
      }
    } catch (loadError) {
      setError(loadError.message || "Could not load AI conversations.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMessages(sessionId) {
    if (!sessionId) return;
    const { data, error: loadError } = await db.from("siteforge_ai_messages")
      .select("id,role,content,provider,model,metadata,created_at")
      .eq("session_id", sessionId).order("created_at", { ascending: true }).limit(100);
    if (loadError) {
      setError(loadError.message || "Could not load conversation history.");
      return;
    }
    const list = data || [];
    setMessages(list);
    const lastAssistant = [...list].reverse().find((item) => item.role === "assistant");
    setPendingPatch(lastAssistant?.metadata?.sitePatch || currentSession?.context_state?.pendingSitePatch || null);
  }

  useEffect(() => {
    let live = true;
    (async () => {
      await loadSessions();
      if (!live) return;
    })();
    fetch("/api/siteforge-ai").then((response) => response.json()).then((data) => {
      if (live) setProviderReady(Boolean(data.configured));
    }).catch(() => {
      if (live) setProviderReady(false);
    });
    return () => { live = false; };
  }, [db, active.id, active.tenant_id]);

  useEffect(() => {
    if (currentId) loadMessages(currentId);
  }, [currentId]);

  useEffect(() => {
    if (!initialPrompt || initialPromptHandled || !currentId || providerReady === null) return;
    setInitialPromptHandled(true);
    onInitialPromptHandled?.();
    if (providerReady) {
      sendMessage(null, initialPrompt);
    } else {
      setPrompt(initialPrompt);
    }
  }, [initialPrompt, initialPromptHandled, currentId, providerReady]);

  async function sendMessage(event, overrideText) {
    event?.preventDefault();
    const text = (overrideText ?? prompt).trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    try {
      let session = currentSession;
      if (!session) session = await createSession();
      const { data: auth } = await db.auth.getSession();
      const token = auth?.session?.access_token;
      if (!token) throw new Error("Please sign in again to continue.");
      const response = await fetch("/api/siteforge-ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          sessionId: session.id,
          tenantId: active.tenant_id,
          storeId: active.id,
          message: text
        })
      });
      const data = await response.json().catch(() => ({}));
      setPrompt("");
      await loadMessages(session.id);
      if (!response.ok) {
        setError(data.error || "The free AI model is temporarily unavailable.");
        return;
      }
      if (data.sitePatch) setPendingPatch(data.sitePatch);
      setSessions((previous) => previous.map((item) => item.id === session.id ? {
        ...item,
        context_summary: data.contextSummary || item.context_summary,
        context_state: { ...(item.context_state || {}), pendingSitePatch: data.sitePatch || null },
        last_message_at: new Date().toISOString()
      } : item));
    } catch (sendError) {
      setError(sendError.message || "Could not send your message.");
    } finally {
      setBusy(false);
    }
  }

  async function applyDesign() {
    if (!pendingPatch?.pages?.length || applying) return;
    const accepted = window.confirm(
      "Apply this AI design to your draft website? Existing sections on matching pages will be hidden (not deleted), and the new sections will be added. Your site will not be published."
    );
    if (!accepted) return;
    setApplying(true);
    setError("");
    try {
      for (const [pageIndex, pageDraft] of pendingPatch.pages.entries()) {
        const slug = String(pageDraft.slug || "home").toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 60) || "home";
        const { data: existing, error: pageLookupError } = await db.from("site_pages")
          .select("id,slug").eq("tenant_id", active.tenant_id).eq("store_id", active.id).eq("slug", slug).maybeSingle();
        if (pageLookupError) throw pageLookupError;
        let pageId = existing?.id;
        const pageValues = {
          title: String(pageDraft.title || "Home").slice(0, 120),
          seo: pageDraft.seo || {},
          status: "draft",
          sort_order: pageIndex,
          updated_at: new Date().toISOString()
        };
        if (pageId) {
          const { error: pageUpdateError } = await db.from("site_pages").update(pageValues)
            .eq("id", pageId).eq("tenant_id", active.tenant_id).eq("store_id", active.id);
          if (pageUpdateError) throw pageUpdateError;
        } else {
          const { data: inserted, error: pageInsertError } = await db.from("site_pages").insert({
            ...pageValues, tenant_id: active.tenant_id, store_id: active.id, slug
          }).select("id").single();
          if (pageInsertError) throw pageInsertError;
          pageId = inserted.id;
        }
        const { error: hideError } = await db.from("site_page_sections").update({ is_visible: false })
          .eq("page_id", pageId).eq("tenant_id", active.tenant_id).eq("store_id", active.id);
        if (hideError) throw hideError;
        const sections = (pageDraft.sections || []).filter((section) => SECTION_TYPES.has(section.type)).slice(0, 10);
        if (sections.length) {
          const rows = sections.map((section, index) => ({
            tenant_id: active.tenant_id,
            store_id: active.id,
            page_id: pageId,
            section_type: section.type,
            content: section.content || {},
            style: section.style || {},
            sort_order: index,
            is_visible: true
          }));
          const { error: sectionError } = await db.from("site_page_sections").insert(rows);
          if (sectionError) throw sectionError;
        }
      }
      const state = currentSession?.context_state || {};
      if (currentId) {
        const { error: checkpointError } = await db.from("siteforge_ai_sessions").update({
          context_state: { ...state, pendingSitePatch: null, lastAppliedAt: new Date().toISOString() },
          updated_at: new Date().toISOString()
        }).eq("id", currentId).eq("tenant_id", active.tenant_id).eq("store_id", active.id);
        if (checkpointError) throw checkpointError;
      }
      setPendingPatch(null);
      await onApplied?.();
    } catch (applyError) {
      setError(`The design could not be fully applied: ${applyError.message || "unknown error"}`);
    } finally {
      setApplying(false);
    }
  }

  return (
    <section className="sf-ai-panel sf-ai-qwen" aria-label="SiteForge AI website assistant">
      <style>{`
        .sf-ai-qwen{--ai-ink:#e8edf5;--ai-muted:#9aa8bb;--ai-line:rgba(148,163,184,.17);background:#101722;color:var(--ai-ink);border:1px solid var(--ai-line);border-radius:22px;overflow:hidden;box-shadow:0 24px 70px rgba(2,8,23,.24);font-family:Inter,ui-sans-serif,system-ui,sans-serif}
        .sf-ai-qwen *{box-sizing:border-box}.sf-ai-qwen .sf-ai-heading{padding:22px 26px;border-bottom:1px solid var(--ai-line);display:flex;align-items:center;justify-content:space-between;background:linear-gradient(115deg,#172333,#101722)}
        .sf-ai-qwen .sf-ai-kicker{font-size:10px;letter-spacing:.18em;color:#a3e635;font-weight:800}.sf-ai-qwen h2{font-size:20px;margin:7px 0 4px;color:#f8fafc}.sf-ai-qwen .sf-ai-heading p{margin:0;color:var(--ai-muted);font-size:13px}
        .sf-ai-qwen .sf-ai-free-label{border:1px solid rgba(163,230,53,.35);color:#c4f078;background:rgba(163,230,53,.08);padding:7px 11px;border-radius:999px;font-size:11px}
        .sf-ai-qwen .sf-ai-collapse,.sf-ai-qwen .sf-ai-toolbar button{background:#1c2939;border:1px solid var(--ai-line);color:#dce5f1;border-radius:10px;padding:9px 12px;font-size:12px}
        .sf-ai-qwen .sf-ai-toolbar{display:flex;gap:9px;align-items:center;padding:13px 22px;border-bottom:1px solid var(--ai-line);background:#121d2a}
        .sf-ai-qwen .sf-ai-toolbar select{background:#1b2939;color:#e8edf5;border:1px solid var(--ai-line);border-radius:9px;padding:9px 12px;min-width:180px}
        .sf-ai-qwen .sf-ai-status{margin:14px 24px 0;padding:9px 12px;border:1px solid var(--ai-line);border-radius:10px;color:#aebdd0;background:rgba(30,45,63,.55);font-size:12px}
        .sf-ai-qwen .sf-ai-messages{min-height:340px;max-height:560px;overflow:auto;padding:24px clamp(16px,5vw,64px);display:flex;flex-direction:column;gap:18px;background:radial-gradient(ellipse at 50% 0%,rgba(59,130,246,.07),transparent 55%),#101722}
        .sf-ai-qwen .sf-ai-empty{margin:auto;text-align:center;color:#9aabc0;max-width:460px;line-height:1.7}
        .sf-ai-qwen .sf-ai-message{max-width:min(820px,92%);padding:15px 18px;border:1px solid var(--ai-line);border-radius:15px;background:#172333;align-self:flex-start;line-height:1.65}
        .sf-ai-qwen .sf-ai-user{align-self:flex-end;background:#263449;border-color:rgba(148,163,184,.22)}.sf-ai-qwen .sf-ai-message b{font-size:11px;letter-spacing:.04em;color:#b6c5d8}.sf-ai-qwen .sf-ai-message p{white-space:pre-wrap;margin:8px 0 0;color:#edf3fa;font-size:14px}
        .sf-ai-qwen .sf-ai-message small{display:block;margin-top:10px;color:#9eaeC2;font-size:10px}.sf-ai-qwen .sf-ai-thinking{align-self:flex-start;color:#c5d4e5;background:#172333;border:1px solid var(--ai-line);border-radius:12px;padding:12px 15px;font-size:12px}
        .sf-ai-qwen .sf-ai-composer{margin:0 22px 22px;padding:15px;background:#172333;border:1px solid rgba(148,163,184,.25);border-radius:16px;box-shadow:0 12px 34px rgba(0,0,0,.16)}
        .sf-ai-qwen .sf-ai-composer label{display:block;color:#dce6f3;font-size:12px;margin:0 0 9px}.sf-ai-qwen .sf-ai-composer textarea{width:100%;resize:vertical;min-height:92px;background:transparent;color:#f8fafc;border:0;outline:0;font:14px/1.6 inherit}.sf-ai-qwen .sf-ai-composer textarea::placeholder{color:#8495aa}
        .sf-ai-qwen .sf-ai-composer>div{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--ai-line);padding-top:12px}.sf-ai-qwen .sf-ai-composer small{color:#91a2b7;font-size:11px}
        .sf-ai-qwen .lime{background:#b9ed65!important;color:#17220b!important;border:0!important;border-radius:10px!important;padding:10px 16px!important;font-weight:750}.sf-ai-qwen .sf-ai-patch{margin:0 22px 18px;padding:15px 18px;background:#1d3029;border:1px solid rgba(163,230,53,.25);border-radius:14px;color:#e8f8d5;display:flex;align-items:center;justify-content:space-between;gap:12px}
        .sf-ai-qwen .sf-ai-patch span{display:block;color:#b4c6a4;font-size:12px;margin-top:4px}.sf-ai-qwen .sf-ai-error{margin:0 22px 20px;color:#fecaca;background:#3b2027;border:1px solid #71333d;padding:12px 14px;border-radius:10px;font-size:13px}
        @media(max-width:640px){.sf-ai-qwen .sf-ai-heading{padding:17px;align-items:flex-start;gap:10px}.sf-ai-qwen .sf-ai-heading-actions{display:flex;flex-direction:column;align-items:flex-end;gap:7px}.sf-ai-qwen .sf-ai-toolbar{flex-wrap:wrap;padding:12px}.sf-ai-qwen .sf-ai-toolbar select{min-width:0;max-width:100%;width:100%}.sf-ai-qwen .sf-ai-messages{padding:18px 12px;min-height:300px}.sf-ai-qwen .sf-ai-message{max-width:96%}.sf-ai-qwen .sf-ai-composer{margin:0 10px 12px}.sf-ai-qwen .sf-ai-patch{margin:0 10px 12px;align-items:flex-start;flex-direction:column}}
      `}</style>
      <div className="sf-ai-heading">
        <div>
          <span className="sf-ai-kicker">SITEFORGE AI</span>
          <h2>Your AI website workspace</h2>
          <p>Plan, build and refine your website in one conversation.</p>
        </div>
        <div className="sf-ai-heading-actions">
          <span className="sf-ai-free-label">Free models only</span>
          <button type="button" className="sf-ai-collapse" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed}>
            {collapsed ? "Open assistant" : "Minimize"}
          </button>
        </div>
      </div>
      {!collapsed && (
        <>
          <div className="sf-ai-toolbar">
            <label>
              <span className="sr-only">Conversation</span>
              <select value={currentId} onChange={(event) => setCurrentId(event.target.value)} disabled={loading || !sessions.length}>
                {sessions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => createSession()} disabled={busy || loading}>New chat</button>
            <button type="button" onClick={() => createSession({ carryContext: true })} disabled={busy || loading || !currentSession?.context_summary}>
              Continue in new chat
            </button>
          </div>
          <div className="sf-ai-status" role="status">
            {providerReady === false
              ? "AI provider key not configured yet. Your conversation can be saved; AI replies start after OpenRouter is connected."
              : providerReady === true
                ? "OpenRouter is connected. SiteForge uses free models and never switches to paid models."
                : "Checking free model availability…"}
          </div>
          <div className="sf-ai-messages" aria-live="polite">
            {loading && <p className="sf-ai-empty">Loading your saved conversations…</p>}
            {!loading && !messages.length && <p className="sf-ai-empty">Try: “Create a premium bakery website with a warm colour palette, menu, about section and contact details.”</p>}
            {messages.map((item) => (
              <article key={item.id} className={`sf-ai-message sf-ai-${item.role}`}>
                <b>{item.role === "user" ? "You" : "SiteForge AI"}</b>
                <p>{item.content}</p>
                {item.role === "assistant" && item.model && <small>{item.provider || "AI"} · {item.model}</small>}
              </article>
            ))}
            {busy && <p className="sf-ai-thinking">Working through your request · checking free models · preparing your website update…</p>}
          </div>
          {pendingPatch?.pages?.length > 0 && (
            <div className="sf-ai-patch">
              <div>
                <b>Website design ready</b>
                <span>{pendingPatch.pages.length} page(s) · Draft only</span>
              </div>
              <button type="button" className="lime" onClick={applyDesign} disabled={applying}>
                {applying ? "Applying…" : "Review & apply design"}
              </button>
            </div>
          )}
          <form className="sf-ai-composer" onSubmit={sendMessage}>
            <label htmlFor="sf-ai-prompt">Message SiteForge</label>
            <textarea id="sf-ai-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} maxLength={8000}
              placeholder="Ask SiteForge to build a page, fix a layout, write content or change your design…" disabled={busy} />
            <div>
              <small>Enter to send · Shift + Enter for a new line · Conversation history is saved.</small>
              <button className="lime" type="submit" disabled={busy || !prompt.trim()}>{busy ? "Working…" : "Send to AI →"}</button>
            </div>
          </form>
          {error && <p className="sf-ai-error" role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
