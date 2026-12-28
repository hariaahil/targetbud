import React, { useEffect, useMemo, useState } from "react";
import "./seo-analyzer.css";

function projectKey(value) {
  try {
    const raw = String(value || "");
    const parsed = new URL(raw.includes("://") ? raw : "https://" + raw);
    return parsed.hostname.toLowerCase().replace(/^www[.]/, "");
  } catch {
    return "";
  }
}
function number(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}
function position(value) {
  return value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(1);
}
function exportRows(rows) {
  if (!rows?.length) return;
  const columns = ["query", "position", "previousPosition", "positionChange", "clicks", "impressions", "ctr"];
  const quote = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const csv = [columns.map(quote).join(","), ...rows.map(row => columns.map(key => quote(key === "ctr" ? (Number(row[key] || 0) * 100).toFixed(2) + "%" : row[key])).join(","))].join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "targetbud-search-console-rankings.csv";
  link.click();
  URL.revokeObjectURL(href);
}

export default function SeoPositionWorkspace({ session, domain, onConnectSearchConsole }) {
  const [days, setDays] = useState("28");
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = projectKey(domain);

  async function loadRankings() {
    if (!session?.access_token || !key) return;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ action: "rankings", service: "searchConsole", projectKey: key, days });
      const response = await fetch("/api/seo-google?" + params.toString(), {
        headers: { Authorization: "Bearer " + session.access_token }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Search Console rankings could not be loaded.");
      setData(payload);
    } catch (err) {
      setError(err.message || "Search Console rankings could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (session?.access_token && key) loadRankings();
  }, [session?.access_token, key, days]);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.rows || []).filter(row => !query || row.query.toLowerCase().includes(query));
  }, [data?.rows, search]);
  const daily = data?.daily || [];
  const totals = data?.totals || {};

  return <div className="seo-gsc-position">
    <div className="seo-gsc-heading">
      <div>
        <span className="seo-position-eyebrow">FREE · GOOGLE SEARCH CONSOLE</span>
        <h4>Keyword positions from real search data</h4>
        <p>See the queries your website actually appears for, with average position, clicks, impressions and historical changes.</p>
      </div>
      <div className="seo-gsc-actions">
        <button type="button" className="seo-secondary" onClick={() => onConnectSearchConsole?.()}>Google settings</button>
        <button type="button" disabled={busy || !session?.access_token || !key} onClick={loadRankings}>{busy ? "Refreshing…" : "Refresh data"}</button>
      </div>
    </div>

    {!session?.access_token ? <div className="seo-gsc-connect">
      <strong>Sign in to view Search Console rankings</strong>
      <p>Position data is private to your connected Google account and selected project.</p>
      <button type="button" onClick={() => onConnectSearchConsole?.()}>Open Google settings</button>
    </div> : !key ? <div className="seo-gsc-connect">
      <strong>Select a website project</strong>
      <p>Choose a project with a valid website domain to load its Search Console data.</p>
    </div> : data && data.configured === false ? <div className="seo-gsc-connect">
      <strong>{data.connected ? "Choose a Search Console property" : "Connect Google Search Console"}</strong>
      <p>{data.message || "Connect a verified Search Console property for this project."}</p>
      <button type="button" onClick={() => onConnectSearchConsole?.()}>Connect Search Console</button>
    </div> : <>
      <div className="seo-gsc-toolbar">
        <label><span>Date range</span><select value={days} onChange={event => setDays(event.target.value)}>
          <option value="7">Last 7 days</option>
          <option value="28">Last 28 days</option>
          <option value="90">Last 90 days</option>
        </select></label>
        <label className="seo-gsc-search"><span>Filter keywords</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search queries…" /></label>
        <span className="seo-gsc-updated">{data?.updatedThrough ? "Data through " + data.updatedThrough : ""}</span>
      </div>
      {error && <p className="seo-error" role="alert">{error}</p>}
      {busy && !data ? <p>Loading Search Console data…</p> : <>
        <div className="seo-gsc-metrics">
          <article><span>Clicks</span><strong>{number(totals.clicks)}</strong></article>
          <article><span>Impressions</span><strong>{number(totals.impressions)}</strong></article>
          <article><span>Average position</span><strong>{position(totals.averagePosition)}</strong></article>
          <article><span>Queries found</span><strong>{number(totals.queries)}</strong></article>
        </div>
        {rows.length > 0 && (() => {
          const top3 = rows.filter(r => r.position != null && Number(r.position) <= 3.5).length;
          const top10 = rows.filter(r => r.position != null && Number(r.position) > 3.5 && Number(r.position) <= 10.5).length;
          const top20 = rows.filter(r => r.position != null && Number(r.position) > 10.5 && Number(r.position) <= 20.5).length;
          const beyond = rows.filter(r => r.position != null && Number(r.position) > 20.5).length;
          return (
            <div className="seo-gsc-distribution" aria-label="Position distribution">
              <article><span>Top 3</span><strong>{top3}</strong></article>
              <article><span>Positions 4–10</span><strong>{top10}</strong></article>
              <article><span>Positions 11–20</span><strong>{top20}</strong></article>
              <article><span>Positions 21+</span><strong>{beyond}</strong></article>
            </div>
          );
        })()}
        {daily.length > 1 && (() => {
          const maxClicks = Math.max(1, ...daily.map(d => Number(d.clicks) || 0));
          const maxImpr = Math.max(1, ...daily.map(d => Number(d.impressions) || 0));
          const ptsClicks = daily.map((d, i) => `${30 + (i / Math.max(1, daily.length - 1)) * 690},${150 - ((Number(d.clicks) || 0) / maxClicks) * 125}`).join(" ");
          const ptsImpr = daily.map((d, i) => `${30 + (i / Math.max(1, daily.length - 1)) * 690},${150 - ((Number(d.impressions) || 0) / maxImpr) * 125}`).join(" ");
          return (
            <section className="seo-ga4-trend" style={{ marginBottom: 18 }}>
              <div className="seo-ga4-section-heading"><div><h4>Visibility trend</h4><p>Daily Search Console clicks and impressions</p></div><span>{daily.length} days</span></div>
              <div className="seo-ga4-line-chart" role="img" aria-label="Search Console clicks and impressions trend">
                <svg viewBox="0 0 750 175" preserveAspectRatio="none">
                  <line x1="30" y1="25" x2="720" y2="25" />
                  <line x1="30" y1="88" x2="720" y2="88" />
                  <line x1="30" y1="150" x2="720" y2="150" />
                  <polyline fill="none" stroke="#3979c8" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={ptsImpr} />
                  <polyline fill="none" stroke="#1b9a75" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={ptsClicks} />
                </svg>
                <div className="seo-ga4-chart-dates"><span>{daily[0]?.date || ""}</span><span>{daily[Math.floor(daily.length / 2)]?.date || ""}</span><span>{daily[daily.length - 1]?.date || ""}</span></div>
              </div>
              <div className="seo-ga4-chart-legend"><span><i style={{ background: "#1b9a75" }} />Clicks</span><span><i style={{ background: "#3979c8" }} />Impressions</span></div>
            </section>
          );
        })()}
        <div className="seo-gsc-section-title"><div><b>Search queries</b><p>Position change compares this period with the previous period of equal length. A positive change means improvement.</p></div>
          <button type="button" className="seo-export" disabled={!rows.length} onClick={() => exportRows(rows)}>Export CSV</button>
        </div>
        {rows.length ? <div className="seo-table-wrap">
          <table className="seo-data-table"><thead><tr><th>Keyword</th><th>Avg. position</th><th>Change</th><th>Clicks</th><th>Impressions</th><th>CTR</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.query}>
              <td>{row.query}</td><td>{position(row.position)}</td>
              <td className={row.trend === "improved" ? "seo-gsc-up" : row.trend === "declined" ? "seo-gsc-down" : ""}>
                {row.positionChange == null ? "—" : (row.positionChange > 0 ? "↑ " : row.positionChange < 0 ? "↓ " : "") + Math.abs(row.positionChange).toFixed(1)}
              </td>
              <td>{number(row.clicks)}</td><td>{number(row.impressions)}</td><td>{(Number(row.ctr || 0) * 100).toFixed(2)}%</td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="seo-gsc-empty"><strong>No query data for this period</strong><p>Search Console may not have enough impressions for this project or date range yet.</p></div>}

        <div className="seo-gsc-section-title"><div><b>Daily site performance</b><p>Site-wide average position and search performance by day. Google delays finalized data for recent dates.</p></div></div>
        {daily.length ? <div className="seo-table-wrap"><table className="seo-data-table"><thead><tr><th>Date</th><th>Average position</th><th>Clicks</th><th>Impressions</th><th>CTR</th></tr></thead>
          <tbody>{daily.slice(-14).reverse().map(row => <tr key={row.date}><td>{row.date}</td><td>{position(row.position)}</td><td>{number(row.clicks)}</td><td>{number(row.impressions)}</td><td>{(Number(row.ctr || 0) * 100).toFixed(2)}%</td></tr>)}</tbody>
        </table></div> : <p>No daily history is available for this period.</p>}
      </>}
      <p className="seo-gsc-disclaimer">Source: Google Search Console. Average position is not an exact live Google rank. Google typically delays finalized data by a few days; TargetBud does not estimate missing positions or use a paid SERP API for this view.</p>
    </>}
    {error && data?.configured === false && <p className="seo-error" role="alert">{error}</p>}
  </div>;
}
