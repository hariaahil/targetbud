const base = () => String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const timeout = () => AbortSignal.timeout(18000);
async function db(path, options = {}) {
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base() || !service) throw new Error("Competitor history database is not configured.");
  const r = await fetch(base() + "/rest/v1/" + path, {
    ...options,
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json", Prefer: "return=representation", ...(options.headers || {}) },
    signal: timeout()
  });
  const body = await r.text();
  if (!r.ok) throw new Error("Competitor history database returned HTTP " + r.status + ": " + body.slice(0, 180));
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
  try { const u = new URL(raw.includes("://") ? raw : "https://" + raw); if (u.username || u.password || (u.port && u.port !== "443" && u.port !== "80")) throw new Error(); host = u.hostname.toLowerCase().replace(/^www\./, ""); } catch { throw new Error("Enter a valid public domain, such as example.com."); }
  if (!host || host.includes(":") || host === "localhost" || host.endsWith(".local") || host.split(".").length < 2 || /^\d+(\.\d+){3}$/.test(host)) throw new Error("Enter a public website domain, not an IP address or local host.");
  return host;
}
function locationCode() { const n = Number(process.env.DATAFORSEO_LOCATION_CODE || 2356); return Number.isInteger(n) && n > 0 ? n : 2356; }
async function fetchCompetitors(domain) {
  const login = process.env.DATAFORSEO_LOGIN, password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) throw new Error("Configure DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD. Provider usage may incur charges.");
  const r = await fetch("https://api.dataforseo.com/v3/dataforseo_labs/google/competitors_domain/live", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(login + ":" + password).toString("base64"), "Content-Type": "application/json" },
    body: JSON.stringify([{ target: domain, location_code: locationCode(), language_code: process.env.DATAFORSEO_LANGUAGE_CODE || "en", limit: 20 }]),
    signal: timeout()
  });
  if (!r.ok) throw new Error("DataForSEO returned HTTP " + r.status + ".");
  const d = await r.json();
  if (d.status_code && d.status_code !== 20000) throw new Error(d.status_message || "DataForSEO competitor lookup failed.");
  const task = d.tasks?.[0];
  if (task?.status_code && task.status_code !== 20000) throw new Error(task.status_message || "DataForSEO competitor task failed.");
  const items = task?.result?.[0]?.items || [];
  return items.map(x => ({
    domain: String(x.domain || "").toLowerCase().replace(/^www\./, ""),
    keywordCount: x.metrics?.organic?.count ?? null,
    estimatedTraffic: x.metrics?.organic?.etv ?? null,
    topPositionCount: x.metrics?.organic?.pos_1 ?? null
  })).filter(x => x.domain).slice(0, 20);
}
function delta(current, previous) {
  if (current == null || previous == null || !Number.isFinite(Number(current)) || !Number.isFinite(Number(previous))) return null;
  return Number(current) - Number(previous);
}
async function runSnapshot(project) {
  const competitors = await fetchCompetitors(project.domain);
  const previous = await db("seo_competitor_snapshots?project_id=eq." + project.id + "&select=competitors&order=checked_at.desc&limit=1");
  const old = Array.isArray(previous[0]?.competitors) ? previous[0].competitors : [];
  const oldMap = new Map(old.map(x => [x.domain, x]));
  const newMap = new Map(competitors.map(x => [x.domain, x]));
  const newCompetitors = competitors.filter(x => !oldMap.has(x.domain));
  const absent = old.filter(x => !newMap.has(x.domain));
  const metricChanges = competitors.filter(x => oldMap.has(x.domain)).map(x => {
    const p = oldMap.get(x.domain);
    return { domain: x.domain, keywordCountDelta: delta(x.keywordCount, p.keywordCount), estimatedTrafficDelta: delta(x.estimatedTraffic, p.estimatedTraffic), topPositionCountDelta: delta(x.topPositionCount, p.topPositionCount), previousKeywordCount: p.keywordCount, keywordCount: x.keywordCount, previousEstimatedTraffic: p.estimatedTraffic, estimatedTraffic: x.estimatedTraffic };
  });
  const saved = await db("seo_competitor_snapshots", { method: "POST", body: JSON.stringify({
    project_id: project.id, user_id: project.user_id, provider: "DataForSEO", location_code: locationCode(),
    competitors, new_competitors: newCompetitors, absent_from_latest_sample: absent, metric_changes: metricChanges, sample_limit: 20
  }) });
  if (project.alerts_enabled && process.env.SEO_COMPETITOR_ALERT_WEBHOOK_URL && newCompetitors.length) {
    try { await fetch(process.env.SEO_COMPETITOR_ALERT_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "TargetBud competitor monitor for " + project.domain + ": " + newCompetitors.length + " new domains appeared in the latest top-20 competitor sample." }), signal: AbortSignal.timeout(5000) }); } catch {}
  }
  return { snapshot: saved[0], newCompetitors: newCompetitors.length, absentFromSample: absent.length };
}
function nextRun(frequency) {
  if (frequency === "daily") return new Date(Date.now() + 86400000).toISOString();
  if (frequency === "weekly") return new Date(Date.now() + 7 * 86400000).toISOString();
  return null;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET" && process.env.CRON_SECRET && req.headers.authorization === "Bearer " + process.env.CRON_SECRET) {
    try {
      const due = await db("seo_competitor_projects?active=eq.true&frequency=neq.manual&next_run_at=lte." + encodeURIComponent(new Date().toISOString()) + "&select=*&order=next_run_at.asc&limit=10");
      let checked = 0, failed = 0;
      for (const project of due) {
        try {
          await runSnapshot(project);
          await db("seo_competitor_projects?id=eq." + project.id, { method: "PATCH", body: JSON.stringify({ last_checked_at: new Date().toISOString(), next_run_at: nextRun(project.frequency), updated_at: new Date().toISOString() }) });
          checked++;
        } catch {
          await db("seo_competitor_projects?id=eq." + project.id, { method: "PATCH", body: JSON.stringify({ next_run_at: nextRun(project.frequency), updated_at: new Date().toISOString() }) }).catch(() => {});
          failed++;
        }
      }
      return res.status(200).json({ scheduled: true, due: due.length, checked, failed });
    } catch (e) { return res.status(500).json({ error: e.message || "Scheduled competitor scan failed." }); }
  }
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) { res.setHeader("Allow", "GET, POST, PATCH, DELETE"); return res.status(405).json({ error: "Method not allowed." }); }
  try {
    const user = await authenticate(req);
    if (!user?.id) return res.status(401).json({ error: "Sign in to manage competitor history." });
    if (req.method === "GET") {
      const [projects, snapshots] = await Promise.all([
        db("seo_competitor_projects?user_id=eq." + user.id + "&select=*&order=created_at.desc"),
        db("seo_competitor_snapshots?user_id=eq." + user.id + "&select=id,project_id,checked_at,competitors,new_competitors,absent_from_latest_sample,metric_changes,location_code&order=checked_at.desc&limit=100")
      ]);
      return res.status(200).json({ projects, snapshots });
    }
    if (req.method === "POST" && req.body?.action === "create") {
      const domain = normalizeDomain(req.body?.domain);
      const frequency = ["manual", "daily", "weekly"].includes(req.body?.frequency) ? req.body.frequency : "manual";
      const count = await db("seo_competitor_projects?user_id=eq." + user.id + "&active=eq.true&select=id");
      if (count.length >= 5) return res.status(429).json({ error: "Maximum five active competitor domains per account." });
      const existing = await db("seo_competitor_projects?user_id=eq." + user.id + "&domain=eq." + encodeURIComponent(domain) + "&select=id");
      if (existing.length) return res.status(409).json({ error: "This domain is already in your competitor history workspace." });
      const rows = await db("seo_competitor_projects", { method: "POST", body: JSON.stringify({ user_id: user.id, domain, frequency, active: true, alerts_enabled: req.body?.alertsEnabled === true, next_run_at: nextRun(frequency) }) });
      return res.status(201).json({ project: rows[0] });
    }
    const id = String(req.body?.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Invalid competitor project." });
    const owned = await db("seo_competitor_projects?id=eq." + id + "&user_id=eq." + user.id + "&select=*");
    if (!owned.length) return res.status(404).json({ error: "Competitor project not found." });
    if (req.method === "POST" && req.body?.action === "scan") {
      const cutoff = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
      const claimFilter = owned[0].last_checked_at
        ? "&last_checked_at=lt." + encodeURIComponent(cutoff)
        : "&last_checked_at=is.null";
      const claimedAt = new Date().toISOString();
      const claimed = await db("seo_competitor_projects?id=eq." + id + "&user_id=eq." + user.id + claimFilter, { method: "PATCH", body: JSON.stringify({ last_checked_at: claimedAt, updated_at: claimedAt }) });
      if (!claimed.length) return res.status(429).json({ error: "A competitor snapshot is already running or was collected in the last six hours." });
      const result = await runSnapshot(owned[0]);
      return res.status(200).json({ ...result, message: "Competitor sample saved. Missing domains mean absent from this top-20 sample, not confirmed lost." });
    }
    if (req.method === "PATCH") {
      const patch = { updated_at: new Date().toISOString() };
      if (req.body?.active === true && !owned[0].active) {
        const active = await db("seo_competitor_projects?user_id=eq." + user.id + "&active=eq.true&select=id");
        if (active.length >= 5) return res.status(429).json({ error: "Maximum five active competitor domains per account." });
      }
      if (typeof req.body?.active === "boolean") patch.active = req.body.active;
      if (typeof req.body?.alerts_enabled === "boolean") patch.alerts_enabled = req.body.alerts_enabled;
      if (["manual", "daily", "weekly"].includes(req.body?.frequency)) { patch.frequency = req.body.frequency; patch.next_run_at = nextRun(req.body.frequency); }
      if (Object.keys(patch).length === 1) return res.status(400).json({ error: "Provide active, alerts_enabled or frequency." });
      const rows = await db("seo_competitor_projects?id=eq." + id + "&user_id=eq." + user.id, { method: "PATCH", body: JSON.stringify(patch) });
      return res.status(200).json({ project: rows[0] });
    }
    if (req.method === "DELETE") {
      await db("seo_competitor_projects?id=eq." + id + "&user_id=eq." + user.id, { method: "DELETE" });
      return res.status(200).json({ deleted: true });
    }
    return res.status(400).json({ error: "Unsupported competitor history action." });
  } catch (e) { return res.status(500).json({ error: e.message || "Competitor history request failed." }); }
}
