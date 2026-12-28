import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const services = {
  analytics: {
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    label: "Google Analytics",
    callback: "analytics"
  },
  searchConsole: {
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
    label: "Google Search Console",
    callback: "searchConsole"
  }
};
const cookie = "tb_google_oauth";
const base = () => String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const clientId = () => process.env.GOOGLE_OAUTH_CLIENT_ID || "";
const clientSecret = () => process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";
const redirectUri = () => process.env.GOOGLE_OAUTH_REDIRECT_URI || "";
function encryptionKey() {
  const value = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error("Google connection storage is not configured.");
  return Buffer.from(value, "hex");
}
function seal(value) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), data.toString("hex")].join(".");
}
function unseal(value) {
  const [iv, tag, data] = String(value || "").split(".");
  if (!iv || !tag || !data) throw new Error("Stored Google connection is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(data, "hex")), decipher.final()]).toString("utf8");
}
function signed(value) {
  return createHmac("sha256", encryptionKey()).update(value).digest("hex");
}
function setStateCookie(res, value) {
  res.setHeader("Set-Cookie", cookie + "=" + encodeURIComponent(value + "." + signed(value)) + "; HttpOnly; Secure; SameSite=Lax; Path=/api/; Max-Age=600");
}
function clearStateCookie(res) {
  res.setHeader("Set-Cookie", cookie + "=; HttpOnly; Secure; SameSite=Lax; Path=/api/; Max-Age=0");
}
function validSignature(value, signature) {
  const expected = Buffer.from(signed(value), "hex"), actual = Buffer.from(signature || "", "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function configReady() {
  return !!(base() && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY &&
    clientId() && clientSecret() && redirectUri());
}
async function authUser(req) {
  const access = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!access || !base() || !process.env.SUPABASE_ANON_KEY) return null;
  const response = await fetch(base() + "/auth/v1/user", {
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + access },
    signal: AbortSignal.timeout(8000)
  });
  return response.ok ? response.json() : null;
}
async function db(path, options = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(base() + "/rest/v1/" + path, {
    ...options,
    headers: {
      apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json",
      Prefer: "return=representation", ...(options.headers || {})
    },
    signal: AbortSignal.timeout(10000)
  });
  const text = await response.text();
  if (!response.ok) {
    let detail = "";
    try { const payload = JSON.parse(text); detail = payload.message || payload.details || payload.hint || payload.code || ""; } catch {}
    throw new Error("Google connection storage is unavailable" + (detail ? ": " + String(detail).slice(0, 240) : "."));
  }
  return text ? JSON.parse(text) : [];
}
function serviceName(value) {
  if (!Object.hasOwn(services, value)) throw new Error("Choose Analytics or Search Console.");
  return value;
}
async function tokenFor(userId, service, connectionId) {
  const rows = await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(userId) +
    "&service=eq." + encodeURIComponent(service) +
    (connectionId ? "&id=eq." + encodeURIComponent(connectionId) : "") +
    "&select=id,refresh_token_encrypted&order=updated_at.desc&limit=1");
  if (!rows.length) throw new Error("Connect " + services[service].label + " first.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId(), client_secret: clientSecret(),
      refresh_token: unseal(rows[0].refresh_token_encrypted), grant_type: "refresh_token"
    }), signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error_description || payload.error || "Google token refresh failed.");
  return payload.access_token;
}
async function google(url, token, options = {}) {
  const response = await fetch(url, {
    ...options, headers: { Authorization: "Bearer " + token, ...(options.headers || {}) },
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message || "Google API request failed (" + response.status + ").");
  return payload;
}
async function callback(req, res, url) {
  const query = url.searchParams;
  const cookies = Object.fromEntries(String(req.headers.cookie || "").split(";").map(x => {
    const i = x.indexOf("="); return i < 0 ? [] : [x.slice(0, i).trim(), decodeURIComponent(x.slice(i + 1).trim())];
  }).filter(x => x.length === 2));
  const [state, mac] = String(cookies[cookie] || "").split(".");
  const requestState = query.get("state") || "";
  if (!state || !mac || requestState !== state || !validSignature(state, mac)) {
    return res.status(400).send("Google connection could not be verified. Close this window and try again.");
  }
  let payload;
  try { payload = JSON.parse(Buffer.from(state, "base64url").toString("utf8")); } catch {}
  const service = serviceName(payload?.service);
  if (query.has("error")) {
    clearStateCookie(res);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(callbackPage(service, false, query.get("error_description") || "Google authorization was cancelled."));
  }
  const code = query.get("code");
  if (!code || !payload?.uid || !payload?.nonce) return res.status(400).send("Google authorization response is incomplete.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: clientId(), client_secret: clientSecret(),
      redirect_uri: redirectUri(), grant_type: "authorization_code"
    }), signal: AbortSignal.timeout(10000)
  });
  const token = await response.json();
  if (!response.ok || !token.refresh_token) {
    clearStateCookie(res);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(callbackPage(service, false, "Google did not provide offline access. Remove TargetBud access in Google and reconnect."));
  }
  const profile = await google("https://www.googleapis.com/oauth2/v2/userinfo", token.access_token);
  await db("seo_google_connections_v2?on_conflict=user_id,service,account_email", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      user_id: payload.uid, service, account_email: String(profile.email || "").slice(0, 254),
      refresh_token_encrypted: seal(token.refresh_token), scope: String(token.scope || services[service].scope),
      updated_at: new Date().toISOString()
    })
  });
  clearStateCookie(res);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(callbackPage(service, true, ""));
}
function callbackPage(service, success, message) {
  const safe = String(message || "").replace(/[<>]/g, "");
  return "<!doctype html><meta charset=utf-8><title>Google connection</title><p>" +
    (success ? "Connection complete. You can close this window." : "Connection not completed: " + safe) +
    "</p><script>if(window.opener){window.opener.postMessage({type:'targetbud-google-oauth',service:" +
    JSON.stringify(service) + ",success:" + JSON.stringify(success) + ",message:" + JSON.stringify(safe) +
    "},location.origin)}if(" + JSON.stringify(success) + ")setTimeout(()=>window.close(),500)</script>";
}
async function resourceList(userId, service, connectionId) {
  const token = await tokenFor(userId, service, connectionId);
  if (service === "searchConsole") {
    const data = await google("https://www.googleapis.com/webmasters/v3/sites", token);
    return { properties: data.siteEntry || [] };
  }
  const accounts = [];
  let accountPageToken = "";
  do {
    const query = new URLSearchParams({ pageSize: "200" });
    if (accountPageToken) query.set("pageToken", accountPageToken);
    const page = await google("https://analyticsadmin.googleapis.com/v1beta/accounts?" + query, token);
    accounts.push(...(page.accounts || []));
    accountPageToken = page.nextPageToken || "";
  } while (accountPageToken);

  const properties = [];
  for (const account of accounts) {
    let propertyPageToken = "";
    do {
      const query = new URLSearchParams({ filter: "parent:" + account.name, pageSize: "200" });
      if (propertyPageToken) query.set("pageToken", propertyPageToken);
      const page = await google("https://analyticsadmin.googleapis.com/v1beta/properties?" + query, token);
      properties.push(...(page.properties || []));
      propertyPageToken = page.nextPageToken || "";
    } while (propertyPageToken);
  }
  return { accounts, properties };
}
async function saveSelection(userId, service, body) {
  const selection = service === "analytics"
    ? { property_id: String(body.propertyId || "").slice(0, 80), account_id: String(body.accountId || "").slice(0, 80) }
    : { property_id: String(body.propertyId || "").slice(0, 2048), account_id: null };
  if (!selection.property_id) throw new Error("Choose a property first.");
  const connectionId = String(body.connectionId || "");
  const projectKey = String(body.projectKey || "").toLowerCase().replace(/^www\./, "").slice(0, 253);
  if (!connectionId || !projectKey || !/^[a-z0-9.-]+$/.test(projectKey)) throw new Error("Choose a project and Google account.");
  const connections = await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(userId) +
    "&service=eq." + encodeURIComponent(service) + "&id=eq." + encodeURIComponent(connectionId) + "&select=id");
  if (!connections.length) throw new Error("That Google account is not connected to your user.");
  const rows = await db("seo_google_project_properties?on_conflict=user_id,project_key,service", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      user_id: userId, project_key: projectKey, service, connection_id: connectionId,
      selected_account: selection.account_id, selected_property: selection.property_id,
      updated_at: new Date().toISOString()
    })
  });
  return rows[0] || { selected_property: selection.property_id };
}
async function dashboardMetrics(userId, service, projectKey, days = 30) {
  const key = String(projectKey || "").toLowerCase().replace(/^www\./, "").slice(0, 253);
  if (!key || !/^[a-z0-9.-]+$/.test(key)) return { connected: false, configured: false, message: "Choose a project to view its Google data." };
  const rows = await db("seo_google_project_properties?user_id=eq." + encodeURIComponent(userId) +
    "&project_key=eq." + encodeURIComponent(key) + "&service=eq." + encodeURIComponent(service) +
    "&select=selected_property,selected_account,connection_id&limit=1");
  if (!rows.length || !rows[0].selected_property) return { connected: !!rows.length, configured: false, message: "Choose a " + services[service].label + " property to view its data." };
  const connectionRows = await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(userId) +
    "&id=eq." + encodeURIComponent(rows[0].connection_id) + "&select=account_email&limit=1");
  if (!connectionRows.length) return { connected: false, configured: false, message: "Reconnect the Google account mapped to this project." };
  const token = await tokenFor(userId, service, rows[0].connection_id), property = rows[0].selected_property;
  const span = [7, 28, 30, 90].includes(Number(days)) ? Number(days) : 30;
  const end = new Date(Date.now() - 3 * 86400000);
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - span + 1);
  const previousEnd = new Date(start); previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
  const previousStart = new Date(previousEnd); previousStart.setUTCDate(previousStart.getUTCDate() - span + 1);
  const fmt = d => d.toISOString().slice(0, 10);
  if (service === "analytics") {
    const endpoint = "https://analyticsdata.googleapis.com/v1beta/properties/" + encodeURIComponent(property) + ":runReport";
    const metricNames = ["totalUsers", "sessions", "engagedSessions", "userEngagementDuration", "engagementRate"];
    const [summary, trend] = await Promise.all([
      google(endpoint, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        dateRanges: [{ startDate: fmt(start), endDate: fmt(end) }, { startDate: fmt(previousStart), endDate: fmt(previousEnd) }],
        metrics: metricNames.map(name => ({ name }))
      }) }),
      google(endpoint, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        dateRanges: [{ startDate: fmt(start), endDate: fmt(end) }],
        dimensions: [{ name: "date" }, { name: "sessionDefaultChannelGroup" }],
        metrics: [{ name: "sessions" }],
        orderBys: [{ dimension: { dimensionName: "date" } }], limit: 10000
      }) })
    ]);
    const current = summary.rows?.find(row => String(row.dimensionValues?.[0]?.value || "").endsWith("0")) || summary.rows?.[0];
    const previous = summary.rows?.find(row => String(row.dimensionValues?.[0]?.value || "").endsWith("1")) || null;
    const val = (row, index) => { const n = Number(row?.metricValues?.[index]?.value); return Number.isFinite(n) ? n : null; };
    const summaryMetrics = {};
    metricNames.forEach((name, index) => {
      const value = val(current, index), prior = val(previous, index);
      const key = name === "totalUsers" ? "users" : name === "userEngagementDuration" ? "averageEngagementTime" : name;
      const currentValue = name === "userEngagementDuration" ? (value == null || val(current, 0) == null || val(current, 0) === 0 ? null : value / val(current, 0)) : value;
      const previousValue = name === "userEngagementDuration" ? (prior == null || val(previous, 0) == null || val(previous, 0) === 0 ? null : prior / val(previous, 0)) : prior;
      summaryMetrics[key] = {
        value: currentValue,
        previous: previousValue,
        change: currentValue == null || previousValue == null || previousValue === 0 ? null : ((currentValue - previousValue) / previousValue) * 100
      };
    });
    const engagedPerUser = (row) => {
      const users = val(row, 0), engaged = val(row, 2);
      return users == null || users === 0 || engaged == null ? null : engaged / users;
    };
    const currentEngagedPerUser = engagedPerUser(current), previousEngagedPerUser = engagedPerUser(previous);
    summaryMetrics.engagedSessionsPerUser = {
      value: currentEngagedPerUser,
      previous: previousEngagedPerUser,
      change: currentEngagedPerUser == null || previousEngagedPerUser == null || previousEngagedPerUser === 0 ? null : ((currentEngagedPerUser - previousEngagedPerUser) / previousEngagedPerUser) * 100
    };
    const dateMap = new Map(), channelMap = new Map();
    for (const row of trend.rows || []) {
      const date = row.dimensionValues?.[0]?.value || "", raw = row.dimensionValues?.[1]?.value || "Unassigned";
      if (!date) continue;
      const channel = /direct/i.test(raw) ? "Direct" : /referral/i.test(raw) ? "Referral" : /organic search/i.test(raw) ? "Organic Search" : /organic social/i.test(raw) ? "Organic Social" : /paid search|cross-network/i.test(raw) ? "Paid Search" : /email/i.test(raw) ? "Email" : /affiliate/i.test(raw) ? "Affiliates" : /display/i.test(raw) ? "Display" : /organic.*(ai|assistant)|ai assistant/i.test(raw) ? "AI Assistant" : raw;
      const sessions = Math.max(0, Number(row.metricValues?.[0]?.value) || 0);
      if (!dateMap.has(date)) dateMap.set(date, { date });
      const dateRow = dateMap.get(date); dateRow[channel] = (dateRow[channel] || 0) + sessions;
      if (!channelMap.has(channel)) channelMap.set(channel, new Map());
      channelMap.get(channel).set(date, (channelMap.get(channel).get(date) || 0) + sessions);
    }
    const daily = [...dateMap.values()].sort((a, b) => a.date.localeCompare(b.date));
    const channels = [...channelMap.entries()].map(([name, values]) => ({ name, points: daily.map(row => ({ date: row.date, sessions: values.get(row.date) || 0 })) })).sort((a, b) => a.name.localeCompare(b.name));
    return { connected: true, configured: true, service, property, accountEmail: connectionRows[0].account_email,
      days: span, startDate: fmt(start), endDate: fmt(end), previousStartDate: fmt(previousStart), previousEndDate: fmt(previousEnd),
      summary: summaryMetrics, rows: daily, channels };
  }
  const data = await google("https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(property) + "/searchAnalytics/query", token, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: fmt(start), endDate: fmt(end), dimensions: ["date"], rowLimit: 100, dataState: "final" })
    });
  return { connected: true, configured: true, service, property, accountEmail: connectionRows[0].account_email,
    startDate: fmt(start), endDate: fmt(end), rows: (data.rows || []).map(r => ({
      date: r.keys?.[0] || "", clicks: Number(r.clicks || 0), impressions: Number(r.impressions || 0),
      ctr: Number(r.ctr || 0), position: Number(r.position || 0)
    })) };
}

export function getSearchConsoleDateRanges(days = 28, now = new Date()) {
  const span = [7, 28, 90].includes(Number(days)) ? Number(days) : 28;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const end = new Date(today - 3 * 86400000);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - span + 1);
  const previousEnd = new Date(start);
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setUTCDate(previousStart.getUTCDate() - span + 1);
  const format = value => value.toISOString().slice(0, 10);
  return {
    days: span,
    startDate: format(start),
    endDate: format(end),
    previousStartDate: format(previousStart),
    previousEndDate: format(previousEnd)
  };
}

export function aggregateSearchConsoleQueryRows(rows = []) {
  const grouped = new Map();
  for (const row of rows) {
    const query = String(row?.keys?.[0] || "").trim();
    if (!query) continue;
    const clicks = Math.max(0, Number(row.clicks) || 0);
    const impressions = Math.max(0, Number(row.impressions) || 0);
    const position = Math.max(0, Number(row.position) || 0);
    const current = grouped.get(query) || {
      query, clicks: 0, impressions: 0, weightedPosition: 0, positionWeight: 0
    };
    current.clicks += clicks;
    current.impressions += impressions;
    if (impressions > 0 && position > 0) {
      current.weightedPosition += position * impressions;
      current.positionWeight += impressions;
    }
    grouped.set(query, current);
  }
  return [...grouped.values()].map(row => ({
    query: row.query,
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.impressions ? row.clicks / row.impressions : 0,
    position: row.positionWeight ? row.weightedPosition / row.positionWeight : null
  })).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
}

async function searchConsoleRankings(userId, projectKey, days) {
  const key = String(projectKey || "").toLowerCase().replace(/^www[.]/, "").slice(0, 253);
  if (!key || !/^[a-z0-9.-]+$/.test(key)) {
    return { connected: false, configured: false, message: "Choose a valid website project to view Search Console rankings." };
  }
  const mappings = await db("seo_google_project_properties?user_id=eq." + encodeURIComponent(userId) +
    "&project_key=eq." + encodeURIComponent(key) + "&service=eq.searchConsole" +
    "&select=connection_id,selected_property&limit=1");
  if (!mappings.length || !mappings[0].selected_property) {
    const existing = await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(userId) +
      "&service=eq.searchConsole&select=id&limit=1");
    return {
      connected: existing.length > 0,
      configured: false,
      message: existing.length
        ? "Select a Search Console property for this project in Google settings."
        : "Connect Google Search Console to start free keyword position tracking."
    };
  }
  const mapping = mappings[0];
  const connections = await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(userId) +
    "&id=eq." + encodeURIComponent(mapping.connection_id) + "&select=account_email&limit=1");
  if (!connections.length) {
    return { connected: false, configured: false, message: "Reconnect the Google account mapped to this project." };
  }
  const token = await tokenFor(userId, "searchConsole", mapping.connection_id);
  const ranges = getSearchConsoleDateRanges(days);
  const property = mapping.selected_property;
  const queryRows = async (startDate, endDate, dimensions) => {
    const payload = await google("https://www.googleapis.com/webmasters/v3/sites/" +
      encodeURIComponent(property) + "/searchAnalytics/query", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate, endDate, dimensions, rowLimit: 25000,
          dataState: "final", type: "web"
        })
      });
    return payload.rows || [];
  };
  const [currentRows, previousRows, dailyRows] = await Promise.all([
    queryRows(ranges.startDate, ranges.endDate, ["query"]),
    queryRows(ranges.previousStartDate, ranges.previousEndDate, ["query"]),
    queryRows(ranges.startDate, ranges.endDate, ["date"])
  ]);
  const current = aggregateSearchConsoleQueryRows(currentRows);
  const previous = new Map(aggregateSearchConsoleQueryRows(previousRows).map(row => [row.query, row]));
  const rows = current.map(row => {
    const previousRow = previous.get(row.query);
    const previousPosition = previousRow?.position ?? null;
    const positionChange = previousPosition == null || row.position == null
      ? null : previousPosition - row.position;
    return {
      ...row,
      previousPosition,
      positionChange,
      trend: positionChange == null ? "new" :
        positionChange > 0.05 ? "improved" : positionChange < -0.05 ? "declined" : "stable"
    };
  });
  const daily = dailyRows.map(row => ({
    date: row.keys?.[0] || "",
    clicks: Math.max(0, Number(row.clicks) || 0),
    impressions: Math.max(0, Number(row.impressions) || 0),
    ctr: Math.max(0, Number(row.ctr) || 0),
    position: Number.isFinite(Number(row.position)) ? Number(row.position) : null
  })).filter(row => row.date).sort((a, b) => a.date.localeCompare(b.date));
  const totals = daily.reduce((acc, row) => {
    acc.clicks += row.clicks;
    acc.impressions += row.impressions;
    if (row.impressions > 0 && row.position != null) {
      acc.weightedPosition += row.position * row.impressions;
      acc.positionWeight += row.impressions;
    }
    return acc;
  }, { clicks: 0, impressions: 0, weightedPosition: 0, positionWeight: 0 });
  return {
    connected: true,
    configured: true,
    service: "searchConsole",
    property,
    accountEmail: connections[0].account_email,
    ...ranges,
    updatedThrough: ranges.endDate,
    totals: {
      clicks: totals.clicks,
      impressions: totals.impressions,
      ctr: totals.impressions ? totals.clicks / totals.impressions : 0,
      averagePosition: totals.positionWeight ? totals.weightedPosition / totals.positionWeight : null,
      queries: rows.length
    },
    rows,
    daily
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  const url = new URL(req.url, "https://insights.targetbud.com");
  try {
    if (!configReady()) return res.status(503).json({ error: "Google account connections are not configured yet." });
    if (req.method === "GET" && (url.pathname.endsWith("/seo-google-callback") || url.searchParams.has("code") || url.searchParams.has("error"))) return await callback(req, res, url);
    if (req.method === "GET" && url.searchParams.get("action") === "callback") {
      return res.status(400).send("Google authorization response is missing its code.");
    }
    const user = await authUser(req);
    if (!user?.id) return res.status(401).json({ error: "Sign in to TargetBud to manage Google connections." });
    const service = serviceName(url.searchParams.get("service") || req.body?.service || "analytics");
    if (req.method === "POST" && req.body?.action === "start") {
      encryptionKey();
      const state = Buffer.from(JSON.stringify({ uid: user.id, service, nonce: randomBytes(18).toString("hex") })).toString("base64url");
      setStateCookie(res, state);
      const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      for (const [key, value] of Object.entries({
        client_id: clientId(), redirect_uri: redirectUri(), response_type: "code",
        scope: "openid email profile " + services[service].scope, access_type: "offline",
        prompt: "select_account consent", include_granted_scopes: "true", state
      })) target.searchParams.set(key, value);
      return res.status(200).json({ authorizationUrl: target.toString() });
    }
    if (req.method === "GET" && url.searchParams.get("action") === "status") {
      const rows = await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(user.id) +
        "&select=id,service,account_email,updated_at&order=updated_at.desc");
      const projectKey = String(url.searchParams.get("projectKey") || "").toLowerCase().replace(/^www\./, "").slice(0, 253);
      const mappings = projectKey && /^[a-z0-9.-]+$/.test(projectKey)
        ? await db("seo_google_project_properties?user_id=eq." + encodeURIComponent(user.id) +
            "&project_key=eq." + encodeURIComponent(projectKey) + "&select=service,connection_id,selected_account,selected_property")
        : [];
      return res.status(200).json({ connections: rows, mappings });
    }
    if (req.method === "GET" && url.searchParams.get("action") === "resources") {
      return res.status(200).json(await resourceList(user.id, service, url.searchParams.get("connectionId")));
    }
    if (req.method === "GET" && url.searchParams.get("action") === "metrics") {
      return res.status(200).json(await dashboardMetrics(user.id, service, url.searchParams.get("projectKey"), url.searchParams.get("days")));
    }
    if (req.method === "GET" && url.searchParams.get("action") === "rankings") {
      if (service !== "searchConsole") return res.status(400).json({ error: "Rank tracking uses Google Search Console." });
      return res.status(200).json(await searchConsoleRankings(user.id, url.searchParams.get("projectKey"), url.searchParams.get("days")));
    }
    if (req.method === "POST" && req.body?.action === "save") {
      const row = await saveSelection(user.id, service, req.body);
      return res.status(200).json({ saved: true, service, selectedProperty: row.selected_property });
    }
    if (req.method === "DELETE") {
      const connectionId = String(url.searchParams.get("connectionId") || "");
      if (!connectionId) return res.status(400).json({ error: "Choose the Google account to disconnect." });
      await db("seo_google_project_properties?user_id=eq." + encodeURIComponent(user.id) +
        "&connection_id=eq." + encodeURIComponent(connectionId), { method: "DELETE" });
      await db("seo_google_connections_v2?user_id=eq." + encodeURIComponent(user.id) +
        "&service=eq." + encodeURIComponent(service) + "&id=eq." + encodeURIComponent(connectionId), { method: "DELETE" });
      return res.status(200).json({ disconnected: true, service, connectionId });
    }
    return res.status(400).json({ error: "Unknown Google connection action." });
  } catch (error) {
    return res.status(400).json({ error: error?.message || "Google connection failed." });
  }
}