import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

fs.mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, "drawmind.db"));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  git_remote TEXT,
  git_branch TEXT DEFAULT 'main',
  git_username TEXT,
  git_token TEXT,
  git_author_name TEXT,
  git_author_email TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS diagrams (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  elements TEXT NOT NULL DEFAULT '[]',
  app_state TEXT NOT NULL DEFAULT '{}',
  files TEXT NOT NULL DEFAULT '{}',
  meta TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1,
  element_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(project_id, path)
);
CREATE INDEX IF NOT EXISTS idx_diagrams_project ON diagrams(project_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS diagram_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  message TEXT,
  author TEXT,
  snapshot TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_versions_diagram ON diagram_versions(diagram_id, id DESC);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

/** Small key/value store for local preferences (selected style, …). */
export function getSetting<T = unknown>(key: string): T | undefined {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row ? (JSON.parse(row.value) as T) : undefined;
}
export function setSetting(key: string, value: unknown) {
  db.prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, JSON.stringify(value));
}

/** Diagram files are stored as .drawmind; scenes saved by the canvas engine's own app (.excalidraw) are accepted too. */
export const DIAGRAM_EXT = ".drawmind";
export const DIAGRAM_EXT_RE = /\.(drawmind|excalidraw)$/i;

// older databases used the engine's extension for diagram paths
db.exec("UPDATE diagrams SET path = substr(path, 1, length(path) - 11) || '.drawmind' WHERE path LIKE '%.excalidraw'");

export interface ProjectRow {
  id: string;
  name: string;
  slug: string;
  git_remote: string | null;
  git_branch: string | null;
  git_username: string | null;
  git_token: string | null;
  git_author_name: string | null;
  git_author_email: string | null;
  created_at: number;
  updated_at: number;
}

export interface DiagramRow {
  id: string;
  project_id: string;
  name: string;
  path: string;
  elements: string;
  app_state: string;
  files: string;
  meta: string;
  version: number;
  element_count: number;
  created_at: number;
  updated_at: number;
}

export const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "item"
  );
}

export function publicProject(p: ProjectRow) {
  const { git_token, ...rest } = p;
  return { ...rest, has_token: !!git_token };
}

/** Make sure there is at least one project to work in. */
export function ensureDefaultProject(): ProjectRow {
  const existing = db.prepare("SELECT * FROM projects ORDER BY created_at LIMIT 1").get() as ProjectRow | undefined;
  if (existing) return existing;
  const now = Date.now();
  const p: ProjectRow = {
    id: newId(),
    name: "Workspace",
    slug: "workspace",
    git_remote: null,
    git_branch: "main",
    git_username: null,
    git_token: null,
    git_author_name: "DrawMind",
    git_author_email: "drawmind@localhost",
    created_at: now,
    updated_at: now,
  };
  db.prepare(
    `INSERT INTO projects (id,name,slug,git_remote,git_branch,git_username,git_token,git_author_name,git_author_email,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(p.id, p.name, p.slug, null, "main", null, null, p.git_author_name, p.git_author_email, now, now);
  return p;
}
