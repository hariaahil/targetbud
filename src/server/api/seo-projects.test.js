import test from "node:test";
import assert from "node:assert/strict";
import handler from "./seo-projects.js";

const USER = "11111111-1111-4111-8111-111111111111";
const PROJECT = "22222222-2222-4222-8222-222222222222";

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

function configure(t, implementation) {
  const previous = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };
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

function req(method, body, authorization = "Bearer user-token") {
  return {
    method,
    url: "/api/seo-projects",
    headers: { authorization },
    body
  };
}

test("project API requires an authenticated Supabase user", async t => {
  configure(t, async () => new Response("unauthorized", { status: 401 }));
  const res = responseStub();
  await handler(req("GET", undefined), res);
  assert.equal(res.code, 401);
  assert.match(res.body.error, /Sign in/);
});

test("project listing is always filtered by the authenticated owner", async t => {
  const calls = [];
  configure(t, async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: USER }), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: PROJECT, user_id: USER, domain: "digisgrow.com", url: "https://digisgrow.com" }]), { status: 200 });
  });
  const res = responseStub();
  await handler(req("GET", undefined), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.projects[0].domain, "digisgrow.com");
  assert.match(calls[1].url, new RegExp("user_id=eq\\." + USER));
  assert.equal(calls[1].options.headers.Authorization, "Bearer test-service");
});

test("project creation derives owner from the session and normalizes the domain", async t => {
  let payload, endpoint;
  configure(t, async (url, options = {}) => {
    if (String(url).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: USER }), { status: 200 });
    }
    endpoint = String(url);
    payload = JSON.parse(options.body);
    return new Response(JSON.stringify([{ id: PROJECT, ...payload[0] }]), { status: 201 });
  });
  const res = responseStub();
  await handler(req("POST", {
    user_id: "99999999-9999-4999-8999-999999999999",
    project: { url: "https://www.DigisGrow.com/path?x=1" }
  }), res);
  assert.equal(res.code, 200);
  assert.match(endpoint, /on_conflict=user_id,domain/);
  assert.equal(payload[0].user_id, USER);
  assert.equal(payload[0].domain, "digisgrow.com");
  assert.equal(payload[0].url, "https://www.digisgrow.com");
});

test("private and malformed domains are rejected before database writes", async t => {
  let databaseCalled = false;
  configure(t, async url => {
    if (String(url).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: USER }), { status: 200 });
    }
    databaseCalled = true;
    return new Response("[]", { status: 200 });
  });
  const res = responseStub();
  await handler(req("POST", { project: { url: "http://127.0.0.1/admin" } }), res);
  assert.equal(res.code, 400);
  assert.equal(databaseCalled, false);
});

test("project updates and deletes include both project id and owner id filters", async t => {
  const paths = [];
  configure(t, async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: USER }), { status: 200 });
    }
    paths.push({ target, method: options.method });
    return new Response(JSON.stringify([{ id: PROJECT }]), { status: 200 });
  });

  const patch = responseStub();
  await handler(req("PATCH", { id: PROJECT, lastOpenedAt: "2026-12-17T12:00:00.000Z" }), patch);
  assert.equal(patch.code, 200);

  const remove = responseStub();
  await handler(req("DELETE", { id: PROJECT }), remove);
  assert.equal(remove.code, 200);
  assert.equal(paths.length, 2);
  for (const item of paths) {
    assert.match(item.target, new RegExp("id=eq\\." + PROJECT));
    assert.match(item.target, new RegExp("user_id=eq\\." + USER));
  }
});

test("unsupported methods are rejected", async () => {
  const res = responseStub();
  await handler(req("PUT", {}), res);
  assert.equal(res.code, 405);
});
