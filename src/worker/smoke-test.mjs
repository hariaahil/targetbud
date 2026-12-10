import { spawn } from "node:child_process";
import http from "node:http";
import assert from "node:assert/strict";

const port = 8787;
const server = spawn("npx", ["wrangler", "dev", "--local", "--port", String(port), "--config", "wrangler.jsonc"], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, NO_COLOR: "1" }
});
let logs = "";
server.stdout.on("data", chunk => { logs += chunk.toString(); });
server.stderr.on("data", chunk => { logs += chunk.toString(); });

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const body = options.body;
    const req = http.request({
      hostname: "127.0.0.1",
      port,
      path,
      method: options.method || "GET",
      headers: {
        host: options.host || "targetbud.com",
        ...(body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {})
      }
    }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode || 0,
        body: Buffer.concat(chunks).toString("utf8")
      }));
    });
    req.setTimeout(1500, () => req.destroy(new Error("Worker smoke request timed out.")));
    req.on("error", reject);
    req.end(body);
  });
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

try {
  let health = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (server.exitCode !== null) throw new Error("wrangler dev exited early.\n" + logs);
    try {
      health = await request("/health");
      if (health.status === 200) break;
    } catch {}
    await sleep(1000);
  }
  assert.ok(health, "Worker did not start.\n" + logs);
  assert.equal(health.status, 200, health.body);
  const healthData = JSON.parse(health.body);
  assert.equal(healthData.service, "targetbud-edge");
  assert.equal(healthData.ready, false);
  assert.deepEqual(healthData.missingSecrets, ["SUPABASE_SERVICE_ROLE_KEY", "CRON_SECRET"]);

  const blockedHost = await request("/health", { host: "untrusted.example" });
  assert.equal(blockedHost.status, 404);

  const badAnalyze = await request("/api/analyze", {
    method: "POST",
    body: JSON.stringify({ url: "http://127.0.0.1/private" })
  });
  assert.equal(badAnalyze.status, 400, badAnalyze.body);

  const badTechnical = await request("/api/technical", {
    method: "POST",
    body: JSON.stringify({ url: "http://localhost/admin" })
  });
  assert.equal(badTechnical.status, 400, badTechnical.body);

  const history = await request("/api/seo-history");
  assert.equal(history.status, 400, history.body);
  assert.match(JSON.parse(history.body).error, /Sign in/);

  const deepAuditMethod = await request("/api/deep-audit");
  assert.equal(deepAuditMethod.status, 405, deepAuditMethod.body);

  const crawlWorkerAuth = await request("/api/seo-crawl-worker", { method: "POST", body: "{}" });
  assert.equal(crawlWorkerAuth.status, 401, crawlWorkerAuth.body);
} finally {
  server.kill("SIGTERM");
  await Promise.race([new Promise(resolve => server.once("exit", resolve)), sleep(5000)]);
}
