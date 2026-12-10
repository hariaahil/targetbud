const base = () => String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const timeout = () => AbortSignal.timeout(18000);
async function db(path, options = {}) {
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base() || !service) throw new Error("Backlink monitoring database is not configured.");
  const r = await fetch(base() + "/rest/v1/" + path, {
    ...options,
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json", Prefer: "return=representation", ...(options.headers || {}) },
    signal: timeout()
  });
  const body = await r.text();
  if (!r.ok) throw new Error("Backlink database returned HTTP " + r.status + ": " + body.slice(0, 180));
  return body ? JSON.parse(body) : [];
}
async function authenticate(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !base() || !process.env.SUPABASE_ANON_KEY) return null;
  const r = await fetch(base() + "/auth/v1/user", { headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(7000) });
  return r.ok ? r.json() : null;
}
function normalizeDomain(value) {
  const raw = String(value || "").trim().slice(0, 300);
  let host;
  try { host = new URL(raw.includes("://") ? raw : "https://" + raw).hostname.toLowerCase().replace(/^www\./, ""); } catch { throw new Error("Enter a valid domain, such as example.com."); }
  if (!host || host.includes(":") || host === "localhost" || host.endsWith(".local") || host.split(".").length < 2 || /^\d+(\.\d+){3}$/.test(host)) throw new Error("Enter a public website domain, not a URL path, IP address or local host.");
  return host;
}
async function dataForSeo(path, task) {
  const login = process.env.DATAFORSEO_LOGIN, password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) throw new Error("Configure DataForSEO credentials to collect backlink history. Provider usage may incur charges.");
  const r = await fetch("https://api.dataforseo.com" + path, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(login + ":" + password).toString("base64"), "Content-Type": "application/json" },
    body: JSON.stringify([task]),
    signal: timeout()
  });
  if (!r.ok) throw new Error("DataForSEO returned HTTP " + r.status + ".");
  const d = await r.json();
  if (d.status_code && d.status_code !== 20000) throw new Error(d.status_message || "DataForSEO request failed.");
  return d.tasks?.[0]?.result?.[0] || {};
}
function key(link) { return String(link.source || "").toLowerCase() + " -> " + String(link.target || "").toLowerCase(); }
async function runSnapshot(project) {
  const target = project.domain;
  const task = { target, include_subdomains: true, backlinks_status_type: "all" };
  const [summaryResult, linksResult] = await Promise.all([
    dataForSeo("/v3/backlinks/summary/live", task),
    dataForSeo("/v3/backlinks/backlinks/live", { ...task, limit: 1000, order_by: ["rank,desc"] })
  ]);
  const s = summaryResult || {};
  const links = (linksResult.items || []).map(v => ({
    source: String(v.url_from || "").slice(0, 2048),
    target: String(v.url_to || "").slice(0, 2048),
    anchor: String(v.anchor || "").slice(0, 500),
    domainRank: v.domain_from_rank ?? null,
    pageRank: v.page_from_rank ?? null,
    firstSeen: v.first_seen || null,
    lastSeen: v.last_seen || null,
    isNofollow: !!v.is_nofollow
  })).filter(v => v.source && v.target);
  const previous = await db("seo_backlink_snapshots?project_id=eq." + project.id + "&select=links&order=checked_at.desc&limit=1");
  const oldLinks = Array.isArray(previous[0]?.links) ? previous[0].links : [];
  const oldKeys = new Set(oldLinks.map(key)), newKeys = new Set(links.map(key));
  const newLinks = links.filter(x => !oldKeys.has(key(x)));
  const missing = oldLinks.filter(x => !newKeys.has(key(x)));
  const reportedTotal = Number(s.backlinks ?? linksResult.total_count ?? links.length);
  const sampleComplete = Number.isFinite(reportedTotal) && reportedTotal <= links.length;
  const snapshot = {
    project_id: project.id, user_id: project.user_id, provider: "DataForSEO",
    summary: { backlinks: s.backlinks ?? null, referringDomains: s.referring_domains ?? null, referringIps: s.referring_ips ?? null, brokenBacklinks: s.broken_backlinks ?? null, rank: s.rank ?? null },
    links, new_links: newLinks, missing_from_sample: missing, sample_complete: sampleComplete, checked_at: new Date().toISOString()
  };
  const saved = await db("seo_backlink_snapshots", { method: "POST", body: JSON.stringify(snapshot) });
  if (project.alerts_enabled && process.env.SEO_BACKLINK_ALERT_WEBHOOK_URL && (newLinks.length || (sampleComplete && missing.length))) {
    try {
      await fetch(process.env.SEO_BACKLINK_ALERT_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "TargetBud backlink monitor for " + target + ": " + (newLinks.length + " newly observed backlinks" + (sampleComplete && missing.length ? "; " + missing.length + " absent from a provider sample marked complete" : "")) + "." }), signal: AbortSignal.timeout(5000) });
    } catch {}
  }
  return { snapshot: saved[0], newLinks: newLinks.length, missingFromSample: missing.length, sampleComplete };
}
function nextRun(frequency) {
  if (frequency === "daily") return new Date(Date.now() + 86400000).toISOString();
  if (frequency === "weekly") return new Date(Date.now() + 7 * 86400000).toISOString();
  return null;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET" && req.headers.authorization === "Bearer " + process.env.CRON_SECRET && process.env.CRON_SECRET) {
    try {
      const due = await db("seo_backlink_projects?active=eq.true&frequency=neq.manual&next_run_at=lte." + encodeURIComponent(new Date().toISOString()) + "&select=*&order=next_run_at.asc&limit=10");
      let checked = 0, failed = 0;
      for (const project of due) {
        try {
          await runSnapshot(project);
          await db("seo_backlink_projects?id=eq." + project.id, { method: "PATCH", body: JSON.stringify({ last_checked_at: new Date().toISOString(), next_run_at: nextRun(project.frequency) }) });
          checked++;
        } catch (e) {
          await db("seo_backlink_projects?id=eq." + project.id, { method: "PATCH", body: JSON.stringify({ next_run_at: nextRun(project.frequency) }) }).catch(() => {});
          failed++;
        }
      }
      return res.status(200).json({ scheduled: true, due: due.length, checked, failed });
    } catch (e) { return res.status(500).json({ error: e.message || "Scheduled backlink scan failed." }); }
  }
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) { res.setHeader("Allow", "GET, POST, PATCH, DELETE"); return res.status(405).json({ error: "Method not allowed." }); }
  try {
    const user = await authenticate(req);
    if (!user?.id) return res.status(401).json({ error: "Sign in to manage backlink monitoring." });
    if (req.method === "GET") {
      const [projects, snapshots] = await Promise.all([
        db("seo_backlink_projects?user_id=eq." + user.id + "&select=*&order=created_at.desc"),
        db("seo_backlink_snapshots?user_id=eq." + user.id + "&select=id,project_id,checked_at,summary,new_links,missing_from_sample,sample_complete&order=checked_at.desc&limit=100")
      ]);
      return res.status(200).json({ projects, snapshots });
    }
    const id = String(req.body?.id || "");
    if (req.method === "POST" && req.body?.action === "create") {
      const domain = normalizeDomain(req.body?.domain);
      const frequency = ["manual", "daily", "weekly"].includes(req.body?.frequency) ? req.body.frequency : "manual";
      const count = await db("seo_backlink_projects?user_id=eq." + user.id + "&active=eq.true&select=id");
      if (count.length >= 5) return res.status(429).json({ error: "Maximum five active backlink monitoring domains per account." });
      const rows = await db("seo_backlink_projects", { method: "POST", body: JSON.stringify({ user_id: user.id, domain, frequency, active: true, alerts_enabled: req.body?.alertsEnabled !== false, next_run_at: nextRun(frequency) }) });
      return res.status(201).json({ project: rows[0] });
    }
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Invalid backlink monitor." });
    const owned = await db("seo_backlink_projects?id=eq." + id + "&user_id=eq." + user.id + "&select=*");
    if (!owned.length) return res.status(404).json({ error: "Backlink monitor not found." });
    if (req.method === "POST" && req.body?.action === "scan") {
      const lastChecked = owned[0].last_checked_at ? new Date(owned[0].last_checked_at).getTime() : 0;
      if (Date.now() - lastChecked < 6 * 60 * 60 * 1000) return res.status(429).json({ error: "A snapshot was already collected in the last six hours. Try again later to control provider usage." });
      const result = await runSnapshot(owned[0]);
      await db("seo_backlink_projects?id=eq." + id + "&user_id=eq." + user.id, { method: "PATCH", body: JSON.stringify({ last_checked_at: new Date().toISOString() }) });
      return res.status(200).json({ ...result, message: "Snapshot saved. Missing items are described as absent from the returned sample, not confirmed deleted." });
    }
    if (req.method === "PATCH") {
      const frequency = req.body?.frequency;
      const patch = {};
      if (["manual", "daily", "weekly"].includes(frequency)) { patch.frequency = frequency; patch.next_run_at = nextRun(frequency); }
      if (typeof req.body?.active === "boolean") patch.active = req.body.active;
      if (typeof req.body?.alerts_enabled === "boolean") patch.alerts_enabled = req.body.alerts_enabled;
      if (!Object.keys(patch).length) return res.status(400).json({ error: "No valid monitoring settings supplied." });
      const rows = await db("seo_backlink_projects?id=eq." + id + "&user_id=eq." + user.id, { method: "PATCH", body: JSON.stringify(patch) });
      return res.status(200).json({ project: rows[0] });
    }
    if (req.method === "DELETE") {
      await db("seo_backlink_projects?id=eq." + id + "&user_id=eq." + user.id, { method: "DELETE" });
      return res.status(200).json({ deleted: true });
    }
    return res.status(400).json({ error: "Unsupported backlink monitor action." });
  } catch (e) { return res.status(400).json({ error: e.message || "Backlink monitor request failed." }); }
}