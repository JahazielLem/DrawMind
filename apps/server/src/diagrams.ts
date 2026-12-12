import { EventEmitter } from "node:events";
import {
  buildDiagram,
  elementsToMermaid,
  elementsToSpec,
  getPreset,
  mergeElements,
  mermaidToSpec,
  type DiagramSpec,
  type El,
  STYLE_PRESETS,
} from "@drawmind/core";
import { db, newId, slugify, getSetting, DIAGRAM_EXT, DIAGRAM_EXT_RE, type DiagramRow, type ProjectRow } from "./db.js";
import { resolveIcon } from "./icons.js";

export const bus = new EventEmitter();
bus.setMaxListeners(0);

export interface DiagramDoc {
  id: string;
  projectId: string;
  name: string;
  path: string;
  elements: El[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
  meta: Record<string, unknown>;
  version: number;
  updatedAt: number;
}

export function toDoc(r: DiagramRow): DiagramDoc {
  return {
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    path: r.path,
    elements: JSON.parse(r.elements),
    appState: JSON.parse(r.app_state),
    files: JSON.parse(r.files),
    meta: JSON.parse(r.meta),
    version: r.version,
    updatedAt: r.updated_at,
  };
}

export function getRow(id: string) {
  return db.prepare("SELECT * FROM diagrams WHERE id = ?").get(id) as DiagramRow | undefined;
}

export function getDiagram(id: string): DiagramDoc | null {
  const r = getRow(id);
  return r ? toDoc(r) : null;
}

export function getProject(id: string) {
  return db.prepare("SELECT * FROM projects WHERE id = ?").get(id) as ProjectRow | undefined;
}

export function listDiagrams(projectId: string, q?: string) {
  const rows = (q
    ? db
        .prepare(
          "SELECT id,name,path,version,element_count,updated_at,created_at FROM diagrams WHERE project_id = ? AND (name LIKE ? OR path LIKE ?) ORDER BY updated_at DESC",
        )
        .all(projectId, `%${q}%`, `%${q}%`)
    : db
        .prepare("SELECT id,name,path,version,element_count,updated_at,created_at FROM diagrams WHERE project_id = ? ORDER BY updated_at DESC")
        .all(projectId)) as any[];
  return rows;
}

function uniquePath(projectId: string, wanted: string) {
  const base = wanted.replace(/\\/g, "/").replace(/^\/+/, "").replace(DIAGRAM_EXT_RE, "");
  const exists = (x: string) => !!db.prepare("SELECT 1 FROM diagrams WHERE project_id = ? AND path = ?").get(projectId, x);
  if (!exists(base + DIAGRAM_EXT)) return base + DIAGRAM_EXT;
  for (let i = 2; ; i++) if (!exists(`${base}-${i}${DIAGRAM_EXT}`)) return `${base}-${i}${DIAGRAM_EXT}`;
}

export function createDiagram(input: {
  projectId: string;
  name: string;
  path?: string;
  elements?: El[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}): DiagramDoc {
  const now = Date.now();
  const id = newId();
  const path = uniquePath(input.projectId, input.path ?? slugify(input.name));
  const elements = input.elements ?? [];
  db.prepare(
    `INSERT INTO diagrams (id,project_id,name,path,elements,app_state,files,meta,version,element_count,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,1,?,?,?)`,
  ).run(
    id,
    input.projectId,
    input.name,
    path,
    JSON.stringify(elements),
    JSON.stringify(input.appState ?? emptyCanvasFor(selectedStyle())),
    JSON.stringify(input.files ?? {}),
    JSON.stringify(input.meta ?? {}),
    elements.filter((e) => !e.isDeleted).length,
    now,
    now,
  );
  bus.emit("project", { projectId: input.projectId, type: "created", id });
  return getDiagram(id)!;
}

/**
 * Save a scene. When `baseVersion` is behind the stored version, the incoming
 * elements are merged with the stored ones (per-element version wins), so
 * concurrent edits from the browser and from AI agents never clobber each other.
 */
export function saveDiagram(
  id: string,
  input: { elements?: El[]; appState?: Record<string, unknown>; files?: Record<string, unknown>; baseVersion?: number; clientId?: string; source?: string },
): DiagramDoc | null {
  const row = getRow(id);
  if (!row) return null;
  const current = toDoc(row);
  let elements = current.elements;
  let merged = false;
  if (input.elements) {
    if (input.baseVersion !== undefined && input.baseVersion !== current.version) {
      elements = mergeElements(current.elements, input.elements);
      merged = true;
    } else {
      elements = input.elements;
    }
  }
  const files = input.files ? { ...current.files, ...input.files } : current.files;
  const appState = input.appState ? { ...current.appState, ...input.appState } : current.appState;
  const version = current.version + 1;
  const now = Date.now();
  db.prepare("UPDATE diagrams SET elements=?, app_state=?, files=?, version=?, element_count=?, updated_at=? WHERE id=?").run(
    JSON.stringify(elements),
    JSON.stringify(appState),
    JSON.stringify(files),
    version,
    elements.filter((e) => !e.isDeleted).length,
    now,
    id,
  );
  bus.emit(`diagram:${id}`, { type: "update", version, clientId: input.clientId ?? null, source: input.source ?? "client", merged });
  maybeAutoSnapshot(id);
  return { ...current, elements, files, appState, version, updatedAt: now };
}

export function updateDiagramMeta(id: string, input: { name?: string; path?: string; meta?: Record<string, unknown> }) {
  const row = getRow(id);
  if (!row) return null;
  const name = input.name ?? row.name;
  const path = input.path && input.path !== row.path ? uniquePath(row.project_id, input.path) : row.path;
  const meta = input.meta ? JSON.stringify({ ...JSON.parse(row.meta), ...input.meta }) : row.meta;
  db.prepare("UPDATE diagrams SET name=?, path=?, meta=?, updated_at=? WHERE id=?").run(name, path, meta, Date.now(), id);
  bus.emit("project", { projectId: row.project_id, type: "updated", id });
  return getDiagram(id);
}

export function deleteDiagram(id: string) {
  const row = getRow(id);
  if (!row) return false;
  db.prepare("DELETE FROM diagrams WHERE id = ?").run(id);
  bus.emit("project", { projectId: row.project_id, type: "deleted", id });
  return true;
}

// ----------------------------------------------------------- versions ----

export function snapshot(id: string, message?: string, author = "user") {
  const row = getRow(id);
  if (!row) return null;
  const snap = JSON.stringify({ elements: JSON.parse(row.elements), appState: JSON.parse(row.app_state), files: JSON.parse(row.files) });
  const r = db
    .prepare("INSERT INTO diagram_versions (diagram_id, version, message, author, snapshot, created_at) VALUES (?,?,?,?,?,?)")
    .run(id, row.version, message ?? null, author, snap, Date.now());
  return { id: Number(r.lastInsertRowid), version: row.version, message };
}

const lastAuto = new Map<string, number>();
function maybeAutoSnapshot(id: string) {
  const now = Date.now();
  const last = lastAuto.get(id) ?? 0;
  if (now - last < 10 * 60_000) return;
  const latest = db.prepare("SELECT created_at FROM diagram_versions WHERE diagram_id = ? ORDER BY id DESC LIMIT 1").get(id) as any;
  if (latest && now - latest.created_at < 10 * 60_000) {
    lastAuto.set(id, latest.created_at);
    return;
  }
  lastAuto.set(id, now);
  snapshot(id, "Autosave", "auto");
}

export function listVersions(id: string) {
  return db
    .prepare("SELECT id, version, message, author, created_at, length(snapshot) AS size FROM diagram_versions WHERE diagram_id = ? ORDER BY id DESC LIMIT 200")
    .all(id);
}

export function getVersion(id: string, vid: number) {
  const r = db.prepare("SELECT * FROM diagram_versions WHERE diagram_id = ? AND id = ?").get(id, vid) as any;
  return r ? { ...r, snapshot: JSON.parse(r.snapshot) } : null;
}

export function restoreVersion(id: string, vid: number) {
  const v = getVersion(id, vid);
  if (!v) return null;
  snapshot(id, `Before restoring v${v.version}`, "auto");
  const current = getDiagram(id)!;
  // tombstone elements that did not exist in the snapshot, bump the rest
  const snapIds = new Set(v.snapshot.elements.map((e: El) => e.id));
  const maxVersion = Math.max(0, ...current.elements.map((e) => e.version ?? 0)) + 1;
  const elements = [
    ...v.snapshot.elements.map((e: El) => ({ ...e, version: maxVersion, versionNonce: Math.floor(Math.random() * 2 ** 31) })),
    ...current.elements.filter((e) => !snapIds.has(e.id)).map((e) => ({ ...e, isDeleted: true, version: maxVersion })),
  ];
  return saveDiagram(id, { elements, appState: v.snapshot.appState, files: v.snapshot.files, source: "restore" });
}

// ------------------------------------------------------- AI / agents ----

/** Canvas of a new, empty diagram in a style. */
function emptyCanvasFor(style: string) {
  const p = getPreset(style);
  return { viewBackgroundColor: p.canvas, dmBackgroundLocked: p.lockColors };
}

/** The style the user selected in the app (Styles panel). */
export function selectedStyle(): string {
  const s = getSetting<string>("style");
  return STYLE_PRESETS.some((p) => p.id === s) ? s! : STYLE_PRESETS[0].id;
}

/** Most used preset among a diagram's elements, if any. */
export function diagramStyle(doc: DiagramDoc | null): string | undefined {
  const counts = new Map<string, number>();
  for (const e of doc?.elements ?? []) {
    const p = (e as any).customData?.dm?.preset;
    if (p && !e.isDeleted) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Style used when an agent does not ask for one: adding to a styled diagram keeps
 * its style, otherwise the style the user selected in the app.
 */
export function resolveStyle(explicit: string | undefined, doc: DiagramDoc | null, mode?: "append" | "replace") {
  if (explicit) return explicit;
  return (mode !== "replace" && diagramStyle(doc)) || selectedStyle();
}

export function applySpec(
  id: string,
  spec: DiagramSpec,
  opts: { mode?: "append" | "replace"; style?: string; source?: string } = {},
) {
  const doc = getDiagram(id);
  if (!doc) return null;
  const live = doc.elements.filter((e) => !e.isDeleted);
  let origin = { x: 0, y: 0 };
  if (opts.mode !== "replace" && live.length) {
    const maxX = Math.max(...live.map((e) => e.x + e.width));
    const minY = Math.min(...live.map((e) => e.y));
    origin = { x: maxX + 160, y: minY };
  }
  const style = resolveStyle(opts.style ?? spec.style, doc, opts.mode);
  const built = buildDiagram(spec, { style, origin, icons: resolveIcon });
  let elements: El[];
  if (opts.mode === "replace") {
    elements = [...doc.elements.map((e) => ({ ...e, isDeleted: true, version: (e.version ?? 1) + 1 })), ...built.elements];
  } else {
    elements = [...doc.elements, ...built.elements];
  }
  const appState: Record<string, unknown> = {};
  if (opts.mode === "replace" || !live.length) {
    appState.viewBackgroundColor = built.preset.canvas;
    appState.dmBackgroundLocked = built.preset.lockColors;
  }
  const saved = saveDiagram(id, { elements, files: built.files, appState, source: opts.source ?? "agent" });
  return { doc: saved, added: built.elements.length, bounds: built.bounds, preset: built.preset.id };
}

export function applyMermaid(id: string, mermaid: string, opts: { mode?: "append" | "replace"; style?: string; source?: string } = {}) {
  const spec = mermaidToSpec(mermaid);
  return applySpec(id, spec, opts);
}

export function describeDiagram(doc: DiagramDoc) {
  const live = doc.elements.filter((e) => !e.isDeleted);
  const spec = elementsToSpec(live);
  return {
    id: doc.id,
    name: doc.name,
    path: doc.path,
    version: doc.version,
    elementCount: live.length,
    spec,
    mermaid: elementsToMermaid(live),
  };
}

/** Compact element listing for agents (no seeds/nonces/etc). */
export function compactElements(doc: DiagramDoc) {
  return doc.elements
    .filter((e) => !e.isDeleted)
    .map((e) => {
      const o: Record<string, unknown> = {
        id: e.id,
        type: e.type,
        x: Math.round(e.x),
        y: Math.round(e.y),
        w: Math.round(e.width),
        h: Math.round(e.height),
      };
      if (e.text) o.text = e.text;
      if (e.containerId) o.containerId = e.containerId;
      if (e.strokeColor) o.stroke = e.strokeColor;
      if (e.backgroundColor && e.backgroundColor !== "transparent") o.bg = e.backgroundColor;
      if (e.groupIds?.length) o.groups = e.groupIds;
      if (e.startBinding) o.from = e.startBinding.elementId;
      if (e.endBinding) o.to = e.endBinding.elementId;
      if (e.customData?.dm?.icon) o.icon = e.customData.dm.icon.name;
      if (e.customData?.dm?.layer) o.layer = e.customData.dm.layer;
      return o;
    });
}

export function patchElements(id: string, patches: { id: string; props: Record<string, unknown> }[], deletes: string[] = [], source = "agent") {
  const doc = getDiagram(id);
  if (!doc) return null;
  const byId = new Map(doc.elements.map((e) => [e.id, e]));
  const changed: El[] = [];
  const forbidden = new Set(["id", "version", "versionNonce", "type"]);
  for (const p of patches) {
    const el = byId.get(p.id);
    if (!el) continue;
    const next = { ...el };
    for (const [k, v] of Object.entries(p.props)) if (!forbidden.has(k)) next[k] = v;
    if (typeof p.props.text === "string") next.originalText = p.props.text;
    next.version = (el.version ?? 1) + 1;
    next.versionNonce = Math.floor(Math.random() * 2 ** 31);
    next.updated = Date.now();
    changed.push(next);
  }
  for (const d of deletes) {
    const el = byId.get(d);
    if (!el) continue;
    changed.push({ ...el, isDeleted: true, version: (el.version ?? 1) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) });
    // also delete bound text
    for (const b of el.boundElements ?? []) {
      const t = byId.get(b.id);
      if (t && b.type === "text") changed.push({ ...t, isDeleted: true, version: (t.version ?? 1) + 1 });
    }
  }
  const elements = mergeElements(doc.elements, changed);
  return saveDiagram(id, { elements, source, baseVersion: doc.version });
}

// --------------------------------------------------------- presence -----

export const presence = new Map<string, { selectedIds: string[]; viewport?: unknown; at: number }>();
