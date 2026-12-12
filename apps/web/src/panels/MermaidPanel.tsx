import { useState } from "react";
import { mermaidToSkeleton, skeletonToElements } from "../editor";
import { STYLE_PRESETS, elementsToMermaid } from "@drawmind/core";
import { api } from "../api";
import { board } from "../board";
import { Icon, Section, toast } from "../ui";
import { useBoard } from "../App";

const SAMPLE = `flowchart TD
  user[Users] --> cdn[CDN]
  cdn --> web[Web app]
  web --> api[API gateway]
  api --> auth[Auth service]
  api --> orders[Orders service]
  orders --> db[(PostgreSQL)]
  orders --> queue[Message queue]
  queue --> worker[Worker]
  worker --> mail[Email service]`;

export function MermaidPanel() {
  const [code, setCode] = useState(SAMPLE);
  const { style } = useBoard();
  const setStyle = (id: string) => board.setStyle(id);
  const [busy, setBusy] = useState(false);

  const styled = async (replace = false) => {
    setBusy(true);
    try {
      const built = await api("/api/build", { method: "POST", json: { mermaid: code, style } });
      if (!built.elements.length) throw new Error("No nodes found (only flowchart/graph can be styled; use \"Native\" for other diagram types)");
      if (replace || !board.api?.getSceneElements().length) board.setCanvasBackground(built.canvas, built.lockColors);
      board.insert(built.elements, built.files, { replace });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const native = async () => {
    setBusy(true);
    try {
      const { elements, files } = await mermaidToSkeleton(code);
      const els = skeletonToElements(elements as any, { regenerateIds: true });
      board.insert(els as any[], (files ?? {}) as any);
    } catch (e) {
      toast(`Invalid Mermaid: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportMermaid = () => {
    const sel = board.selectedIds();
    const canon = board.canonicalElements().filter((e) => !e.isDeleted);
    const els = sel.size ? canon.filter((e) => sel.has(e.id) || (e.containerId && sel.has(e.containerId)) || e.type === "arrow") : canon;
    const out = elementsToMermaid(els);
    setCode(out);
    navigator.clipboard.writeText(out).then(() => toast("Mermaid copied to the clipboard"));
  };

  return (
    <div className="dm-panel">
      <Section title="Mermaid → Diagram">
        <textarea className="dm-textarea dm-textarea--code" rows={12} value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} />
        <div className="dm-row">
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {STYLE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="dm-row">
          <button className="dm-btn dm-btn--primary" disabled={busy} onClick={() => styled(false)}>
            <Icon name="lucide:wand-sparkles" /> Insert styled
          </button>
          <button className="dm-btn" disabled={busy} onClick={() => styled(true)} title="Replaces the whole canvas">
            Replace
          </button>
          <button className="dm-btn" disabled={busy} onClick={native} title="Generic converter: supports sequence, class and other diagram types">
            Native
          </button>
        </div>
        <p className="dm-hint">
          "Styled" uses DrawMind styles and icons (flowcharts; icons with <code>A@{"{ icon: \"lucide:cloud\", label: \"Cloud\" }"}</code>). "Native" converts any Mermaid diagram with plain shapes.
        </p>
      </Section>
      <Section title="Diagram → Mermaid">
        <button className="dm-btn dm-btn--wide" onClick={exportMermaid}>
          <Icon name="lucide:file-code" /> Export {board.selectedIds().size ? "selection" : "canvas"} to Mermaid
        </button>
        <p className="dm-hint">Turns shapes, texts and connected arrows into a flowchart. Icons and styles are kept in <code>%% dm:</code> comments.</p>
      </Section>
    </div>
  );
}
