/** Local file open / save (.drawmind, compatible JSON scenes, Mermaid, PNG/SVG with an embedded scene). */
import { loadFromBlob, serializeAsJSON, toDrawMindScene, toEngineScene, ENGINE_FILE_EXT } from "./editor";
import { api } from "./api";
import { board } from "./board";
import { toast } from "./ui";
import { detectCodeKind, diagramFromCode, type CodeFile } from "@drawmind/core";

export const OPEN_ACCEPT = [".drawmind", ENGINE_FILE_EXT, ".json", ".mmd", ".mermaid", ".md", ".png", ".svg", ".yml", ".yaml", ".tf"].join(",");

/** Read local files as code sources (compose, Terraform, package.json); others are left out. */
export async function readCodeFiles(files: FileList | File[]): Promise<CodeFile[]> {
  const out: CodeFile[] = [];
  for (const f of Array.from(files)) {
    const path = (f as any).webkitRelativePath || f.name;
    if (/(^|\/)(node_modules|\.git|\.terraform|dist|build)\//.test(path) || f.size > 2_000_000) continue;
    if (!/(\.ya?ml|\.tf|package\.json)$/i.test(f.name)) continue;
    const file = { name: path, content: await f.text() };
    if (detectCodeKind(file)) out.push(file);
  }
  return out;
}

/** Import local files as new diagrams of a project; returns the id of the last one. */
export async function importLocalFiles(files: FileList | File[], projectId: string | null): Promise<string | null> {
  let lastId: string | null = null;
  // infrastructure / project files become one diagram per kind (several .tf files form one configuration)
  const all = Array.from(files);
  const code = await readCodeFiles(all.filter((f) => /(\.ya?ml|\.tf)$/i.test(f.name) || f.name === "package.json"));
  if (code.length) {
    const kinds = new Set(code.map((c) => detectCodeKind(c)!));
    for (const kind of kinds) {
      try {
        const r = diagramFromCode(code, kind);
        const d = await api("/api/diagrams", { method: "POST", json: { projectId, name: r.spec.title ?? kind } });
        await api(`/api/diagrams/${d.id}/apply-spec`, { method: "POST", json: { spec: r.spec, mode: "replace", style: board.state.style } });
        toast(`${r.spec.title}: ${r.summary}`);
        lastId = d.id;
      } catch (e) {
        toast((e as Error).message);
      }
    }
  }
  const codeNames = new Set(code.map((c) => c.name));
  for (const f of all.filter((x) => !codeNames.has((x as any).webkitRelativePath || x.name))) {
    try {
      const name = f.name.replace(/\.[a-z]+$/i, "");
      if (/\.(mmd|mermaid|md)$/i.test(f.name)) {
        const d = await api("/api/diagrams", { method: "POST", json: { projectId, name } });
        await api(`/api/diagrams/${d.id}/apply-mermaid`, {
          method: "POST",
          json: { mermaid: await f.text(), mode: "replace", style: board.state.style },
        });
        lastId = d.id;
      } else {
        // scene files are JSON; give the parser a type it recognizes whatever the extension
        const blob = /\.(png|svg)$/i.test(f.name) ? f : new Blob([JSON.stringify(toEngineScene(JSON.parse(await f.text())))], { type: "application/json" });
        const scene = await loadFromBlob(blob, null, null);
        const d = await api("/api/diagrams", {
          method: "POST",
          json: { projectId, name, elements: scene.elements, files: scene.files, appState: { viewBackgroundColor: scene.appState.viewBackgroundColor } },
        });
        lastId = d.id;
      }
    } catch (e) {
      toast(`${f.name}: ${(e as Error).message}`);
    }
  }
  return lastId;
}

export function pickAndOpenFiles() {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.accept = OPEN_ACCEPT;
  input.onchange = async () => {
    if (!input.files?.length) return;
    const id = await importLocalFiles(input.files, board.state.projectId);
    if (id) location.hash = `#/d/${id}`;
  };
  input.click();
}

/** Save the current diagram to a local .drawmind file. */
export async function saveToDisk() {
  const api = board.api;
  if (!api) return;
  const elements = board.canonicalElements().filter((e) => !e.isDeleted);
  const json = serializeAsJSON(elements as any, { ...api.getAppState(), viewBackgroundColor: board.state.canvasBg } as any, api.getFiles(), "local");
  const data = toDrawMindScene(json);
  data.drawmind = { name: board.state.name, layers: board.state.layers, backgroundLocked: board.state.canvasBgLocked };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const filename = `${board.state.name || "diagram"}.drawmind`;
  const picker = (window as any).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({ suggestedName: filename, types: [{ description: "DrawMind diagram", accept: { "application/json": [".drawmind"] } }] });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      toast("Saved to disk");
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
