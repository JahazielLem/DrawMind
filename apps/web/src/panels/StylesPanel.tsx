import { useState } from "react";
import { CaptureUpdateAction, restoreElements } from "../editor";
import { FONT, STYLE_PRESETS, VARIANTS, getPreset, iconFileId, type StylePreset, type Variant } from "@drawmind/core";
import { board } from "../board";
import { Icon, Section, toast } from "../ui";
import { useBoard } from "../App";
import { currentStyle } from "./IconsPanel";

const VARIANT_LABEL: Record<Variant, string> = {
  default: "Default",
  primary: "Primary",
  accent: "Accent",
  muted: "Muted",
  highlight: "Highlight",
  danger: "Danger",
  success: "Success",
};

function presetPatch(p: StylePreset, el: any, variant?: Variant) {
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

export function StylesPanel() {
  const state = useBoard();
  const [styleId, setStyleId] = useState(currentStyle);
  const preset = getPreset(styleId);

  const choose = (id: string) => {
    setStyleId(id);
    localStorage.setItem("dm-style", id);
  };

  const targets = (all = false) => {
    const sel = board.selectedIds();
    const els = (board.api?.getSceneElements() ?? []) as any[];
    if (all || !sel.size) return els;
    const groups = new Set(els.filter((e) => sel.has(e.id)).flatMap((e) => e.groupIds ?? []));
    return els.filter((e) => sel.has(e.id) || (e.containerId && sel.has(e.containerId)) || e.groupIds?.some((g: string) => groups.has(g)));
  };

  const refreshTexts = (ids: Set<string>) => {
    // re-measure texts whose font changed
    const api = board.api!;
    const els = api.getSceneElementsIncludingDeleted() as any[];
    const changed = els.filter((e) => ids.has(e.id) && e.type === "text");
    if (!changed.length) return;
    const fixed = new Map(restoreElements(changed, null, { refreshDimensions: true }).map((e) => [e.id, e]));
    api.updateScene({ elements: els.map((e) => fixed.get(e.id) ?? e), captureUpdate: CaptureUpdateAction.NEVER });
  };

  const apply = (variant?: Variant, all = false) => {
    const els = targets(all);
    if (!els.length) return toast("Nothing to style");
    const ids = new Set(els.map((e) => e.id));
    board.updateCanonical(ids, (c) => {
      const patch = presetPatch(preset, c, variant);
      const out = { ...c, ...patch };
      if (out.type === "image" && out.customData?.dm?.icon) {
        const ic = out.customData.dm.icon;
        out.fileId = iconFileId(ic.name, ic.color);
        board.engine.missingIcons.set(out.fileId, ic);
      }
      return out;
    });
    refreshTexts(ids);
    if (all || !board.selectedIds().size) board.setCanvasBackground(preset.canvas, preset.lockColors);
  };

  const setDefaults = () => {
    const api = board.api!;
    const v = preset.variants.default;
    board.engine.setCurrentFromCanon(v.stroke, v.fill);
    api.updateScene({
      appState: {
        currentItemRoughness: preset.roughness,
        currentItemFontFamily: preset.fontFamily,
        currentItemStrokeWidth: preset.strokeWidth,
        currentItemFillStyle: preset.fillStyle,
        currentItemRoundness: preset.rounded ? "round" : "sharp",
        currentItemStrokeColor: board.engine.currentDisp.stroke,
        currentItemBackgroundColor: board.engine.currentDisp.bg,
      } as any,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    toast(`New elements will use "${preset.name}"`);
  };

  const sketch = (hand: boolean) => {
    const els = targets();
    const ids = new Set(els.map((e) => e.id));
    board.updateCanonical(ids, (c) => ({
      ...c,
      roughness: hand ? 1 : 0,
      ...(c.type === "text" ? { fontFamily: hand ? FONT.Excalifont : FONT.Nunito } : {}),
    }));
    refreshTexts(ids);
  };

  const lock = (on: boolean) => {
    const ids = new Set(targets().map((e) => e.id));
    board.setColorLock(ids, on);
    toast(on ? "Colors fixed in both themes" : "Colors adapt to the theme");
  };

  return (
    <div className="dm-panel">
      <Section title="Style">
        <div className="dm-preset-grid">
          {STYLE_PRESETS.map((p) => (
            <button key={p.id} className={`dm-preset ${p.id === styleId ? "is-active" : ""}`} onClick={() => choose(p.id)} title={p.description}>
              <span className="dm-preset__swatch" style={{ background: p.canvas }}>
                <span style={{ background: p.variants.primary.fill, borderColor: p.variants.primary.stroke, borderRadius: p.rounded ? 6 : 0 }} />
                <span style={{ background: p.variants.default.fill, borderColor: p.variants.default.stroke, borderRadius: p.rounded ? 6 : 0 }} />
              </span>
              <span className="dm-preset__name">{p.name}</span>
              {p.roughness > 0 && <span className="dm-preset__tag">hand-drawn</span>}
            </button>
          ))}
        </div>
        <p className="dm-hint">{preset.description}</p>
      </Section>

      <Section title={board.selectedIds().size ? "Apply to selection" : "Apply"}>
        <div className="dm-variant-grid">
          {VARIANTS.map((v) => {
            const s = preset.variants[v];
            return (
              <button key={v} className="dm-variant" onClick={() => apply(v)} style={{ background: s.fill === "transparent" ? preset.canvas : s.fill, borderColor: s.stroke, color: s.title }}>
                {VARIANT_LABEL[v]}
              </button>
            );
          })}
        </div>
        <div className="dm-row">
          <button className="dm-btn" onClick={() => apply()}>
            <Icon name="lucide:wand-sparkles" /> Apply style
          </button>
          <button className="dm-btn" onClick={() => apply(undefined, true)}>
            <Icon name="lucide:layout-template" /> Whole canvas
          </button>
        </div>
        <button className="dm-btn dm-btn--wide" onClick={setDefaults}>
          <Icon name="lucide:pencil-ruler" /> Use as default drawing style
        </button>
      </Section>

      <Section title="Stroke">
        <div className="dm-row">
          <button className="dm-btn" onClick={() => sketch(true)}>
            <Icon name="lucide:pen-tool" /> Hand-drawn
          </button>
          <button className="dm-btn" onClick={() => sketch(false)}>
            <Icon name="lucide:ruler" /> Clean
          </button>
        </div>
        <p className="dm-hint">Switches the selection (or everything) between the hand-drawn sketch look and clean lines.</p>
      </Section>

      <Section title="Light / dark theme">
        <div className="dm-row">
          <button className="dm-btn" onClick={() => lock(true)}>
            <Icon name="lucide:lock" /> Fix colors
          </button>
          <button className="dm-btn" onClick={() => lock(false)}>
            <Icon name="lucide:sun-moon" /> Adaptive
          </button>
        </div>
        <p className="dm-hint">
          Adaptive colors are inverted in dark theme. Fixed colors look the same in both themes — ideal for neon styles.
        </p>
        <div className="dm-row">
          <label className="dm-check">
            <input type="checkbox" checked={state.canvasBgLocked} onChange={(e) => board.setCanvasBackground(state.canvasBg, e.target.checked)} />
            Fixed canvas background
          </label>
          <input type="color" value={state.canvasBg.length === 7 ? state.canvasBg : "#ffffff"} onChange={(e) => board.setCanvasBackground(e.target.value, state.canvasBgLocked)} />
          <button className="dm-btn dm-btn--small" onClick={() => board.setCanvasBackground(preset.canvas, preset.lockColors)}>Style background</button>
        </div>
      </Section>
    </div>
  );
}
