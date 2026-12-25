import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CommandPalette, DefaultSidebar, Editor, Footer, MainMenu, Sidebar, WelcomeScreen, type EditorAPI } from "./editor";
import { api } from "./api";
import { board } from "./board";
import { pickAndOpenFiles, saveToDisk } from "./files";
import { WorkspacePanel } from "./panels/WorkspacePanel";
import { CreatePanel, showCreateMode, type CreateMode } from "./panels/CreatePanel";
import { IconsPanel } from "./panels/IconsPanel";
import { StylesPanel } from "./panels/StylesPanel";
import { LayersPanel } from "./panels/LayersPanel";
import { HistoryPanel } from "./panels/HistoryPanel";
import { arrangeAgain } from "./panels/TemplatesPanel";
import { DiffOverlay, stopDiff } from "./diffview";
import { applyVariantShortcut, copyStyle, pasteStyle } from "./actions";
import { PropertiesExtra, ToolbarExtra, extendContextMenu, paletteItems } from "./native";
import { Icon } from "./ui";
import { DialogHost } from "./dialog";
import { back, canBack, canForward, forward, routeId, useNav, visited } from "./nav";

/** The engine's default sidebar holds the Library, canvas search and every DrawMind panel. */
export const SIDEBAR = "default";
type PanelTab = "library" | "icons" | "styles" | "create" | "layers" | "history";

/** Open the side panel on a tab (the last one used when none is given). */
export function openPanel(tab?: PanelTab, createMode?: CreateMode) {
  if (createMode) showCreateMode(createMode);
  const t = tab ?? ((localStorage.getItem("dm-panel-tab") as PanelTab) || "icons");
  board.api?.toggleSidebar({ name: SIDEBAR, tab: t, force: true });
}
type ThemePref = "system" | "light" | "dark";

export function useBoard() {
  return useSyncExternalStore(
    (cb) => board.subscribe(cb),
    () => board.state,
  );
}

function useThemePref() {
  const [pref, setPref] = useState<ThemePref>(() => (localStorage.getItem("dm-theme") as ThemePref) ?? "system");
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const fn = () => setSystemDark(mq.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  const dark = pref === "dark" || (pref === "system" && systemDark);
  useEffect(() => {
    localStorage.setItem("dm-theme", pref);
    document.documentElement.classList.toggle("dm-dark", dark);
    board.setDark(dark);
  }, [pref, dark]);
  // based on the latest state, so quick repeated toggles never read a stale value
  const toggle = useCallback(() => {
    setPref((p) => {
      const sys = matchMedia("(prefers-color-scheme: dark)").matches;
      const isDark = p === "dark" || (p === "system" && sys);
      return isDark ? "light" : "dark";
    });
  }, []);
  return { pref, setPref, dark, toggle };
}


const TABS: { id: PanelTab; label: string; icon: string; key: string }[] = [
  { id: "icons", label: "Icons", icon: "lucide:shapes", key: "I" },
  { id: "styles", label: "Style", icon: "lucide:palette", key: "Y" },
  { id: "create", label: "Create", icon: "lucide:wand-sparkles", key: "T" },
  { id: "layers", label: "Layers", icon: "lucide:layers", key: "L" },
  { id: "history", label: "History", icon: "lucide:history", key: "H" },
];

const NARROW = 900;
function useWorkspace() {
  const [narrow, setNarrow] = useState(() => innerWidth < NARROW);
  const [pinned, setPinned] = useState(() => localStorage.getItem("dm-workspace") !== "0");
  const [overlayOpen, setOverlayOpen] = useState(false);
  useEffect(() => {
    const fn = () => setNarrow(innerWidth < NARROW);
    addEventListener("resize", fn);
    return () => removeEventListener("resize", fn);
  }, []);
  const open = narrow ? overlayOpen : pinned;
  const set = (v: boolean) => {
    if (narrow) setOverlayOpen(v);
    else {
      setPinned(v);
      localStorage.setItem("dm-workspace", v ? "1" : "0");
    }
  };
  return { open, narrow, set, toggle: () => set(!open) };
}

export default function App() {
  const theme = useThemePref();
  const state = useBoard();
  const workspace = useWorkspace();
  const nav = useNav();
  const [ready, setReady] = useState(false);
  // the engine caches its position on the page: refresh it whenever the canvas box moves or resizes
  const canvasBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ready || !canvasBox.current) return;
    const ro = new ResizeObserver(() => board.api?.refresh());
    ro.observe(canvasBox.current);
    return () => ro.disconnect();
  }, [ready]);
  const [docked, setDocked] = useState(() => localStorage.getItem("dm-docked") !== "0");

  // open the diagram from the URL, the last one, or create one
  const openFromRoute = useCallback(async () => {
    let id = routeId();
    if (!id) {
      const last = localStorage.getItem("dm-last-diagram");
      const projects = await api("/api/projects");
      const list = await api(`/api/projects/${projects[0].id}/diagrams`);
      id = list.find((d: any) => d.id === last)?.id ?? list[0]?.id;
      if (!id) id = (await api("/api/diagrams", { method: "POST", json: { name: "Untitled" } })).id;
      history.replaceState(null, "", `#/d/${id}`);
    }
    visited(id!);
    if (id !== board.state.diagramId) await board.load(id!);
  }, []);

  useEffect(() => {
    if (!ready) return;
    openFromRoute();
    const fn = () => openFromRoute();
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, [ready, openFromRoute]);

  useEffect(() => {
    const fn = () => theme.toggle();
    window.addEventListener("dm-toggle-theme", fn);
    return () => window.removeEventListener("dm-toggle-theme", fn);
  }, [theme.toggle]);

  // a comparison belongs to the diagram it was started on
  useEffect(() => stopDiff(), [state.diagramId]);

  // flush pending changes when leaving
  useEffect(() => {
    const fn = () => void board.saveNow();
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, []);

  // DrawMind shortcuts (all the editor's own shortcuts keep working)
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !e.shiftKey && (k === "o" || k === "s")) {
        e.preventDefault();
        e.stopPropagation();
        if (k === "o") pickAndOpenFiles();
        else void saveToDisk();
        return;
      }
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, select, [contenteditable=true]");
      // Ctrl+Alt+C / Ctrl+Alt+V: copy & paste style (theme-safe, keeps DrawMind styles and variants)
      // physical key first (layouts where Ctrl+Alt is AltGr change e.key), then the character
      const letter = e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : k;
      if (mod && e.altKey && !e.shiftKey && (letter === "c" || letter === "v") && !typing) {
        e.preventDefault();
        e.stopPropagation();
        if (letter === "c") copyStyle();
        else pasteStyle();
        return;
      }
      // Alt+1…7: variant of the selection
      const digit = /^Digit[1-7]$/.test(e.code) ? Number(e.code.slice(5)) : /^[1-7]$/.test(e.key) ? Number(e.key) : 0;
      if (e.altKey && !e.shiftKey && !mod && digit && !typing) {
        e.preventDefault();
        e.stopPropagation();
        applyVariantShortcut(digit - 1);
        return;
      }
      if (e.key === "Escape" && !typing) stopDiff();
      if (!(e.altKey && e.shiftKey) || mod) return;
      const map: Record<string, [PanelTab, CreateMode?]> = {
        i: ["icons"],
        y: ["styles"],
        t: ["create", "templates"],
        a: ["create", "ai"],
        m: ["create", "mermaid"],
        c: ["create", "code"],
        l: ["layers"],
        h: ["history"],
        b: ["library"],
      };
      if (letter === "r") {
        e.preventDefault();
        e.stopPropagation();
        arrangeAgain();
        return;
      }
      if (letter === "f") {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent("dm-toggle-workspace"));
      } else if (letter === "p") {
        e.preventDefault();
        e.stopPropagation();
        board.api?.toggleSidebar({ name: SIDEBAR, tab: (localStorage.getItem("dm-panel-tab") as PanelTab) || "icons" });
      } else if (letter === "arrowleft" || e.key === "ArrowLeft") {
        e.preventDefault();
        back();
      } else if (letter === "arrowright" || e.key === "ArrowRight") {
        e.preventDefault();
        forward();
      } else if (letter === "d") {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent("dm-toggle-theme"));
      } else if (map[letter]) {
        e.preventDefault();
        e.stopPropagation();
        const [tab, mode] = map[letter];
        openPanel(tab, mode);
      }
    };
    window.addEventListener("keydown", fn, true);
    return () => window.removeEventListener("keydown", fn, true);
  }, []);

  useEffect(() => {
    const fn = () => workspace.toggle();
    const show = () => workspace.set(true);
    window.addEventListener("dm-toggle-workspace", fn);
    window.addEventListener("dm-show-workspace", show);
    return () => {
      window.removeEventListener("dm-toggle-workspace", fn);
      window.removeEventListener("dm-show-workspace", show);
    };
  }, [workspace]);

  const statusLabel = useMemo(
    () =>
      ({
        idle: "",
        loading: "Loading…",
        saving: "Saving…",
        saved: "Saved",
        error: "Save failed",
        offline: "Offline",
      })[state.status],
    [state.status],
  );

  const palette = useMemo(() => paletteItems(), []);

  const folders = state.path.includes("/") ? state.path.slice(0, state.path.lastIndexOf("/")).split("/") : [];

  return (
    <div className="dm-app">
      {workspace.open && (
        <>
          {workspace.narrow && <div className="dm-scrim" onMouseDown={() => workspace.set(false)} />}
          <WorkspacePanel overlay={workspace.narrow} onClose={() => workspace.set(false)} />
        </>
      )}
      <div className="dm-canvas" ref={canvasBox}>
        <Editor
          onReady={(a: EditorAPI) => {
            board.attach(a);
            setReady(true);
          }}
          theme="light"
          onChange={board.onChange}
          langCode="en"
          UIOptions={{ canvasActions: { toggleTheme: false, saveToActiveFile: false, loadScene: false, export: false } }}
          extendContextMenu={extendContextMenu}
          renderPropertiesExtra={(_appState, selected) => <PropertiesExtra selected={selected} />}
          renderToolbarExtra={() => <ToolbarExtra />}
          renderTopRightUI={() => (
            <div className="dm-topright">
              {state.lastRemote && <span className="dm-pill dm-pill--accent">✦ Updated by {state.lastRemote === "mcp" ? "AI agent" : state.lastRemote}</span>}
              <span className={`dm-status dm-status--${state.status}`} title={`Version ${state.version}`}>{statusLabel}</span>
            </div>
          )}
        >
          <CommandPalette customCommandPaletteItems={palette} />
          <MainMenu>
            <MainMenu.Item onSelect={workspace.toggle} icon={<Icon name="lucide:panel-left" />} shortcut="Alt+Shift+F">
              {workspace.open ? "Hide workspace" : "Show workspace"}
            </MainMenu.Item>
            <MainMenu.Item onSelect={pickAndOpenFiles} icon={<Icon name="lucide:file-up" />} shortcut="Ctrl+O">
              Open file…
            </MainMenu.Item>
            <MainMenu.Item onSelect={() => void saveToDisk()} icon={<Icon name="lucide:save" />} shortcut="Ctrl+S">
              Save to disk (.drawmind)
            </MainMenu.Item>
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.Separator />
            <MainMenu.Item onSelect={() => board.copyAs("png", "current")} icon={<Icon name="lucide:image" />}>
              Copy as PNG
            </MainMenu.Item>
            <MainMenu.Item onSelect={() => board.copyAs("svg", "current")} icon={<Icon name="lucide:code-xml" />}>
              Copy as SVG
            </MainMenu.Item>
            <MainMenu.Item onSelect={() => board.copyAs("png", theme.dark ? "light" : "dark")} icon={<Icon name="lucide:contrast" />}>
              Copy PNG in {theme.dark ? "light" : "dark"} theme
            </MainMenu.Item>
            <MainMenu.Separator />
            <MainMenu.Group title="Theme">
              {(["system", "light", "dark"] as const).map((p) => (
                <MainMenu.Item
                  key={p}
                  onSelect={() => theme.setPref(p)}
                  icon={<Icon name={p === "system" ? "lucide:monitor" : p === "light" ? "lucide:sun" : "lucide:moon"} />}
                  shortcut={p === theme.pref ? "✓" : p !== "system" && (p === "dark") !== theme.dark ? "Alt+Shift+D" : undefined}
                >
                  {p === "system" ? "Automatic (system)" : p === "light" ? "Light" : "Dark"}
                </MainMenu.Item>
              ))}
            </MainMenu.Group>
            <MainMenu.Separator />
            <MainMenu.DefaultItems.Help />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
          </MainMenu>

          <WelcomeScreen>
            <WelcomeScreen.Center>
              <WelcomeScreen.Center.Logo>
                <span className="dm-logo">
                  <img src="/logo.svg" alt="" width={44} height={44} /> DrawMind
                </span>
              </WelcomeScreen.Center.Logo>
              <WelcomeScreen.Center.Heading>Sketch or style your diagrams — with icons, AI and git.</WelcomeScreen.Center.Heading>
              <WelcomeScreen.Center.Menu>
                <WelcomeScreen.Center.MenuItem onSelect={() => openPanel("create", "templates")} shortcut="Alt+Shift+T">
                  Start from a template
                </WelcomeScreen.Center.MenuItem>
                <WelcomeScreen.Center.MenuItem onSelect={() => openPanel("create", "ai")} shortcut="Alt+Shift+A">
                  Generate with AI
                </WelcomeScreen.Center.MenuItem>
                <WelcomeScreen.Center.MenuItem onSelect={() => openPanel("icons")} shortcut="Alt+Shift+I">
                  Browse icons
                </WelcomeScreen.Center.MenuItem>
                <WelcomeScreen.Center.MenuItem onSelect={pickAndOpenFiles} shortcut="Ctrl+O">
                  Open file…
                </WelcomeScreen.Center.MenuItem>
              </WelcomeScreen.Center.Menu>
            </WelcomeScreen.Center>
            <WelcomeScreen.Hints.MenuHint />
            <WelcomeScreen.Hints.ToolbarHint />
            <WelcomeScreen.Hints.HelpHint />
          </WelcomeScreen>

          <Footer>
            <nav className="dm-crumbs" aria-label="Current diagram">
              {!workspace.open && (
                <button className="dm-crumbs__btn" title="Show workspace (Alt+Shift+F)" onClick={workspace.toggle}>
                  <Icon name="lucide:panel-left" />
                </button>
              )}
              <button className="dm-crumbs__btn" title="Back (Alt+Shift+←)" disabled={!canBack()} onClick={back} data-trail={nav.index}>
                <Icon name="lucide:arrow-left" />
              </button>
              <button className="dm-crumbs__btn" title="Forward (Alt+Shift+→)" disabled={!canForward()} onClick={forward}>
                <Icon name="lucide:arrow-right" />
              </button>
              <button className="dm-crumbs__path" title="Show in workspace" onClick={() => workspace.set(true)}>
                {folders.map((f, i) => (
                  <span key={i} className="dm-crumbs__folder">
                    {f}
                    <Icon name="lucide:chevron-right" size={12} />
                  </span>
                ))}
                <span className="dm-crumbs__name">{state.name || "…"}</span>
              </button>
            </nav>
          </Footer>

          <DefaultSidebar.Trigger
            icon={<Icon name="lucide:panel-right" />}
            title="Panels (Alt+Shift+P)"
            tab={(localStorage.getItem("dm-panel-tab") as PanelTab) || "icons"}
          >
            Panels
          </DefaultSidebar.Trigger>

          <DefaultSidebar
            docked={docked}
            className="dm-sidebar"
            onDock={(d: boolean) => {
              setDocked(d);
              localStorage.setItem("dm-docked", d ? "1" : "0");
            }}
            onStateChange={(s: { tab?: string } | null) => {
              if (s?.tab) localStorage.setItem("dm-panel-tab", s.tab);
            }}
          >
            <DefaultSidebar.TabTriggers>
              {TABS.map((t) => (
                <Sidebar.TabTrigger key={t.id} tab={t.id} title={`${t.label} (Alt+Shift+${t.key})`}>
                  <Icon name={t.icon} size={18} />
                </Sidebar.TabTrigger>
              ))}
            </DefaultSidebar.TabTriggers>
            {TABS.map((t) => (
              <Sidebar.Tab key={t.id} tab={t.id}>
                <div className="dm-tab">
                  <h3 className="dm-tab__title">
                    {t.label}
                    <kbd>Alt+Shift+{t.key}</kbd>
                  </h3>
                  <>
                      {t.id === "icons" && <IconsPanel />}
                      {t.id === "styles" && <StylesPanel />}
                      {t.id === "create" && <CreatePanel />}
                      {t.id === "layers" && <LayersPanel />}
                      {t.id === "history" && <HistoryPanel />}
                  </>
                </div>
              </Sidebar.Tab>
            ))}
          </DefaultSidebar>
        </Editor>
      </div>

      <DiffOverlay />
      <DialogHost />
    </div>
  );
}
