/**
 * Board controller: owns the link between the canvas editor, the display engine and
 * the DrawMind server (load, autosave, live updates from agents, inserting
 * generated content, exports).
 */
import { CaptureUpdateAction, exportToBlob, exportToSvg, restoreElements, type EditorAPI } from "./editor";
import { darkFilter, darkFilterInverse, getPreset, iconFileId, mergeElements, sceneHash, STYLE_PRESETS, type DiagramSpec } from "@drawmind/core";
import { api, clientId, eventSource } from "./api";
import { DEFAULT_LAYER, DisplayEngine, type Layer } from "./engine";

type Listener = () => void;

export interface BoardState {
  diagramId: string | null;
  name: string;
  path: string;
  projectId: string | null;
  version: number;
  status: "idle" | "loading" | "saving" | "saved" | "error" | "offline";
  layers: Layer[];
  activeLayer: string;
  canvasBg: string;
  canvasBgLocked: boolean;
  dark: boolean;
  lastRemote: string | null;
  /** selected style preset: drawing defaults, inserts, AI, Mermaid and agents use it */
  style: string;
}

const storedStyle = () => {
  const s = localStorage.getItem("dm-style");
  return STYLE_PRESETS.some((p) => p.id === s) ? s! : STYLE_PRESETS[0].id;
};

const INTERACTING = (s: any) =>
  !!(s.newElement || s.resizingElement || s.multiElement || s.editingTextElement || s.selectedElementsAreBeingDragged || s.isResizing || s.isRotating || s.editingLinearElement);

export class Board {
  api: EditorAPI | null = null;
  engine = new DisplayEngine();
  state: BoardState = {
    diagramId: null,
    name: "",
    path: "",
    projectId: null,
    version: 0,
    status: "idle",
    layers: [DEFAULT_LAYER],
    activeLayer: "base",
    canvasBg: "#ffffff",
    canvasBgLocked: false,
    dark: false,
    lastRemote: null,
    style: storedStyle(),
  };
  private defaultsApplied = false;
  private listeners = new Set<Listener>();
  private seen = new Map<string, number>();
  private loading = false;
  private processTimer: any = null;
  private saveTimer: any = null;
  private saving = false;
  private dirty = false;
  private lastSavedHash = "";
  private sentFiles = new Set<string>();
  private es: EventSource | null = null;
  private presenceTimer: any = null;
  private lastSelection = "";
  private _displayedBg = "#ffffff";
  /** background values we set ourselves (stale onChange calls may still report them) */
  private recentBgs: string[] = [];
  /** "current item" colors we set ourselves (stale onChange calls may still report them) */
  private recentCurrent: string[] = [];
  private noteCurrent() {
    const d = this.engine.currentDisp;
    this.recentCurrent = [d.stroke, d.bg, ...this.recentCurrent.filter((x) => x !== d.stroke && x !== d.bg)].slice(0, 12);
  }
  private get displayedBg() {
    return this._displayedBg;
  }
  private set displayedBg(v: string) {
    this._displayedBg = v;
    this.recentBgs = [v, ...this.recentBgs.filter((x) => x !== v)].slice(0, 6);
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private set(patch: Partial<BoardState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  rename(name: string) {
    this.set({ name });
  }

  attach(editor: EditorAPI) {
    // The editor can mount again (an error boundary, hot reload) with an empty
    // scene. Reload the open diagram into it instead of saving that empty scene.
    const remountedOn = this.api && this.api !== editor ? this.state.diagramId : null;
    this.api = editor;
    if (remountedOn) {
      clearTimeout(this.processTimer);
      this.dirty = false;
      this.loading = true;
      this.defaultsApplied = false;
      void this.load(remountedOn);
    }
    // let agents know which style is selected
    api("/api/preferences", { method: "PUT", json: { style: this.state.style } }).catch(() => {});
  }

  /** Select the style preset used for drawing, inserts, AI, Mermaid and agents. */
  setStyle(id: string) {
    if (!STYLE_PRESETS.some((p) => p.id === id)) return;
    localStorage.setItem("dm-style", id);
    this.set({ style: id });
    this.applyDrawingDefaults();
    // an empty canvas takes the style's background
    if (this.api && !this.api.getSceneElements().length) {
      const p = getPreset(id);
      this.setCanvasBackground(p.canvas, p.lockColors);
    }
    api("/api/preferences", { method: "PUT", json: { style: id } }).catch(() => {});
  }

  /** New shapes, texts and arrows drawn by hand pick up the selected preset. */
  applyDrawingDefaults() {
    if (!this.api) return;
    const p = getPreset(this.state.style);
    // designed dark presets draw their signature look (e.g. neon boxes); others the plain variant
    const v = p.lockColors ? p.variants.primary : p.variants.default;
    this.engine.currentLocked = p.lockColors;
    this.engine.setCurrentFromCanon(v.stroke, v.fill);
    this.noteCurrent();
    this.api.updateScene({
      appState: {
        currentItemRoughness: p.roughness,
        currentItemFontFamily: p.fontFamily,
        currentItemStrokeWidth: p.strokeWidth,
        currentItemFillStyle: p.fillStyle,
        currentItemRoundness: p.rounded ? "round" : "sharp",
        currentItemStrokeColor: this.engine.currentDisp.stroke,
        currentItemBackgroundColor: this.engine.currentDisp.bg,
      } as any,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }

  // ---------------------------------------------------------------- load --
  /** diagram the user asked for last (a retry stops when they open another one) */
  private wantedId: string | null = null;

  async load(id: string, attempt = 0) {
    if (!this.api) return;
    this.wantedId = id;
    this.loading = true;
    this.set({ status: "loading" });
    try {
      if (this.dirty) await this.saveNow();
      const doc = await api(`/api/diagrams/${id}`);
      this.es?.close();
      this.engine.reset();
      this.seen.clear();
      this.sentFiles = new Set(Object.keys(doc.files ?? {}));
      const layers: Layer[] = doc.appState?.dmLayers?.length ? doc.appState.dmLayers : [DEFAULT_LAYER];
      this.engine.ctx = { dark: this.state.dark, layers, activeLayer: layers[layers.length - 1].id };
      const canvasBg = (doc.appState?.viewBackgroundColor as string) ?? "#ffffff";
      const canvasBgLocked = !!doc.appState?.dmBackgroundLocked;
      this.set({
        diagramId: doc.id,
        name: doc.name,
        path: doc.path,
        projectId: doc.projectId,
        version: doc.version,
        layers,
        activeLayer: this.engine.ctx.activeLayer,
        canvasBg,
        canvasBgLocked,
      });
      const files = Object.values(doc.files ?? {}) as any[];
      if (files.length) this.api.addFiles(files);
      const restored = restoreElements(doc.elements, null, { refreshDimensions: true, repairBindings: true });
      const displayed = restored.map((e) => this.engine.toDisplay(e));
      displayed.forEach((e: any) => this.seen.set(e.id, e.version));
      this.displayedBg = this.engine.canvasBackground(canvasBg, canvasBgLocked);
      if (!this.defaultsApplied) {
        this.defaultsApplied = true;
        this.applyDrawingDefaults();
      } else this.syncCurrentItem();
      this.api.updateScene({
        elements: displayed,
        appState: { viewBackgroundColor: this.displayedBg, name: doc.name, selectedElementIds: {} } as any,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      this.api.history.clear();
      await this.ensureDisplayFiles();
      this.lastSavedHash = sceneHash(restored as any);
      this.dirty = false;
      setTimeout(() => this.api?.scrollToContent(undefined, { fitToContent: displayed.length > 0, animate: false }), 30);
      this.listen(doc.id);
      this.set({ status: "saved" });
      localStorage.setItem("dm-last-diagram", doc.id);
    } catch (e) {
      console.error(e);
      // the server may be restarting: retry for a while instead of leaving an empty board
      if (attempt < 10) {
        this.set({ status: "offline" });
        setTimeout(() => this.wantedId === id && this.state.diagramId !== id && this.load(id, attempt + 1), 1500);
      } else this.set({ status: "error" });
    } finally {
      setTimeout(() => (this.loading = false), 50);
    }
  }

  private listen(id: string) {
    this.es = eventSource(`/api/diagrams/${id}/events`);
    this.es.onmessage = (m) => {
      const ev = JSON.parse(m.data);
      if (ev.type === "update" && ev.clientId !== clientId && ev.version > this.state.version) this.pullRemote(ev.source);
    };
    this.es.onerror = () => this.set({ status: this.state.status === "saved" ? "offline" : this.state.status });
    this.es.onopen = () => this.state.status === "offline" && this.set({ status: "saved" });
  }

  private async pullRemote(source?: string) {
    if (!this.api || !this.state.diagramId) return;
    const doc = await api(`/api/diagrams/${this.state.diagramId}`);
    if (doc.version <= this.state.version) return;
    const files = Object.values(doc.files ?? {}).filter((f: any) => !this.api!.getFiles()[f.id]) as any[];
    if (files.length) this.api.addFiles(files);
    files.forEach((f) => this.sentFiles.add(f.id));
    if (doc.appState?.dmLayers) {
      this.engine.ctx.layers = doc.appState.dmLayers;
      this.set({ layers: doc.appState.dmLayers });
    }
    if (doc.appState?.viewBackgroundColor) {
      this.set({ canvasBg: doc.appState.viewBackgroundColor, canvasBgLocked: !!doc.appState.dmBackgroundLocked });
    }
    this.applyCanonical(doc.elements, { merge: true });
    this.set({ version: doc.version, lastRemote: source ?? "remote" });
    setTimeout(() => this.set({ lastRemote: null }), 2500);
  }

  /** Put canonical elements on the canvas (optionally merging with local ones). */
  applyCanonical(elements: any[], opts: { merge?: boolean } = {}) {
    if (!this.api) return;
    const restored = restoreElements(elements, null, { refreshDimensions: true, repairBindings: true });
    let next: any[] = restored;
    if (opts.merge) next = mergeElements(this.canonicalElements(), restored as any);
    const displayed = next.map((e) => this.engine.toDisplay(e));
    displayed.forEach((e: any) => this.seen.set(e.id, e.version));
    this.displayedBg = this.engine.canvasBackground(this.state.canvasBg, this.state.canvasBgLocked);
    this.api.updateScene({ elements: displayed, appState: { viewBackgroundColor: this.displayedBg } as any, captureUpdate: CaptureUpdateAction.NEVER });
    this.lastSavedHash = sceneHash(next);
    void this.ensureDisplayFiles();
  }

  // ------------------------------------------------------------ changes --
  onChange = (_elements: readonly any[], appState: any) => {
    if (!this.api) return;
    // the editor's own theme toggle (Alt+Shift+D, command palette) flips its internal theme:
    // keep the editor in light mode and toggle DrawMind's theme instead (also while loading)
    if (appState.theme === "dark") {
      this.api.updateScene({ appState: { theme: "light" } as any, captureUpdate: CaptureUpdateAction.NEVER });
      window.dispatchEvent(new CustomEvent("dm-toggle-theme"));
      return;
    }
    if (this.loading || !this.state.diagramId) return;
    if (appState.viewBackgroundColor !== this.displayedBg && !this.recentBgs.includes(appState.viewBackgroundColor)) {
      // user picked a new canvas color
      const picked = appState.viewBackgroundColor;
      // like the editor's built-in dark mode, a picked color is the light-theme value
      this.displayedBg = picked;
      queueMicrotask(() => this.setCanvasBackground(picked, this.state.canvasBgLocked));
    }
    if (this.state.dark) {
      const { currentItemStrokeColor: s, currentItemBackgroundColor: b } = appState;
      // a color the user picked (not a stale value we set ourselves) is a light-theme value
      const pickedS = s !== this.engine.currentDisp.stroke && !this.recentCurrent.includes(s);
      const pickedB = b !== this.engine.currentDisp.bg && !this.recentCurrent.includes(b);
      if (pickedS || pickedB) {
        const canonS = pickedS ? s : this.engine.currentCanon.stroke;
        const canonB = pickedB ? b : this.engine.currentCanon.bg;
        this.engine.setCurrentFromCanon(canonS, canonB);
        this.noteCurrent();
        queueMicrotask(() =>
          this.api?.updateScene({
            appState: { currentItemStrokeColor: this.engine.currentDisp.stroke, currentItemBackgroundColor: this.engine.currentDisp.bg } as any,
            captureUpdate: CaptureUpdateAction.NEVER,
          }),
        );
      }
    }
    const sel = Object.keys(appState.selectedElementIds ?? {}).sort().join(",");
    if (sel !== this.lastSelection) {
      this.lastSelection = sel;
      clearTimeout(this.presenceTimer);
      this.presenceTimer = setTimeout(() => {
        if (this.state.diagramId) api(`/api/diagrams/${this.state.diagramId}/presence`, { method: "PUT", json: { selectedIds: sel ? sel.split(",") : [] } }).catch(() => {});
      }, 400);
      this.listeners.forEach((l) => l());
    }
    clearTimeout(this.processTimer);
    this.processTimer = setTimeout(() => this.process(), 120);
  };

  private process() {
    if (!this.api) return;
    const appState = this.api.getAppState();
    if (INTERACTING(appState)) {
      this.processTimer = setTimeout(() => this.process(), 200);
      return;
    }
    const elements = this.api.getSceneElementsIncludingDeleted() as any[];
    let changed = false;
    const replaced = elements.map((el) => {
      if (this.seen.get(el.id) === el.version) return el;
      const isNew = !this.seen.has(el.id);
      let src = el;
      // new elements join the active layer
      if (isNew && !el.isDeleted && !el.customData?.dm) {
        const dm: Record<string, unknown> = {};
        // new elements join the active layer
        if (this.state.activeLayer !== "base") dm.layer = this.state.activeLayer;
        // drawn with a fixed-color style: keep those colors in both themes
        if (this.engine.currentLocked && el.type !== "image") Object.assign(dm, { preset: this.state.style, lock: true });
        if (Object.keys(dm).length) src = { ...el, customData: { ...el.customData, dm }, version: el.version + 1, versionNonce: rnd() };
      } else if (isNew && !el.isDeleted && !el.customData?.dm?.layer && this.state.activeLayer !== "base") {
        src = { ...el, customData: { ...el.customData, dm: { ...el.customData?.dm, layer: this.state.activeLayer } }, version: el.version + 1, versionNonce: rnd() };
      }
      const canonical = this.engine.toCanonical(src);
      const redisplay = this.engine.needsRedisplay(src, canonical) ?? (src !== el ? this.engine.toDisplay(canonical) : null);
      const out = redisplay ?? src;
      if (out !== el) changed = true;
      if (!redisplay) this.engine.toDisplay(canonical); // refresh record
      this.seen.set(el.id, out.version);
      return out;
    });
    if (changed) {
      this.api.updateScene({ elements: replaced, captureUpdate: CaptureUpdateAction.NEVER });
      void this.ensureDisplayFiles();
    }
    const hash = sceneHash(replaced);
    if (hash !== this.lastSavedHash) this.scheduleSave();
  }

  scheduleSave(delay = 700) {
    this.dirty = true;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), delay);
  }

  canonicalElements(): any[] {
    if (!this.api) return [];
    return (this.api.getSceneElementsIncludingDeleted() as any[]).map((e) => this.engine.toCanonical(e));
  }

  async saveNow() {
    if (!this.api || !this.state.diagramId) return;
    if (this.saving) {
      this.scheduleSave(300);
      return;
    }
    this.saving = true;
    this.dirty = false;
    this.set({ status: "saving" });
    const elements = this.canonicalElements();
    // canonical icon files may not exist locally yet (only the recolored display version)
    const haveFiles = this.api.getFiles() as Record<string, any>;
    for (const e of elements) {
      const ic = e.customData?.dm?.icon;
      if (e.type === "image" && ic && e.fileId && !haveFiles[e.fileId] && !this.sentFiles.has(e.fileId)) this.engine.missingIcons.set(e.fileId, ic);
    }
    await this.ensureDisplayFiles();
    const allFiles = this.api.getFiles() as Record<string, any>;
    const used = new Set(elements.filter((e) => e.fileId && !e.isDeleted).map((e) => e.fileId));
    const files: Record<string, any> = {};
    for (const id of used) if (!this.sentFiles.has(id) && allFiles[id]) files[id] = { id, mimeType: allFiles[id].mimeType, dataURL: allFiles[id].dataURL, created: allFiles[id].created };
    try {
      const res = await api(`/api/diagrams/${this.state.diagramId}`, {
        method: "PUT",
        json: {
          elements,
          files,
          appState: {
            viewBackgroundColor: this.state.canvasBg,
            dmBackgroundLocked: this.state.canvasBgLocked,
            dmLayers: this.state.layers,
            gridSize: this.api.getAppState().gridSize ?? null,
          },
          baseVersion: this.state.version,
          clientId,
        },
      });
      Object.keys(files).forEach((f) => this.sentFiles.add(f));
      this.lastSavedHash = sceneHash(elements);
      this.set({ version: res.version, status: "saved" });
      if (res.merged && res.elements) this.applyCanonical(res.elements);
    } catch (e) {
      console.error(e);
      this.dirty = true;
      this.set({ status: "error" });
      this.scheduleSave(4000);
    } finally {
      this.saving = false;
    }
  }

  // ------------------------------------------------------- theme / layers --
  setDark(dark: boolean) {
    if (dark === this.state.dark) return;
    const canonical = this.canonicalElements();
    const prevCanonCurrent = { ...this.engine.currentCanon };
    this.engine.ctx.dark = dark;
    this.set({ dark });
    if (!this.api) return;
    const displayed = canonical.map((e) => this.engine.toDisplay(e));
    displayed.forEach((e: any) => this.seen.set(e.id, e.version));
    this.displayedBg = this.engine.canvasBackground(this.state.canvasBg, this.state.canvasBgLocked);
    this.engine.setCurrentFromCanon(prevCanonCurrent.stroke, prevCanonCurrent.bg);
    this.noteCurrent();
    this.api.updateScene({
      elements: displayed,
      appState: {
        viewBackgroundColor: this.displayedBg,
        currentItemStrokeColor: this.engine.currentDisp.stroke,
        currentItemBackgroundColor: this.engine.currentDisp.bg,
      } as any,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    void this.ensureDisplayFiles();
  }

  private syncCurrentItem() {
    if (!this.api) return;
    const s = this.api.getAppState() as any;
    const canonS = this.state.dark ? this.engine.currentCanon.stroke : s.currentItemStrokeColor;
    const canonB = this.state.dark ? this.engine.currentCanon.bg : s.currentItemBackgroundColor;
    this.engine.setCurrentFromCanon(canonS, canonB);
    this.noteCurrent();
    this.api.updateScene({
      appState: { currentItemStrokeColor: this.engine.currentDisp.stroke, currentItemBackgroundColor: this.engine.currentDisp.bg } as any,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }

  setLayers(layers: Layer[], activeLayer = this.state.activeLayer, opts: { reorder?: boolean } = {}) {
    const canonical = this.canonicalElements();
    this.engine.ctx.layers = layers;
    this.engine.ctx.activeLayer = activeLayer;
    this.set({ layers, activeLayer });
    if (!this.api) return;
    let next = canonical;
    if (opts.reorder) {
      const order = new Map(layers.map((l, i) => [l.id, i]));
      next = [...canonical]
        .map((e, i) => ({ e, i }))
        .sort((a, b) => (order.get(a.e.customData?.dm?.layer ?? "base") ?? 0) - (order.get(b.e.customData?.dm?.layer ?? "base") ?? 0) || a.i - b.i)
        .map(({ e }) => e);
    }
    const displayed = next.map((e) => this.engine.toDisplay(e));
    displayed.forEach((e: any) => this.seen.set(e.id, e.version));
    this.api.updateScene({ elements: displayed, captureUpdate: CaptureUpdateAction.NEVER });
    this.scheduleSave(300);
  }

  setActiveLayer(id: string) {
    this.engine.ctx.activeLayer = id;
    this.set({ activeLayer: id });
  }

  /** Change canonical properties of elements (by id) and redisplay. */
  updateCanonical(ids: Set<string>, fn: (canonical: any) => any, capture = true) {
    if (!this.api) return;
    const elements = this.api.getSceneElementsIncludingDeleted() as any[];
    const next = elements.map((el) => {
      if (!ids.has(el.id)) return el;
      const c = fn(this.engine.toCanonical(el));
      const bumped = { ...c, version: el.version + 1, versionNonce: rnd(), updated: Date.now() };
      const d = this.engine.toDisplay(bumped);
      this.seen.set(el.id, d.version);
      return d;
    });
    this.api.updateScene({ elements: next, captureUpdate: capture ? CaptureUpdateAction.IMMEDIATELY : CaptureUpdateAction.NEVER });
    void this.ensureDisplayFiles();
    this.scheduleSave(300);
  }

  setCanvasBackground(color: string, locked: boolean) {
    this.set({ canvasBg: color, canvasBgLocked: locked });
    this.displayedBg = this.engine.canvasBackground(color, locked);
    this.api?.updateScene({ appState: { viewBackgroundColor: this.displayedBg } as any, captureUpdate: CaptureUpdateAction.NEVER });
    this.scheduleSave(300);
  }

  /** Lock/unlock colors so they stay the same in both themes. */
  setColorLock(ids: Set<string>, lock: boolean) {
    if (!this.api) return;
    const elements = this.api.getSceneElementsIncludingDeleted() as any[];
    const next = elements.map((el) => {
      if (!ids.has(el.id)) return el;
      const canonical = this.engine.toCanonical(el);
      const dm = { ...canonical.customData?.dm, lock };
      // locking keeps what is currently seen; unlocking keeps the canonical colors
      const colors = lock
        ? { strokeColor: el.strokeColor, backgroundColor: el.backgroundColor }
        : this.state.dark && el.customData?.dm?.lock
          ? { strokeColor: safeInverse(el.strokeColor), backgroundColor: safeInverse(el.backgroundColor) }
          : {};
      if (dm.icon && lock && this.state.dark) dm.icon = { ...dm.icon, color: darkFilter(dm.icon.color) };
      const c = { ...canonical, ...colors, customData: { ...canonical.customData, dm }, version: el.version + 1, versionNonce: rnd() };
      if (dm.icon) c.fileId = iconFileId(dm.icon.name, dm.icon.color);
      const d = this.engine.toDisplay(c);
      this.seen.set(el.id, d.version);
      return d;
    });
    this.api.updateScene({ elements: next, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    void this.ensureDisplayFiles();
    this.scheduleSave(300);
  }

  // ------------------------------------------------------------ inserts ---
  viewportCenter() {
    const s = this.api!.getAppState() as any;
    return { x: -s.scrollX + s.width / 2 / s.zoom.value, y: -s.scrollY + s.height / 2 / s.zoom.value };
  }

  /** Insert canonical elements centered in the viewport (or at their position). */
  insert(elements: any[], files: Record<string, any> = {}, opts: { center?: boolean; select?: boolean; replace?: boolean; below?: boolean } = {}) {
    if (!this.api) return;
    const fileList = Object.values(files);
    if (fileList.length) this.api.addFiles(fileList as any);
    let els = elements;
    if (opts.center !== false && els.length) {
      const minX = Math.min(...els.map((e) => e.x));
      const minY = Math.min(...els.map((e) => e.y));
      const maxX = Math.max(...els.map((e) => e.x + e.width));
      const maxY = Math.max(...els.map((e) => e.y + e.height));
      const c = this.viewportCenter();
      let dx = c.x - (minX + maxX) / 2;
      let dy = c.y - (minY + maxY) / 2;
      const existing = opts.below && !opts.replace ? this.api.getSceneElements() : [];
      if (existing.length) {
        // under the current drawing, left-aligned with it
        dx = Math.min(...existing.map((e: any) => e.x)) - minX;
        dy = Math.max(...existing.map((e: any) => e.y + e.height)) + 120 - minY;
      }
      els = els.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
    }
    if (this.state.activeLayer !== "base")
      els = els.map((e) => ({ ...e, customData: { ...e.customData, dm: { ...e.customData?.dm, layer: e.customData?.dm?.layer ?? this.state.activeLayer } } }));
    const restored = restoreElements(els, null, { refreshDimensions: true, repairBindings: true });
    const displayed = restored.map((e) => this.engine.toDisplay(e));
    displayed.forEach((e: any) => this.seen.set(e.id, e.version));
    const current = this.api.getSceneElementsIncludingDeleted() as any[];
    const base = opts.replace ? current.map((e) => (e.isDeleted ? e : { ...e, isDeleted: true, version: e.version + 1, versionNonce: rnd() })) : current;
    const selectedElementIds: Record<string, true> = {};
    if (opts.select !== false) for (const e of displayed) if (!(e as any).containerId) selectedElementIds[e.id] = true;
    this.api.updateScene({
      elements: [...base, ...displayed],
      appState: { selectedElementIds } as any,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    void this.ensureDisplayFiles();
    this.scheduleSave(200);
    if (opts.replace) setTimeout(() => this.api?.scrollToContent(undefined, { fitToContent: true, animate: true }), 50);
  }

  async insertSpec(spec: DiagramSpec, opts: { style?: string; replace?: boolean; below?: boolean } = {}) {
    const built = await api("/api/build", { method: "POST", json: { spec, style: opts.style } });
    if (opts.replace) this.setCanvasBackground(built.canvas, built.lockColors);
    else if (!this.api?.getSceneElements().length) this.setCanvasBackground(built.canvas, built.lockColors);
    this.insert(built.elements, built.files, { replace: opts.replace, below: opts.below });
    if (opts.below) setTimeout(() => this.api?.scrollToContent(undefined, { fitToContent: true, animate: true }), 50);
    return built;
  }

  /** Make sure recolored icon files needed for the current display exist. */
  async ensureDisplayFiles() {
    if (!this.api) return;
    const have = this.api.getFiles() as Record<string, any>;
    const missing = [...this.engine.missingIcons].filter(([id]) => !have[id]);
    this.engine.missingIcons.clear();
    if (!missing.length) return;
    const files = await Promise.all(
      missing.map(async ([id, { name, color }]) => {
        const [set, icon] = name.split(":");
        const svg = await fetch(`/api/icons/${set}/${icon}.svg?color=${encodeURIComponent(color)}&size=96`).then((r) => r.text());
        return { id, mimeType: "image/svg+xml", dataURL: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`, created: Date.now() };
      }),
    );
    this.api.addFiles(files as any);
  }

  // ------------------------------------------------------------ exports ---
  selectedIds(): Set<string> {
    const s = this.api?.getAppState().selectedElementIds ?? {};
    return new Set(Object.keys(s).filter((k) => (s as any)[k]));
  }

  /** Elements to export (selection incl. bound texts / group members, or all) rendered for a theme. */
  async exportElements(theme: "current" | "light" | "dark") {
    const api = this.api!;
    const all = api.getSceneElements() as any[];
    const sel = this.selectedIds();
    let chosen = sel.size ? all.filter((e) => sel.has(e.id) || (e.containerId && sel.has(e.containerId))) : all;
    if (sel.size) {
      const groups = new Set(chosen.flatMap((e) => e.groupIds ?? []));
      chosen = all.filter((e) => chosen.includes(e) || e.groupIds?.some((g: string) => groups.has(g)) || (e.containerId && chosen.some((c) => c.id === e.containerId)));
    }
    const dark = theme === "current" ? this.state.dark : theme === "dark";
    const tmp = new DisplayEngine();
    tmp.ctx = { ...this.engine.ctx, dark };
    const out = chosen.map((e) => tmp.toDisplay(this.engine.toCanonical(e)));
    const bg = tmp.canvasBackground(this.state.canvasBg, this.state.canvasBgLocked);
    // fetch icon files needed for that theme
    const have = api.getFiles() as Record<string, any>;
    const needed = [...tmp.missingIcons].filter(([id]) => !have[id]);
    if (needed.length) {
      this.engine.missingIcons = new Map([...this.engine.missingIcons, ...needed]);
      await this.ensureDisplayFiles();
    }
    return { elements: out, bg, files: api.getFiles() };
  }

  async copyAs(format: "png" | "svg", theme: "current" | "light" | "dark" = "current", background = true) {
    const { elements, bg, files } = await this.exportElements(theme);
    const appState = { exportBackground: background, viewBackgroundColor: bg, exportWithDarkMode: false, exportScale: 2 } as any;
    if (format === "png") {
      const blob = await exportToBlob({ elements, appState, files, mimeType: "image/png", exportPadding: 16 });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    } else {
      const svg = await exportToSvg({ elements, appState, files, exportPadding: 16 });
      const text = svg.outerHTML;
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "image/svg+xml": new Blob([text], { type: "image/svg+xml" }) } as any),
        ]);
      } catch {
        await navigator.clipboard.writeText(text);
      }
    }
  }

  async download(format: "png" | "svg", theme: "current" | "light" | "dark" = "current") {
    const { elements, bg, files } = await this.exportElements(theme);
    const appState = { exportBackground: true, viewBackgroundColor: bg, exportWithDarkMode: false, exportScale: 2 } as any;
    const blob =
      format === "png"
        ? await exportToBlob({ elements, appState, files, mimeType: "image/png", exportPadding: 16 })
        : new Blob([(await exportToSvg({ elements, appState, files, exportPadding: 16 })).outerHTML], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${this.state.name || "diagram"}.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
}

function rnd() {
  return Math.floor(Math.random() * 2 ** 31);
}

function safeInverse(c: string) {
  return !c || c === "transparent" ? c : darkFilterInverse(c);
}


export const board = new Board();
