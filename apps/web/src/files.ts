/** Local file open / save (.drawmind, compatible JSON scenes, Mermaid, PNG/SVG with an embedded scene). */
import { loadFromBlob, serializeAsJSON, toDrawMindScene, toEngineScene, ENGINE_FILE_EXT } from "./editor";
import { api } from "./api";
import { board } from "./board";
import { toast } from "./ui";

export const OPEN_ACCEPT = [".drawmind", ENGINE_FILE_EXT, ".json", ".mmd", ".mermaid", ".md", ".png", ".svg"].join(",");

/** Import local files as new diagrams of a project; returns the id of the last one. */
export async function importLocalFiles(files: FileList | File[], projectId: string | null): Promise<string | null> {
  let lastId: string | null = null;
  for (const f of Array.from(files)) {
    try {
      const name = f.name.replace(/\.[a-z]+$/i, "");
      if (/\.(mmd|mermaid|md)$/i.test(f.name)) {
        const d = await api("/api/diagrams", { method: "POST", json: { projectId, name } });
        await api(`/api/diagrams/${d.id}/apply-mermaid`, {
          method: "POST",
          json: { mermaid: await f.text(), mode: "replace", style: localStorage.getItem("dm-style") ?? "neon" },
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
