import React, { useMemo, useRef, useState } from "react";
import { buildCsv } from "./csv-export.js";
import { AdFrame, ADSTERRA_KEYS, ResponsiveAdBand } from "./AdFrame.jsx";
import "./targetbud-tools.css";
import "./seo-free-tools.css";

const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "as", "at",
  "be", "because", "been", "before", "being", "below", "between", "both", "but", "by", "can", "could",
  "did", "do", "does", "doing", "down", "during", "each", "few", "for", "from", "further", "had", "has",
  "have", "having", "he", "her", "here", "hers", "herself", "him", "himself", "his", "how", "i", "if",
  "in", "into", "is", "it", "its", "itself", "just", "me", "more", "most", "my", "myself", "no", "nor",
  "not", "now", "of", "off", "on", "once", "only", "or", "other", "our", "ours", "ourselves", "out",
  "over", "own", "same", "she", "should", "so", "some", "such", "than", "that", "the", "their", "theirs",
  "them", "themselves", "then", "there", "these", "they", "this", "those", "through", "to", "too", "under",
  "until", "up", "very", "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom",
  "why", "will", "with", "you", "your", "yours", "yourself", "yourselves"
]);

function ToolLayout({ title, kicker, lead, breadcrumbLabel, children }) {
  return (
    <main className="tb-tools-page">
      <div className="tb-tools-breadcrumb">
        <a href="/">Home</a>
        <span>/</span>
        <a href="/free-tools">Free Tools</a>
        <span>/</span>
        <span>{breadcrumbLabel}</span>
      </div>
      <section className="tb-roi-hero">
        <span className="tb-tools-kicker">{kicker}</span>
        <h1>{title}</h1>
        <p>{lead}</p>
      </section>
      <ResponsiveAdBand placement="seo-tool-top" />
      <div className="tb-seotool-shell">{children}</div>
      <AdFrame
        placement="seo-tool-bottom-rectangle"
        width={300}
        height={250}
        adKey={ADSTERRA_KEYS.rectangle}
        className="tb-tools-ad"
        labelClassName="tb-ad-label"
      />
      <div className="tb-tools-back" style={{ marginTop: 28 }}>
        <a href="/free-tools">← Back to all free tools</a>
      </div>
    </main>
  );
}

function CopyButton({ value, label = "Copy" }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" className="tb-seotool-btn-secondary" onClick={handleCopy} disabled={!value}>
      {copied ? "Copied ✓" : label}
    </button>
  );
}

function downloadFile(filename, content, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function useSeoToolApi() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  async function run(action, payload) {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/seo-tool", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || "Unable to complete request. Please check the URL and try again.");
      }
      return data;
    } catch (err) {
      if (err?.name === "AbortError") return null;
      setError(err?.message || "Unable to complete request.");
      return null;
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }

  return { loading, error, setError, run };
}

function Badge({ tone = "neutral", children }) {
  return <span className={`tb-seotool-badge is-${tone}`}>{children}</span>;
}

/* 1. META TAG CHECKER */
export function MetaTagCheckerPage() {
  const [url, setUrl] = useState("");
  const [data, setData] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a public webpage URL (for example, https://example.com).");
      return;
    }
    const result = await run("inspect-page", { url: url.trim() });
    if (result) setData(result);
  }

  const m = data?.meta;
  const titleTone = !m?.title ? "bad" : m.titleLength > 60 || m.titleLength < 15 ? "warn" : "good";
  const descTone = !m?.description ? "warn" : m.descriptionLength > 160 || m.descriptionLength < 70 ? "warn" : "good";

  return (
    <ToolLayout
      kicker="ON-PAGE SEO TOOL"
      title={<>Meta Tag <em>Checker</em></>}
      lead="Inspect a webpage's title tag, meta description, robots directives, canonical link, Open Graph and Twitter Card metadata."
      breadcrumbLabel="Meta Tag Checker"
    >
      <section className="tb-seotool-panel">
        <form className="tb-seotool-form" onSubmit={handleSubmit}>
          <label className="tb-seotool-field">
            Public webpage URL
            <div className="tb-seotool-input-row">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/pricing" />
              <button type="submit" className="tb-seotool-btn" disabled={loading}>
                {loading ? "Inspecting..." : "Check meta tags"}
              </button>
            </div>
          </label>
        </form>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {data && (
        <>
          <section className="tb-seotool-panel">
            <div className="tb-seotool-section-head">
              <h3>Core SEO metadata</h3>
              <Badge tone={data.status >= 200 && data.status < 400 ? "good" : "bad"}>HTTP {data.status}</Badge>
            </div>
            <div className="tb-seotool-kpis" style={{ marginBottom: 18 }}>
              <article className="tb-seotool-kpi">
                <span>Title length</span>
                <strong>{m.titleLength} chars</strong>
                <Badge tone={titleTone}>{!m.title ? "Missing" : m.titleLength <= 60 && m.titleLength >= 15 ? "Good length" : "Review length"}</Badge>
              </article>
              <article className="tb-seotool-kpi">
                <span>Description length</span>
                <strong>{m.descriptionLength} chars</strong>
                <Badge tone={descTone}>{!m.description ? "Missing" : m.descriptionLength <= 160 && m.descriptionLength >= 70 ? "Good length" : "Review length"}</Badge>
              </article>
              <article className="tb-seotool-kpi">
                <span>Robots meta</span>
                <strong>{m.robots || "Not set (index, follow)"}</strong>
              </article>
              <article className="tb-seotool-kpi">
                <span>Language / Viewport</span>
                <strong>{m.lang || "No lang"} · {m.viewport ? "Viewport set" : "No viewport"}</strong>
              </article>
            </div>
            <div className="tb-seotool-table-wrap">
              <table className="tb-seotool-table">
                <thead><tr><th>Tag</th><th>Value</th></tr></thead>
                <tbody>
                  <tr><td><strong>Title</strong></td><td>{m.title || <em>Missing</em>}</td></tr>
                  <tr><td><strong>Meta Description</strong></td><td>{m.description || <em>Missing</em>}</td></tr>
                  <tr><td><strong>Canonical URL</strong></td><td>{m.canonical || <em>Not set</em>}</td></tr>
                  <tr><td><strong>X-Robots-Tag Header</strong></td><td>{m.xRobotsTag || <em>None</em>}</td></tr>
                  <tr><td><strong>og:title</strong></td><td>{m.openGraph?.title || <em>Not set</em>}</td></tr>
                  <tr><td><strong>og:description</strong></td><td>{m.openGraph?.description || <em>Not set</em>}</td></tr>
                  <tr><td><strong>og:image</strong></td><td>{m.openGraph?.image || <em>Not set</em>}</td></tr>
                  <tr><td><strong>twitter:card</strong></td><td>{m.twitter?.card || <em>Not set</em>}</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {m.allMetaTags?.length > 0 && (
            <section className="tb-seotool-panel">
              <div className="tb-seotool-section-head">
                <h3>All detected &lt;meta&gt; tags ({m.allMetaTags.length})</h3>
              </div>
              <div className="tb-seotool-table-wrap">
                <table className="tb-seotool-table">
                  <thead><tr><th>Attribute</th><th>Name / Property</th><th>Content</th></tr></thead>
                  <tbody>
                    {m.allMetaTags.map((tag, idx) => (
                      <tr key={idx}>
                        <td><code>{tag.attrType}</code></td>
                        <td><strong>{tag.key}</strong></td>
                        <td>{tag.content}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </ToolLayout>
  );
}

/* 2. KEYWORD DENSITY CHECKER */
function computeKeywordDensity(text, { ignoreStopWords = true } = {}) {
  const tokens = String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .map(t => t.replace(/^['-]+|['-]+$/g, ""))
    .filter(t => t.length > 1);

  const totalWords = tokens.length;
  if (!totalWords) return { totalWords: 0, uniqueWords: 0, oneWord: [], twoWord: [], threeWord: [] };

  const countNgrams = n => {
    const map = new Map();
    for (let i = 0; i <= tokens.length - n; i++) {
      const slice = tokens.slice(i, i + n);
      if (ignoreStopWords && slice.every(w => STOP_WORDS.has(w))) continue;
      if (n === 1 && ignoreStopWords && STOP_WORDS.has(slice[0])) continue;
      const phrase = slice.join(" ");
      map.set(phrase, (map.get(phrase) || 0) + 1);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([phrase, count]) => ({
        phrase,
        count,
        density: ((count * n) / totalWords) * 100
      }));
  };

  return {
    totalWords,
    uniqueWords: new Set(tokens).size,
    oneWord: countNgrams(1),
    twoWord: countNgrams(2),
    threeWord: countNgrams(3)
  };
}

export function KeywordDensityCheckerPage() {
  const [inputMode, setInputMode] = useState("url");
  const [url, setUrl] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [targetKeyword, setTargetKeyword] = useState("");
  const [ignoreStopWords, setIgnoreStopWords] = useState(true);
  const [ngramTab, setNgramTab] = useState(1);
  const [fetchedPage, setFetchedPage] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  const activeText = inputMode === "url" ? (fetchedPage?.content?.visibleText || "") : pastedText;
  const stats = useMemo(() => computeKeywordDensity(activeText, { ignoreStopWords }), [activeText, ignoreStopWords]);

  const targetSummary = useMemo(() => {
    const kw = targetKeyword.trim().toLowerCase();
    if (!kw || !activeText) return null;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = activeText.toLowerCase().match(new RegExp(`\\b${escaped}\\b`, "g")) || [];
    const wordLen = kw.split(/\s+/).length;
    return {
      count: matches.length,
      density: stats.totalWords ? ((matches.length * wordLen) / stats.totalWords) * 100 : 0,
      inTitle: fetchedPage ? fetchedPage.meta.title.toLowerCase().includes(kw) : null,
      inDescription: fetchedPage ? fetchedPage.meta.description.toLowerCase().includes(kw) : null,
      inH1: fetchedPage ? fetchedPage.headings.items.some(h => h.level === 1 && h.text.toLowerCase().includes(kw)) : null
    };
  }, [targetKeyword, activeText, stats.totalWords, fetchedPage]);

  async function handleFetch(e) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a webpage URL to analyze.");
      return;
    }
    const res = await run("inspect-page", { url: url.trim() });
    if (res) setFetchedPage(res);
  }

  const rows = ngramTab === 1 ? stats.oneWord : ngramTab === 2 ? stats.twoWord : stats.threeWord;

  return (
    <ToolLayout
      kicker="CONTENT SEO TOOL"
      title={<>Keyword Density <em>Checker</em></>}
      lead="Analyze 1-word, 2-word and 3-word keyword frequency and density from any public webpage or pasted copy."
      breadcrumbLabel="Keyword Density Checker"
    >
      <section className="tb-seotool-panel">
        <div className="tb-roi-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={inputMode === "url"} className={inputMode === "url" ? "is-active" : ""} onClick={() => setInputMode("url")}>Analyze by URL</button>
          <button type="button" role="tab" aria-selected={inputMode === "text"} className={inputMode === "text" ? "is-active" : ""} onClick={() => setInputMode("text")}>Paste Text</button>
        </div>

        {inputMode === "url" ? (
          <form className="tb-seotool-form" onSubmit={handleFetch}>
            <label className="tb-seotool-field">
              Webpage URL
              <div className="tb-seotool-input-row">
                <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/blog/seo-guide" />
                <button type="submit" className="tb-seotool-btn" disabled={loading}>
                  {loading ? "Analyzing..." : "Analyze page"}
                </button>
              </div>
            </label>
          </form>
        ) : (
          <label className="tb-seotool-field">
            Paste article or page copy
            <textarea rows={7} value={pastedText} onChange={e => setPastedText(e.target.value)} placeholder="Paste your text here to calculate word count and keyword density..." />
          </label>
        )}

        <div className="tb-seotool-grid-2" style={{ marginTop: 14 }}>
          <label className="tb-seotool-field">
            Optional target keyword
            <input type="text" value={targetKeyword} onChange={e => setTargetKeyword(e.target.value)} placeholder="e.g. technical seo audit" />
          </label>
          <label className="tb-seotool-field" style={{ alignContent: "end" }}>
            <span>Filter options</span>
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500, fontSize: 12 }}>
              <input type="checkbox" style={{ width: "auto" }} checked={ignoreStopWords} onChange={e => setIgnoreStopWords(e.target.checked)} />
              Ignore common English stop words (the, and, of...)
            </span>
          </label>
        </div>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {stats.totalWords > 0 && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-kpis" style={{ marginBottom: 18 }}>
            <article className="tb-seotool-kpi"><span>Total words</span><strong>{stats.totalWords.toLocaleString()}</strong></article>
            <article className="tb-seotool-kpi"><span>Unique words</span><strong>{stats.uniqueWords.toLocaleString()}</strong></article>
            <article className="tb-seotool-kpi"><span>Est. reading time</span><strong>{Math.max(1, Math.ceil(stats.totalWords / 200))} min</strong></article>
            {targetSummary && (
              <article className="tb-seotool-kpi">
                <span>Target keyword</span>
                <strong>{targetSummary.count}× ({targetSummary.density.toFixed(2)}%)</strong>
              </article>
            )}
          </div>

          {targetSummary && fetchedPage && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
              <Badge tone={targetSummary.inTitle ? "good" : "warn"}>Title: {targetSummary.inTitle ? "Found" : "Not found"}</Badge>
              <Badge tone={targetSummary.inDescription ? "good" : "warn"}>Meta Description: {targetSummary.inDescription ? "Found" : "Not found"}</Badge>
              <Badge tone={targetSummary.inH1 ? "good" : "warn"}>H1: {targetSummary.inH1 ? "Found" : "Not found"}</Badge>
            </div>
          )}

          <div className="tb-roi-tabs" role="tablist">
            <button type="button" className={ngramTab === 1 ? "is-active" : ""} onClick={() => setNgramTab(1)}>1-Word Phrases</button>
            <button type="button" className={ngramTab === 2 ? "is-active" : ""} onClick={() => setNgramTab(2)}>2-Word Phrases</button>
            <button type="button" className={ngramTab === 3 ? "is-active" : ""} onClick={() => setNgramTab(3)}>3-Word Phrases</button>
          </div>

          <div className="tb-seotool-table-wrap">
            <table className="tb-seotool-table">
              <thead><tr><th>Keyword / Phrase</th><th>Count</th><th>Density</th></tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.phrase}>
                    <td><strong>{row.phrase}</strong></td>
                    <td>{row.count}</td>
                    <td>{row.density.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </ToolLayout>
  );
}

/* 3. SERP SNIPPET PREVIEW */
export function SerpSnippetPreviewPage() {
  const [fetchUrl, setFetchUrl] = useState("");
  const [title, setTitle] = useState("Free Website SEO Audit & Technical Checker | TargetBud");
  const [pageUrl, setPageUrl] = useState("https://targetbud.com/free-tools");
  const [description, setDescription] = useState("Run a free website SEO audit and inspect titles, meta descriptions, headings, canonicals, redirects and sitemaps with no signup required.");
  const [datePrefix, setDatePrefix] = useState("");
  const [device, setDevice] = useState("desktop");
  const { loading, error, setError, run } = useSeoToolApi();

  async function handlePrefill(e) {
    e.preventDefault();
    if (!fetchUrl.trim()) {
      setError("Enter a URL to load its current title and meta description.");
      return;
    }
    const res = await run("inspect-page", { url: fetchUrl.trim() });
    if (res) {
      setPageUrl(res.url || fetchUrl.trim());
      if (res.meta?.title) setTitle(res.meta.title);
      if (res.meta?.description) setDescription(res.meta.description);
    }
  }

  let parsedHost = "example.com";
  let breadcrumb = "example.com";
  try {
    const u = new URL(/^https?:\/\//i.test(pageUrl) ? pageUrl : `https://${pageUrl}`);
    parsedHost = u.hostname;
    const segments = u.pathname.split("/").filter(Boolean);
    breadcrumb = segments.length ? `${u.origin} › ${segments.join(" › ")}` : u.origin;
  } catch {}

  const titlePct = Math.min(100, Math.round((title.length / 60) * 100));
  const descPct = Math.min(100, Math.round((description.length / 160) * 100));
  const titleColor = title.length > 60 ? "#b42318" : title.length >= 30 ? "#067647" : "#b54708";
  const descColor = description.length > 160 ? "#b42318" : description.length >= 70 ? "#067647" : "#b54708";
  const htmlSnippet = `<title>${title}</title>\n<meta name="description" content="${description.replace(/"/g, "&quot;")}" />`;

  return (
    <ToolLayout
      kicker="SEARCH APPEARANCE TOOL"
      title={<>SERP Snippet <em>Preview</em></>}
      lead="Preview how your page title, URL breadcrumb and meta description look in Google desktop and mobile search results."
      breadcrumbLabel="SERP Snippet Preview"
    >
      <section className="tb-seotool-panel">
        <form className="tb-seotool-form" onSubmit={handlePrefill} style={{ marginBottom: 18 }}>
          <label className="tb-seotool-field">
            Optional: load existing metadata from a live URL
            <div className="tb-seotool-input-row">
              <input type="text" value={fetchUrl} onChange={e => setFetchUrl(e.target.value)} placeholder="https://example.com" />
              <button type="submit" className="tb-seotool-btn-secondary" disabled={loading}>
                {loading ? "Loading..." : "Fetch from URL"}
              </button>
            </div>
          </label>
        </form>
        {error && <div className="tb-seotool-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

        <div className="tb-seotool-grid-2">
          <div className="tb-seotool-form">
            <label className="tb-seotool-field">
              SEO Title ({title.length} / 60 chars)
              <input type="text" value={title} onChange={e => setTitle(e.target.value)} />
              <div className="tb-meter"><span style={{ width: `${titlePct}%`, background: titleColor }} /></div>
            </label>
            <label className="tb-seotool-field">
              Page URL
              <input type="text" value={pageUrl} onChange={e => setPageUrl(e.target.value)} />
            </label>
            <label className="tb-seotool-field">
              Meta Description ({description.length} / 160 chars)
              <textarea rows={4} value={description} onChange={e => setDescription(e.target.value)} />
              <div className="tb-meter"><span style={{ width: `${descPct}%`, background: descColor }} /></div>
            </label>
            <label className="tb-seotool-field">
              Optional publish date (e.g. Dec 27, 2026)
              <input type="text" value={datePrefix} onChange={e => setDatePrefix(e.target.value)} placeholder="Dec 27, 2026" />
            </label>
          </div>

          <div>
            <div className="tb-seotool-section-head">
              <h3>Live Google Preview</h3>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className={`tb-tools-filter-btn ${device === "desktop" ? "is-active" : ""}`} onClick={() => setDevice("desktop")}>Desktop</button>
                <button type="button" className={`tb-tools-filter-btn ${device === "mobile" ? "is-active" : ""}`} onClick={() => setDevice("mobile")}>Mobile</button>
              </div>
            </div>
            <div className={`tb-serp-card ${device === "mobile" ? "is-mobile" : ""}`}>
              <div className="tb-serp-site">
                <div className="tb-serp-favicon">{parsedHost.slice(0, 1).toUpperCase()}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="tb-serp-site-name">{parsedHost}</div>
                  <div className="tb-serp-url">{breadcrumb}</div>
                </div>
              </div>
              <p className="tb-serp-title">{title.length > 62 ? `${title.slice(0, 60)}...` : title || "Page title preview"}</p>
              <p className="tb-serp-desc">
                {datePrefix && <span className="tb-serp-date">{datePrefix} — </span>}
                {description.length > 160 ? `${description.slice(0, 158)}...` : description || "Meta description preview."}
              </p>
            </div>
            <div style={{ marginTop: 16 }}>
              <div className="tb-seotool-section-head">
                <h3>HTML Snippet</h3>
                <CopyButton value={htmlSnippet} label="Copy HTML" />
              </div>
              <pre className="tb-seotool-code">{htmlSnippet}</pre>
            </div>
          </div>
        </div>
      </section>
    </ToolLayout>
  );
}

/* 4. ROBOTS.TXT TESTER */
export function RobotsTxtTesterPage() {
  const [mode, setMode] = useState("live");
  const [domain, setDomain] = useState("");
  const [customRobotsTxt, setCustomRobotsTxt] = useState("User-agent: *\nDisallow: /admin/\nAllow: /\nSitemap: https://example.com/sitemap.xml");
  const [userAgent, setUserAgent] = useState("Googlebot");
  const [testPath, setTestPath] = useState("/");
  const [result, setResult] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleSubmit(e) {
    e.preventDefault();
    if (mode === "live" && !domain.trim()) {
      setError("Enter a domain (for example, example.com).");
      return;
    }
    const res = await run("robots-test", {
      domain: mode === "live" ? domain.trim() : "",
      customRobotsTxt: mode === "custom" ? customRobotsTxt : "",
      userAgent,
      testPath: testPath.trim() || "/"
    });
    if (res) setResult(res);
  }

  return (
    <ToolLayout
      kicker="CRAWLABILITY TOOL"
      title={<>Robots.txt <em>Tester</em></>}
      lead="Fetch any domain's robots.txt or paste custom rules to test whether Googlebot, Bingbot and AI crawlers are allowed."
      breadcrumbLabel="Robots.txt Tester"
    >
      <section className="tb-seotool-panel">
        <div className="tb-roi-tabs" role="tablist">
          <button type="button" className={mode === "live" ? "is-active" : ""} onClick={() => setMode("live")}>Fetch Live Domain</button>
          <button type="button" className={mode === "custom" ? "is-active" : ""} onClick={() => setMode("custom")}>Paste robots.txt</button>
        </div>
        <form className="tb-seotool-form" onSubmit={handleSubmit}>
          {mode === "live" ? (
            <label className="tb-seotool-field">
              Website domain
              <input type="text" value={domain} onChange={e => setDomain(e.target.value)} placeholder="example.com" />
            </label>
          ) : (
            <label className="tb-seotool-field">
              robots.txt contents
              <textarea rows={6} value={customRobotsTxt} onChange={e => setCustomRobotsTxt(e.target.value)} />
            </label>
          )}
          <div className="tb-seotool-grid-2">
            <label className="tb-seotool-field">
              Test path or URL
              <input type="text" value={testPath} onChange={e => setTestPath(e.target.value)} placeholder="/blog/my-post" />
            </label>
            <label className="tb-seotool-field">
              User-agent
              <select value={userAgent} onChange={e => setUserAgent(e.target.value)}>
                <option value="Googlebot">Googlebot</option>
                <option value="Bingbot">Bingbot</option>
                <option value="GPTBot">GPTBot</option>
                <option value="OAI-SearchBot">OAI-SearchBot</option>
                <option value="ClaudeBot">ClaudeBot</option>
                <option value="PerplexityBot">PerplexityBot</option>
                <option value="*">* (All crawlers)</option>
              </select>
            </label>
          </div>
          <div>
            <button type="submit" className="tb-seotool-btn" disabled={loading}>
              {loading ? "Testing..." : "Test robots.txt"}
            </button>
          </div>
        </form>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {result && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-section-head">
            <h3>Verdict for {result.userAgent} on <code>{result.testPath}</code></h3>
            <Badge tone={result.allowed ? "good" : "bad"}>{result.allowed ? "ALLOWED" : "DISALLOWED"}</Badge>
          </div>
          <div className="tb-seotool-kpis" style={{ marginBottom: 18 }}>
            <article className="tb-seotool-kpi"><span>Status</span><strong>{result.allowed ? "Allowed" : "Blocked"}</strong></article>
            <article className="tb-seotool-kpi"><span>Matching rule</span><strong>{result.winningRule ? `${result.winningRule.allow ? "Allow" : "Disallow"}: ${result.winningRule.pattern}` : "Default allow"}</strong></article>
            <article className="tb-seotool-kpi"><span>Rules evaluated</span><strong>{result.rulesCount}</strong></article>
            <article className="tb-seotool-kpi"><span>Sitemaps declared</span><strong>{result.sitemaps.length}</strong></article>
          </div>
          {result.sitemaps.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <strong>Declared sitemaps:</strong>
              <ul>{result.sitemaps.map(s => <li key={s}><code>{s}</code></li>)}</ul>
            </div>
          )}
          <div className="tb-seotool-section-head"><h3>Crawler Access Matrix</h3></div>
          <div className="tb-seotool-table-wrap">
            <table className="tb-seotool-table">
              <thead><tr><th>Bot</th><th>Engine</th><th>Purpose</th><th>Result</th></tr></thead>
              <tbody>
                {result.aiBots.map(bot => (
                  <tr key={bot.agent}>
                    <td><strong>{bot.label}</strong></td>
                    <td>{bot.engine}</td>
                    <td>{bot.purpose}</td>
                    <td><Badge tone={bot.allowed ? "good" : "bad"}>{bot.allowed ? "Allowed" : "Blocked"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </ToolLayout>
  );
}

/* 5. SITEMAP GENERATOR */
export function SitemapGeneratorPage() {
  const [mode, setMode] = useState("crawl");
  const [domain, setDomain] = useState("");
  const [manualUrls, setManualUrls] = useState("https://example.com/\nhttps://example.com/about\nhttps://example.com/contact");
  const [changefreq, setChangefreq] = useState("weekly");
  const [priority, setPriority] = useState("0.8");
  const [crawlResult, setCrawlResult] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleCrawl(e) {
    e.preventDefault();
    if (!domain.trim()) {
      setError("Enter a domain or URL to crawl (for example, https://example.com).");
      return;
    }
    const res = await run("sitemap-generate", { domain: domain.trim() });
    if (res) setCrawlResult(res);
  }

  const urlList = useMemo(() => {
    if (mode === "crawl") {
      return (crawlResult?.urls || []).map(item => item.url);
    }
    return [...new Set(
      manualUrls
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => /^https?:\/\//i.test(line))
    )];
  }, [mode, crawlResult, manualUrls]);

  const xmlOutput = useMemo(() => {
    if (!urlList.length) return "";
    const today = new Date().toISOString().slice(0, 10);
    const escapeXml = v => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
    const entries = urlList.map(u => `  <url>\n    <loc>${escapeXml(u)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
  }, [urlList, changefreq, priority]);

  return (
    <ToolLayout
      kicker="TECHNICAL SEO TOOL"
      title={<>XML Sitemap <em>Generator</em></>}
      lead="Generate a clean, valid XML sitemap by crawling up to 100 public pages on your site or converting a list of URLs."
      breadcrumbLabel="Sitemap Generator"
    >
      <section className="tb-seotool-panel">
        <div className="tb-roi-tabs" role="tablist">
          <button type="button" className={mode === "crawl" ? "is-active" : ""} onClick={() => setMode("crawl")}>Crawl Website</button>
          <button type="button" className={mode === "manual" ? "is-active" : ""} onClick={() => setMode("manual")}>Manual URL List</button>
        </div>

        {mode === "crawl" ? (
          <form className="tb-seotool-form" onSubmit={handleCrawl}>
            <label className="tb-seotool-field">
              Website domain or URL (respects robots.txt, max 100 pages)
              <div className="tb-seotool-input-row">
                <input type="text" value={domain} onChange={e => setDomain(e.target.value)} placeholder="https://example.com" />
                <button type="submit" className="tb-seotool-btn" disabled={loading}>
                  {loading ? "Crawling..." : "Generate sitemap"}
                </button>
              </div>
            </label>
          </form>
        ) : (
          <label className="tb-seotool-field">
            Enter one full URL per line
            <textarea rows={6} value={manualUrls} onChange={e => setManualUrls(e.target.value)} />
          </label>
        )}

        <div className="tb-seotool-grid-2" style={{ marginTop: 14 }}>
          <label className="tb-seotool-field">
            Change frequency
            <select value={changefreq} onChange={e => setChangefreq(e.target.value)}>
              <option value="daily">daily</option>
              <option value="weekly">weekly</option>
              <option value="monthly">monthly</option>
              <option value="yearly">yearly</option>
            </select>
          </label>
          <label className="tb-seotool-field">
            Default priority
            <select value={priority} onChange={e => setPriority(e.target.value)}>
              <option value="1.0">1.0</option>
              <option value="0.8">0.8</option>
              <option value="0.6">0.6</option>
              <option value="0.5">0.5</option>
            </select>
          </label>
        </div>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {xmlOutput && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-section-head">
            <h3>Generated sitemap.xml ({urlList.length} URLs)</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <CopyButton value={xmlOutput} label="Copy XML" />
              <button type="button" className="tb-seotool-btn-secondary" onClick={() => downloadFile("sitemap.xml", xmlOutput, "application/xml;charset=utf-8")}>
                Download sitemap.xml
              </button>
            </div>
          </div>
          <pre className="tb-seotool-code" style={{ maxHeight: 420 }}>{xmlOutput}</pre>
        </section>
      )}
    </ToolLayout>
  );
}

/* 6. HEADING ANALYZER */
export function HeadingAnalyzerPage() {
  const [url, setUrl] = useState("");
  const [data, setData] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a webpage URL to inspect its H1–H6 headings.");
      return;
    }
    const res = await run("inspect-page", { url: url.trim() });
    if (res) setData(res);
  }

  const h = data?.headings;
  return (
    <ToolLayout
      kicker="ON-PAGE STRUCTURE TOOL"
      title={<>Heading <em>Analyzer</em> (H1–H6)</>}
      lead="Inspect the H1–H6 heading hierarchy, heading counts, skipped levels and word counts on any webpage."
      breadcrumbLabel="Heading Analyzer"
    >
      <section className="tb-seotool-panel">
        <form className="tb-seotool-form" onSubmit={handleSubmit}>
          <label className="tb-seotool-field">
            Webpage URL
            <div className="tb-seotool-input-row">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" />
              <button type="submit" className="tb-seotool-btn" disabled={loading}>
                {loading ? "Analyzing..." : "Analyze headings"}
              </button>
            </div>
          </label>
        </form>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {h && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-section-head">
            <h3>Heading outline ({h.total} headings)</h3>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Badge tone={h.counts.h1 === 1 ? "good" : "warn"}>H1: {h.counts.h1}</Badge>
              <Badge tone={h.skippedLevels.length === 0 ? "good" : "warn"}>
                {h.skippedLevels.length === 0 ? "No skipped levels" : `${h.skippedLevels.length} skipped level(s)`}
              </Badge>
            </div>
          </div>
          <div className="tb-seotool-kpis" style={{ marginBottom: 18 }}>
            {["h1", "h2", "h3", "h4", "h5", "h6"].map(tag => (
              <article className="tb-seotool-kpi" key={tag}>
                <span>{tag.toUpperCase()}</span>
                <strong>{h.counts[tag]}</strong>
              </article>
            ))}
          </div>
          <div className="tb-heading-list">
            {h.items.length === 0 ? (
              <p>No H1–H6 headings were found in the HTML.</p>
            ) : (
              h.items.map((item, idx) => (
                <div className="tb-heading-item" key={idx} style={{ marginLeft: `${(item.level - 1) * 14}px` }}>
                  <span className={`tb-heading-tag ${item.level === 1 ? "is-h1" : ""}`}>H{item.level}</span>
                  <span style={{ flex: 1, fontSize: 13 }}>{item.text || <em>(Empty heading)</em>}</span>
                  <small style={{ color: "#667085", fontSize: 11 }}>{item.wordCount} words</small>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </ToolLayout>
  );
}

/* 7. CANONICAL CHECKER */
export function CanonicalCheckerPage() {
  const [url, setUrl] = useState("");
  const [data, setData] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a webpage URL to inspect its canonical tags.");
      return;
    }
    const res = await run("inspect-page", { url: url.trim() });
    if (res) setData(res);
  }

  const m = data?.meta;
  const primary = m?.canonicals?.[0];
  const isSelfReferencing = primary?.resolvedUrl && data?.url && primary.resolvedUrl.replace(/\/$/, "") === data.url.replace(/\/$/, "");

  return (
    <ToolLayout
      kicker="INDEXABILITY TOOL"
      title={<>Canonical URL <em>Checker</em></>}
      lead="Detect HTML <link rel='canonical'> tags and HTTP Link canonical headers, self-referencing status and cross-domain targets."
      breadcrumbLabel="Canonical Checker"
    >
      <section className="tb-seotool-panel">
        <form className="tb-seotool-form" onSubmit={handleSubmit}>
          <label className="tb-seotool-field">
            Webpage URL
            <div className="tb-seotool-input-row">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" />
              <button type="submit" className="tb-seotool-btn" disabled={loading}>
                {loading ? "Checking..." : "Check canonical"}
              </button>
            </div>
          </label>
        </form>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {data && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-section-head">
            <h3>Canonical diagnostics</h3>
            <Badge tone={m.canonicals.length === 1 && primary?.valid ? "good" : m.canonicals.length > 1 ? "bad" : "warn"}>
              {m.canonicals.length === 0 ? "No HTML canonical" : m.canonicals.length > 1 ? "Multiple canonicals" : isSelfReferencing ? "Self-referencing" : "Points elsewhere"}
            </Badge>
          </div>
          <div className="tb-seotool-table-wrap">
            <table className="tb-seotool-table">
              <tbody>
                <tr><td><strong>Inspected Final URL</strong></td><td><code>{data.url}</code></td></tr>
                <tr><td><strong>HTML Canonical Tag</strong></td><td>{m.canonical ? <code>{m.canonical}</code> : <em>None found</em>}</td></tr>
                <tr><td><strong>Resolved Canonical URL</strong></td><td>{primary?.resolvedUrl ? <code>{primary.resolvedUrl}</code> : <em>—</em>}</td></tr>
                <tr><td><strong>HTTP Link Canonical Header</strong></td><td>{m.httpCanonical ? <code>{m.httpCanonical}</code> : <em>None</em>}</td></tr>
                <tr><td><strong>HTML Canonical Count</strong></td><td>{m.canonicals.length}</td></tr>
                <tr><td><strong>Same-origin target</strong></td><td>{primary ? (primary.sameOrigin ? "Yes" : "No (cross-domain)") : "—"}</td></tr>
                <tr><td><strong>Meta Robots / X-Robots-Tag</strong></td><td>{m.robots || m.xRobotsTag || "Indexable (no noindex detected)"}</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </ToolLayout>
  );
}

/* 8. INTERNAL LINK ANALYZER */
export function InternalLinkAnalyzerPage() {
  const [url, setUrl] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a webpage URL to inspect its internal and external links.");
      return;
    }
    const res = await run("inspect-page", { url: url.trim() });
    if (res) setData(res);
  }

  const links = data?.links;
  const filtered = useMemo(() => {
    if (!links?.items) return [];
    return links.items.filter(item => {
      if (filterType === "internal" && !item.isInternal) return false;
      if (filterType === "external" && !item.isExternal) return false;
      if (filterType === "nofollow" && !item.isNofollow) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return item.resolvedUrl.toLowerCase().includes(q) || item.text.toLowerCase().includes(q);
      }
      return true;
    });
  }, [links, filterType, search]);

  function exportCsv() {
    if (!filtered.length) return;
    const csv = buildCsv(
      ["Type", "Target URL", "Anchor Text", "Rel", "Nofollow"],
      filtered.map(l => [l.isInternal ? "Internal" : "External", l.resolvedUrl, l.text || "(empty)", l.rel, l.isNofollow ? "Yes" : "No"])
    );
    downloadFile("internal-links.csv", csv, "text/csv;charset=utf-8");
  }

  return (
    <ToolLayout
      kicker="LINK ARCHITECTURE TOOL"
      title={<>Internal Link <em>Analyzer</em></>}
      lead="Inspect internal vs external links, anchor text quality and rel=nofollow attributes on any public webpage."
      breadcrumbLabel="Internal Link Analyzer"
    >
      <section className="tb-seotool-panel">
        <form className="tb-seotool-form" onSubmit={handleSubmit}>
          <label className="tb-seotool-field">
            Webpage URL
            <div className="tb-seotool-input-row">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" />
              <button type="submit" className="tb-seotool-btn" disabled={loading}>
                {loading ? "Analyzing..." : "Analyze links"}
              </button>
            </div>
          </label>
        </form>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {links && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-kpis" style={{ marginBottom: 18 }}>
            <article className="tb-seotool-kpi"><span>Total links</span><strong>{links.totalLinks}</strong></article>
            <article className="tb-seotool-kpi"><span>Internal links</span><strong>{links.internalCount}</strong></article>
            <article className="tb-seotool-kpi"><span>External links</span><strong>{links.externalCount}</strong></article>
            <article className="tb-seotool-kpi"><span>Nofollow links</span><strong>{links.nofollowCount}</strong></article>
            <article className="tb-seotool-kpi"><span>Empty anchors</span><strong>{links.emptyAnchorCount}</strong></article>
          </div>

          <div className="tb-seotool-section-head">
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["all", "internal", "external", "nofollow"].map(t => (
                <button key={t} type="button" className={`tb-tools-filter-btn ${filterType === t ? "is-active" : ""}`} onClick={() => setFilterType(t)}>
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Filter by URL or anchor..."
                style={{ padding: "7px 10px", border: "1px solid #d0d5dd", borderRadius: 8, fontSize: 12 }}
              />
              <button type="button" className="tb-seotool-btn-secondary" onClick={exportCsv} disabled={!filtered.length}>Export CSV</button>
            </div>
          </div>

          <div className="tb-seotool-table-wrap">
            <table className="tb-seotool-table">
              <thead><tr><th>Type</th><th>Anchor Text</th><th>Destination URL</th><th>Rel</th></tr></thead>
              <tbody>
                {filtered.map((item, idx) => (
                  <tr key={idx}>
                    <td><Badge tone={item.isInternal ? "good" : "neutral"}>{item.isInternal ? "Internal" : "External"}</Badge></td>
                    <td>{item.text || <em>(empty anchor)</em>}</td>
                    <td><code>{item.resolvedUrl}</code></td>
                    <td>{item.rel || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </ToolLayout>
  );
}

/* 9. REDIRECT CHECKER */
export function RedirectCheckerPage() {
  const [url, setUrl] = useState("");
  const [data, setData] = useState(null);
  const { loading, error, setError, run } = useSeoToolApi();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a URL to trace its HTTP redirect chain.");
      return;
    }
    const res = await run("redirect-check", { url: url.trim() });
    if (res) setData(res);
  }

  return (
    <ToolLayout
      kicker="TECHNICAL SEO TOOL"
      title={<>Redirect Chain <em>Checker</em></>}
      lead="Trace HTTP 301, 302, 307 and 308 redirect hops, status codes, cross-domain redirects and redirect loops."
      breadcrumbLabel="Redirect Checker"
    >
      <section className="tb-seotool-panel">
        <form className="tb-seotool-form" onSubmit={handleSubmit}>
          <label className="tb-seotool-field">
            URL to trace
            <div className="tb-seotool-input-row">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="http://example.com" />
              <button type="submit" className="tb-seotool-btn" disabled={loading}>
                {loading ? "Tracing..." : "Check redirects"}
              </button>
            </div>
          </label>
        </form>
      </section>

      {error && <div className="tb-seotool-error" role="alert">{error}</div>}

      {data && (
        <section className="tb-seotool-panel">
          <div className="tb-seotool-kpis" style={{ marginBottom: 18 }}>
            <article className="tb-seotool-kpi"><span>Total redirects</span><strong>{data.totalRedirects}</strong></article>
            <article className="tb-seotool-kpi"><span>Final status</span><strong>HTTP {data.finalStatus}</strong></article>
            <article className="tb-seotool-kpi"><span>Cross-domain</span><strong>{data.crossDomain ? "Yes" : "No"}</strong></article>
            <article className="tb-seotool-kpi"><span>Redirect loop</span><strong>{data.loopDetected ? "Detected" : "None"}</strong></article>
          </div>
          <div className="tb-redirect-list">
            {data.hops.map(hop => (
              <div className="tb-redirect-hop" key={hop.hop}>
                <div className="tb-redirect-num">{hop.hop}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, overflowWrap: "anywhere" }}>{hop.url}</div>
                  {hop.location && <div style={{ fontSize: 11, color: "#667085", marginTop: 3 }}>Location → <code>{hop.location}</code></div>}
                </div>
                <Badge tone={hop.status >= 200 && hop.status < 300 ? "good" : hop.isRedirect ? "warn" : "bad"}>
                  HTTP {hop.status}
                </Badge>
              </div>
            ))}
          </div>
        </section>
      )}
    </ToolLayout>
  );
}

/* 10. SCHEMA GENERATOR */
export function SchemaGeneratorPage() {
  const [schemaType, setSchemaType] = useState("Article");
  const [fields, setFields] = useState({
    headline: "How to Run a Technical SEO Audit",
    description: "A practical step-by-step guide to auditing crawlability, canonicals and internal links.",
    authorName: "TargetBud Editorial",
    datePublished: new Date().toISOString().slice(0, 10),
    url: "https://targetbud.com/blog/seo-audit-checklist-for-small-business-websites",
    image: "https://targetbud.com/og-image.png",
    name: "TargetBud",
    price: "49.00",
    currency: "USD",
    availability: "https://schema.org/InStock",
    streetAddress: "123 Market St",
    addressLocality: "Bengaluru",
    addressCountry: "IN",
    telephone: "+91-80-0000-0000",
    faqQ1: "Is TargetBud's SEO audit free?",
    faqA1: "Yes, TargetBud offers free on-demand website SEO audits with no signup required.",
    faqQ2: "How many pages can TargetBud crawl?",
    faqA2: "The public crawler checks up to 100 pages per site."
  });

  const update = (key, value) => setFields(prev => ({ ...prev, [key]: value }));

  const jsonLdObj = useMemo(() => {
    if (schemaType === "Article") {
      return {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: fields.headline,
        description: fields.description,
        image: fields.image,
        author: { "@type": "Person", name: fields.authorName },
        datePublished: fields.datePublished,
        mainEntityOfPage: fields.url
      };
    }
    if (schemaType === "FAQPage") {
      return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          { "@type": "Question", name: fields.faqQ1, acceptedAnswer: { "@type": "Answer", text: fields.faqA1 } },
          { "@type": "Question", name: fields.faqQ2, acceptedAnswer: { "@type": "Answer", text: fields.faqA2 } }
        ]
      };
    }
    if (schemaType === "Product") {
      return {
        "@context": "https://schema.org",
        "@type": "Product",
        name: fields.name,
        description: fields.description,
        image: fields.image,
        offers: {
          "@type": "Offer",
          priceCurrency: fields.currency,
          price: fields.price,
          availability: fields.availability,
          url: fields.url
        }
      };
    }
    if (schemaType === "LocalBusiness") {
      return {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        name: fields.name,
        url: fields.url,
        telephone: fields.telephone,
        address: {
          "@type": "PostalAddress",
          streetAddress: fields.streetAddress,
          addressLocality: fields.addressLocality,
          addressCountry: fields.addressCountry
        }
      };
    }
    if (schemaType === "Organization") {
      return {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: fields.name,
        url: fields.url,
        logo: fields.image
      };
    }
    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://example.com/" },
        { "@type": "ListItem", position: 2, name: fields.name, item: fields.url }
      ]
    };
  }, [schemaType, fields]);

  const scriptOutput = `<script type="application/ld+json">\n${JSON.stringify(jsonLdObj, null, 2)}\n</script>`;

  return (
    <ToolLayout
      kicker="STRUCTURED DATA TOOL"
      title={<>JSON-LD Schema <em>Generator</em></>}
      lead="Generate clean JSON-LD structured data markup for Article, FAQPage, Product, LocalBusiness, Organization and BreadcrumbList."
      breadcrumbLabel="Schema Generator"
    >
      <section className="tb-seotool-panel">
        <div className="tb-seotool-grid-2">
          <div className="tb-seotool-form">
            <label className="tb-seotool-field">
              Schema.org Type
              <select value={schemaType} onChange={e => setSchemaType(e.target.value)}>
                <option value="Article">Article</option>
                <option value="FAQPage">FAQPage</option>
                <option value="Product">Product</option>
                <option value="LocalBusiness">LocalBusiness</option>
                <option value="Organization">Organization</option>
                <option value="BreadcrumbList">BreadcrumbList</option>
              </select>
            </label>

            {schemaType === "Article" && (
              <>
                <label className="tb-seotool-field">Headline<input type="text" value={fields.headline} onChange={e => update("headline", e.target.value)} /></label>
                <label className="tb-seotool-field">Description<textarea rows={2} value={fields.description} onChange={e => update("description", e.target.value)} /></label>
                <label className="tb-seotool-field">Author name<input type="text" value={fields.authorName} onChange={e => update("authorName", e.target.value)} /></label>
                <label className="tb-seotool-field">Date published<input type="date" value={fields.datePublished} onChange={e => update("datePublished", e.target.value)} /></label>
                <label className="tb-seotool-field">Article URL<input type="text" value={fields.url} onChange={e => update("url", e.target.value)} /></label>
              </>
            )}

            {schemaType === "FAQPage" && (
              <>
                <label className="tb-seotool-field">Question 1<input type="text" value={fields.faqQ1} onChange={e => update("faqQ1", e.target.value)} /></label>
                <label className="tb-seotool-field">Answer 1<textarea rows={2} value={fields.faqA1} onChange={e => update("faqA1", e.target.value)} /></label>
                <label className="tb-seotool-field">Question 2<input type="text" value={fields.faqQ2} onChange={e => update("faqQ2", e.target.value)} /></label>
                <label className="tb-seotool-field">Answer 2<textarea rows={2} value={fields.faqA2} onChange={e => update("faqA2", e.target.value)} /></label>
              </>
            )}

            {schemaType === "Product" && (
              <>
                <label className="tb-seotool-field">Product name<input type="text" value={fields.name} onChange={e => update("name", e.target.value)} /></label>
                <label className="tb-seotool-field">Description<textarea rows={2} value={fields.description} onChange={e => update("description", e.target.value)} /></label>
                <div className="tb-seotool-grid-2">
                  <label className="tb-seotool-field">Price<input type="text" value={fields.price} onChange={e => update("price", e.target.value)} /></label>
                  <label className="tb-seotool-field">Currency<input type="text" value={fields.currency} onChange={e => update("currency", e.target.value)} /></label>
                </div>
                <label className="tb-seotool-field">Product URL<input type="text" value={fields.url} onChange={e => update("url", e.target.value)} /></label>
              </>
            )}

            {schemaType === "LocalBusiness" && (
              <>
                <label className="tb-seotool-field">Business name<input type="text" value={fields.name} onChange={e => update("name", e.target.value)} /></label>
                <label className="tb-seotool-field">Website URL<input type="text" value={fields.url} onChange={e => update("url", e.target.value)} /></label>
                <label className="tb-seotool-field">Phone<input type="text" value={fields.telephone} onChange={e => update("telephone", e.target.value)} /></label>
                <label className="tb-seotool-field">Street address<input type="text" value={fields.streetAddress} onChange={e => update("streetAddress", e.target.value)} /></label>
                <div className="tb-seotool-grid-2">
                  <label className="tb-seotool-field">City<input type="text" value={fields.addressLocality} onChange={e => update("addressLocality", e.target.value)} /></label>
                  <label className="tb-seotool-field">Country code<input type="text" value={fields.addressCountry} onChange={e => update("addressCountry", e.target.value)} /></label>
                </div>
              </>
            )}

            {(schemaType === "Organization" || schemaType === "BreadcrumbList") && (
              <>
                <label className="tb-seotool-field">Name<input type="text" value={fields.name} onChange={e => update("name", e.target.value)} /></label>
                <label className="tb-seotool-field">URL<input type="text" value={fields.url} onChange={e => update("url", e.target.value)} /></label>
                {schemaType === "Organization" && (
                  <label className="tb-seotool-field">Logo URL<input type="text" value={fields.image} onChange={e => update("image", e.target.value)} /></label>
                )}
              </>
            )}
          </div>

          <div>
            <div className="tb-seotool-section-head">
              <h3>JSON-LD Output</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <CopyButton value={scriptOutput} label="Copy Script" />
                <button type="button" className="tb-seotool-btn-secondary" onClick={() => downloadFile("schema.json", JSON.stringify(jsonLdObj, null, 2), "application/json;charset=utf-8")}>
                  Download JSON
                </button>
              </div>
            </div>
            <pre className="tb-seotool-code">{scriptOutput}</pre>
          </div>
        </div>
      </section>
    </ToolLayout>
  );
}
