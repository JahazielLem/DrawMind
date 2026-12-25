/**
 * Workspace: the left sidebar that holds projects, folders and diagrams.
 * It stays open beside the canvas (or slides over it on small screens), so
 * moving between diagrams never takes you out of the drawing.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { api, eventSource, type DiagramInfo, type ProjectInfo } from "../api";
import { board } from "../board";
import { Icon, toast, useDebounced } from "../ui";
import { useBoard } from "../App";
import { OPEN_ACCEPT, importLocalFiles } from "../files";
import { askConfirm, askText } from "../dialog";
import { forget, openDiagram, useNav } from "../nav";

type Folder = { name: string; path: string; folders: Folder[]; diagrams: DiagramInfo[] };

const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "diagram";
const folderOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const baseOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const join = (folder: string, base: string) => (folder ? `${folder.replace(/^\/+|\/+$/g, "")}/${base}` : base);

function buildTree(items: DiagramInfo[]): Folder {
  const root: Folder = { name: "", path: "", folders: [], diagrams: [] };
  for (const d of items) {
    let node = root;
    const parts = folderOf(d.path).split("/").filter(Boolean);
    parts.forEach((p, i) => {
      let next = node.folders.find((f) => f.name === p);
      if (!next) node.folders.push((next = { name: p, path: parts.slice(0, i + 1).join("/"), folders: [], diagrams: [] }));
      node = next;
    });
    node.diagrams.push(d);
  }
  const sort = (f: Folder) => {
    f.folders.sort((a, b) => a.name.localeCompare(b.name));
    f.diagrams.sort((a, b) => a.name.localeCompare(b.name));
    f.folders.forEach(sort);
  };
  sort(root);
  return root;
}

function allFolders(f: Folder): string[] {
  return f.folders.flatMap((c) => [c.path, ...allFolders(c)]);
}

export function WorkspacePanel({ onClose, overlay }: { onClose: () => void; overlay: boolean }) {
  const state = useBoard();
  const nav = useNav();
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [items, setItems] = useState<DiagramInfo[]>([]);
  const [projectMenu, setProjectMenu] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 200);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(JSON.parse(localStorage.getItem("dm-collapsed-folders") ?? "[]")));
  const [dropping, setDropping] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const projectId = state.projectId ?? projects[0]?.id ?? null;
  const project = projects.find((p) => p.id === projectId);

  useEffect(() => {
    api("/api/projects").then(setProjects);
  }, []);

  const reload = () => projectId && api(`/api/projects/${projectId}/diagrams${dq ? `?q=${encodeURIComponent(dq)}` : ""}`).then(setItems);
  useEffect(() => {
    reload();
    if (!projectId) return;
    const es = eventSource(`/api/projects/${projectId}/events`);
    es.onmessage = () => reload();
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, dq]);

  const tree = useMemo(() => buildTree(items), [items]);
  const folders = useMemo(() => allFolders(tree), [tree]);
  const recent = nav.recent.map((id) => items.find((d) => d.id === id)).filter((d): d is DiagramInfo => !!d && d.id !== state.diagramId).slice(0, 5);

  const toggleFolder = (path: string) => {
    const next = new Set(collapsed);
    next.has(path) ? next.delete(path) : next.add(path);
    setCollapsed(next);
    localStorage.setItem("dm-collapsed-folders", JSON.stringify([...next]));
  };

  const go = (id: string) => {
    openDiagram(id);
    if (overlay) onClose();
  };

  const create = async (folder = "") => {
    const v = await askText({
      title: "New diagram",
      ok: "Create",
      fields: [
        { name: "name", label: "Name", value: "Untitled" },
        { name: "folder", label: "Folder", value: folder, placeholder: "none", options: folders, hint: "Use / for subfolders, e.g. architecture/cloud" },
      ],
    });
    if (!v) return;
    const d = await api("/api/diagrams", { method: "POST", json: { projectId, name: v.name.trim(), path: join(v.folder.trim(), slugify(v.name)) } });
    go(d.id);
  };

  // "New diagram" from the command palette
  const createRef = useRef(create);
  createRef.current = create;
  useEffect(() => {
    const fn = () => void createRef.current();
    window.addEventListener("dm-new-diagram", fn);
    return () => window.removeEventListener("dm-new-diagram", fn);
  }, []);

  const newProject = async () => {
    setProjectMenu(false);
    const v = await askText({ title: "New project", message: "Each project is its own git repository.", ok: "Create", fields: [{ name: "name", label: "Name" }] });
    if (!v) return;
    const p = await api("/api/projects", { method: "POST", json: { name: v.name.trim() } });
    setProjects((ps) => [...ps, p]);
    const d = await api("/api/diagrams", { method: "POST", json: { projectId: p.id, name: "Untitled" } });
    go(d.id);
  };

  const switchProject = async (p: ProjectInfo) => {
    setProjectMenu(false);
    if (p.id === projectId) return;
    const list: DiagramInfo[] = await api(`/api/projects/${p.id}/diagrams`);
    const target = list[0] ?? (await api("/api/diagrams", { method: "POST", json: { projectId: p.id, name: "Untitled" } }));
    go(target.id);
  };

  const rename = async (d: DiagramInfo) => {
    const v = await askText({
      title: "Rename or move",
      ok: "Save",
      fields: [
        { name: "name", label: "Name", value: d.name },
        { name: "folder", label: "Folder", value: folderOf(d.path), placeholder: "none", options: folders },
      ],
    });
    if (!v) return;
    const name = v.name.trim();
    const base = name === d.name ? baseOf(d.path) : slugify(name);
    await api(`/api/diagrams/${d.id}`, { method: "PATCH", json: { name, path: join(v.folder.trim(), base) } });
    if (d.id === state.diagramId) board.rename(name);
    reload();
  };

  const renameFolder = async (f: Folder) => {
    const v = await askText({ title: "Rename folder", ok: "Rename", fields: [{ name: "path", label: "Folder", value: f.path, hint: "Every diagram inside moves with it." }] });
    if (!v || v.path.trim() === f.path) return;
    const to = v.path.trim().replace(/^\/+|\/+$/g, "");
    const inside = items.filter((d) => d.path.startsWith(`${f.path}/`));
    for (const d of inside) await api(`/api/diagrams/${d.id}`, { method: "PATCH", json: { path: join(to, d.path.slice(f.path.length + 1)) } });
    reload();
  };

  const remove = async (d: DiagramInfo) => {
    const ok = await askConfirm({ title: `Delete "${d.name}"?`, message: "It stays in git history if it was committed.", ok: "Delete", danger: true });
    if (!ok) return;
    await api(`/api/diagrams/${d.id}`, { method: "DELETE" });
    forget(d.id);
    reload();
    if (d.id === state.diagramId) {
      const next = items.find((x) => x.id !== d.id);
      next ? openDiagram(next.id) : (location.hash = "");
    }
  };

  const duplicate = async (d: DiagramInfo) => {
    const c = await api(`/api/diagrams/${d.id}/duplicate`, { method: "POST" });
    go(c.id);
  };

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const lastId = await importLocalFiles(files, projectId);
    if (lastId) go(lastId);
    else toast("Nothing to open in those files");
  };

  const fileRow = (d: DiagramInfo, depth: number) => (
    <div
      key={d.id}
      role="button"
      tabIndex={0}
      className={`dm-tree__item ${d.id === state.diagramId ? "is-active" : ""}`}
      style={{ paddingLeft: 8 + depth * 14 }}
      title={`${d.path}.drawmind · ${d.element_count} elements · ${new Date(d.updated_at).toLocaleString()}`}
      onClick={() => go(d.id)}
      onKeyDown={(e) => e.key === "Enter" && go(d.id)}
    >
      <Icon name="lucide:file-image" />
      <span className="dm-tree__label">{d.name}</span>
      <span className="dm-tree__actions" onClick={(e) => e.stopPropagation()}>
        <button className="dm-btn dm-btn--icon" title="Rename or move" onClick={() => rename(d)}><Icon name="lucide:pencil" size={14} /></button>
        <button className="dm-btn dm-btn--icon" title="Duplicate" onClick={() => duplicate(d)}><Icon name="lucide:copy" size={14} /></button>
        <button className="dm-btn dm-btn--icon" title="Delete" onClick={() => remove(d)}><Icon name="lucide:trash-2" size={14} /></button>
      </span>
    </div>
  );

  const folderNode = (f: Folder, depth: number): React.ReactNode => {
    const open = !collapsed.has(f.path) || !!dq;
    return (
      <div key={f.path}>
        <div role="button" tabIndex={0} className="dm-tree__item dm-tree__folder" style={{ paddingLeft: 8 + depth * 14 }} onClick={() => toggleFolder(f.path)} onKeyDown={(e) => e.key === "Enter" && toggleFolder(f.path)}>
          <Icon name={open ? "lucide:chevron-down" : "lucide:chevron-right"} size={14} />
          <Icon name={open ? "lucide:folder-open" : "lucide:folder"} />
          <span className="dm-tree__label">{f.name}</span>
          <span className="dm-tree__actions" onClick={(e) => e.stopPropagation()}>
            <button className="dm-btn dm-btn--icon" title="New diagram here" onClick={() => create(f.path)}><Icon name="lucide:plus" size={14} /></button>
            <button className="dm-btn dm-btn--icon" title="Rename folder" onClick={() => renameFolder(f)}><Icon name="lucide:pencil" size={14} /></button>
          </span>
        </div>
        {open && (
          <>
            {f.folders.map((c) => folderNode(c, depth + 1))}
            {f.diagrams.map((d) => fileRow(d, depth + 1))}
          </>
        )}
      </div>
    );
  };

  return (
    <aside
      className={`dm-workspace ${overlay ? "is-overlay" : ""} ${dropping ? "is-dropping" : ""}`}
      aria-label="Workspace"
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDropping(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        importFiles(e.dataTransfer.files);
      }}
    >
      <header className="dm-workspace__header">
        <button className="dm-workspace__project" onClick={() => setProjectMenu((v) => !v)} aria-expanded={projectMenu} title="Switch project">
          <img src="/logo.svg" alt="" width={22} height={22} />
          <span>{project?.name ?? "…"}</span>
          <Icon name="lucide:chevrons-up-down" size={14} />
        </button>
        <button className="dm-btn dm-btn--icon dm-btn--ghost" title="Hide workspace (Alt+Shift+F)" onClick={onClose}>
          <Icon name="lucide:panel-left-close" />
        </button>
        {projectMenu && (
          <div className="dm-menu" role="menu" onMouseLeave={() => setProjectMenu(false)}>
            {projects.map((p) => (
              <button key={p.id} role="menuitem" className={p.id === projectId ? "is-active" : ""} onClick={() => switchProject(p)}>
                <Icon name="lucide:git-branch" /> {p.name}
              </button>
            ))}
            <hr />
            <button role="menuitem" onClick={newProject}>
              <Icon name="lucide:folder-plus" /> New project…
            </button>
          </div>
        )}
      </header>

      <div className="dm-search">
        <Icon name="lucide:search" />
        <input placeholder="Search diagrams…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search diagrams" />
      </div>

      <div className="dm-row dm-row--tight">
        <button className="dm-btn dm-btn--primary dm-grow" onClick={() => create()}>
          <Icon name="lucide:file-plus" /> New diagram
        </button>
        <button className="dm-btn dm-btn--icon" title="Open files from disk (Ctrl+O)" onClick={() => fileInput.current?.click()}>
          <Icon name="lucide:file-up" />
        </button>
        <input ref={fileInput} type="file" multiple hidden accept={OPEN_ACCEPT} onChange={(e) => importFiles(e.target.files)} />
      </div>

      <div className="dm-workspace__scroll">
        {!dq && recent.length > 0 && (
          <div className="dm-tree">
            <div className="dm-tree__heading">Recent</div>
            {recent.map((d) => fileRow(d, 0))}
          </div>
        )}
        <div className="dm-tree">
          <div className="dm-tree__heading">{dq ? `Results for “${dq}”` : "Diagrams"}</div>
          {tree.folders.map((f) => folderNode(f, 0))}
          {tree.diagrams.map((d) => fileRow(d, 0))}
          {!items.length && <p className="dm-hint">{dq ? "No diagram matches." : "No diagrams yet. Create one or drop files here."}</p>}
        </div>
      </div>

      <footer className="dm-workspace__footer dm-hint">Drop .drawmind, .mmd, images with a scene, docker-compose, .tf or package.json here.</footer>
    </aside>
  );
}
