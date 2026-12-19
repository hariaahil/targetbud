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
    <section className="sf-ai-panel" aria-label="SiteForge AI website assistant">
      <div className="sf-ai-heading">
        <div>
          <span className="sf-ai-kicker">SITEFORGE AI</span>
          <h2>Build with a free AI model</h2>
          <p>Describe what you want. Review the design before applying it.</p>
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
            {busy && <p className="sf-ai-thinking">Finding an available free model and continuing your saved context…</p>}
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
            <label htmlFor="sf-ai-prompt">What should we build or change?</label>
            <textarea id="sf-ai-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} maxLength={8000}
              placeholder="Describe your website, pages, sections, style or changes…" disabled={busy} />
            <div>
              <small>Your chat and handoff context are saved so another free model can continue.</small>
              <button className="lime" type="submit" disabled={busy || !prompt.trim()}>{busy ? "Working…" : "Send to AI →"}</button>
            </div>
          </form>
          {error && <p className="sf-ai-error" role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
