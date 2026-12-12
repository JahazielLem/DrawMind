import { useEffect, useRef, useState } from "react";
import { api, eventSource, type DiagramInfo, type ProjectInfo } from "../api";
import { board } from "../board";
import { Icon, toast, useDebounced } from "../ui";
import { useBoard } from "../App";
import { OPEN_ACCEPT, importLocalFiles } from "../files";

function go(id: string) {
  location.hash = `#/d/${id}`;
}

export function FilesPanel({ onClose }: { onClose: () => void }) {
  const state = useBoard();
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [projectId, setProjectId] = useState<string | null>(state.projectId);
  const [items, setItems] = useState<DiagramInfo[]>([]);
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 200);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api("/api/projects").then((p: ProjectInfo[]) => {
      setProjects(p);
      setProjectId((cur) => cur ?? p[0]?.id ?? null);
    });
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

  useEffect(() => {
    const fn = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  const create = async () => {
    const name = prompt("Diagram name", "New diagram");
    if (!name) return;
    const folder = prompt("Folder (optional, e.g. architecture/)", "") ?? "";
    const d = await api("/api/diagrams", { method: "POST", json: { projectId, name, path: folder ? `${folder.replace(/\/?$/, "/")}${name}` : undefined } });
    go(d.id);
    onClose();
  };

  const newProject = async () => {
    const name = prompt("Project name (each project is a git repository)");
    if (!name) return;
    const p = await api("/api/projects", { method: "POST", json: { name } });
    setProjects((ps) => [...ps, p]);
    setProjectId(p.id);
  };

  const rename = async (d: DiagramInfo) => {
    const name = prompt("New name", d.name);
    if (!name) return;
    const path = prompt("File path in the repository", d.path) ?? d.path;
    await api(`/api/diagrams/${d.id}`, { method: "PATCH", json: { name, path } });
    if (d.id === state.diagramId) board.rename(name);
    reload();
  };

  const remove = async (d: DiagramInfo) => {
    if (!confirm(`Delete "${d.name}"? (it stays in git history if it was committed)`)) return;
    await api(`/api/diagrams/${d.id}`, { method: "DELETE" });
    reload();
    if (d.id === state.diagramId) location.hash = "";
  };

  const duplicate = async (d: DiagramInfo) => {
    const c = await api(`/api/diagrams/${d.id}/duplicate`, { method: "POST" });
    go(c.id);
  };

  /** Open local files as new diagrams of this project. */
  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    const lastId = await importLocalFiles(files, projectId);
    if (lastId) {
      go(lastId);
      onClose();
    }
  };

  // group by folder
  const folders = new Map<string, DiagramInfo[]>();
  for (const d of items) {
    const folder = d.path.includes("/") ? d.path.slice(0, d.path.lastIndexOf("/")) : "";
    folders.set(folder, [...(folders.get(folder) ?? []), d]);
  }

  return (
    <div className="dm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        className="dm-files"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          importFiles(e.dataTransfer.files);
        }}
      >
        <header className="dm-files__header">
          <select value={projectId ?? ""} onChange={(e) => setProjectId(e.target.value)}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button className="dm-btn dm-btn--icon" title="New project" onClick={newProject}>
            <Icon name="lucide:folder-plus" />
          </button>
          <button className="dm-btn dm-btn--icon" title="Close (Esc)" onClick={onClose}>
            <Icon name="lucide:x" />
          </button>
        </header>
        <div className="dm-search">
          <Icon name="lucide:search" />
          <input autoFocus placeholder="Search diagrams…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="dm-row">
          <button className="dm-btn dm-btn--primary" onClick={create}>
            <Icon name="lucide:file-plus" /> New
          </button>
          <button className="dm-btn" onClick={() => fileInput.current?.click()}>
            <Icon name="lucide:file-up" /> Open file…
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            accept={OPEN_ACCEPT}
            onChange={(e) => importFiles(e.target.files)}
          />
        </div>
        <div className="dm-files__list">
          {[...folders.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([folder, ds]) => (
            <div key={folder} className="dm-folder">
              {folder && (
                <div className="dm-folder__name">
                  <Icon name="lucide:folder" /> {folder}
                </div>
              )}
              {ds.map((d) => (
                <div key={d.id} className={`dm-file ${d.id === state.diagramId ? "is-active" : ""}`} onClick={() => (go(d.id), onClose())}>
                  <Icon name="lucide:file-image" />
                  <div className="dm-file__meta">
                    <span>{d.name}</span>
                    <small>{d.element_count} elements · {new Date(d.updated_at).toLocaleString()}</small>
                  </div>
                  <div className="dm-file__actions" onClick={(e) => e.stopPropagation()}>
                    <button className="dm-btn dm-btn--icon" title="Rename / move" onClick={() => rename(d)}><Icon name="lucide:pencil" /></button>
                    <button className="dm-btn dm-btn--icon" title="Duplicate" onClick={() => duplicate(d)}><Icon name="lucide:copy" /></button>
                    <button className="dm-btn dm-btn--icon" title="Delete" onClick={() => remove(d)}><Icon name="lucide:trash-2" /></button>
                  </div>
                </div>
              ))}
            </div>
          ))}
          {!items.length && <p className="dm-hint">No diagrams yet. Create one or drop files here.</p>}
        </div>
        <footer className="dm-hint">Drop .drawmind, .mmd, PNG/SVG with an embedded scene, docker-compose, .tf or package.json files here.</footer>
      </aside>
    </div>
  );
}
