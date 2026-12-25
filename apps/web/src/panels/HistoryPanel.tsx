import { useEffect, useState } from "react";
import { askConfirm } from "../dialog";
import { api, type ProjectInfo } from "../api";
import { board } from "../board";
import { Icon, Section, toast } from "../ui";
import { useBoard } from "../App";
import { TimelineSection } from "./Timeline";
import { KIND_COLOR, describe, focusChange, startDiff, stopDiff, useDiff } from "../diffview";

const fmt = (t: number | string) => new Date(t).toLocaleString();

export function HistoryPanel() {
  const state = useBoard();
  const [versions, setVersions] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [git, setGit] = useState<any>(null);
  const [log, setLog] = useState<any[]>([]);
  const [commitMsg, setCommitMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [showCfg, setShowCfg] = useState(false);
  const [cfg, setCfg] = useState<any>({});

  const refresh = async () => {
    if (!state.diagramId || !state.projectId) return;
    setVersions(await api(`/api/diagrams/${state.diagramId}/versions`));
    const projects: ProjectInfo[] = await api("/api/projects");
    const p = projects.find((x) => x.id === state.projectId) ?? null;
    setProject(p);
    if (p) setCfg({ git_remote: p.git_remote ?? "", git_branch: p.git_branch ?? "main", git_username: p.git_username ?? "", git_token: "", git_author_name: p.git_author_name ?? "", git_author_email: p.git_author_email ?? "" });
    try {
      setGit(await api(`/api/projects/${state.projectId}/git/status`));
      setLog(await api(`/api/projects/${state.projectId}/git/log?path=${encodeURIComponent(state.path)}&limit=20`));
    } catch (e) {
      setGit({ error: (e as Error).message });
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.diagramId]);

  const run = async (label: string, fn: () => Promise<any>, done?: string) => {
    setBusy(label);
    try {
      await board.saveNow();
      const r = await fn();
      if (done) toast(done);
      await refresh();
      return r;
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const diff = useDiff();

  const compareVersion = (v: any) =>
    run("compare", async () => {
      const r = await api(`/api/diagrams/${state.diagramId}/versions/${v.id}`);
      startDiff(v.message || `v${v.version}`, r.snapshot.elements ?? []);
    });

  const compareCommit = (c: any) =>
    run("compare", async () => {
      const r = await api(`/api/projects/${state.projectId}/git/show?ref=${c.hash}&path=${encodeURIComponent(state.path)}`);
      startDiff(`commit ${c.hash.slice(0, 7)}`, JSON.parse(r.content).elements ?? []);
    });

  const restore = async (vid: number) =>
    (await askConfirm({ title: "Restore this version?", message: "A copy of the current state is saved first.", ok: "Restore" })) &&
    run("restore", async () => {
      await api(`/api/diagrams/${state.diagramId}/versions/${vid}/restore`, { method: "POST" });
      await board.load(state.diagramId!);
    }, "Version restored");

  const restoreCommit = async (hash: string) =>
    (await askConfirm({ title: "Load this commit?", message: "The diagram is replaced by its state in this commit. Undo with Ctrl+Z.", ok: "Load" })) &&
    run("restore", async () => {
      const r = await api(`/api/projects/${state.projectId}/git/show?ref=${hash}&path=${encodeURIComponent(state.path)}`);
      const data = JSON.parse(r.content);
      const current = board.canonicalElements();
      const ids = new Set(data.elements.map((e: any) => e.id));
      const maxV = Math.max(0, ...current.map((e) => e.version)) + 1;
      board.applyCanonical([
        ...data.elements.map((e: any) => ({ ...e, version: maxV })),
        ...current.filter((e) => !ids.has(e.id)).map((e) => ({ ...e, isDeleted: true, version: maxV })),
      ]);
      if (data.files) board.api?.addFiles(Object.values(data.files));
      board.scheduleSave(100);
    }, "Commit loaded");

  return (
    <div className="dm-panel">
      {diff && (
        <Section
          title={`Changes since ${diff.label}`}
          actions={
            <button className="dm-btn dm-btn--icon" title="Close comparison" onClick={stopDiff}>
              <Icon name="lucide:x" />
            </button>
          }
        >
          <ul className="dm-list dm-diff-list">
            {diff.diff.changes.map((c) => (
              <li key={`${c.kind}:${c.id}`} onClick={() => focusChange(c)} title="Show on canvas">
                <div>
                  <strong>
                    <span className="dm-diff-kind" style={{ background: KIND_COLOR[c.kind] }} />
                    {c.label}
                  </strong>
                  <small>{describe(c)}</small>
                </div>
              </li>
            ))}
            {!diff.diff.changes.length && <li className="dm-hint">No differences.</li>}
          </ul>
        </Section>
      )}
      {state.diagramId && <TimelineSection diagramId={state.diagramId} projectId={state.projectId} path={state.path} name={state.name} style={state.style} />}
      <Section title="Diagram versions" collapsible>
        <div className="dm-row">
          <input placeholder="Version name" value={msg} onChange={(e) => setMsg(e.target.value)} />
          <button className="dm-btn" disabled={!!busy} onClick={() => run("snap", () => api(`/api/diagrams/${state.diagramId}/versions`, { method: "POST", json: { message: msg || "Manual version" } }).then(() => setMsg("")), "Version saved")}>
            <Icon name="lucide:bookmark-plus" /> Save
          </button>
        </div>
        <ul className="dm-list">
          {versions.map((v) => (
            <li key={v.id}>
              <div>
                <strong>{v.message || `v${v.version}`}</strong>
                <small>{fmt(v.created_at)} · {v.author}</small>
              </div>
              <div className="dm-row dm-row--tight">
                <button className="dm-btn dm-btn--small" title="Highlight what changed since this version" onClick={() => compareVersion(v)}>Compare</button>
                <button className="dm-btn dm-btn--small" onClick={() => restore(v.id)}>Restore</button>
              </div>
            </li>
          ))}
          {!versions.length && <li className="dm-hint">No versions yet (one is created automatically every 10 minutes of editing).</li>}
        </ul>
      </Section>

      <Section
        title="Git"
        collapsible
        actions={
          <button className="dm-btn dm-btn--icon" title="Configure remote" onClick={() => setShowCfg((v) => !v)}>
            <Icon name="lucide:settings" />
          </button>
        }
      >
        {showCfg && project && (
          <div className="dm-form">
            <label>Remote (GitHub, Gitea, Forgejo, GitLab, local path…)<input placeholder="https://github.com/you/diagrams.git" value={cfg.git_remote} onChange={(e) => setCfg({ ...cfg, git_remote: e.target.value })} /></label>
            <label>Branch<input value={cfg.git_branch} onChange={(e) => setCfg({ ...cfg, git_branch: e.target.value })} /></label>
            <label>Username<input value={cfg.git_username} onChange={(e) => setCfg({ ...cfg, git_username: e.target.value })} /></label>
            <label>Access token {project.has_token && <small>(saved; leave empty to keep)</small>}<input type="password" value={cfg.git_token} onChange={(e) => setCfg({ ...cfg, git_token: e.target.value })} /></label>
            <label>Author<input value={cfg.git_author_name} onChange={(e) => setCfg({ ...cfg, git_author_name: e.target.value })} /></label>
            <label>Email<input value={cfg.git_author_email} onChange={(e) => setCfg({ ...cfg, git_author_email: e.target.value })} /></label>
            <button className="dm-btn dm-btn--primary" onClick={() => run("cfg", () => api(`/api/projects/${project.id}`, { method: "PATCH", json: cfg }), "Settings saved").then(() => setShowCfg(false))}>
              Save settings
            </button>
          </div>
        )}
        {git?.error && <p className="dm-error">{git.error}</p>}
        {git && !git.error && (
          <p className="dm-hint">
            Branch <code>{git.branch}</code> · {git.clean ? "clean" : `${git.files.length} changed file(s)`}
            {git.remote ? <> · remote <code>{git.remote}</code>{git.ahead ? ` · ↑${git.ahead}` : ""}{git.behind ? ` · ↓${git.behind}` : ""}</> : " · no remote"}
          </p>
        )}
        <div className="dm-row">
          <input placeholder="Commit message" value={commitMsg} onChange={(e) => setCommitMsg(e.target.value)} />
        </div>
        <div className="dm-row">
          <button className="dm-btn dm-btn--primary" disabled={!!busy} onClick={() => run("commit", () => api(`/api/projects/${state.projectId}/git/commit`, { method: "POST", json: { message: commitMsg || `Update ${state.name}` } }).then((r) => (setCommitMsg(""), toast(r.committed ? `Commit ${r.commit}` : r.message))))}>
            <Icon name="lucide:git-commit-horizontal" /> Commit
          </button>
          <button className="dm-btn" disabled={!!busy || !git?.remote} onClick={() => run("push", () => api(`/api/projects/${state.projectId}/git/push`, { method: "POST" }), "Push complete")}>
            <Icon name="lucide:upload" /> Push
          </button>
          <button className="dm-btn" disabled={!!busy || !git?.remote} onClick={() => run("pull", async () => { const r = await api(`/api/projects/${state.projectId}/git/pull`, { method: "POST" }); await board.load(state.diagramId!); toast(`Pull: ${r.imported} diagram(s) updated`); })}>
            <Icon name="lucide:download" /> Pull
          </button>
        </div>
        {busy && <p className="dm-hint">Running {busy}…</p>}
        <ul className="dm-list">
          {log.map((c) => (
            <li key={c.hash}>
              <div>
                <strong>{c.message}</strong>
                <small>{c.hash.slice(0, 7)} · {c.author} · {fmt(c.date)}</small>
              </div>
              <div className="dm-row dm-row--tight">
                <button className="dm-btn dm-btn--small" title="Highlight what changed since this commit" onClick={() => compareCommit(c)}>Compare</button>
                <button className="dm-btn dm-btn--small" onClick={() => restoreCommit(c.hash)}>Load</button>
              </div>
            </li>
          ))}
          {!log.length && <li className="dm-hint">This file has no commits yet.</li>}
        </ul>
        {git?.dir && <p className="dm-hint">Repository: <code>{git.dir}</code></p>}
      </Section>
    </div>
  );
}
