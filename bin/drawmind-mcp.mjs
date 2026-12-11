#!/usr/bin/env node
/**
 * DrawMind MCP stdio bridge.
 *
 * Some MCP clients (older Codex CLI builds, some IDEs) only launch stdio
 * servers. This bridge speaks MCP over stdin/stdout and forwards every
 * message to a running DrawMind server's Streamable HTTP endpoint (/mcp).
 * No dependencies: run it with plain `node`.
 *
 *   node bin/drawmind-mcp.mjs                    # http://localhost:3210
 *   DRAWMIND_URL=https://draw.example.com DRAWMIND_TOKEN=… node bin/drawmind-mcp.mjs
 */
import readline from "node:readline";

const base = (process.env.DRAWMIND_URL || process.argv[2] || "http://localhost:3210").replace(/\/+$/, "");
const endpoint = base.endsWith("/mcp") ? base : `${base}/mcp`;
const token = process.env.DRAWMIND_TOKEN;

const write = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
const log = (...a) => process.stderr.write(`[drawmind-mcp] ${a.join(" ")}\n`);

/** Parse a JSON or text/event-stream response body into JSON-RPC messages. */
function parse(body, type) {
  if (!body.trim()) return [];
  if (type.includes("text/event-stream")) {
    return body
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => JSON.parse(l.slice(5)));
  }
  const data = JSON.parse(body);
  return Array.isArray(data) ? data : [data];
}

async function forward(msg) {
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(msg) });
    const body = await res.text();
    if (!res.ok && res.status !== 202) throw new Error(`HTTP ${res.status} ${body.slice(0, 200)}`);
    for (const out of parse(body, res.headers.get("content-type") || "")) write(out);
  } catch (e) {
    log(`request failed: ${e.message}`);
    if (msg.id !== undefined) {
      write({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32000, message: `DrawMind is not reachable at ${endpoint}: ${e.message}. Start it with \`npm run dev\` or \`docker compose up -d\`.` },
      });
    }
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return log("ignored a non-JSON line");
  }
  // keep requests independent: the server is stateless
  for (const m of Array.isArray(msg) ? msg : [msg]) void forward(m);
});
log(`forwarding stdio to ${endpoint}`);
