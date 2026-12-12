/**
 * Element-level diff between two versions of a scene (a saved version or a git
 * commit vs. the current drawing). Bound texts are folded into their container,
 * so editing a card's title shows up as "text changed" on the card.
 */
import type { El } from "./elements.js";

export type ChangeKind = "added" | "removed" | "modified";
export type ChangeAspect = "moved" | "resized" | "text" | "style" | "shape";

export interface SceneChange {
  id: string;
  kind: ChangeKind;
  aspects: ChangeAspect[];
  /** short human label: the element's text, or its type */
  label: string;
  type: string;
  /** box in the new scene (or the old one for removed elements) */
  box: { x: number; y: number; width: number; height: number };
  /** where it was, for moved / resized elements */
  oldBox?: { x: number; y: number; width: number; height: number };
}

export interface SceneDiff {
  changes: SceneChange[];
  counts: Record<ChangeKind, number>;
}

const STYLE_KEYS = ["strokeColor", "backgroundColor", "fillStyle", "strokeWidth", "strokeStyle", "roughness", "opacity", "fontFamily", "fontSize", "roundness"];

const box = (e: El) => ({ x: e.x, y: e.y, width: e.width, height: e.height });
const near = (a: number, b: number) => Math.abs(a - b) < 1;

function textOf(e: El, texts: Map<string, El>) {
  if (e.type === "text") return e.text as string;
  const bound = texts.get(e.id);
  return bound?.text as string | undefined;
}

export function diffScenes(oldEls: readonly El[], newEls: readonly El[]): SceneDiff {
  const live = (els: readonly El[]) => els.filter((e) => !e.isDeleted);
  const oldLive = live(oldEls);
  const newLive = live(newEls);
  // bound texts of containers (arrow labels too)
  const bound = (els: El[]) => new Map(els.filter((e) => e.containerId).map((e) => [e.containerId as string, e]));
  const oldTexts = bound(oldLive);
  const newTexts = bound(newLive);
  const top = (els: El[]) => els.filter((e) => !e.containerId);
  const oldMap = new Map(top(oldLive).map((e) => [e.id, e]));
  const newMap = new Map(top(newLive).map((e) => [e.id, e]));

  const label = (e: El, texts: Map<string, El>) => {
    const t = textOf(e, texts);
    if (t) return t.replace(/\s+/g, " ").slice(0, 40);
    if (e.customData?.dm?.icon?.name) return e.customData.dm.icon.name;
    return e.type;
  };

  const changes: SceneChange[] = [];
  for (const [id, n] of newMap) {
    const o = oldMap.get(id);
    if (!o) {
      changes.push({ id, kind: "added", aspects: [], label: label(n, newTexts), type: n.type, box: box(n) });
      continue;
    }
    const aspects: ChangeAspect[] = [];
    if (!near(o.x, n.x) || !near(o.y, n.y)) aspects.push("moved");
    if (!near(o.width, n.width) || !near(o.height, n.height)) aspects.push("resized");
    if ((textOf(o, oldTexts) ?? "") !== (textOf(n, newTexts) ?? "")) aspects.push("text");
    if (STYLE_KEYS.some((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k])) || o.customData?.dm?.variant !== n.customData?.dm?.variant || o.fileId !== n.fileId)
      aspects.push("style");
    if (o.type !== n.type || ((n.type === "arrow" || n.type === "line") && JSON.stringify(o.points) !== JSON.stringify(n.points) && !aspects.includes("moved")))
      aspects.push("shape");
    // arrows follow the shapes they connect: only report them when they changed on their own
    if (n.type === "arrow" && aspects.every((a) => a === "moved" || a === "resized" || a === "shape")) {
      const ends = [n.startBinding?.elementId, n.endBinding?.elementId].filter(Boolean);
      const endsMoved = ends.some((eid) => {
        const a = oldMap.get(eid);
        const b = newMap.get(eid);
        return a && b && (!near(a.x, b.x) || !near(a.y, b.y) || !near(a.width, b.width) || !near(a.height, b.height));
      });
      if (endsMoved) continue;
    }
    if (aspects.length) {
      changes.push({
        id,
        kind: "modified",
        aspects,
        label: label(n, newTexts),
        type: n.type,
        box: box(n),
        ...(aspects.includes("moved") || aspects.includes("resized") ? { oldBox: box(o) } : {}),
      });
    }
  }
  for (const [id, o] of oldMap) {
    if (!newMap.has(id)) changes.push({ id, kind: "removed", aspects: [], label: label(o, oldTexts), type: o.type, box: box(o) });
  }
  // one entry per grouped object (a card is a box + texts + icon)
  const groupOf = (id: string) => {
    const e = newMap.get(id) ?? oldMap.get(id);
    return e?.groupIds?.length ? e.groupIds[e.groupIds.length - 1] : null;
  };
  const folded = new Map<string, SceneChange>();
  const textLabel = new Set<string>();
  for (const c of changes) {
    const g = groupOf(c.id);
    const key = `${c.kind}:${g ?? c.id}`;
    const prev = folded.get(key);
    if (!prev) {
      folded.set(key, { ...c });
      if (c.type === "text") textLabel.add(key);
      continue;
    }
    prev.aspects = [...new Set([...prev.aspects, ...c.aspects])];
    prev.box = union(prev.box, c.box);
    if (c.oldBox) prev.oldBox = prev.oldBox ? union(prev.oldBox, c.oldBox) : c.oldBox;
    // prefer the card title (a text) over an icon name or a type name
    if (c.type === "text" && !textLabel.has(key)) {
      prev.label = c.label;
      textLabel.add(key);
    } else if (prev.label === prev.type && c.label !== c.type) prev.label = c.label;
    if (c.type === "rectangle" || c.type === "ellipse" || c.type === "diamond") prev.id = c.id;
  }
  const out = [...folded.values()];
  const counts = { added: 0, removed: 0, modified: 0 } as Record<ChangeKind, number>;
  for (const c of out) counts[c.kind]++;
  return { changes: out, counts };
}

function union(a: SceneChange["box"], b: SceneChange["box"]) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}
