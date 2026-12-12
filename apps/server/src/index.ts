import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import fs from "node:fs";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { STYLE_PRESETS, buildDiagram, elementsToMermaid, elementsToSpec, mermaidToSpec, DRAWING_GUIDE, type DiagramSpec } from "@drawmind/core";
import { config } from "./config.js";
import { db, ensureDefaultProject, newId, publicProject, setSetting, slugify, DIAGRAM_EXT_RE, type ProjectRow } from "./db.js";
import {
  applyMermaid,
  applySpec,
  bus,
  createDiagram,
  deleteDiagram,
  describeDiagram,
  getDiagram,
  getProject,
  getVersion,
  listDiagrams,
  listVersions,
  presence,
  restoreVersion,
  selectedStyle,
  saveDiagram,
  snapshot,
  updateDiagramMeta,
} from "./diagrams.js";
import { iconSets, initIcons, renderIconSvg, resolveIcon, searchIcons } from "./icons.js";
import { aiStatus, AiNotConfiguredError, AiRefusalError, generateSpec } from "./ai.js";
import { createMcpServer } from "./mcp.js";
import * as git from "./git.js";
import { timeline } from "./timeline.js";

initIcons();
ensureDefaultProject();

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? "info" }, bodyLimit: 64 * 1024 * 1024 });
await app.register(cors, { origin: true });

// ------------------------------------------------------------- auth -----
app.addHook("onRequest", async (req, reply) => {
  if (!config.apiToken) return;
  if (!req.url.startsWith("/api") && !req.url.startsWith("/mcp")) return;
  if (req.url.startsWith("/api/health") || req.url.startsWith("/api/icons/")) return;
  const header = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  const query = (req.query as any)?.token;
  if (header !== config.apiToken && query !== config.apiToken) return reply.code(401).send({ error: "unauthorized" });
});

const notFound = (reply: any) => reply.code(404).send({ error: "not found" });
const project = (id: string) => getProject(id);

app.get("/api/health", async () => ({ ok: true, ai: aiStatus(), auth: !!config.apiToken }));

// --------------------------------------------------------- projects -----
app.get("/api/projects", async () => {
  ensureDefaultProject();
  return (db.prepare("SELECT * FROM projects ORDER BY name").all() as unknown as ProjectRow[]).map(publicProject);
});

app.post("/api/projects", async (req) => {
  const body = req.body as { name: string };
  const now = Date.now();
  const id = newId();
  let slug = slugify(body.name);
  while (db.prepare("SELECT 1 FROM projects WHERE slug = ?").get(slug)) slug += "-" + id.slice(0, 4);
  db.prepare(
    "INSERT INTO projects (id,name,slug,git_branch,git_author_name,git_author_email,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)",
  ).run(id, body.name, slug, "main", "DrawMind", "drawmind@localhost", now, now);
  return publicProject(project(id)!);
});

app.patch("/api/projects/:id", async (req, reply) => {
  const { id } = req.params as { id: string };
  const p = project(id);
  if (!p) return notFound(reply);
  const b = req.body as Partial<ProjectRow> & { git_token?: string | null };
  const fields = ["name", "git_remote", "git_branch", "git_username", "git_token", "git_author_name", "git_author_email"] as const;
  for (const f of fields) {
    if (b[f] === undefined) continue;
    if (f === "git_token" && b[f] === "") continue; // empty = keep
    db.prepare(`UPDATE projects SET ${f} = ?, updated_at = ? WHERE id = ?`).run((b[f] as any) || null, Date.now(), id);
  }
  return publicProject(project(id)!);
});

app.delete("/api/projects/:id", async (req) => {
  const { id } = req.params as { id: string };
  db.prepare("DELETE FROM projects WHERE id = ?").run(id);
  ensureDefaultProject();
  return { ok: true };
});

app.get("/api/projects/:id/diagrams", async (req, reply) => {
  const { id } = req.params as { id: string };
  if (!project(id)) return notFound(reply);
  return listDiagrams(id, (req.query as any).q);
});

/** Server-sent events for project level changes (file list). */
app.get("/api/projects/:id/events", (req, reply) => {
  const { id } = req.params as { id: string };
  reply.hijack();
  reply.raw.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const send = (ev: any) => ev.projectId === id && reply.raw.write(`data: ${JSON.stringify(ev)}\n\n`);
  bus.on("project", send);
  const ping = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);
  req.raw.on("close", () => {
    clearInterval(ping);
    bus.off("project", send);
  });
});

// --------------------------------------------------------- diagrams -----
app.post("/api/diagrams", async (req) => {
  const b = req.body as any;
  const p = b.projectId ? project(b.projectId) : ensureDefaultProject();
  return createDiagram({ projectId: p!.id, name: b.name ?? "Untitled", path: b.path, elements: b.elements, appState: b.appState, files: b.files });
});

app.get("/api/diagrams/:id", async (req, reply) => {
  const d = getDiagram((req.params as any).id);
  return d ?? notFound(reply);
});

app.put("/api/diagrams/:id", async (req, reply) => {
  const b = req.body as any;
  const d = saveDiagram((req.params as any).id, b);
  if (!d) return notFound(reply);
  // the client only needs the merged scene back when a merge happened
  const merged = b.baseVersion !== undefined && b.baseVersion !== d.version - 1;
  return { version: d.version, merged, elements: merged ? d.elements : undefined };
});

app.patch("/api/diagrams/:id", async (req, reply) => {
  const d = updateDiagramMeta((req.params as any).id, req.body as any);
  return d ? { id: d.id, name: d.name, path: d.path } : notFound(reply);
});

app.delete("/api/diagrams/:id", async (req) => ({ ok: deleteDiagram((req.params as any).id) }));

app.post("/api/diagrams/:id/duplicate", async (req, reply) => {
  const d = getDiagram((req.params as any).id);
  if (!d) return notFound(reply);
  return createDiagram({ projectId: d.projectId, name: `${d.name} (copy)`, path: d.path.replace(DIAGRAM_EXT_RE, "-copy"), elements: d.elements.filter((e) => !e.isDeleted), appState: d.appState, files: d.files });
});

app.get("/api/diagrams/:id/events", (req, reply) => {
  const { id } = req.params as { id: string };
  reply.hijack();
  reply.raw.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  reply.raw.write(`data: ${JSON.stringify({ type: "hello" })}\n\n`);
  const send = (ev: any) => reply.raw.write(`data: ${JSON.stringify(ev)}\n\n`);
  bus.on(`diagram:${id}`, send);
  const ping = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);
  req.raw.on("close", () => {
    clearInterval(ping);
    bus.off(`diagram:${id}`, send);
  });
});

app.put("/api/diagrams/:id/presence", async (req) => {
  const b = req.body as any;
  presence.set((req.params as any).id, { selectedIds: b.selectedIds ?? [], viewport: b.viewport, at: Date.now() });
  return { ok: true };
});

app.get("/api/diagrams/:id/spec", async (req, reply) => {
  const d = getDiagram((req.params as any).id);
  return d ? elementsToSpec(d.elements) : notFound(reply);
});

app.get("/api/diagrams/:id/mermaid", async (req, reply) => {
  const d = getDiagram((req.params as any).id);
  if (!d) return notFound(reply);
  reply.type("text/plain");
  return elementsToMermaid(d.elements);
});

app.post("/api/diagrams/:id/apply-spec", async (req, reply) => {
  const b = req.body as { spec: DiagramSpec; mode?: "append" | "replace"; style?: string };
  const r = applySpec((req.params as any).id, b.spec, { mode: b.mode, style: b.style, source: "api" });
  return r ? { added: r.added, version: r.doc?.version } : notFound(reply);
});

app.post("/api/diagrams/:id/apply-mermaid", async (req, reply) => {
  const b = req.body as { mermaid: string; mode?: "append" | "replace"; style?: string };
  const r = applyMermaid((req.params as any).id, b.mermaid, { mode: b.mode, style: b.style, source: "api" });
  return r ? { added: r.added, version: r.doc?.version } : notFound(reply);
});

// versions (snapshots stored in the database)
app.get("/api/diagrams/:id/versions", async (req) => listVersions((req.params as any).id));
app.post("/api/diagrams/:id/versions", async (req, reply) => snapshot((req.params as any).id, (req.body as any)?.message) ?? notFound(reply));
app.get("/api/diagrams/:id/timeline", async (req, reply) => {
  const q = req.query as { limit?: string; commits?: string };
  return (await timeline((req.params as any).id, { limit: q.limit ? Number(q.limit) : undefined, includeCommits: q.commits !== "0" })) ?? notFound(reply);
});
app.get("/api/diagrams/:id/versions/:vid", async (req, reply) => getVersion((req.params as any).id, Number((req.params as any).vid)) ?? notFound(reply));
app.post("/api/diagrams/:id/versions/:vid/restore", async (req, reply) => {
  const d = restoreVersion((req.params as any).id, Number((req.params as any).vid));
  return d ? { version: d.version } : notFound(reply);
});

// ------------------------------------------------------------- icons ----
app.get("/api/icons/sets", async () => iconSets());
app.get("/api/icons/search", async (req) => {
  const q = req.query as any;
  return searchIcons(q.q ?? "", { set: q.set || undefined, limit: Number(q.limit ?? 160), offset: Number(q.offset ?? 0) });
});
app.get("/api/icons/:set/:name", async (req, reply) => {
  const { set, name } = req.params as { set: string; name: string };
  const q = req.query as any;
  const svg = renderIconSvg(`${set}:${name.replace(/\.svg$/, "")}`, q.color ?? "currentColor", Number(q.size ?? 24));
  if (!svg) return notFound(reply);
  reply.header("Cache-Control", "public, max-age=604800").type("image/svg+xml");
  return svg;
});
app.get("/api/styles", async () => STYLE_PRESETS);
/** Local preferences shared with agents (e.g. the selected style). */
app.get("/api/preferences", async () => ({ style: selectedStyle() }));
app.put("/api/preferences", async (req) => {
  const b = req.body as { style?: string };
  if (b.style && STYLE_PRESETS.some((p) => p.id === b.style)) setSetting("style", b.style);
  return { style: selectedStyle() };
});
/** Render a spec / Mermaid flowchart to elements without saving (used by the editor). */
app.post("/api/build", async (req, reply) => {
  const b = req.body as { spec?: DiagramSpec; mermaid?: string; style?: string };
  const spec = b.spec ?? (b.mermaid ? mermaidToSpec(b.mermaid) : null);
  if (!spec) return reply.code(400).send({ error: "spec or mermaid required" });
  const r = buildDiagram(spec, { style: b.style, icons: resolveIcon });
  return { elements: r.elements, files: r.files, bounds: r.bounds, preset: r.preset.id, canvas: r.preset.canvas, lockColors: r.preset.lockColors, spec };
});
app.get("/api/guide", async (_req, reply) => reply.type("text/markdown").send(DRAWING_GUIDE));

// ----------------------------------------------------------------- AI ---
app.get("/api/ai/status", async () => aiStatus());
app.post("/api/ai/generate", async (req, reply) => {
  const b = req.body as { prompt: string; style?: string; diagramId?: string; useCurrent?: boolean; currentSpec?: DiagramSpec };
  try {
    let current: DiagramSpec | null = b.currentSpec ?? null;
    if (!current && b.useCurrent && b.diagramId) {
      const d = getDiagram(b.diagramId);
      if (d) current = describeDiagram(d).spec;
    }
    const spec = await generateSpec({ prompt: b.prompt, style: b.style, current });
    return { spec };
  } catch (e: any) {
    req.log.error(e);
    const status = e instanceof AiRefusalError ? 422 : e instanceof AiNotConfiguredError ? 503 : e?.status ?? 500;
    return reply.code(status >= 400 && status < 600 ? status : 500).send({ error: e?.message ?? String(e) });
  }
});

// ---------------------------------------------------------------- git ---
const withProject = (fn: (p: ProjectRow, body: any, query: any) => Promise<unknown>) => async (req: any, reply: any) => {
  const p = project(req.params.id);
  if (!p) return notFound(reply);
  try {
    return await fn(p, req.body ?? {}, req.query ?? {});
  } catch (e: any) {
    return reply.code(400).send({ error: e?.message ?? String(e) });
  }
};
app.get("/api/projects/:id/git/status", withProject((p) => git.status(p)));
app.get("/api/projects/:id/git/log", withProject((p, _b, q) => git.log(p, q.path, Number(q.limit ?? 50))));
app.get("/api/projects/:id/git/show", withProject(async (p, _b, q) => ({ content: await git.show(p, q.ref, q.path) })));
app.post("/api/projects/:id/git/commit", withProject((p, b) => git.commit(p, b.message, b.paths)));
app.post("/api/projects/:id/git/push", withProject((p) => git.push(p)));
app.post("/api/projects/:id/git/pull", withProject((p) => git.pull(p)));
app.post("/api/projects/:id/git/import", withProject(async (p) => ({ imported: git.importFiles(p) })));

// ---------------------------------------------------------------- MCP ---
app.post("/mcp", async (req, reply) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  reply.hijack();
  reply.raw.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req.raw, reply.raw, req.body);
});
app.get("/mcp", async (_req, reply) => reply.code(405).send({ error: "Use POST (stateless Streamable HTTP)" }));
app.delete("/mcp", async (_req, reply) => reply.code(405).send({ error: "stateless" }));

// ------------------------------------------------------------- static ---
if (fs.existsSync(config.webDist)) {
  await app.register(fastifyStatic, { root: config.webDist, wildcard: false });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith("/api") || req.url.startsWith("/mcp")) return reply.code(404).send({ error: "not found" });
    return reply.sendFile("index.html");
  });
}

await app.listen({ port: config.port, host: config.host });
console.log(`DrawMind server on ${config.publicUrl}  (MCP: ${config.publicUrl}/mcp)`);
