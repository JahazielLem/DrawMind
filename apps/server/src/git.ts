/**
 * Git integration. Every project owns a git repository under
 * DATA_DIR/repos/<slug> (bind-mount it to use a repo from the host). Diagrams
 * are exported as `.drawmind` files (plus a `.mmd` Mermaid sidecar for
 * readable diffs) and can be pushed / pulled to any remote: GitHub, Gitea,
 * Forgejo, GitLab, a bare repo on disk…  HTTPS credentials are passed per
 * command through an Authorization header and never written to .git/config.
 */
import fs from "node:fs";
import path from "node:path";
import { simpleGit, type SimpleGit } from "simple-git";
import { elementsToMermaid } from "@drawmind/core";
import { config } from "./config.js";
import { db, DIAGRAM_EXT, DIAGRAM_EXT_RE, type DiagramRow, type ProjectRow } from "./db.js";
import { createDiagram, saveDiagram, toDoc, bus } from "./diagrams.js";

export function repoDir(p: ProjectRow) {
  return path.join(config.dataDir, "repos", p.slug);
}

async function repo(p: ProjectRow): Promise<SimpleGit> {
  const dir = repoDir(p);
  fs.mkdirSync(dir, { recursive: true });
  const git = simpleGit(dir);
  if (!fs.existsSync(path.join(dir, ".git"))) {
    await git.init(["-b", p.git_branch || "main"]);
    fs.writeFileSync(path.join(dir, "README.md"), `# ${p.name}\n\nDiagrams managed with DrawMind.\n`);
  }
  const attrs = path.join(dir, ".gitattributes");
  const attrsText = "*.drawmind linguist-language=JSON\n";
  if (!fs.existsSync(attrs) || fs.readFileSync(attrs, "utf8") !== attrsText) fs.writeFileSync(attrs, attrsText);
  await git.addConfig("user.name", p.git_author_name || "DrawMind", false, "local");
  await git.addConfig("user.email", p.git_author_email || "drawmind@localhost", false, "local");
  const remotes = await git.getRemotes(true);
  const origin = remotes.find((r) => r.name === "origin");
  if (p.git_remote && !origin) await git.addRemote("origin", p.git_remote);
  else if (p.git_remote && origin && origin.refs.fetch !== p.git_remote) await git.remote(["set-url", "origin", p.git_remote]);
  else if (!p.git_remote && origin) await git.removeRemote("origin");
  return git;
}

/** Environment for network commands (simple-git refuses editor/pager/askpass variables). */
function gitEnv() {
  const { EDITOR, VISUAL, GIT_EDITOR, PAGER, GIT_PAGER, GIT_ASKPASS, SSH_ASKPASS, GIT_SSH_COMMAND, GIT_PROXY_COMMAND, ...rest } = process.env;
  return rest as Record<string, string>;
}

function authArgs(p: ProjectRow): string[] {
  if (!p.git_token || !p.git_remote?.startsWith("http")) return [];
  const user = p.git_username || "oauth2";
  const basic = Buffer.from(`${user}:${p.git_token}`).toString("base64");
  return ["-c", `http.extraHeader=Authorization: Basic ${basic}`];
}

function exportFiles(p: ProjectRow) {
  const dir = repoDir(p);
  const rows = db.prepare("SELECT * FROM diagrams WHERE project_id = ?").all(p.id) as unknown as DiagramRow[];
  const wanted = new Set<string>();
  for (const r of rows) {
    const d = toDoc(r);
    const live = d.elements.filter((e) => !e.isDeleted);
    const file = path.join(dir, d.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const { collaborators, ...appState } = d.appState as any;
    const json = {
      type: "drawmind",
      version: 2,
      source: "drawmind",
      elements: live,
      appState: { viewBackgroundColor: appState.viewBackgroundColor ?? "#ffffff", gridSize: appState.gridSize ?? null, ...pick(appState, ["dmLayers", "dmBackgroundLocked"]) },
      files: d.files,
      drawmind: { id: d.id, name: d.name, meta: d.meta },
    };
    fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
    wanted.add(path.normalize(d.path));
    const mmd = d.path.replace(DIAGRAM_EXT_RE, ".mmd");
    try {
      fs.writeFileSync(path.join(dir, mmd), elementsToMermaid(live) + "\n");
      wanted.add(path.normalize(mmd));
    } catch { /* not representable */ }
  }
  // remove files of deleted diagrams
  for (const f of walk(dir)) {
    const rel = path.relative(dir, f);
    if ((DIAGRAM_EXT_RE.test(rel) || rel.endsWith(".mmd")) && !wanted.has(path.normalize(rel))) fs.rmSync(f);
  }
}

function pick(o: any, keys: string[]) {
  const out: any = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const f = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(f));
    else out.push(f);
  }
  return out;
}

/** Import every diagram file of the working tree (.drawmind, or a compatible engine scene) into the database. */
export function importFiles(p: ProjectRow) {
  const dir = repoDir(p);
  let imported = 0;
  for (const f of walk(dir)) {
    if (!DIAGRAM_EXT_RE.test(f)) continue;
    const rel = path.relative(dir, f).replace(/\\/g, "/").replace(DIAGRAM_EXT_RE, DIAGRAM_EXT);
    let data: any;
    try {
      data = JSON.parse(fs.readFileSync(f, "utf8"));
    } catch {
      continue;
    }
    const existing = db.prepare("SELECT * FROM diagrams WHERE project_id = ? AND path = ?").get(p.id, rel) as DiagramRow | undefined;
    const elements = data.elements ?? [];
    if (existing) {
      const cur = toDoc(existing);
      const incomingIds = new Set(elements.map((e: any) => e.id));
      // elements removed in the file become tombstones so clients drop them
      const removed = cur.elements.filter((e) => !e.isDeleted && !incomingIds.has(e.id)).map((e) => ({ ...e, isDeleted: true, version: e.version + 1 }));
      const same = JSON.stringify(cur.elements.filter((e) => !e.isDeleted)) === JSON.stringify(elements);
      if (same) continue;
      saveDiagram(existing.id, { elements: [...elements, ...removed], appState: data.appState, files: data.files, source: "git" });
    } else {
      createDiagram({
        projectId: p.id,
        name: data.drawmind?.name ?? path.basename(rel).replace(DIAGRAM_EXT_RE, ""),
        path: rel,
        elements,
        appState: data.appState,
        files: data.files,
      });
    }
    imported++;
  }
  bus.emit("project", { projectId: p.id, type: "imported" });
  return imported;
}

export async function status(p: ProjectRow) {
  const git = await repo(p);
  exportFiles(p);
  const s = await git.status();
  let ahead = s.ahead, behind = s.behind;
  return {
    dir: repoDir(p),
    branch: s.current,
    tracking: s.tracking,
    ahead,
    behind,
    remote: p.git_remote,
    files: s.files.map((f) => ({ path: f.path, index: f.index, working: f.working_dir })),
    clean: s.isClean(),
  };
}

export async function commit(p: ProjectRow, message: string, paths?: string[]) {
  const git = await repo(p);
  exportFiles(p);
  if (paths?.length) {
    const expanded = paths.flatMap((x) => [x, x.replace(DIAGRAM_EXT_RE, ".mmd")]).filter((x) => fs.existsSync(path.join(repoDir(p), x)));
    await git.add(expanded);
  } else await git.add(["-A"]);
  const s = await git.status();
  if (!s.staged.length && !s.created.length && !s.deleted.length && !s.renamed.length) return { committed: false, message: "Nada que commitear" };
  const r = await git.commit(message || "Update diagrams");
  return { committed: true, commit: r.commit, summary: r.summary };
}

export async function log(p: ProjectRow, file?: string, limit = 50) {
  const git = await repo(p);
  try {
    const opts: any = { maxCount: limit };
    if (file) opts.file = file;
    const r = await git.log(opts);
    return r.all.map((c) => ({ hash: c.hash, date: c.date, message: c.message, author: c.author_name }));
  } catch {
    return [];
  }
}

export async function show(p: ProjectRow, ref: string, file: string) {
  const git = await repo(p);
  if (!/^[0-9a-f]{4,40}$/i.test(ref) && !/^[\w./-]+$/.test(ref)) throw new Error("invalid ref");
  return git.show([`${ref}:${file}`]);
}

export async function push(p: ProjectRow) {
  if (!p.git_remote) throw new Error("Configure a remote first");
  const git = await repo(p);
  const branch = p.git_branch || "main";
  const r = await git.env(gitEnv()).raw([...authArgs(p), "push", "-u", "origin", `HEAD:${branch}`]);
  return { ok: true, output: r };
}

export async function pull(p: ProjectRow) {
  if (!p.git_remote) throw new Error("Configure a remote first");
  const git = await repo(p);
  exportFiles(p);
  const st = await git.status();
  if (!st.isClean()) await git.add(["-A"]).then(() => git.commit("DrawMind: local changes before pull"));
  const branch = p.git_branch || "main";
  const out = await git
    .env(gitEnv())
    .raw([...authArgs(p), "pull", "--no-rebase", "--allow-unrelated-histories", "-X", "theirs", "origin", branch]);
  const imported = importFiles(p);
  return { ok: true, output: out, imported };
}
