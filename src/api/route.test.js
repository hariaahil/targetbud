import test from "node:test";
import assert from "node:assert/strict";
import handler from "./[...route].js";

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

test("catch-all router dispatches the analyzer route", async () => {
  const res = responseStub();
  await handler({ url: "/api/analyze", method: "GET", headers: {} }, res);
  assert.equal(res.code, 405);
  assert.equal(res.headers.allow, "POST");
  assert.deepEqual(res.body, { error: "Method not allowed." });
});

test("catch-all router dispatches the technical audit route", async () => {
  const res = responseStub();
  await handler({ url: "/api/technical", method: "GET", headers: {} }, res);
  assert.equal(res.code, 405);
  assert.equal(res.headers.allow, "POST");
});

test("catch-all router rejects unknown and malformed API paths", async () => {
  for (const url of ["/api/not-a-real-route", "/not-api/analyze", "/api/analyze/extra"]) {
    const res = responseStub();
    await handler({ url, method: "GET", headers: {} }, res);
    assert.equal(res.code, 404, url);
    assert.deepEqual(res.body, { error: "API route not found." });
  }
});
