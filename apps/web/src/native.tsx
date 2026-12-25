/**
 * DrawMind inside the editor's own UI, through the engine's extension points
 * (packages/engine/UPSTREAM.md): context-menu entries, a section in the
 * properties panel, toolbar buttons and command-palette commands.
 */
import { getPreset, VARIANTS, type Variant } from "@drawmind/core";
import { CONTEXT_MENU_SEPARATOR, menuItem, type CommandPaletteItem, type ContextMenuItems } from "./editor";
import { applyPreset, applyVariantShortcut, copyStyle, pasteStyle, targets, VARIANT_LABEL } from "./actions";
import { arrangeAgain } from "./panels/TemplatesPanel";
import { board } from "./board";
import { back, forward } from "./nav";
import { pickAndOpenFiles, saveToDisk } from "./files";
import { Icon, toast } from "./ui";
import { openPanel } from "./App";

const hasSelection = (els: readonly any[], appState: any) => Object.keys(appState.selectedElementIds ?? {}).length > 0;

/** Restyle the selection with the current preset (the one the Style tab shows). */
function restyleSelection() {
  const preset = getPreset(board.state.style);
  if (!applyPreset(targets(false, false), preset)) toast("Select something to restyle");
  else toast(`Restyled with "${preset.name}"`);
}

// ------------------------------------------------------------ context menu ---

const insertIcon = menuItem({ id: "dmInsertIcon", label: "Insert icon…", shortcut: "Alt+Shift+I", perform: () => openPanel("icons") });
const fromTemplate = menuItem({ id: "dmTemplate", label: "Start from a template…", shortcut: "Alt+Shift+T", perform: () => openPanel("create", "templates") });
const generateAi = menuItem({ id: "dmGenerate", label: "Generate with AI…", shortcut: "Alt+Shift+A", perform: () => openPanel("create", "ai") });
const arrangeCanvas = menuItem({ id: "dmArrangeAll", label: "Arrange canvas", shortcut: "Alt+Shift+R", perform: arrangeAgain });

const dmCopyStyle = menuItem({ id: "dmCopyStyle", label: "Copy style", shortcut: "Ctrl+Alt+C", perform: copyStyle });
const dmPasteStyle = menuItem({ id: "dmPasteStyle", label: "Paste style", shortcut: "Ctrl+Alt+V", perform: pasteStyle });
const restyle = menuItem({ id: "dmRestyle", label: "Restyle with current style", perform: restyleSelection, predicate: hasSelection });
const arrangeSel = menuItem({
  id: "dmArrangeSel",
  label: "Arrange selection",
  shortcut: "Alt+Shift+R",
  perform: arrangeAgain,
  predicate: (_els, appState) => Object.keys(appState.selectedElementIds ?? {}).length > 1,
});
const variantItems = (["primary", "danger", "default"] as Variant[]).map((v) => {
  const i = VARIANTS.indexOf(v);
  return menuItem({
    id: `dmVariant_${v}`,
    label: v === "default" ? "Clear highlight" : `Highlight as ${VARIANT_LABEL[v].toLowerCase()}`,
    shortcut: `Alt+${i + 1}`,
    perform: () => applyVariantShortcut(i),
    predicate: hasSelection,
  });
});

/**
 * DrawMind entries in the right-click menu. The engine's own copy/paste-styles
 * entries are replaced by DrawMind's, which keep presets and variants and work
 * in both themes.
 */
export function extendContextMenu(type: "canvas" | "element", items: ContextMenuItems): ContextMenuItems {
  if (type === "canvas") {
    return [insertIcon, fromTemplate, generateAi, arrangeCanvas, CONTEXT_MENU_SEPARATOR, ...items];
  }
  const out: ContextMenuItems = [];
  for (const it of items) {
    const name = it && it !== CONTEXT_MENU_SEPARATOR ? it.name : null;
    if (name === "copyStyles") out.push(dmCopyStyle);
    else if (name === "pasteStyles") {
      out.push(dmPasteStyle, restyle, CONTEXT_MENU_SEPARATOR, ...variantItems, arrangeSel);
    } else out.push(it);
  }
  return out;
}

// ------------------------------------------------------------ properties panel ---

/** Variant swatches and restyle, at the end of the editor's properties panel. */
export function PropertiesExtra({ selected }: { selected: readonly any[] }) {
  if (!selected.length || selected.every((e) => e.type === "freedraw")) return null;
  const preset = getPreset(board.state.style);
  const current = new Set(selected.map((e) => e.customData?.dm?.variant ?? "default"));
  return (
    <fieldset className="dm-props">
      <legend>DrawMind</legend>
      <div className="dm-props__variants" role="group" aria-label="Variant">
        {VARIANTS.map((v, i) => {
          const c = preset.variants[v];
          return (
            <button
              key={v}
              type="button"
              className={`dm-props__variant ${current.size === 1 && current.has(v) ? "is-active" : ""}`}
              title={`${VARIANT_LABEL[v]} (Alt+${i + 1})`}
              aria-label={VARIANT_LABEL[v]}
              style={{ background: c.fill, borderColor: c.stroke }}
              onClick={() => applyVariantShortcut(i)}
            />
          );
        })}
      </div>
      <div className="dm-props__row">
        <button type="button" className="dm-props__btn" onClick={restyleSelection} title={`Apply "${preset.name}" to the selection`}>
          <Icon name="lucide:paintbrush" size={14} /> Restyle
        </button>
        <button type="button" className="dm-props__btn" onClick={copyStyle} title="Copy style (Ctrl+Alt+C)">
          <Icon name="lucide:copy" size={14} />
        </button>
        <button type="button" className="dm-props__btn" onClick={pasteStyle} title="Paste style (Ctrl+Alt+V)">
          <Icon name="lucide:clipboard-paste" size={14} />
        </button>
        {selected.length > 1 && (
          <button type="button" className="dm-props__btn" onClick={arrangeAgain} title="Arrange selection (Alt+Shift+R)">
            <Icon name="lucide:network" size={14} />
          </button>
        )}
      </div>
    </fieldset>
  );
}

// ------------------------------------------------------------ toolbar ---

/** Buttons after the editor's shape tools. */
export function ToolbarExtra() {
  return (
    <>
      <button type="button" className="ToolIcon dm-toolbtn" title="Icons — Alt+Shift+I" aria-label="Icons" onClick={() => openPanel("icons")}>
        <Icon name="lucide:shapes" size={18} />
      </button>
      <button type="button" className="ToolIcon dm-toolbtn" title="Templates — Alt+Shift+T" aria-label="Templates" onClick={() => openPanel("create", "templates")}>
        <Icon name="lucide:layout-template" size={18} />
      </button>
    </>
  );
}

// ------------------------------------------------------------ command palette ---

const CATEGORY = "DrawMind";

/** DrawMind commands in the editor's command palette (Ctrl+/). */
export function paletteItems(): CommandPaletteItem[] {
  const cmd = (label: string, perform: () => void, shortcut?: string, keywords: string[] = [], icon?: string): CommandPaletteItem => ({
    label,
    category: CATEGORY,
    shortcut,
    keywords,
    icon: icon ? <Icon name={icon} size={16} /> : undefined,
    perform,
  });
  const selected = () => board.selectedIds().size > 0;
  return [
    cmd("New diagram…", () => {
      window.dispatchEvent(new CustomEvent("dm-show-workspace"));
      setTimeout(() => window.dispatchEvent(new CustomEvent("dm-new-diagram")), 50);
    }, undefined, ["create", "file"], "lucide:file-plus"),
    cmd("Show or hide workspace", () => window.dispatchEvent(new CustomEvent("dm-toggle-workspace")), "Alt+Shift+F", ["files", "projects", "folders"], "lucide:panel-left"),
    cmd("Previous diagram", () => back(), "Alt+Shift+←", ["back"], "lucide:arrow-left"),
    cmd("Next diagram", () => forward(), "Alt+Shift+→", ["forward"], "lucide:arrow-right"),
    cmd("Open file…", pickAndOpenFiles, "Ctrl+O", ["import"], "lucide:file-up"),
    cmd("Save to disk", () => void saveToDisk(), "Ctrl+S", ["download", "export"], "lucide:download"),
    cmd("Icons", () => openPanel("icons"), "Alt+Shift+I", ["insert", "logo"], "lucide:shapes"),
    cmd("Style presets", () => openPanel("styles"), "Alt+Shift+Y", ["theme", "colors"], "lucide:palette"),
    cmd("Templates", () => openPanel("create", "templates"), "Alt+Shift+T", ["start"], "lucide:layout-template"),
    cmd("Generate with AI", () => openPanel("create", "ai"), "Alt+Shift+A", ["claude", "prompt"], "lucide:sparkles"),
    cmd("Mermaid", () => openPanel("create", "mermaid"), "Alt+Shift+M", ["import", "export", "code"], "lucide:git-fork"),
    cmd("Diagram from code", () => openPanel("create", "code"), "Alt+Shift+C", ["docker", "terraform", "package.json"], "lucide:file-code"),
    cmd("Layers", () => openPanel("layers"), "Alt+Shift+L", ["opacity"], "lucide:layers"),
    cmd("History, versions and git", () => openPanel("history"), "Alt+Shift+H", ["commit", "timeline", "diff"], "lucide:history"),
    cmd("Arrange", arrangeAgain, "Alt+Shift+R", ["layout", "tidy", "auto layout"], "lucide:network"),
    cmd("Restyle selection with current style", () => (selected() ? restyleSelection() : toast("Select something to restyle")), undefined, ["preset", "apply"], "lucide:paintbrush"),
    cmd("Copy style", copyStyle, "Ctrl+Alt+C", [], "lucide:copy"),
    cmd("Paste style", pasteStyle, "Ctrl+Alt+V", [], "lucide:clipboard-paste"),
    ...VARIANTS.map((v, i) => cmd(`Variant: ${VARIANT_LABEL[v]}`, () => applyVariantShortcut(i), `Alt+${i + 1}`, ["highlight", "color"])),
    cmd("Toggle light / dark theme", () => window.dispatchEvent(new CustomEvent("dm-toggle-theme")), "Alt+Shift+D", ["dark mode"], "lucide:sun-moon"),
    cmd("Copy as PNG", () => board.copyAs("png", "current"), undefined, ["image", "clipboard"], "lucide:image"),
    cmd("Copy as SVG", () => board.copyAs("svg", "current"), undefined, ["image", "clipboard"], "lucide:code-xml"),
  ];
}
