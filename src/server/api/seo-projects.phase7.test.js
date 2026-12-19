import test from "node:test";
import assert from "node:assert/strict";
import handler from "./seo-projects.js";

const originalEnv = () => ({
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
});

function configure(t, implementation) {
  const previous = originalEnv();
  process.env.SUPABASE_URL = "https://supabase.test";
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(globalThis, "fetch", implementation);
}

function responseStub() {
  return {
    code: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function request(token) {
  return {
    method: "GET",
    url: "/api/seo-projects",
    headers: { authorization: "Bearer " + token }
  };
}

test("25 concurrent signed-in users receive only their own project records", async t => {
  const users = Array.from({ length: 25 }, (_, index) => {
    const suffix = String(index + 1).padStart(12, "0");
    return {
      token: "user-token-" + index,
      id: "00000000-0000-4000-8000-" + suffix
    };
  });
  const byToken = new Map(users.map(user => [user.token, user.id]));
  const databaseFilters = [];

  configure(t, async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith("/auth/v1/user")) {
      const token = String(options.headers.Authorization).replace(/^Bearer\s+/i, "");
      const id = byToken.get(token);
      return new Response(JSON.stringify(id ? { id } : {}), { status: id ? 200 : 401 });
    }
    const parsed = new URL(target);
    const ownerFilter = parsed.searchParams.get("user_id");
    databaseFilters.push(ownerFilter);
    const userId = String(ownerFilter || "").replace(/^eq\./, "");
    return new Response(JSON.stringify([{
      id: "22222222-2222-4222-8222-222222222222",
      user_id: userId,
      domain: "customer-" + userId.slice(-4) + ".example",
      url: "https://customer-" + userId.slice(-4) + ".example"
    }]), { status: 200 });
  });

  const results = await Promise.all(users.map(async user => {
    const res = responseStub();
    await handler(request(user.token), res);
    return { expectedUserId: user.id, status: res.code, project: res.body.projects[0] };
  }));

  assert.equal(results.length, 25);
  assert.equal(databaseFilters.length, 25);
  for (const result of results) {
    assert.equal(result.status, 200);
    assert.equal(result.project.user_id, result.expectedUserId);
    assert.ok(result.project.domain.endsWith(".example"));
  }
});

test("project listing remains bounded and matches the recent-project index order", async t => {
  let databaseUrl = "";
  const userId = "11111111-1111-4111-8111-111111111111";
  configure(t, async url => {
    const target = String(url);
    if (target.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: userId }), { status: 200 });
    }
    databaseUrl = target;
    return new Response("[]", { status: 200 });
  });

  const res = responseStub();
  await handler(request("single-user-token"), res);
  const query = new URL(databaseUrl).searchParams;
  assert.equal(res.code, 200);
  assert.equal(query.get("limit"), "20");
  assert.equal(query.get("order"), "last_opened_at.desc,created_at.desc");
  assert.equal(query.get("user_id"), "eq." + userId);
});

test("a project owned by another user cannot be updated or deleted", async t => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const projectId = "22222222-2222-4222-8222-222222222222";
  const databaseUrls = [];

  configure(t, async url => {
    const target = String(url);
    if (target.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: userId }), { status: 200 });
    }
    databaseUrls.push(target);
    return new Response("[]", { status: 200 });
  });

  for (const method of ["PATCH", "DELETE"]) {
    const res = responseStub();
    await handler({
      method,
      url: "/api/seo-projects",
      headers: { authorization: "Bearer user-token" },
      body: { id: projectId, lastOpenedAt: "2026-12-19T00:00:00.000Z" }
    }, res);
    assert.equal(res.code, 404);
  }

  assert.equal(databaseUrls.length, 2);
  for (const target of databaseUrls) {
    const query = new URL(target).searchParams;
    assert.equal(query.get("id"), "eq." + projectId);
    assert.equal(query.get("user_id"), "eq." + userId);
  }
});
