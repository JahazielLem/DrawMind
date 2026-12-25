/**
 * Create: every way to get a diagram onto the canvas, in one place.
 * Templates, AI, Mermaid and code share the selected style.
 */
import { useEffect, useState } from "react";
import { getPreset } from "@drawmind/core";
import { useBoard } from "../App";
import { Icon } from "../ui";
import { TemplatesSection, FromCodeSection } from "./TemplatesPanel";
import { AiPanel } from "./AiPanel";
import { MermaidPanel } from "./MermaidPanel";

export const CREATE_MODES = [
  { id: "templates", label: "Templates", icon: "lucide:layout-template" },
  { id: "ai", label: "AI", icon: "lucide:sparkles" },
  { id: "mermaid", label: "Mermaid", icon: "lucide:git-fork" },
  { id: "code", label: "Code", icon: "lucide:file-code" },
] as const;
export type CreateMode = (typeof CREATE_MODES)[number]["id"];

let wanted: CreateMode | null = null;
/** Ask the Create tab to show a mode the next time it renders. */
export function showCreateMode(m: CreateMode) {
  wanted = m;
  localStorage.setItem("dm-create-mode", m);
  window.dispatchEvent(new CustomEvent("dm-create-mode", { detail: m }));
}

export function CreatePanel() {
  const state = useBoard();
  const [mode, setMode] = useState<CreateMode>(() => wanted ?? ((localStorage.getItem("dm-create-mode") as CreateMode) || "templates"));
  wanted = null;
  useEffect(() => {
    const fn = (e: Event) => setMode((e as CustomEvent).detail);
    window.addEventListener("dm-create-mode", fn);
    return () => window.removeEventListener("dm-create-mode", fn);
  }, []);
  const pick = (m: CreateMode) => {
    setMode(m);
    localStorage.setItem("dm-create-mode", m);
  };
  return (
    <div className="dm-create">
      <div className="dm-segmented" role="tablist" aria-label="Create from">
        {CREATE_MODES.map((m) => (
          <button key={m.id} role="tab" aria-selected={mode === m.id} className={mode === m.id ? "is-active" : ""} onClick={() => pick(m.id)}>
            <Icon name={m.icon} size={14} />
            {m.label}
          </button>
        ))}
      </div>
      <p className="dm-create__style">
        Drawn in <strong>{getPreset(state.style).name}</strong>
      </p>
      {mode === "templates" && (
        <div className="dm-panel">
          <TemplatesSection />
        </div>
      )}
      {mode === "ai" && <AiPanel />}
      {mode === "mermaid" && <MermaidPanel />}
      {mode === "code" && (
        <div className="dm-panel">
          <FromCodeSection />
        </div>
      )}
    </div>
  );
}
