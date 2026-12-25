import { useEffect, useState } from "react";
import { askConfirm } from "../dialog";
import { TEMPLATES, diagramsFromCode, getPreset, type CodeImportResult, type LayoutDirection, type Template } from "@drawmind/core";
import { readCodeFiles } from "../files";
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

const KIND_LABEL = { compose: "Docker Compose", terraform: "Terraform", npm: "npm packages" } as const;
const KIND_ICON = { compose: "logos:docker-icon", terraform: "logos:terraform-icon", npm: "logos:npm-icon" } as const;

/** Diagrams from Docker Compose, Terraform or package.json files (picked, folder or pasted). */
function FromCode({ style }: { style: string }) {
  const [found, setFound] = useState<CodeImportResult[]>([]);
  const [paste, setPaste] = useState("");
  const [from, setFrom] = useState("");

  const scan = async (files: FileList | null, label: string) => {
    if (!files?.length) return;
    const code = await readCodeFiles(files);
    const r = diagramsFromCode(code);
    setFound(r);
    setFrom(`${label} · ${code.length} file${code.length === 1 ? "" : "s"} read`);
    if (!r.length) toast("No docker-compose, .tf or package.json found");
  };
  const pick = (folder: boolean) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    if (folder) (input as any).webkitdirectory = true;
    else input.accept = ".yml,.yaml,.tf,.json";
    input.onchange = () => scan(input.files, folder ? "Folder" : "Files");
    input.click();
  };
  const fromPaste = () => {
    const text = paste.trim();
    if (!text) return;
    // pasted text has no file name: try each kind by content
    const r = diagramsFromCode([{ name: "pasted", content: text }]);
    setFound(r);
    setFrom("Pasted text");
    if (!r.length) toast("Could not recognize the text as Compose, Terraform or package.json");
  };
  const insert = async (r: CodeImportResult, replace: boolean) => {
    if (replace && board.api?.getSceneElements().length && !(await askConfirm({ title: "Replace the canvas?", message: "Everything on the canvas is replaced with the drawing from your code. Undo with Ctrl+Z.", ok: "Replace", danger: true }))) return;
    try {
      await board.insertSpec(r.spec, { style, replace });
      toast(`Drew ${KIND_LABEL[r.kind]}: ${r.summary}`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <Section title="From code">
      <div className="dm-row">
        <button className="dm-btn" onClick={() => pick(true)} title="Scans docker-compose, *.tf and package.json files (skips node_modules)">
          <Icon name="lucide:folder-search" /> Project folder…
        </button>
        <button className="dm-btn" onClick={() => pick(false)}>
          <Icon name="lucide:file-code" /> Files…
        </button>
      </div>
      <textarea rows={3} placeholder="…or paste a docker-compose.yml, Terraform or package.json" value={paste} onChange={(e) => setPaste(e.target.value)} />
      {paste.trim() && (
        <button className="dm-btn dm-btn--small" onClick={fromPaste}>
          <Icon name="lucide:scan-search" /> Read pasted text
        </button>
      )}
      {from && <p className="dm-hint">{from}</p>}
      <ul className="dm-list">
        {found.map((r) => (
          <li key={r.kind}>
            <div>
              <strong>
                <Icon name={KIND_ICON[r.kind]} /> {KIND_LABEL[r.kind]}
              </strong>
              <small>{r.summary}{r.warnings.length ? ` · ${r.warnings.join(" ")}` : ""}</small>
            </div>
            <div className="dm-row dm-row--tight">
              <button className="dm-btn dm-btn--small dm-btn--primary" disabled={!r.spec.nodes.length} onClick={() => insert(r, false)}>Insert</button>
              <button className="dm-btn dm-btn--small" disabled={!r.spec.nodes.length} onClick={() => insert(r, true)}>Replace</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="dm-hint">Services, resources and packages become styled nodes linked by their dependencies; networks and VPCs become groups. Nothing leaves your machine.</p>
    </Section>
  );
}

export function ArrangeSection() {
  const [spacing, setSpacing] = useState<Spacing>(() => (localStorage.getItem("dm-layout-spacing") as Spacing) ?? "normal");
  const [dir, setDir] = useState<LayoutDirection>(() => (localStorage.getItem("dm-layout-dir") as LayoutDirection) ?? "TB");
  useBoard();

  const arrange = (d: LayoutDirection) => {
    setDir(d);
    localStorage.setItem("dm-layout-dir", d);
    autoLayout(d, spacing);
  };

  return (
    <Section title={board.selectedIds().size ? "Arrange selection" : "Arrange canvas"} collapsible>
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
  );
}

export function TemplatesSection() {
  const state = useBoard();
  const [category, setCategory] = useState("All");
  const categories = ["All", ...new Set(TEMPLATES.map((t) => t.category))];
  const shown = TEMPLATES.filter((t) => category === "All" || t.category === category);

  const insert = async (t: Template, replace: boolean) => {
    if (replace && board.api?.getSceneElements().length && !(await askConfirm({ title: "Replace the canvas?", message: `Everything on the canvas is replaced with "${t.name}". Undo with Ctrl+Z.`, ok: "Replace", danger: true }))) return;
    try {
      await board.insertSpec(t.spec, { style: state.style, replace });
      toast(`Inserted "${t.name}" in ${getPreset(state.style).name}`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <Section title="Templates">
      <div className="dm-chips">
        {categories.map((c) => (
          <button key={c} className={`dm-chip ${c === category ? "is-active" : ""}`} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      <p className="dm-hint">Rendered in the selected style ({getPreset(state.style).name}). Change it in the Style tab.</p>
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
  );
}

/** The "From code" section, with the selected style. */
export function FromCodeSection() {
  const state = useBoard();
  return <FromCode style={state.style} />;
}

/** Last direction used, for the Alt+Shift+R shortcut. */
export function arrangeAgain() {
  autoLayout((localStorage.getItem("dm-layout-dir") as LayoutDirection) ?? "TB", (localStorage.getItem("dm-layout-spacing") as Spacing) ?? "normal");
}
