import { useEffect, useState } from "react";
import { TEMPLATES, getPreset, type LayoutDirection, type Template } from "@drawmind/core";
import { exportToSvg } from "../editor";
import { api } from "../api";
import { board } from "../board";
import { autoLayout, type Spacing } from "../actions";
import { Icon, Section, toast } from "../ui";
import { useBoard } from "../App";

/** Rendered previews, per style and template. */
const previewCache = new Map<string, string>();

async function renderPreview(t: Template, style: string) {
  const key = `${style}:${t.id}`;
  const hit = previewCache.get(key);
  if (hit) return hit;
  const built = await api("/api/build", { method: "POST", json: { spec: { ...t.spec, title: undefined }, style } });
  const svg = await exportToSvg({
    elements: built.elements,
    files: built.files,
    appState: { exportBackground: true, viewBackgroundColor: built.canvas, exportPadding: 24 } as any,
  } as any);
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: "image/svg+xml" }));
  previewCache.set(key, url);
  return url;
}

function Preview({ t, style }: { t: Template; style: string }) {
  const [src, setSrc] = useState<string | null>(previewCache.get(`${style}:${t.id}`) ?? null);
  useEffect(() => {
    let live = true;
    renderPreview(t, style).then((u) => live && setSrc(u)).catch(() => {});
    return () => {
      live = false;
    };
  }, [t, style]);
  // adaptive styles are drawn in light colors: invert them in dark theme like the canvas does
  const adapt = board.state.dark && !getPreset(style).lockColors;
  return <div className={`dm-template__preview ${adapt ? "is-inverted" : ""}`}>{src ? <img src={src} alt="" /> : <span className="dm-hint">Rendering…</span>}</div>;
}

const DIRS: { id: LayoutDirection; label: string; icon: string }[] = [
  { id: "TB", label: "Top → bottom", icon: "lucide:arrow-down" },
  { id: "LR", label: "Left → right", icon: "lucide:arrow-right" },
  { id: "BT", label: "Bottom → top", icon: "lucide:arrow-up" },
  { id: "RL", label: "Right → left", icon: "lucide:arrow-left" },
];

export function TemplatesPanel() {
  const state = useBoard();
  const [spacing, setSpacing] = useState<Spacing>(() => (localStorage.getItem("dm-layout-spacing") as Spacing) ?? "normal");
  const [dir, setDir] = useState<LayoutDirection>(() => (localStorage.getItem("dm-layout-dir") as LayoutDirection) ?? "TB");
  const [category, setCategory] = useState("All");
  const categories = ["All", ...new Set(TEMPLATES.map((t) => t.category))];
  const shown = TEMPLATES.filter((t) => category === "All" || t.category === category);

  const arrange = (d: LayoutDirection) => {
    setDir(d);
    localStorage.setItem("dm-layout-dir", d);
    autoLayout(d, spacing);
  };

  const insert = async (t: Template, replace: boolean) => {
    if (replace && board.api?.getSceneElements().length && !confirm("Replace everything on the canvas with this template?")) return;
    try {
      await board.insertSpec(t.spec, { style: state.style, replace });
      toast(`Inserted "${t.name}" in ${getPreset(state.style).name}`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <div className="dm-panel">
      <Section title={board.selectedIds().size ? "Arrange selection" : "Arrange canvas"}>
        <div className="dm-row dm-row--tight">
          {DIRS.map((d) => (
            <button key={d.id} className={`dm-btn dm-btn--icon ${dir === d.id ? "is-active" : ""}`} title={`${d.label}${d.id === dir ? " (Alt+Shift+R)" : ""}`} onClick={() => arrange(d.id)}>
              <Icon name={d.icon} />
            </button>
          ))}
          <select
            value={spacing}
            onChange={(e) => {
              setSpacing(e.target.value as Spacing);
              localStorage.setItem("dm-layout-spacing", e.target.value);
            }}
          >
            <option value="compact">Compact</option>
            <option value="normal">Normal</option>
            <option value="roomy">Roomy</option>
          </select>
        </div>
        <p className="dm-hint">
          Lays shapes out as a graph that follows their arrows; cards, groups and labels move together. <code>Alt+Shift+R</code> repeats the last
          direction. Undo with <code>Ctrl+Z</code>.
        </p>
      </Section>

      <Section title="Templates">
        <div className="dm-chips">
          {categories.map((c) => (
            <button key={c} className={`dm-chip ${c === category ? "is-active" : ""}`} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
        <p className="dm-hint">Rendered in the selected style ({getPreset(state.style).name}). Change it in the Styles tab.</p>
        <div className="dm-template-list">
          {shown.map((t) => (
            <div key={t.id} className="dm-template">
              <Preview t={t} style={state.style} />
              <div className="dm-template__body">
                <strong>{t.name}</strong>
                <small>{t.description}</small>
                <div className="dm-row dm-row--tight">
                  <button className="dm-btn dm-btn--small dm-btn--primary" onClick={() => insert(t, false)}>
                    <Icon name="lucide:plus" /> Insert
                  </button>
                  <button className="dm-btn dm-btn--small" onClick={() => insert(t, true)}>
                    Replace canvas
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

/** Last direction used, for the Alt+Shift+R shortcut. */
export function arrangeAgain() {
  autoLayout((localStorage.getItem("dm-layout-dir") as LayoutDirection) ?? "TB", (localStorage.getItem("dm-layout-spacing") as Spacing) ?? "normal");
}
