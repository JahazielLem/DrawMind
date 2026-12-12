/**
 * Visual comparison of the current drawing with a saved version or a git commit.
 * Changes are drawn as an HTML overlay that follows the canvas scroll and zoom;
 * nothing is written to the scene.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { diffScenes, type SceneChange, type SceneDiff } from "@drawmind/core";
import { board } from "./board";
import { Icon, toast } from "./ui";

interface DiffState {
  label: string;
  diff: SceneDiff;
  /** elements of the old scene (canonical), used to show removed ones */
  old: any[];
}

let current: DiffState | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const diffStore = {
  get: () => current,
  subscribe(f: () => void) {
    subs.add(f);
    return () => subs.delete(f);
  },
};
export const useDiff = () => useSyncExternalStore(diffStore.subscribe, diffStore.get);

/** Compare the current drawing with an older scene (canonical elements). */
export function startDiff(label: string, oldElements: any[]) {
  const now = board.canonicalElements();
  const diff = diffScenes(oldElements, now);
  current = { label, diff, old: oldElements };
  emit();
  const { added, removed, modified } = diff.counts;
  if (!added && !removed && !modified) toast("No differences");
  return diff;
}
export function stopDiff() {
  current = null;
  emit();
}

/** Recompute against the same old scene (after edits). */
function refresh() {
  if (current) startDiff(current.label, current.old);
}

const KIND_LABEL = { added: "Added", removed: "Removed", modified: "Changed" } as const;
const KIND_COLOR = { added: "#16a34a", removed: "#dc2626", modified: "#d97706" } as const;

export function describe(c: SceneChange) {
  return c.kind === "modified" ? c.aspects.join(", ") : KIND_LABEL[c.kind].toLowerCase();
}
export { KIND_COLOR };

/** Select a changed element and scroll to it (removed ones: scroll to where it was). */
export function focusChange(c: SceneChange) {
  const api = board.api;
  if (!api) return;
  const el = api.getSceneElements().find((e: any) => e.id === c.id);
  if (el) {
    api.updateScene({ appState: { selectedElementIds: { [c.id]: true } } as any });
    api.scrollToContent(el as any, { animate: true });
  } else {
    const s = api.getAppState() as any;
    const z = s.zoom.value;
    api.updateScene({
      appState: { scrollX: -(c.box.x + c.box.width / 2) + s.width / 2 / z, scrollY: -(c.box.y + c.box.height / 2) + s.height / 2 / z } as any,
    });
  }
}

/** Overlay with boxes around changes plus a summary bar. */
export function DiffOverlay() {
  const d = useDiff();
  const [, force] = useState(0);
  const view = useRef({ x: 0, y: 0, z: 1, left: 0, top: 0 });

  // follow scroll / zoom
  useEffect(() => {
    if (!d) return;
    let raf = 0;
    const tick = () => {
      const s = board.api?.getAppState() as any;
      if (s) {
        const v = view.current;
        const next = { x: s.scrollX, y: s.scrollY, z: s.zoom.value, left: s.offsetLeft ?? 0, top: s.offsetTop ?? 0 };
        if (next.x !== v.x || next.y !== v.y || next.z !== v.z) {
          view.current = next;
          force((n) => n + 1);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [d]);

  if (!d) return null;
  const { x, y, z } = view.current;
  const pos = (b: SceneChange["box"]) => ({ left: (b.x + x) * z - 6, top: (b.y + y) * z - 6, width: b.width * z + 12, height: b.height * z + 12 });
  const { added, removed, modified } = d.diff.counts;

  return (
    <>
      <div className="dm-diff-layer">
        {d.diff.changes.map((c) => (
          <div key={`${c.kind}:${c.id}`}>
            {c.oldBox && c.aspects.includes("moved") && <div className="dm-diff-box dm-diff-box--old" style={pos(c.oldBox)} />}
            <div className={`dm-diff-box dm-diff-box--${c.kind}`} style={pos(c.box)} title={`${c.label}: ${describe(c)}`}>
              <span>{c.kind === "modified" ? describe(c) : KIND_LABEL[c.kind]}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="dm-diff-bar">
        <Icon name="lucide:git-compare" />
        <span>
          vs <strong>{d.label}</strong>: <b className="add">+{added}</b> <b className="mod">~{modified}</b> <b className="del">−{removed}</b>
        </span>
        <button className="dm-btn dm-btn--small" onClick={refresh} title="Recompute after editing">
          <Icon name="lucide:refresh-cw" />
        </button>
        <button className="dm-btn dm-btn--small" onClick={stopDiff}>
          Close
        </button>
      </div>
    </>
  );
}
