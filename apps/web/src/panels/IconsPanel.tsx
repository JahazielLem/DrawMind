import { useEffect, useState } from "react";
import { getPreset, iconFileId, image } from "@drawmind/core";
import { api, iconUrl } from "../api";
import { board } from "../board";
import { Icon, Section, toast, useDebounced } from "../ui";
import { useBoard } from "../App";

type Mode = "icon" | "tile" | "card";

export function currentStyle() {
  return board.state.style;
}

async function svgFile(name: string, color: string) {
  const [set, icon] = name.split(":");
  const svg = await fetch(`/api/icons/${set}/${icon}.svg?color=${encodeURIComponent(color)}&size=96`).then((r) => r.text());
  return { id: iconFileId(name, color), mimeType: "image/svg+xml", dataURL: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`, created: Date.now() };
}

export function IconsPanel() {
  const state = useBoard();
  const [q, setQ] = useState("");
  const [set, setSet] = useState("");
  const [sets, setSets] = useState<{ prefix: string; name: string; total: number; palette: boolean }[]>([]);
  const [items, setItems] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [mode, setMode] = useState<Mode>("icon");
  const [size, setSize] = useState(48);
  const preset = getPreset(state.style);
  // icons follow the selected style until the user picks another color
  const [color, setColor] = useState(() => localStorage.getItem(`dm-icon-color:${state.style}`) ?? preset.variants.primary.icon);
  const [lock, setLock] = useState(preset.lockColors);
  useEffect(() => {
    setColor(localStorage.getItem(`dm-icon-color:${state.style}`) ?? preset.variants.primary.icon);
    setLock(preset.lockColors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.style]);
  const dq = useDebounced(q, 200);

  useEffect(() => {
    api("/api/icons/sets").then(setSets).catch(() => {});
  }, []);
  const pickColor = (c: string) => {
    setColor(c);
    localStorage.setItem(`dm-icon-color:${state.style}`, c);
  };
  useEffect(() => {
    const params = new URLSearchParams({ q: dq, set, limit: "180" });
    api(`/api/icons/search?${params}`).then((r) => {
      setItems(r.items);
      setTotal(r.total);
    });
  }, [dq, set]);

  const more = async () => {
    const params = new URLSearchParams({ q: dq, set, limit: "180", offset: String(items.length) });
    const r = await api(`/api/icons/search?${params}`);
    setItems((it) => [...it, ...r.items]);
  };

  const insert = async (name: string) => {
    try {
      if (mode === "icon") {
        const file = await svgFile(name, color);
        const el = image(file.id, 0, 0, size, size, { kind: "icon", icon: { name, color }, ...(lock ? { lock: true } : {}) });
        board.insert([el], { [file.id]: file });
      } else {
        const label = name.split(":")[1].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        await board.insertSpec(
          { nodes: [{ id: "n", label, sublabel: mode === "card" ? "Description" : undefined, icon: name, shape: mode === "tile" ? "icon" : "card", variant: mode === "card" ? "primary" : "default" }], edges: [] },
          { style: state.style },
        );
      }
    } catch (e) {
      toast(`Could not insert: ${(e as Error).message}`);
    }
  };

  const recolorSelected = async () => {
    const ids = board.selectedIds();
    const els = (board.api?.getSceneElements() ?? []).filter((e: any) => ids.has(e.id) && e.customData?.dm?.icon);
    if (!els.length) return toast("Select icons inserted from DrawMind");
    const files: any[] = [];
    for (const e of els as any[]) files.push(await svgFile(e.customData.dm.icon.name, color));
    board.api?.addFiles(files);
    board.updateCanonical(new Set(els.map((e) => e.id)), (c) => ({
      ...c,
      fileId: iconFileId(c.customData.dm.icon.name, color),
      customData: { ...c.customData, dm: { ...c.customData.dm, icon: { ...c.customData.dm.icon, color } } },
    }));
  };

  const swatches = [...new Set([preset.variants.primary.icon, preset.variants.accent.icon, preset.variants.default.icon, "#1e1e1e", "#1971c2", "#e8590c", "#2f9e44", "#e03131", "#6741d9", "#ffffff"])];

  return (
    <div className="dm-panel">
      <div className="dm-search">
        <Icon name="lucide:search" />
        <input autoFocus placeholder={`Search ${sets.reduce((a, s) => a + s.total, 0).toLocaleString()} icons…`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="dm-chips">
        <button className={`dm-chip ${set === "" ? "is-active" : ""}`} onClick={() => setSet("")}>All</button>
        {sets.map((s) => (
          <button key={s.prefix} className={`dm-chip ${set === s.prefix ? "is-active" : ""}`} onClick={() => setSet(s.prefix)} title={`${s.total} icons`}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="dm-row">
        <div className="dm-seg">
          {(["icon", "tile", "card"] as Mode[]).map((m) => (
            <button key={m} className={mode === m ? "is-active" : ""} onClick={() => setMode(m)}>
              {m === "icon" ? "Icon" : m === "tile" ? "Tile" : "Card"}
            </button>
          ))}
        </div>
        {mode === "icon" && (
          <select value={size} onChange={(e) => setSize(Number(e.target.value))} title="Size">
            {[24, 32, 48, 64, 96, 128].map((s) => (
              <option key={s} value={s}>{s}px</option>
            ))}
          </select>
        )}
      </div>
      {mode === "icon" ? (
        <div className="dm-row dm-swatches">
          {swatches.map((c) => (
            <button key={c} className={`dm-swatch ${c === color ? "is-active" : ""}`} style={{ background: c }} onClick={() => pickColor(c)} title={c} />
          ))}
          <input type="color" value={color.length === 7 ? color : "#000000"} onChange={(e) => pickColor(e.target.value)} title="Custom color" />
          <label className="dm-check" title="Keep the same color in light and dark theme">
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> fixed
          </label>
        </div>
      ) : (
        <p className="dm-hint">Uses the "{preset.name}" style (change it in the Styles tab).</p>
      )}
      <div className="dm-icon-grid">
        {items.map((id) => (
          <button key={id} className="dm-icon-cell" title={id} onClick={() => insert(id)}>
            <img loading="lazy" src={iconUrl(id, state.dark ? "#e6edf3" : "#1e1e1e", 32)} alt={id} />
          </button>
        ))}
      </div>
      <div className="dm-row dm-row--between">
        <span className="dm-hint">{items.length} / {total.toLocaleString()}</span>
        {items.length < total && <button className="dm-btn" onClick={more}>Load more</button>}
      </div>
      <Section title="Selection">
        <button className="dm-btn" onClick={recolorSelected}>
          <Icon name="lucide:paint-bucket" /> Recolor selected icons
        </button>
      </Section>
    </div>
  );
}
