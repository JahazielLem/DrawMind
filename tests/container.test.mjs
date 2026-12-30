import assert from "node:assert/strict";
import { before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const token = process.env.DRAWMIND_TOKEN;
const get = (path, options = {}) => fetch("http://127.0.0.1:3210" + path, {
  signal: AbortSignal.timeout(3000), ...options,
});

before(async () => {
  assert.ok(token, "Set a disposable DRAWMIND_TOKEN for the test instance");
  for (let attempt = 0; attempt < 45; attempt++) {
    const response = await get("/api/health").catch(() => null);
    if (response?.ok) {
      const health = await response.json();
      assert.equal(health.ok, true);
      assert.equal(health.auth, true);
      return;
    }
    await delay(1000);
  }
  assert.fail("Timed out waiting for the production server");
});

test("the web app and its bundled JavaScript are served", async () => {
  const html = await (await get("/")).text();
  assert.match(html, /<title>DrawMind<\/title>/);
  const src = html.match(/<script[^>]*src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(src);
  const bundle = await get(src);
  assert.equal(bundle.status, 200);
  assert.match(bundle.headers.get("content-type"), /javascript/);
  await bundle.body.cancel();
});

test("API and MCP require the configured token", async () => {
  assert.equal((await get("/api/projects")).status, 401);
  assert.equal((await get("/mcp", { method: "POST" })).status, 401);
  const headers = { authorization: "Bearer " + token };
  const projects = await get("/api/projects", { headers });
  assert.equal(projects.status, 200);
  assert.ok(Array.isArray(await projects.json()));
});

test("an authenticated client can initialize MCP", async () => {
  const response = await get("/mcp", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: {
        protocolVersion: "2025-03-26", capabilities: {},
        clientInfo: { name: "drawmind-ci", version: "1.0.0" },
      },
    }),
  });
  assert.equal(response.status, 200);
  const message = await response.json();
  assert.equal(message.id, 1);
  assert.ok(message.result?.serverInfo?.name);
  assert.ok(message.result?.capabilities?.tools);
});
