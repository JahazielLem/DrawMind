import { FONT, STYLE_PRESETS, VARIANTS, getPreset, type Variant } from "@drawmind/core";
import { ArrangeSection } from "./TemplatesPanel";
import { VARIANT_LABEL, applyPreset, copyStyle, pasteStyle, refreshTexts, targets } from "../actions";
import { board } from "../board";
import { Icon, Section, toast } from "../ui";
import { useBoard } from "../App";

export function StylesPanel() {
  const state = useBoard();
  const styleId = state.style;
  const preset = getPreset(styleId);

  const choose = (id: string) => {
    board.setStyle(id);
    toast(`New shapes use "${getPreset(id).name}"`);
  };

  const apply = (variant?: Variant, all = false) => {
    if (!applyPreset(targets(all), preset, variant)) return toast("Nothing to style");
    if (all || !board.selectedIds().size) board.setCanvasBackground(preset.canvas, preset.lockColors);
  };

  const setDefaults = () => {
    board.applyDrawingDefaults();
    toast(`Drawing defaults reset to "${preset.name}"`);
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
              <button key={v} className="dm-variant" title={`Alt+${VARIANTS.indexOf(v) + 1}`} onClick={() => apply(v)} style={{ background: s.fill === "transparent" ? preset.canvas : s.fill, borderColor: s.stroke, color: s.title }}>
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
        <div className="dm-row">
          <button className="dm-btn" onClick={copyStyle} title="Ctrl+Alt+C">
            <Icon name="lucide:copy" /> Copy style
          </button>
          <button className="dm-btn" onClick={pasteStyle} title="Ctrl+Alt+V">
            <Icon name="lucide:clipboard-paste" /> Paste style
          </button>
        </div>
        <p className="dm-hint">Variants: <code>Alt+1</code>…<code>Alt+7</code> recolor the selection and keep its style.</p>
        <button className="dm-btn dm-btn--wide" onClick={setDefaults}>
          <Icon name="lucide:pencil-ruler" /> Reset drawing colors & stroke
        </button>
      </Section>

      <Section title="Stroke" collapsible>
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

      <Section title="Light / dark theme" collapsible defaultOpen={false}>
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

      <ArrangeSection />
    </div>
  );
}
