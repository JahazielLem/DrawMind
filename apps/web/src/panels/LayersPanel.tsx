import { useState } from "react";
import { askConfirm } from "../dialog";
import { CaptureUpdateAction } from "../editor";
import { board } from "../board";
import type { Layer } from "../engine";
import { Icon, toast } from "../ui";
import { useBoard } from "../App";

const layerId = () => `layer_${Math.random().toString(36).slice(2, 8)}`;

export function LayersPanel() {
  const state = useBoard();
  const [editing, setEditing] = useState<string | null>(null);
  // displayed top-most first
  const layers = [...state.layers].reverse();
  const count = (id: string) =>
    (board.api?.getSceneElements() ?? []).filter((e: any) => (e.customData?.dm?.layer ?? "base") === id && !e.containerId).length;

  const update = (id: string, patch: Partial<Layer>, reorder = false) =>
    board.setLayers(state.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)), state.activeLayer, { reorder });

  const add = () => {
    const l: Layer = { id: layerId(), name: `Layer ${state.layers.length + 1}`, opacity: 100, visible: true, locked: false };
    board.setLayers([...state.layers, l], l.id);
  };

  const remove = async (id: string) => {
    if (id === "base") return;
    const ids = new Set((board.api?.getSceneElements() ?? []).filter((e: any) => e.customData?.dm?.layer === id).map((e: any) => e.id));
    if (ids.size && !(await askConfirm({ title: "Delete layer?", message: `Its ${ids.size} elements move to "Base".`, ok: "Delete layer", danger: true }))) return;
    board.updateCanonical(ids, (c) => ({ ...c, customData: { ...c.customData, dm: { ...c.customData?.dm, layer: undefined } } }), false);
    const rest = state.layers.filter((l) => l.id !== id);
    board.setLayers(rest, state.activeLayer === id ? "base" : state.activeLayer, { reorder: true });
  };

  const move = (id: string, dir: 1 | -1) => {
    const i = state.layers.findIndex((l) => l.id === id);
    const j = i + dir;
    if (j < 0 || j >= state.layers.length) return;
    const next = [...state.layers];
    [next[i], next[j]] = [next[j], next[i]];
    board.setLayers(next, state.activeLayer, { reorder: true });
  };

  const moveSelection = (id: string) => {
    const sel = board.selectedIds();
    if (!sel.size) return toast("Select elements first");
    const els = (board.api?.getSceneElements() ?? []) as any[];
    const groups = new Set(els.filter((e) => sel.has(e.id)).flatMap((e) => e.groupIds ?? []));
    const ids = new Set(
      els.filter((e) => sel.has(e.id) || (e.containerId && sel.has(e.containerId)) || e.groupIds?.some((g: string) => groups.has(g))).map((e) => e.id),
    );
    board.updateCanonical(ids, (c) => ({ ...c, customData: { ...c.customData, dm: { ...c.customData?.dm, layer: id === "base" ? undefined : id } } }));
    board.setLayers(state.layers, state.activeLayer, { reorder: true });
  };

  const selectLayer = (id: string) => {
    const ids: Record<string, true> = {};
    for (const e of (board.api?.getSceneElements() ?? []) as any[]) if ((e.customData?.dm?.layer ?? "base") === id && !e.containerId) ids[e.id] = true;
    board.api?.updateScene({ appState: { selectedElementIds: ids } as any, captureUpdate: CaptureUpdateAction.NEVER });
  };

  return (
    <div className="dm-panel">
      <div className="dm-row dm-row--between">
        <span className="dm-hint">New elements go to the active layer.</span>
        <button className="dm-btn" onClick={add}>
          <Icon name="lucide:plus" /> Layer
        </button>
      </div>
      <ul className="dm-layers">
        {layers.map((l) => (
          <li key={l.id} className={`dm-layer ${state.activeLayer === l.id ? "is-active" : ""}`} onClick={() => board.setActiveLayer(l.id)}>
            <div className="dm-layer__row">
              <button className="dm-btn dm-btn--icon" title={l.visible ? "Hide" : "Show"} onClick={(e) => (e.stopPropagation(), update(l.id, { visible: !l.visible }))}>
                <Icon name={l.visible ? "lucide:eye" : "lucide:eye-off"} />
              </button>
              <button className="dm-btn dm-btn--icon" title={l.locked ? "Unlock" : "Lock"} onClick={(e) => (e.stopPropagation(), update(l.id, { locked: !l.locked }))}>
                <Icon name={l.locked ? "lucide:lock" : "lucide:lock-open"} />
              </button>
              {editing === l.id ? (
                <input
                  autoFocus
                  defaultValue={l.name}
                  onBlur={(e) => (update(l.id, { name: e.target.value || l.name }), setEditing(null))}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                />
              ) : (
                <span className="dm-layer__name" onDoubleClick={() => setEditing(l.id)} title="Double-click to rename">
                  {l.name} <small>({count(l.id)})</small>
                </span>
              )}
              <button className="dm-btn dm-btn--icon" title="Move up" onClick={(e) => (e.stopPropagation(), move(l.id, 1))}>
                <Icon name="lucide:chevron-up" />
              </button>
              <button className="dm-btn dm-btn--icon" title="Move down" onClick={(e) => (e.stopPropagation(), move(l.id, -1))}>
                <Icon name="lucide:chevron-down" />
              </button>
            </div>
            <div className="dm-layer__row">
              <Icon name="lucide:blend" />
              <input
                type="range"
                min={0}
                max={100}
                value={l.opacity}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => update(l.id, { opacity: Number(e.target.value) })}
                title="Layer opacity"
              />
              <span className="dm-layer__pct">{l.opacity}%</span>
            </div>
            <div className="dm-layer__row dm-layer__actions">
              <button className="dm-btn dm-btn--small" onClick={(e) => (e.stopPropagation(), moveSelection(l.id))}>Move selection here</button>
              <button className="dm-btn dm-btn--small" onClick={(e) => (e.stopPropagation(), selectLayer(l.id))}>Select</button>
              {l.id !== "base" && (
                <button className="dm-btn dm-btn--small dm-btn--danger" onClick={(e) => (e.stopPropagation(), remove(l.id))}>
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
