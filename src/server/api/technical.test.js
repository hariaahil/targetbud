import test from "node:test";
import assert from "node:assert/strict";
import handler from "./technical.js";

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

test("technical audit rejects loopback targets before making a request", async () => {
  const res = responseStub();
  await handler({ method: "POST", url: "/api/technical", headers: {}, socket: { remoteAddress: "127.0.0.3" }, body: { url: "http://127.0.0.1/" } }, res);
  assert.equal(res.code, 400);
  assert.match(res.body.error, /non-public/i);
});

test("technical audit rejects unsupported protocols", async () => {
  const res = responseStub();
  await handler({ method: "POST", url: "/api/technical", headers: {}, socket: { remoteAddress: "127.0.0.4" }, body: { url: "file:///etc/passwd" } }, res);
  assert.equal(res.code, 400);
});
