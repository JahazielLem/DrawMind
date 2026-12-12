import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Editor, Footer, MainMenu, Sidebar, WelcomeScreen, type EditorAPI } from "./editor";
import { api } from "./api";
import { board } from "./board";
import { pickAndOpenFiles, saveToDisk } from "./files";
import { FilesPanel } from "./panels/FilesPanel";
import { IconsPanel } from "./panels/IconsPanel";
import { StylesPanel } from "./panels/StylesPanel";
import { LayersPanel } from "./panels/LayersPanel";
import { AiPanel } from "./panels/AiPanel";
import { MermaidPanel } from "./panels/MermaidPanel";
import { HistoryPanel } from "./panels/HistoryPanel";
import { TemplatesPanel, arrangeAgain } from "./panels/TemplatesPanel";
import { DiffOverlay, stopDiff } from "./diffview";
import { applyVariantShortcut, copyStyle, pasteStyle } from "./actions";
import { Icon } from "./ui";

export const SIDEBAR = "drawmind";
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

function routeId() {
  const m = /#\/d\/([\w-]+)/.exec(location.hash);
  return m ? m[1] : null;
}

const TABS = [
  { id: "icons", label: "Icons", icon: "lucide:shapes" },
  { id: "styles", label: "Styles", icon: "lucide:palette" },
  { id: "templates", label: "Templates & layout", icon: "lucide:layout-template" },
  { id: "layers", label: "Layers", icon: "lucide:layers" },
  { id: "ai", label: "AI", icon: "lucide:sparkles" },
  { id: "mermaid", label: "Mermaid", icon: "lucide:git-fork" },
  { id: "history", label: "Versions & Git", icon: "lucide:history" },
] as const;

export default function App() {
  const theme = useThemePref();
  const state = useBoard();
  const [filesOpen, setFilesOpen] = useState(false);
  const [docked, setDocked] = useState(() => localStorage.getItem("dm-docked") === "1");
  const [ready, setReady] = useState(false);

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
      const map: Record<string, string> = { i: "icons", y: "styles", t: "templates", l: "layers", a: "ai", m: "mermaid", h: "history" };
      if (letter === "r") {
        e.preventDefault();
        e.stopPropagation();
        arrangeAgain();
        return;
      }
      if (k === "f") {
        e.preventDefault();
        setFilesOpen((v) => !v);
      } else if (k === "d") {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent("dm-toggle-theme"));
      } else if (map[k]) {
        e.preventDefault();
        board.api?.toggleSidebar({ name: SIDEBAR, tab: map[k], force: true });
      }
    };
    window.addEventListener("keydown", fn, true);
    return () => window.removeEventListener("keydown", fn, true);
  }, []);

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

  return (
    <div className="dm-app">
      <Editor
        onReady={(a: EditorAPI) => {
          board.attach(a);
          setReady(true);
        }}
        theme="light"
        onChange={board.onChange}
        langCode="en"
        UIOptions={{ canvasActions: { toggleTheme: false, saveToActiveFile: false, loadScene: false, export: false } }}
        renderTopRightUI={() => (
          <div className="dm-topright">
            {state.lastRemote && <span className="dm-pill dm-pill--accent">✦ Updated by {state.lastRemote === "mcp" ? "AI agent" : state.lastRemote}</span>}
            <span className={`dm-status dm-status--${state.status}`} title={`v${state.version}`}>{statusLabel}</span>
            <button
              className="dm-btn dm-btn--icon"
              title={`Switch to ${theme.dark ? "light" : "dark"} theme (Alt+Shift+D)${theme.pref === "system" ? " — currently following the system" : ""}`}
              onClick={theme.toggle}
            >
              <Icon name={theme.dark ? "lucide:moon" : "lucide:sun"} />
            </button>
            <button className="dm-btn" title="DrawMind panels" onClick={() => board.api?.toggleSidebar({ name: SIDEBAR })}>
              <Icon name="lucide:panel-right" /> DrawMind
            </button>
          </div>
        )}
      >
        <MainMenu>
          <MainMenu.Item onSelect={() => setFilesOpen(true)} icon={<Icon name="lucide:folder-open" />} shortcut="Alt+Shift+F">
            Files & projects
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
              <MainMenu.Item key={p} onSelect={() => theme.setPref(p)} icon={<Icon name={p === "system" ? "lucide:monitor" : p === "light" ? "lucide:sun" : "lucide:moon"} />}>
                {p === "system" ? "Automatic (system)" : p === "light" ? "Light" : "Dark"} {theme.pref === p ? "✓" : ""}
              </MainMenu.Item>
            ))}
          </MainMenu.Group>
          <MainMenu.Separator />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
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
              <WelcomeScreen.Center.MenuItem onSelect={() => board.api?.toggleSidebar({ name: SIDEBAR, tab: "ai", force: true })} shortcut="Alt+Shift+A">
                Generate with AI
              </WelcomeScreen.Center.MenuItem>
              <WelcomeScreen.Center.MenuItem onSelect={() => board.api?.toggleSidebar({ name: SIDEBAR, tab: "icons", force: true })} shortcut="Alt+Shift+I">
                Browse icons
              </WelcomeScreen.Center.MenuItem>
              <WelcomeScreen.Center.MenuItem onSelect={() => board.api?.toggleSidebar({ name: SIDEBAR, tab: "mermaid", force: true })} shortcut="Alt+Shift+M">
                Import Mermaid
              </WelcomeScreen.Center.MenuItem>
              <WelcomeScreen.Center.MenuItem onSelect={() => setFilesOpen(true)} shortcut="Alt+Shift+F">
                Open diagrams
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
          <button className="dm-files-trigger" onClick={() => setFilesOpen(true)} title="Files (Alt+Shift+F)">
            <Icon name="lucide:folder-open" />
            <span>{state.name || "…"}</span>
          </button>
        </Footer>

        <Sidebar
          name={SIDEBAR}
          docked={docked}
          onDock={(d: boolean) => {
            setDocked(d);
            localStorage.setItem("dm-docked", d ? "1" : "0");
          }}
          className="dm-sidebar"
        >
          <Sidebar.Header>
            <span className="dm-sidebar__title">{state.name || "DrawMind"}</span>
          </Sidebar.Header>
          <Sidebar.Tabs>
            <Sidebar.TabTriggers>
              {TABS.map((t) => (
                <Sidebar.TabTrigger key={t.id} tab={t.id} title={t.label}>
                  <Icon name={t.icon} />
                </Sidebar.TabTrigger>
              ))}
            </Sidebar.TabTriggers>
            <Sidebar.Tab tab="icons"><IconsPanel /></Sidebar.Tab>
            <Sidebar.Tab tab="styles"><StylesPanel /></Sidebar.Tab>
            <Sidebar.Tab tab="templates"><TemplatesPanel /></Sidebar.Tab>
            <Sidebar.Tab tab="layers"><LayersPanel /></Sidebar.Tab>
            <Sidebar.Tab tab="ai"><AiPanel /></Sidebar.Tab>
            <Sidebar.Tab tab="mermaid"><MermaidPanel /></Sidebar.Tab>
            <Sidebar.Tab tab="history"><HistoryPanel /></Sidebar.Tab>
          </Sidebar.Tabs>
        </Sidebar>
      </Editor>

      <DiffOverlay />
      {filesOpen && <FilesPanel onClose={() => setFilesOpen(false)} />}
    </div>
  );
}
