import test from "node:test";
import assert from "node:assert/strict";
import handler from "./analyze.js";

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

test("on-page analyzer rejects loopback targets before making a request", async () => {
  const res = responseStub();
  await handler({ method: "POST", url: "/api/analyze", headers: {}, socket: { remoteAddress: "127.0.0.1" }, body: { url: "http://127.0.0.1/" } }, res);
  assert.equal(res.code, 400);
  assert.match(res.body.error, /public/i);
});

test("on-page analyzer rejects unsupported protocols", async () => {
  const res = responseStub();
  await handler({ method: "POST", url: "/api/analyze", headers: {}, socket: { remoteAddress: "127.0.0.2" }, body: { url: "file:///etc/passwd" } }, res);
  assert.equal(res.code, 400);
});
