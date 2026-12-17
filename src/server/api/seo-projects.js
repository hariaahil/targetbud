function send(res, status, data) {
  return res.status(status).json(data);
}

const base = () => String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const anonKey = () => process.env.SUPABASE_ANON_KEY || "";
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || "";

async function authenticate(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !base() || !anonKey() || !serviceKey()) return null;
  const response = await fetch(base() + "/auth/v1/user", {
    headers: { apikey: anonKey(), Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? { id: user.id } : null;
}

async function database(path, options = {}) {
  const response = await fetch(base() + "/rest/v1/" + path, {
    ...options,
    headers: {
      apikey: serviceKey(),
      Authorization: "Bearer " + serviceKey(),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(10000)
  });
  const body = await response.text();
  if (!response.ok) {
    let message = "";
    try {
      const payload = JSON.parse(body);
      message = payload.message || payload.details || payload.hint || "";
    } catch {}
    const error = new Error(message ? String(message).slice(0, 240) : "Project storage is unavailable.");
    error.status = response.status;
    throw error;
  }
  return body ? JSON.parse(body) : [];
}

function normalizeProject(input, userId) {
  const rawUrl = typeof input?.url === "string" ? input.url.trim() : "";
  if (!rawUrl || rawUrl.length > 2048) throw new Error("Enter a valid website URL.");
  let url;
  try { url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : "https://" + rawUrl); }
  catch { throw new Error("Enter a valid website URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      !url.hostname.includes(".") || url.hostname === "localhost" ||
      url.hostname.endsWith(".local") || url.hostname.endsWith(".internal") ||
      url.hostname.endsWith(".test") || url.hostname.endsWith(".invalid") ||
      url.hostname.endsWith(".example") || url.hostname.endsWith(".onion") ||
      url.hostname.endsWith(".arpa") || /^[0-9.]+$/.test(url.hostname) ||
      url.hostname.includes(":") || (url.port && !((url.protocol === "http:" && url.port === "80") ||
      (url.protocol === "https:" && url.port === "443"))) {
    throw new Error("Only public HTTP or HTTPS website domains are supported.");
  }
  url.hash = "";
  url.username = "";
  url.password = "";
  const domain = url.hostname.toLowerCase().replace(/^www\./, "");
  const createdAt = input.createdAt && Number.isFinite(Date.parse(input.createdAt))
    ? new Date(input.createdAt).toISOString()
    : new Date().toISOString();
  const lastOpenedAt = input.lastOpenedAt && Number.isFinite(Date.parse(input.lastOpenedAt))
    ? new Date(input.lastOpenedAt).toISOString()
    : createdAt;
  return {
    user_id: userId,
    domain,
    url: url.origin,
    created_at: createdAt,
    last_opened_at: lastOpenedAt,
    updated_at: new Date().toISOString()
  };
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");

  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return send(res, 405, { error: "Method not allowed." });
  }
  if (!base() || !anonKey() || !serviceKey()) {
    return send(res, 503, { error: "Cloud project storage is not configured." });
  }

  try {
    const user = await authenticate(req);
    if (!user) return send(res, 401, { error: "Sign in to manage SEO projects." });

    if (req.method === "GET") {
      const query = new URLSearchParams({
        select: "id,domain,url,created_at,last_opened_at,updated_at,settings",
        user_id: "eq." + user.id,
        order: "last_opened_at.desc,created_at.desc",
        limit: "20"
      });
      const projects = await database("seo_projects?" + query);
      return send(res, 200, { projects });
    }

    if (req.method === "POST") {
      const rawProjects = Array.isArray(req.body?.projects)
        ? req.body.projects
        : [req.body?.project || req.body];
      if (!rawProjects.length || rawProjects.length > 20) {
        return send(res, 400, { error: "Add between 1 and 20 projects at a time." });
      }
      let rows;
      try { rows = rawProjects.map(item => normalizeProject(item, user.id)); }
      catch (error) { return send(res, 400, { error: error.message }); }
      const saved = await database("seo_projects?on_conflict=user_id,domain", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(rows)
      });
      return send(res, 200, { projects: saved, project: saved[0] || null });
    }

    const body = req.body || {};
    const id = String(body.id || "");
    if (!uuidPattern.test(id)) return send(res, 400, { error: "Choose a valid SEO project." });

    if (req.method === "PATCH") {
      const lastOpenedAt = body.lastOpenedAt && Number.isFinite(Date.parse(body.lastOpenedAt))
        ? new Date(body.lastOpenedAt).toISOString()
        : new Date().toISOString();
      const updated = await database("seo_projects?id=eq." + encodeURIComponent(id) +
        "&user_id=eq." + encodeURIComponent(user.id), {
          method: "PATCH",
          body: JSON.stringify({ last_opened_at: lastOpenedAt, updated_at: new Date().toISOString() })
        });
      if (!updated.length) return send(res, 404, { error: "SEO project not found." });
      return send(res, 200, { project: updated[0] });
    }

    const removed = await database("seo_projects?id=eq." + encodeURIComponent(id) +
      "&user_id=eq." + encodeURIComponent(user.id), { method: "DELETE" });
    if (!removed.length) return send(res, 404, { error: "SEO project not found." });
    return send(res, 200, { deleted: true, id });
  } catch (error) {
    return send(res, error.status === 401 ? 401 : 500, {
      error: error.message || "Could not save SEO projects."
    });
  }
}
