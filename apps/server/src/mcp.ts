/**
 * MCP server (Streamable HTTP, stateless) exposing DrawMind to AI agents such
 * as Claude Code, Claude Desktop or Codex. Every change an agent makes is
 * saved and pushed live to the browsers that have the diagram open.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod/v4";
import {
  DRAWING_GUIDE,
  DiagramSpecSchema,
  STYLE_PRESETS,
  TEMPLATES,
  diagramFromCode,
  diffScenes,
  getTemplate,
  layoutElements,
  arrow,
  boundText,
  getPreset,
  mergeElements,
  shape,
  text,
  type El,
} from "@drawmind/core";
import { config } from "./config.js";
import { db, ensureDefaultProject, publicProject, type ProjectRow } from "./db.js";
import {
  applyMermaid,
  applySpec,
  compactElements,
  createDiagram,
  describeDiagram,
  getDiagram,
  getProject,
  listDiagrams,
  patchElements,
  presence,
  resolveStyle,
  selectedStyle,
  saveDiagram,
  snapshot,
  getVersion,
  listVersions,
} from "./diagrams.js";
import { iconSets, searchIcons } from "./icons.js";
import * as git from "./git.js";
import { timeline } from "./timeline.js";

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }] });
const fail = (msg: string) => ({ content: [{ type: "text" as const, text: msg }], isError: true });
const url = (id: string) => `${config.publicUrl}/#/d/${id}`;

function projectOrDefault(id?: string): ProjectRow {
  return (id && getProject(id)) || ensureDefaultProject();
}

const Mode = z.enum(["append", "replace"]).optional().describe("append (default) adds next to the existing content; replace clears the canvas first");

export function createMcpServer() {
  const server = new McpServer(
    { name: "drawmind", version: "0.2.0" },
    {
      instructions:
        "DrawMind is a self-hosted whiteboard for styled and hand-drawn diagrams. Read `drawmind_guide` before drawing. " +
        "Prefer `create_diagram` / `apply_spec` (semantic spec with auto layout, styles and icons) or `apply_mermaid`; " +
        "use `add_elements` / `update_elements` for fine-grained edits. The user sees changes live in the browser.",
    },
  );

  server.registerTool(
    "drawmind_guide",
    { title: "Drawing guide", description: "How to design good DrawMind diagrams: spec format, styles, icon sets.", inputSchema: {} },
    async () => ok(DRAWING_GUIDE + "\n\n## Spec JSON schema\n" + JSON.stringify(z.toJSONSchema(DiagramSpecSchema), null, 1)),
  );

  server.registerTool(
    "list_styles",
    { title: "List style presets", description: "Style presets and which one the user has selected in the app.", inputSchema: {} },
    async () => {
      const selected = selectedStyle();
      return ok({
        selected,
        note: "Omit 'style' to use the selected style (or the existing style of the diagram you add to). Pass a style only when the user asks for one.",
        styles: STYLE_PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description, handDrawn: p.roughness > 0, selected: p.id === selected })),
      });
    },
  );

  server.registerTool(
    "search_icons",
    {
      title: "Search icons",
      description: "Search the icon library (lucide, tabler, mdi, simple-icons, logos). Returns 'set:name' ids usable in node.icon.",
      inputSchema: {
        query: z.string().describe("keywords, e.g. 'database', 'shield', 'aws'"),
        set: z.string().optional().describe("restrict to a set prefix"),
        limit: z.number().int().optional(),
      },
    },
    async ({ query, set, limit }) => ok({ sets: iconSets(), ...searchIcons(query, { set, limit: limit ?? 30 }) }),
  );

  server.registerTool(
    "list_projects",
    { title: "List projects", description: "Projects (each one is a git repository of diagrams).", inputSchema: {} },
    async () => {
      ensureDefaultProject();
      return ok((db.prepare("SELECT * FROM projects ORDER BY name").all() as unknown as ProjectRow[]).map(publicProject));
    },
  );

  server.registerTool(
    "list_diagrams",
    {
      title: "List diagrams",
      description: "List diagrams of a project (default project when omitted).",
      inputSchema: { projectId: z.string().optional(), query: z.string().optional() },
    },
    async ({ projectId, query }) => {
      const p = projectOrDefault(projectId);
      return ok({ project: p.name, diagrams: listDiagrams(p.id, query).map((d: any) => ({ ...d, url: url(d.id) })) });
    },
  );

  server.registerTool(
    "create_diagram",
    {
      title: "Create diagram",
      description: "Create a new diagram, optionally drawing a spec or Mermaid flowchart in it. Returns its id and URL.",
      inputSchema: {
        name: z.string(),
        projectId: z.string().optional(),
        path: z.string().optional().describe("file path inside the project repo, e.g. 'arch/overview.drawmind'"),
        spec: DiagramSpecSchema.optional(),
        mermaid: z.string().optional(),
        style: z.string().optional(),
      },
    },
    async ({ name, projectId, path, spec, mermaid, style }) => {
      const p = projectOrDefault(projectId);
      const doc = createDiagram({ projectId: p.id, name, path });
      let res: any = null;
      if (spec) res = applySpec(doc.id, spec, { style, mode: "replace", source: "mcp" });
      else if (mermaid) res = applyMermaid(doc.id, mermaid, { style, mode: "replace", source: "mcp" });
      return ok({ id: doc.id, path: doc.path, url: url(doc.id), added: res?.added ?? 0 });
    },
  );

  server.registerTool(
    "get_diagram",
    {
      title: "Read diagram",
      description: "Read a diagram as a semantic spec + Mermaid, and optionally the compact element list (ids, positions, texts).",
      inputSchema: { diagramId: z.string(), includeElements: z.boolean().optional() },
    },
    async ({ diagramId, includeElements }) => {
      const doc = getDiagram(diagramId);
      if (!doc) return fail("Diagram not found");
      const d = describeDiagram(doc);
      return ok({ ...d, url: url(doc.id), elements: includeElements ? compactElements(doc) : undefined, selection: presence.get(diagramId)?.selectedIds });
    },
  );

  server.registerTool(
    "apply_spec",
    {
      title: "Draw spec",
      description: "Render a DrawMind spec (auto layout, style preset, icons) into an existing diagram.",
      inputSchema: { diagramId: z.string(), spec: DiagramSpecSchema, mode: Mode, style: z.string().optional() },
    },
    async ({ diagramId, spec, mode, style }) => {
      const r = applySpec(diagramId, spec, { mode, style, source: "mcp" });
      return r ? ok({ added: r.added, bounds: r.bounds, style: r.preset, version: r.doc?.version, url: url(diagramId) }) : fail("Diagram not found");
    },
  );

  server.registerTool(
    "apply_mermaid",
    {
      title: "Draw Mermaid",
      description: "Convert a Mermaid flowchart into styled DrawMind elements inside a diagram.",
      inputSchema: { diagramId: z.string(), mermaid: z.string(), mode: Mode, style: z.string().optional() },
    },
    async ({ diagramId, mermaid, mode, style }) => {
      const r = applyMermaid(diagramId, mermaid, { mode, style, source: "mcp" });
      return r ? ok({ added: r.added, bounds: r.bounds, version: r.doc?.version }) : fail("Diagram not found");
    },
  );

  const SimpleElement = z.object({
    type: z.enum(["rectangle", "ellipse", "diamond", "text", "arrow"]),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    text: z.string().optional().describe("label (shapes, arrows) or content (text)"),
    stroke: z.string().optional(),
    background: z.string().optional(),
    fontSize: z.number().optional(),
    from: z.string().optional().describe("arrow: id of the start element"),
    to: z.string().optional().describe("arrow: id of the end element"),
    dashed: z.boolean().optional(),
    ref: z.string().optional().describe("temporary id so later arrows in the same call can reference this element"),
  });

  server.registerTool(
    "add_elements",
    {
      title: "Add elements",
      description: "Add basic shapes, texts and bound arrows. Arrows reference existing element ids or refs of shapes created in the same call.",
      inputSchema: { diagramId: z.string(), elements: z.array(SimpleElement), style: z.string().optional() },
    },
    async ({ diagramId, elements, style }) => {
      const doc = getDiagram(diagramId);
      if (!doc) return fail("Diagram not found");
      const p = getPreset(resolveStyle(style, doc));
      const v = p.variants.default;
      const refs = new Map<string, El>();
      const byId = new Map(doc.elements.map((e) => [e.id, e]));
      const out: El[] = [];
      const touched = new Map<string, El>();
      const created = new Map<string, El>();
      const find = (k?: string): El | undefined => {
        if (!k) return undefined;
        const local = refs.get(k) ?? created.get(k) ?? touched.get(k);
        if (local) return local;
        const ex = byId.get(k);
        if (!ex || ex.isDeleted) return undefined;
        const copy = { ...ex, boundElements: [...(ex.boundElements ?? [])], version: (ex.version ?? 1) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) };
        touched.set(k, copy);
        return copy;
      };
      for (const s of elements) {
        const common = {
          strokeColor: s.stroke ?? v.stroke,
          backgroundColor: s.background ?? v.fill,
          fillStyle: p.fillStyle,
          strokeWidth: p.strokeWidth,
          roughness: p.roughness,
          strokeStyle: s.dashed ? ("dashed" as const) : ("solid" as const),
        };
        if (s.type === "text") {
          const t = text(s.text ?? "", s.x ?? 0, s.y ?? 0, { fontSize: s.fontSize ?? 20, fontFamily: p.fontFamily, color: s.stroke ?? v.title, align: "left", roughness: p.roughness });
          out.push(t);
          created.set(t.id, t);
          if (s.ref) refs.set(s.ref, t);
        } else if (s.type === "arrow") {
          const a = find(s.from), b = find(s.to);
          const ca: [number, number] = a ? [a.x + a.width / 2, a.y + a.height / 2] : [s.x ?? 0, s.y ?? 0];
          const cb: [number, number] = b ? [b.x + b.width / 2, b.y + b.height / 2] : [(s.x ?? 0) + (s.width ?? 100), (s.y ?? 0) + (s.height ?? 0)];
          const el = arrow([ca, cb], { ...common, backgroundColor: "transparent", strokeColor: s.stroke ?? p.edge.stroke }, { start: a, end: b });
          out.push(el);
          created.set(el.id, el);
          if (s.text) out.push(boundText(el, s.text, { fontSize: 14, fontFamily: p.fontFamily, color: p.edge.label }));
          if (s.ref) refs.set(s.ref, el);
        } else {
          const el = shape(s.type, s.x ?? 0, s.y ?? 0, s.width ?? 160, s.height ?? 70, common, p.rounded);
          out.push(el);
          created.set(el.id, el);
          if (s.ref) refs.set(s.ref, el);
          if (s.text) out.push(boundText(el, s.text, { fontSize: s.fontSize ?? 18, fontFamily: p.fontFamily, color: v.title, roughness: p.roughness }));
        }
      }
      const final = out;
      const merged = mergeElements(doc.elements, [...touched.values()]);
      const saved = saveDiagram(diagramId, { elements: [...merged, ...final], source: "mcp" });
      return ok({ added: final.length, ids: Object.fromEntries([...refs].map(([k, e]) => [k, e.id])), version: saved?.version });
    },
  );

  server.registerTool(
    "update_elements",
    {
      title: "Update / delete elements",
      description:
        "Patch element properties by id (e.g. {x, y, width, height, text, strokeColor, backgroundColor, opacity, strokeStyle, roughness, locked}) and/or delete elements.",
      inputSchema: {
        diagramId: z.string(),
        updates: z.array(z.object({ id: z.string(), props: z.record(z.string(), z.any()) })).optional(),
        delete: z.array(z.string()).optional(),
      },
    },
    async ({ diagramId, updates, delete: del }) => {
      const r = patchElements(diagramId, updates ?? [], del ?? [], "mcp");
      return r ? ok({ version: r.version }) : fail("Diagram not found");
    },
  );

  server.registerTool(
    "get_user_selection",
    {
      title: "User selection",
      description: "Elements the user currently has selected in the browser (lets the user point at things to change).",
      inputSchema: { diagramId: z.string() },
    },
    async ({ diagramId }) => {
      const doc = getDiagram(diagramId);
      const sel = presence.get(diagramId);
      if (!doc) return fail("Diagram not found");
      const ids = new Set(sel?.selectedIds ?? []);
      return ok({ selectedIds: [...ids], elements: compactElements(doc).filter((e) => ids.has(e.id as string)) });
    },
  );

  server.registerTool(
    "save_version",
    {
      title: "Save version",
      description: "Store a named snapshot in the diagram history (independent of git).",
      inputSchema: { diagramId: z.string(), message: z.string() },
    },
    async ({ diagramId, message }) => {
      const r = snapshot(diagramId, message, "mcp");
      return r ? ok(r) : fail("Diagram not found");
    },
  );

  server.registerTool(
    "git",
    {
      title: "Git operations",
      description: "Version the project's diagrams with git: status, commit, push, pull, log.",
      inputSchema: {
        projectId: z.string().optional(),
        action: z.enum(["status", "commit", "push", "pull", "log"]),
        message: z.string().optional(),
      },
    },
    async ({ projectId, action, message }) => {
      const p = projectOrDefault(projectId);
      try {
        switch (action) {
          case "status": return ok(await git.status(p));
          case "commit": return ok(await git.commit(p, message ?? "Update diagrams (AI)"));
          case "push": return ok(await git.push(p));
          case "pull": return ok(await git.pull(p));
          case "log": return ok(await git.log(p));
        }
      } catch (e) {
        return fail((e as Error).message);
      }
    },
  );

  server.registerTool(
    "diagram_from_code",
    {
      title: "Diagram from code",
      description:
        "Draw the architecture described by project files: Docker Compose (services, ports, depends_on, networks, volumes), " +
        "Terraform *.tf (resources, modules and data sources linked by references, grouped by VPC) or package.json files " +
        "(workspace packages, internal dependencies, notable libraries). Read the files yourself and pass their contents; " +
        "several .tf or package.json files can be passed together. Creates a new diagram unless diagramId is given. " +
        "Afterwards refine labels with update_elements, or tidy with auto_layout.",
      inputSchema: {
        files: z.array(z.object({ name: z.string().describe("file name or path, e.g. infra/main.tf"), content: z.string() })).min(1),
        kind: z.enum(["compose", "terraform", "npm"]).optional().describe("which kind to draw when files of several kinds are passed"),
        diagramId: z.string().optional(),
        name: z.string().optional().describe("name of the new diagram"),
        projectId: z.string().optional(),
        mode: Mode,
        style: z.string().optional(),
      },
    },
    async ({ files, kind, diagramId, name, projectId, mode, style }) => {
      let r;
      try {
        r = diagramFromCode(files, kind);
      } catch (e) {
        return fail((e as Error).message);
      }
      const id = diagramId ?? createDiagram({ projectId: projectOrDefault(projectId).id, name: name ?? r.spec.title ?? "From code" }).id;
      const res = applySpec(id, r.spec, { mode: diagramId ? mode : "replace", style, source: "mcp" });
      if (!res) return fail("Diagram not found");
      return ok({ id, kind: r.kind, summary: r.summary, warnings: r.warnings, added: res.added, url: url(id) });
    },
  );

  server.registerTool(
    "list_templates",
    {
      title: "List templates",
      description:
        "Starter diagrams (web architecture, microservices, data pipeline, CI/CD, login flow, org chart, threat model, incident response, C4 context). " +
        "Each is a spec: draw it with `use_template`, or copy and adapt its spec for `apply_spec`.",
      inputSchema: { includeSpec: z.boolean().optional().describe("also return each template spec (default false)") },
    },
    async ({ includeSpec }) =>
      ok(TEMPLATES.map((t) => ({ id: t.id, name: t.name, category: t.category, description: t.description, ...(includeSpec ? { spec: t.spec } : {}) }))),
  );

  server.registerTool(
    "use_template",
    {
      title: "Draw a template",
      description:
        "Draw a template into a diagram, optionally with a new title. Leave style out to use the style the user selected in DrawMind. " +
        "Then edit it with `update_elements` or redraw an adapted spec with `apply_spec` (mode replace).",
      inputSchema: { diagramId: z.string(), template: z.string().describe("template id from list_templates"), title: z.string().optional(), mode: Mode, style: z.string().optional() },
    },
    async ({ diagramId, template, title, mode, style }) => {
      const t = getTemplate(template);
      if (!t) return fail(`Unknown template. Available: ${TEMPLATES.map((x) => x.id).join(", ")}`);
      const r = applySpec(diagramId, { ...t.spec, ...(title ? { title } : {}) }, { mode, style, source: "mcp" });
      return r ? ok({ added: r.added, style: r.preset, version: r.doc?.version, url: url(diagramId) }) : fail("Diagram not found");
    },
  );

  server.registerTool(
    "auto_layout",
    {
      title: "Auto layout",
      description:
        "Re-arrange shapes as a graph that follows their arrows (cards, groups and labels move together; arrows are re-routed). " +
        "Use it to tidy hand-drawn or manually edited diagrams. Pass ids to arrange only those elements.",
      inputSchema: {
        diagramId: z.string(),
        direction: z.enum(["TB", "LR", "BT", "RL"]).optional().describe("TB (default) top→bottom, LR left→right…"),
        spacing: z.enum(["compact", "normal", "roomy"]).optional(),
        ids: z.array(z.string()).optional(),
      },
    },
    async ({ diagramId, direction, spacing, ids }) => {
      const doc = getDiagram(diagramId);
      if (!doc) return fail("Diagram not found");
      const gap = { compact: [36, 56], normal: [60, 90], roomy: [100, 140] }[spacing ?? "normal"];
      const changed = layoutElements(doc.elements, { direction, ids, nodesep: gap[0], ranksep: gap[1] });
      if (!changed.length) return ok({ moved: 0, note: "Nothing to arrange (needs at least two shapes)." });
      const saved = saveDiagram(diagramId, { elements: mergeElements(doc.elements, changed), source: "mcp", baseVersion: doc.version });
      return ok({ moved: changed.length, version: saved?.version, url: url(diagramId) });
    },
  );

  server.registerTool(
    "get_timeline",
    {
      title: "Change timeline",
      description:
        "The history of a diagram for architecture reviews: saved versions and git commits in time order, each with counts and " +
        "highlights of what changed since the previous entry (e.g. \"Added Redis\", \"Changed API (text)\"). Unchanged autosaves are skipped.",
      inputSchema: { diagramId: z.string(), limit: z.number().optional().describe("most recent entries to return (default 30)"), includeCommits: z.boolean().optional() },
    },
    async ({ diagramId, limit, includeCommits }) => {
      const t = await timeline(diagramId, { limit, includeCommits });
      return t ? ok(t) : fail("Diagram not found");
    },
  );

  server.registerTool(
    "compare_versions",
    {
      title: "Compare with a version",
      description:
        "What changed in a diagram since a saved version: added, removed and modified elements (moved, resized, text, style). " +
        "Without versionId, lists the saved versions. Use save_version before big edits so the user can compare.",
      inputSchema: { diagramId: z.string(), versionId: z.number().optional() },
    },
    async ({ diagramId, versionId }) => {
      const doc = getDiagram(diagramId);
      if (!doc) return fail("Diagram not found");
      if (versionId === undefined) return ok(listVersions(diagramId).slice(0, 30));
      const v = getVersion(diagramId, versionId);
      if (!v) return fail("Version not found");
      const d = diffScenes(v.snapshot.elements ?? [], doc.elements);
      return ok({ counts: d.counts, changes: d.changes.map((c) => ({ id: c.id, kind: c.kind, aspects: c.aspects, label: c.label, type: c.type })) });
    },
  );

  return server;
}
