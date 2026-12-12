/**
 * Display engine.
 *
 * The scene stored on the server is *canonical*: colors as they look in the
 * light theme, opacity without layer modifiers. What the editor shows is the
 * *display* version:
 *   - dark UI theme: adaptive elements get `darkFilter(color)` (exactly what
 *     the editor's built-in dark mode would show), color-locked elements keep their
 *     real colors (that is how the Neon style survives dark mode);
 *   - layers: opacity is multiplied by the layer opacity, hidden layers are
 *     invisible and locked, locked layers are locked.
 * The editor itself always runs with theme="light" (its dark UI chrome is
 * enabled through CSS), so it never applies its invert filter to the canvas.
 */
import { darkFilter, iconFileId } from "@drawmind/core";

export interface Layer {
  id: string;
  name: string;
  opacity: number; // 0..100
  visible: boolean;
  locked: boolean;
}

export const DEFAULT_LAYER: Layer = { id: "base", name: "Base", opacity: 100, visible: true, locked: false };

type Fields = { strokeColor: string; backgroundColor: string; opacity: number; locked: boolean; fileId?: string | null };
interface Rec {
  canon: Fields;
  disp: Fields;
}

export interface EngineContext {
  dark: boolean;
  layers: Layer[];
  activeLayer: string;
}

const pickFields = (el: any): Fields => ({
  strokeColor: el.strokeColor,
  backgroundColor: el.backgroundColor,
  opacity: el.opacity,
  locked: el.locked,
  fileId: el.fileId,
});

export class DisplayEngine {
  ctx: EngineContext = { dark: false, layers: [DEFAULT_LAYER], activeLayer: "base" };
  private recs = new Map<string, Rec>();
  /** displayed color -> canonical color (lets duplicates / pastes map back) */
  private reverse = new Map<string, string>();
  /** canonical "current item" colors for new elements */
  currentCanon = { stroke: "#1e1e1e", bg: "transparent" };
  currentDisp = { stroke: "#1e1e1e", bg: "transparent" };
  /** new elements keep their colors in both themes (drawing style with fixed colors) */
  currentLocked = false;
  /** icons that need a recolored file: fileId -> {name,color} */
  missingIcons = new Map<string, { name: string; color: string }>();

  layerOf(el: any): Layer {
    const id = el.customData?.dm?.layer ?? "base";
    return this.ctx.layers.find((l) => l.id === id) ?? this.ctx.layers[0] ?? DEFAULT_LAYER;
  }

  private colorFor(c: string, el: any) {
    if (!this.ctx.dark || el.customData?.dm?.lock || !c || c === "transparent") return c;
    return darkFilter(c);
  }

  displayFields(el: any, canon: Fields): Fields {
    const layer = this.layerOf(el);
    const out: Fields = {
      strokeColor: this.colorFor(canon.strokeColor, el),
      backgroundColor: this.colorFor(canon.backgroundColor, el),
      opacity: layer.visible ? Math.round((canon.opacity * layer.opacity) / 100) : 0,
      locked: canon.locked || layer.locked || !layer.visible,
      fileId: canon.fileId,
    };
    const icon = el.customData?.dm?.icon;
    if (el.type === "image" && icon && !el.customData?.dm?.lock) {
      const color = this.ctx.dark ? darkFilter(icon.color) : icon.color;
      out.fileId = iconFileId(icon.name, color);
      this.missingIcons.set(out.fileId!, { name: icon.name, color });
    }
    return out;
  }

  /** canonical element -> displayed element (no version bump). */
  toDisplay(el: any): any {
    const canon = pickFields(el);
    const disp = this.displayFields(el, canon);
    this.recs.set(el.id, { canon, disp });
    if (disp.strokeColor !== canon.strokeColor) this.reverse.set(disp.strokeColor, canon.strokeColor);
    if (disp.backgroundColor !== canon.backgroundColor) this.reverse.set(disp.backgroundColor, canon.backgroundColor);
    if (sameFields(canon, disp)) return el;
    return { ...el, ...disp };
  }

  /** displayed element -> canonical element. */
  toCanonical(el: any): any {
    const rec = this.recs.get(el.id);
    const cur = pickFields(el);
    if (!rec) {
      // new element: colors equal to the displayed "current item" colors map back exactly
      const canon: Fields = {
        ...cur,
        strokeColor: this.mapNewColor(cur.strokeColor, el),
        backgroundColor: this.mapNewColor(cur.backgroundColor, el),
      };
      return sameFields(canon, cur) ? el : { ...el, ...canon, fileId: el.fileId };
    }
    const layer = this.layerOf(el);
    const canon: Fields = { ...rec.canon };
    if (cur.strokeColor !== rec.disp.strokeColor) canon.strokeColor = cur.strokeColor;
    if (cur.backgroundColor !== rec.disp.backgroundColor) canon.backgroundColor = cur.backgroundColor;
    if (cur.opacity !== rec.disp.opacity && layer.visible && layer.opacity > 0)
      canon.opacity = Math.min(100, Math.round((cur.opacity * 100) / layer.opacity));
    if (cur.locked !== rec.disp.locked && !layer.locked && layer.visible) canon.locked = cur.locked;
    if (cur.fileId !== rec.disp.fileId) canon.fileId = cur.fileId;
    const out = sameFields(canon, cur) ? el : { ...el, ...canon };
    if (canon.fileId === undefined) delete out.fileId;
    return out;
  }

  private mapNewColor(c: string, el: any) {
    if (!this.ctx.dark || el.customData?.dm?.lock) return c;
    if (c === this.currentDisp.stroke) return this.currentCanon.stroke;
    if (c === this.currentDisp.bg) return this.currentCanon.bg;
    const r = this.reverse.get(c);
    if (r) return r;
    return c; // picked from the (filtered) palette: it already is the canonical value
  }

  /** Does the displayed element need to be re-rendered after canonicalization? */
  needsRedisplay(displayed: any, canonical: any): any | null {
    const next = this.toDisplay(canonical);
    const d = pickFields(displayed);
    const n = pickFields(next);
    return sameFields(d, n) ? null : next;
  }

  forget(id: string) {
    this.recs.delete(id);
  }

  reset() {
    this.recs.clear();
    this.reverse.clear();
  }

  setCurrentFromCanon(stroke: string, bg: string) {
    this.currentCanon = { stroke, bg };
    const adapt = this.ctx.dark && !this.currentLocked;
    this.currentDisp = {
      stroke: adapt ? darkFilter(stroke) : stroke,
      bg: adapt && bg !== "transparent" ? darkFilter(bg) : bg,
    };
  }

  canvasBackground(canon: string, locked: boolean) {
    return this.ctx.dark && !locked ? darkFilter(canon) : canon;
  }
}

function sameFields(a: Fields, b: Fields) {
  return (
    a.strokeColor === b.strokeColor &&
    a.backgroundColor === b.backgroundColor &&
    a.opacity === b.opacity &&
    a.locked === b.locked &&
    (a.fileId ?? null) === (b.fileId ?? null)
  );
}
