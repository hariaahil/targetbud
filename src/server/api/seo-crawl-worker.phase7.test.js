import test from "node:test";
import assert from "node:assert/strict";
import handler from "./seo-crawl-worker.js";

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

function configureSecret(t, secret) {
  const previous = process.env.CRON_SECRET;
  if (secret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
}

test("crawl worker rejects the deployed placeholder secret even when the request matches it", async t => {
  configureSecret(t, "REPLACE_WITH_CRON_SECRET");
  const res = responseStub();
  await handler({
    method: "POST",
    headers: { authorization: "Bearer REPLACE_WITH_CRON_SECRET" }
  }, res);
  assert.equal(res.code, 401);
  assert.match(res.body.error, /Unauthorized/);
});

test("crawl worker rejects short internal secrets before accessing the database", async t => {
  configureSecret(t, "short-token");
  const res = responseStub();
  await handler({
    method: "POST",
    headers: { authorization: "Bearer short-token" }
  }, res);
  assert.equal(res.code, 401);
});

test("crawl worker rejects missing secrets", async t => {
  configureSecret(t, undefined);
  const res = responseStub();
  await handler({ method: "POST", headers: {} }, res);
  assert.equal(res.code, 401);
});
