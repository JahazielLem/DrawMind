/**
 * Canvas actions shared by panels and keyboard shortcuts:
 * preset/variant styling, copy & paste style, automatic layout.
 */
import { CaptureUpdateAction, restoreElements } from "./editor";
import { getPreset, iconFileId, layoutElements, VARIANTS, type LayoutDirection, type StylePreset, type Variant } from "@drawmind/core";
import { board } from "./board";
import { toast } from "./ui";

export const VARIANT_LABEL: Record<Variant, string> = {
  default: "Default",
  primary: "Primary",
  accent: "Accent",
  muted: "Muted",
  highlight: "Highlight",
  danger: "Danger",
  success: "Success",
};

/** Patch that gives an element (canonical colors) the look of a preset variant, by its role in a card. */
export function presetPatch(p: StylePreset, el: any, variant?: Variant) {
  const role = el.customData?.dm?.role;
  const v = p.variants[(variant ?? el.customData?.dm?.variant ?? "default") as Variant] ?? p.variants.default;
  const dm = { ...el.customData?.dm, preset: p.id, lock: p.lockColors, ...(variant ? { variant } : {}) };
  const patch: any = { roughness: p.roughness, customData: { ...el.customData, dm } };
  if (el.type === "text") {
    patch.fontFamily = p.fontFamily;
    patch.strokeColor = el.containerId && !role ? v.title : role === "subtitle" ? v.subtitle : role === "detail" ? v.detail : role === "label" ? p.edge.label : v.title;
  } else if (el.type === "arrow" || el.type === "line") {
    patch.strokeColor = p.edge.stroke;
    patch.strokeWidth = p.edge.strokeWidth;
  } else if (el.type === "image") {
    if (dm.icon) dm.icon = { ...dm.icon, color: v.icon };
  } else if (el.type !== "freedraw" && el.type !== "frame") {
    const isGroup = el.customData?.dm?.kind === "group";
    patch.strokeColor = isGroup ? p.group.stroke : v.stroke;
    patch.backgroundColor = isGroup ? p.group.fill : v.fill;
    patch.fillStyle = p.fillStyle;
    patch.strokeWidth = v.strokeWidth ?? p.strokeWidth;
    if (el.type === "rectangle" || el.type === "diamond" || el.type === "ellipse") patch.roundness = p.rounded ? { type: el.type === "rectangle" ? 3 : 2 } : null;
  }
  if (el.customData?.dm?.trueColors) delete dm.trueColors;
  return patch;
}

/** The selection, expanded to whole groups (cards) and bound texts; everything when nothing is selected and `fallbackAll`. */
export function targets(all = false, fallbackAll = true) {
  const sel = board.selectedIds();
  const els = (board.api?.getSceneElements() ?? []) as any[];
  if (all || (!sel.size && fallbackAll)) return els;
  if (!sel.size) return [];
  const groups = new Set(els.filter((e) => sel.has(e.id)).flatMap((e) => e.groupIds ?? []));
  return els.filter((e) => sel.has(e.id) || (e.containerId && sel.has(e.containerId)) || e.groupIds?.some((g: string) => groups.has(g)));
}

/** Re-measure texts whose font changed. */
export function refreshTexts(ids: Set<string>) {
  const api = board.api!;
  const els = api.getSceneElementsIncludingDeleted() as any[];
  const changed = els.filter((e) => ids.has(e.id) && e.type === "text");
  if (!changed.length) return;
  const fixed = new Map(restoreElements(changed, null, { refreshDimensions: true }).map((e) => [e.id, e]));
  api.updateScene({ elements: els.map((e) => fixed.get(e.id) ?? e), captureUpdate: CaptureUpdateAction.NEVER });
}

function withIconFile(out: any) {
  if (out.type === "image" && out.customData?.dm?.icon) {
    const ic = out.customData.dm.icon;
    out.fileId = iconFileId(ic.name, ic.color);
    board.engine.missingIcons.set(out.fileId, ic);
  }
  return out;
}

/**
 * Apply a preset (and optionally a variant) to elements.
 * `keepPreset`: each element keeps its own preset (only the variant changes) — used by Alt+1…7.
 */
export function applyPreset(els: any[], preset: StylePreset, variant?: Variant, keepPreset = false) {
  if (!els.length) return false;
  const ids = new Set(els.map((e) => e.id));
  board.updateCanonical(ids, (c) => {
    const p = keepPreset && c.customData?.dm?.preset ? getPreset(c.customData.dm.preset) : preset;
    return withIconFile({ ...c, ...presetPatch(p, c, variant) });
  });
  refreshTexts(ids);
  return true;
}

/** Alt+1…7: set the variant of the selection, keeping each element's style. */
export function applyVariantShortcut(index: number) {
  const variant = VARIANTS[index];
  if (!variant) return;
  const els = targets(false, false);
  if (!els.length) return toast("Select something to recolor");
  applyPreset(els, getPreset(board.state.style), variant, true);
  toast(`Variant: ${VARIANT_LABEL[variant]}`);
}

// ------------------------------------------------------------ copy / paste style ---

const STYLE_KEYS = ["strokeColor", "backgroundColor", "fillStyle", "strokeWidth", "strokeStyle", "roughness", "opacity", "roundness"] as const;
const TEXT_KEYS = ["fontFamily", "fontSize", "textAlign"] as const;

interface CopiedStyle {
  preset?: string;
  variant?: Variant;
  lock?: boolean;
  shape?: Record<string, any>;
  text?: Record<string, any>;
  arrow?: Record<string, any>;
}
let copied: CopiedStyle | null = null;

/** Copy the look of the selected element (a card's box, an arrow or a text). Colors are copied in canonical form. */
export function copyStyle() {
  const els = targets(false, false).map((e) => board.engine.toCanonical(e));
  if (!els.length) return toast("Select an element to copy its style");
  const pick = (types: string[]) => els.find((e) => types.includes(e.type) && !e.containerId) ?? els.find((e) => types.includes(e.type));
  const shapeEl = pick(["rectangle", "ellipse", "diamond"]);
  const textEl = els.find((e) => e.type === "text" && (!shapeEl || e.containerId === shapeEl.id || e.customData?.dm?.role === "title")) ?? pick(["text"]);
  const arrowEl = pick(["arrow", "line"]);
  const main = shapeEl ?? arrowEl ?? textEl ?? els[0];
  const dm = main.customData?.dm ?? {};
  const take = (e: any, keys: readonly string[]) => (e ? Object.fromEntries(keys.map((k) => [k, e[k]])) : undefined);
  copied = {
    preset: dm.preset,
    variant: dm.variant,
    lock: !!dm.lock,
    shape: take(shapeEl, STYLE_KEYS),
    text: textEl ? { ...take(textEl, TEXT_KEYS), strokeColor: textEl.strokeColor } : undefined,
    arrow: take(arrowEl, STYLE_KEYS),
  };
  toast(dm.preset ? `Style copied (${getPreset(dm.preset).name}${dm.variant ? ` · ${VARIANT_LABEL[dm.variant as Variant]}` : ""})` : "Style copied");
}

/** Paste the copied look onto the selection. Styled sources re-apply their preset by role, so a card stays a card. */
export function pasteStyle() {
  if (!copied) return toast("Copy a style first (Ctrl+Alt+C)");
  const els = targets(false, false);
  if (!els.length) return toast("Select elements to paste the style on");
  const c = copied;
  if (c.preset) {
    applyPreset(els, getPreset(c.preset), c.variant);
    return toast("Style pasted");
  }
  const ids = new Set(els.map((e) => e.id));
  board.updateCanonical(ids, (el) => {
    const isText = el.type === "text";
    const isLine = el.type === "arrow" || el.type === "line";
    let patch: Record<string, any> | undefined = isText ? c.text : isLine ? (c.arrow ?? c.shape) : (c.shape ?? c.arrow);
    if (!patch) return el;
    if (isText) patch = { ...patch };
    if (isLine || isText) delete patch.roundness;
    if (isLine) delete patch.backgroundColor;
    const dm = { ...el.customData?.dm, lock: c.lock };
    delete dm.trueColors;
    if (!c.lock) delete dm.preset;
    return { ...el, ...patch, customData: { ...el.customData, dm } };
  });
  refreshTexts(ids);
  toast("Style pasted");
}

// ------------------------------------------------------------ layout ---

export type Spacing = "compact" | "normal" | "roomy";
const SPACING: Record<Spacing, { nodesep: number; ranksep: number }> = {
  compact: { nodesep: 36, ranksep: 56 },
  normal: { nodesep: 60, ranksep: 90 },
  roomy: { nodesep: 100, ranksep: 140 },
};

/** Arrange the selection (or the whole canvas) as a graph following its arrows. */
export function autoLayout(direction: LayoutDirection = "TB", spacing: Spacing = "normal") {
  const api = board.api;
  if (!api) return;
  const sel = board.selectedIds();
  const all = api.getSceneElementsIncludingDeleted() as any[];
  const changed = layoutElements(all, { direction, ids: sel.size ? sel : undefined, ...SPACING[spacing] });
  if (!changed.length) return toast(sel.size ? "Select at least two shapes to arrange" : "Nothing to arrange");
  board.updateCanonical(new Set(changed.map((e) => e.id)), (c) => {
    const n = changed.find((x) => x.id === c.id)!;
    // layout only moves geometry: keep canonical colors
    return { ...c, x: n.x, y: n.y, width: n.width, height: n.height, ...(n.points ? { points: n.points, startBinding: n.startBinding, endBinding: n.endBinding, elbowed: n.elbowed } : {}), ...("fixedSegments" in n ? { fixedSegments: n.fixedSegments } : {}) };
  });
  toast(`Arranged ${sel.size ? "selection" : "canvas"} (${direction})`);
}
