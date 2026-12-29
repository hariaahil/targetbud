import React, { useEffect, useMemo, useRef, useState } from "react";
import { buildCsv } from "./csv-export.js";
import { AdFrame, ADSTERRA_KEYS, ResponsiveAdBand } from "./AdFrame.jsx";
import "./targetbud-tools.css";
import "./organic-keyword-explorer.css";

const COUNTRY_OPTIONS = [
  { code: "in", label: "India" },
  { code: "us", label: "United States" },
  { code: "gb", label: "United Kingdom" },
  { code: "ca", label: "Canada" },
  { code: "au", label: "Australia" }
];

function formatCheckedAt(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

export function OrganicKeywordExplorerPage() {
  const [domainInput, setDomainInput] = useState("");
  const [searchEngine] = useState("google");
  const [country, setCountry] = useState("in");
  const [device, setDevice] = useState("desktop");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [sortOrder, setSortOrder] = useState("asc");
  const [copiedKeyword, setCopiedKeyword] = useState("");
  const abortRef = useRef(null);

  useEffect(() => {
    document.title = "Organic Keyword Explorer | TargetBud";
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const runDiscovery = async ({ refresh = false } = {}) => {
    const trimmed = domainInput.trim();
    if (!trimmed) {
      setError("Enter a website domain or URL (for example, target.com).");
      return;
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/organic-keywords", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          domain: trimmed,
          searchEngine,
          country,
          device,
          refresh
        }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || "Unable to verify Google organic keywords right now.");
      }
      setResult(payload);
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(err?.message || "Unable to verify Google organic keywords right now.");
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    runDiscovery({ refresh: false });
  };

  const handleCancel = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setLoading(false);
  };

  const sortedResults = useMemo(() => {
    const rows = Array.isArray(result?.results) ? result.results.slice() : [];
    rows.sort((a, b) => (sortOrder === "asc" ? a.position - b.position : b.position - a.position));
    return rows;
  }, [result, sortOrder]);

  const handleCopyKeyword = async (keyword) => {
    try {
      await navigator.clipboard.writeText(keyword);
      setCopiedKeyword(keyword);
      setTimeout(() => {
        setCopiedKeyword((prev) => (prev === keyword ? "" : prev));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleExportCsv = () => {
    if (!result || sortedResults.length === 0) return;
    const csv = buildCsv(
      ["Keyword", "Google Position", "Ranking URL", "Domain", "Search Engine", "Country", "Device", "Checked"],
      sortedResults.map((row) => [
        row.keyword,
        row.position,
        row.rankingUrl,
        row.domain,
        "Google",
        result.countryName || result.country,
        result.device,
        row.checkedAt || result.checkedAt
      ])
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `targetbud-organic-keywords-${result.domain}-${result.country}-${result.device}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main id="main-content" className="tb-tools-page">
      <div className="tb-tools-breadcrumb">
        <a href="/">Home</a>
        <span>/</span>
        <a href="/free-tools">Free Tools</a>
        <span>/</span>
        <span>Organic Keyword Explorer</span>
      </div>

      <section className="tb-roi-hero">
        <span className="tb-tools-kicker">FREE PUBLIC SEO TOOL</span>
        <h1>Organic Keyword <em>Explorer</em></h1>
        <p>Discover keywords where any website ranks in Google&apos;s organic search results.</p>
      </section>

      <section className="tb-oke-form-card" aria-label="Organic Keyword Explorer search form">
        <form onSubmit={handleSubmit}>
          <div className="tb-oke-form-grid">
            <label className="tb-oke-field tb-oke-field-domain">
              Website domain or URL
              <input
                type="text"
                inputMode="url"
                placeholder="target.com"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                required
              />
            </label>

            <label className="tb-oke-field">
              Search engine
              <select value={searchEngine} aria-label="Search engine" disabled>
                <option value="google">Google</option>
              </select>
            </label>

            <label className="tb-oke-field">
              Country
              <select value={country} onChange={(e) => setCountry(e.target.value)}>
                {COUNTRY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="tb-oke-field">
              Device
              <select value={device} onChange={(e) => setDevice(e.target.value)}>
                <option value="desktop">Desktop</option>
                <option value="mobile">Mobile</option>
              </select>
            </label>

            <label className="tb-oke-field">
              Maximum results
              <input type="text" value="10" readOnly aria-label="Maximum results" />
            </label>
          </div>

          <div className="tb-oke-form-actions">
            <div className="tb-oke-trust">
              <span><b>✓</b> Free to use</span>
              <span><b>✓</b> No login required</span>
              <span><b>✓</b> Verified Google Top 10</span>
            </div>
            <div className="tb-oke-buttons">
              {loading && (
                <button type="button" className="tb-oke-btn-sm" onClick={handleCancel}>
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="button button-primary"
                disabled={loading || !domainInput.trim()}
              >
                {loading ? "Discovering keywords…" : "Discover Keywords ↗"}
              </button>
            </div>
          </div>
        </form>
      </section>

      <ResponsiveAdBand placement="keyword-explorer-top" />

      {loading && (
        <section className="tb-oke-status" aria-live="polite">
          <h2>Checking Google organic Top 10 results…</h2>
          <p>
            Generating candidate keywords and verifying live Google organic positions for{" "}
            <strong>{domainInput.trim()}</strong> ({COUNTRY_OPTIONS.find((c) => c.code === country)?.label || country},{" "}
            {device}). Only verified Top 10 matches are returned.
          </p>
        </section>
      )}

      {!loading && error && (
        <section className="tb-oke-status is-error" role="alert">
          <h2>Could not complete keyword verification</h2>
          <p>{error}</p>
        </section>
      )}

      {!loading && result && (
        <section className="tb-oke-results-card" aria-live="polite">
          <div className="tb-oke-results-head">
            <div className="tb-oke-results-meta">
              <span className="section-kicker">VERIFIED GOOGLE ORGANIC TOP 10</span>
              <h2>{result.domain}</h2>
              <div className="tb-oke-pills">
                <span className="tb-oke-pill is-verified">
                  {sortedResults.length} verified ranking keyword{sortedResults.length === 1 ? "" : "s"}
                </span>
                <span className="tb-oke-pill">
                  {result.candidateCount} candidate{result.candidateCount === 1 ? "" : "s"} checked
                </span>
                <span className="tb-oke-pill">Google · {result.countryName} · {result.device}</span>
                <span className="tb-oke-pill">
                  {result.cached ? "Cached result" : "Live verification"} · Checked {formatCheckedAt(result.checkedAt)}
                </span>
              </div>
            </div>

            <div className="tb-oke-toolbar">
              <button
                type="button"
                className="tb-oke-btn-sm"
                onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                disabled={sortedResults.length < 2}
              >
                Sort position: {sortOrder === "asc" ? "1 → 10" : "10 → 1"}
              </button>
              <button
                type="button"
                className="tb-oke-btn-sm"
                onClick={() => runDiscovery({ refresh: true })}
              >
                Refresh results
              </button>
              <button
                type="button"
                className="tb-oke-btn-sm"
                onClick={handleExportCsv}
                disabled={sortedResults.length === 0}
              >
                Export CSV
              </button>
            </div>
          </div>

          {sortedResults.length > 0 ? (
            <div className="tb-oke-table-wrap">
              <table className="tb-oke-table">
                <thead>
                  <tr>
                    <th>Keyword</th>
                    <th>Google Position</th>
                    <th>Ranking URL</th>
                    <th>Domain</th>
                    <th>Checked</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedResults.map((row) => (
                    <tr key={row.keyword}>
                      <td data-label="Keyword">
                        <div className="tb-oke-kw-cell">
                          <span className="tb-oke-kw-text">{row.keyword}</span>
                          <button
                            type="button"
                            className="tb-oke-copy-btn"
                            onClick={() => handleCopyKeyword(row.keyword)}
                          >
                            {copiedKeyword === row.keyword ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </td>
                      <td data-label="Google Position">
                        <span className={`tb-oke-pos-badge${row.position <= 3 ? " is-top3" : ""}`}>
                          #{row.position}
                        </span>
                      </td>
                      <td data-label="Ranking URL">
                        <div className="tb-oke-url-cell">
                          <a
                            className="tb-oke-url-link"
                            href={row.rankingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={row.rankingUrl}
                          >
                            {row.rankingUrl}
                          </a>
                          <a
                            className="tb-oke-copy-btn"
                            href={row.rankingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open ↗
                          </a>
                        </div>
                      </td>
                      <td data-label="Domain">
                        <span>{row.domain}</span>
                        {row.isSubdomain && <span className="tb-oke-sub-tag">subdomain</span>}
                      </td>
                      <td data-label="Checked">{formatCheckedAt(row.checkedAt || result.checkedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="tb-oke-empty">
              <h3>No verified Top 10 rankings found</h3>
              <p>
                We checked {result.candidateCount} candidate keyword{result.candidateCount === 1 ? "" : "s"} against
                Google&apos;s organic Top 10 for {result.countryName} ({result.device}), and {result.domain} did not
                appear in the Top 10 for those candidates.
              </p>
            </div>
          )}

          {Array.isArray(result.candidatesChecked) && result.candidatesChecked.length > 0 && (
            <details className="tb-oke-candidates">
              <summary>
                Candidate keywords checked ({result.candidatesChecked.length}) — distinct from verified ranking results
              </summary>
              <div className="tb-oke-candidate-chips">
                {result.candidatesChecked.map((kw) => (
                  <span key={kw}>{kw}</span>
                ))}
              </div>
            </details>
          )}

          <p className="tb-oke-note">
            These are discovered and verified ranking keywords from tested candidates (excluding ads and AI Overviews),
            not a guaranteed complete list of all keywords {result.domain} ranks for.
          </p>
        </section>
      )}

      <AdFrame
        placement="keyword-explorer-bottom-rectangle"
        width={300}
        height={250}
        adKey={ADSTERRA_KEYS.rectangle}
        className="tb-tools-ad"
        labelClassName="tb-ad-label"
      />

      <div className="tb-tools-back">
        <a href="/free-tools">← Back to all free tools</a>
      </div>
    </main>
  );
}
