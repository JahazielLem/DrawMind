/**
 * Automatic layout of an existing drawing (hand-drawn or generated).
 *
 * The scene is split into "units" that move as one: an element together with
 * the elements it is grouped with and its bound text. Arrows bound to two units
 * become graph edges. Units are laid out with dagre and arrows are re-routed;
 * group containers (dm.kind = "group") are refitted around their members.
 */
import dagre from "@dagrejs/dagre";
import type { El } from "./elements.js";

export type LayoutDirection = "TB" | "LR" | "BT" | "RL";
export interface LayoutOptions {
  direction?: LayoutDirection;
  /** gap between nodes of the same rank */
  nodesep?: number;
  /** gap between ranks */
  ranksep?: number;
  /** element ids to arrange; all elements when empty */
  ids?: Iterable<string>;
}

type Box = { x: number; y: number; width: number; height: number };

/** Route between two boxes: elbow line from facing sides (same rule the diagram builder uses). */
export function routeEdge(s: Box | El, t: Box | El, vertical: boolean, routing: "orthogonal" | "straight" | "curved" = "orthogonal") {
  const sc = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  const tc = { x: t.x + t.width / 2, y: t.y + t.height / 2 };
  let pts: [number, number][];
  let startFixed: [number, number];
  let endFixed: [number, number];
  const along = vertical ? tc.y - sc.y : tc.x - sc.x;
  const sameRank = Math.abs(along) < 10;
  const useVertical = sameRank ? !vertical : vertical;
  if (useVertical) {
    const down = tc.y >= sc.y;
    const sy = down ? s.y + s.height : s.y;
    const ty = down ? t.y : t.y + t.height;
    startFixed = [0.5, down ? 1 : 0];
    endFixed = [0.5, down ? 0 : 1];
    const mid = (sy + ty) / 2;
    pts = Math.abs(sc.x - tc.x) < 2 || routing === "straight" ? [[sc.x, sy], [tc.x, ty]] : [[sc.x, sy], [sc.x, mid], [tc.x, mid], [tc.x, ty]];
  } else {
    const right = tc.x >= sc.x;
    const sx = right ? s.x + s.width : s.x;
    const tx = right ? t.x : t.x + t.width;
    startFixed = [right ? 1 : 0, 0.5];
    endFixed = [right ? 0 : 1, 0.5];
    const mid = (sx + tx) / 2;
    pts = Math.abs(sc.y - tc.y) < 2 || routing === "straight" ? [[sx, sc.y], [tx, tc.y]] : [[sx, sc.y], [mid, sc.y], [mid, tc.y], [tx, tc.y]];
  }
  return { pts, startFixed, endFixed };
}

const bbox = (els: El[]): Box => {
  const minX = Math.min(...els.map((e) => e.x));
  const minY = Math.min(...els.map((e) => e.y));
  const maxX = Math.max(...els.map((e) => e.x + e.width));
  const maxY = Math.max(...els.map((e) => e.y + e.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};
const inside = (b: Box, outer: Box) => {
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  return cx > outer.x && cx < outer.x + outer.width && cy > outer.y && cy < outer.y + outer.height;
};
const bump = (e: El): El => ({ ...e, version: (e.version ?? 1) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() });

/** Returns the elements that changed (with bumped versions); merge them into the scene by id. */
export function layoutElements(all: readonly El[], opts: LayoutOptions = {}): El[] {
  const dir = opts.direction ?? "TB";
  const vertical = dir === "TB" || dir === "BT";
  const live = all.filter((e) => !e.isDeleted);
  const byId = new Map(live.map((e) => [e.id, e]));

  // ---- scope: the selection, expanded to whole groups and bound texts ----
  let scope: El[];
  const wanted = new Set(opts.ids ?? []);
  if (wanted.size) {
    const groups = new Set(live.filter((e) => wanted.has(e.id)).map((e) => e.groupIds?.[e.groupIds.length - 1]).filter(Boolean));
    scope = live.filter(
      (e) => wanted.has(e.id) || (e.containerId && wanted.has(e.containerId)) || (e.groupIds?.length && groups.has(e.groupIds[e.groupIds.length - 1])),
    );
  } else scope = live;
  const inScope = new Set(scope.map((e) => e.id));

  const isGroupBox = (e: El) => e.customData?.dm?.kind === "group";
  const groupBoxes = scope.filter(isGroupBox);
  const groupLabelOf = new Map<string, El[]>();
  for (const g of groupBoxes) {
    const nodeId = g.customData?.dm?.nodeId;
    const gb = bbox([g]);
    groupLabelOf.set(
      g.id,
      scope.filter(
        (e) =>
          e.type === "text" && !e.containerId && e.customData?.dm?.role === "title" &&
          ((nodeId && e.customData?.dm?.nodeId === nodeId) || (!nodeId && e.y < gb.y + 48 && inside(bbox([e]), gb))),
      ),
    );
  }
  const labelIds = new Set([...groupLabelOf.values()].flat().map((e) => e.id));

  // ---- units ----
  // the diagram title stays where it is (above the arranged area, which keeps its top-left corner)
  const isTitle = (e: El) => e.type === "text" && e.customData?.dm?.role === "title" && !e.customData?.dm?.nodeId;
  const movable = scope.filter((e) => e.type !== "arrow" && e.type !== "frame" && !e.containerId && !isGroupBox(e) && !labelIds.has(e.id) && !isTitle(e));
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    const p = parent.get(k) ?? k;
    if (p === k) return k;
    const r = find(p);
    parent.set(k, r);
    return r;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  const byGroup = new Map<string, string>();
  for (const e of movable) {
    parent.set(e.id, e.id);
    const g = e.groupIds?.[e.groupIds.length - 1];
    if (g) {
      if (byGroup.has(g)) union(e.id, byGroup.get(g)!);
      else byGroup.set(g, e.id);
    }
  }
  const units = new Map<string, El[]>();
  for (const e of movable) units.set(find(e.id), [...(units.get(find(e.id)) ?? []), e]);
  // bound texts move with their container
  for (const e of scope) if (e.containerId && byId.get(e.containerId)?.type !== "arrow" && parent.has(e.containerId)) {
    const u = find(e.containerId);
    units.get(u)!.push(e);
  }
  if (units.size < 2) return [];
  const unitOf = (id?: string) => (id && parent.has(id) ? find(id) : undefined);

  // ---- edges ----
  const arrows = live.filter((e) => e.type === "arrow" && (inScope.has(e.id) || !wanted.size));
  const edges: { arrow: El; s: string; t: string }[] = [];
  for (const a of arrows) {
    const s = unitOf(a.startBinding?.elementId);
    const t = unitOf(a.endBinding?.elementId);
    if (s && t && s !== t) edges.push({ arrow: a, s, t });
  }

  // ---- membership of group boxes (before moving) ----
  const members = new Map<string, string[]>();
  for (const g of groupBoxes) {
    const gb = bbox([g]);
    const nodeId = g.customData?.dm?.nodeId;
    // members: nodes tagged with this group (generated diagrams), or drawn inside the box
    members.set(
      g.id,
      [...units]
        .filter(([, els]) => (nodeId && els.some((e) => e.customData?.dm?.group === nodeId)) || inside(bbox(els), gb))
        .map(([u]) => u),
    );
  }

  // ---- dagre ----
  const g = new dagre.graphlib.Graph({ multigraph: true, compound: true });
  g.setGraph({ rankdir: dir, nodesep: opts.nodesep ?? 60, ranksep: opts.ranksep ?? 90, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  const unitBox = new Map([...units].map(([u, els]) => [u, bbox(els)]));
  for (const [u, b] of unitBox) g.setNode(u, { width: b.width, height: b.height });
  // keep units of one group box together
  for (const [gid, us] of members) {
    if (us.length < 2) continue;
    g.setNode(`group:${gid}`, { paddingTop: 40 });
    for (const u of us) if (!g.parent(u)) g.setParent(u, `group:${gid}`);
  }
  edges.forEach((e, i) => g.setEdge(e.s, e.t, {}, `e${i}`));
  dagre.layout(g);

  const before = bbox([...unitBox.values()].map((b) => ({ ...b }) as El));
  const placed = new Map<string, Box>();
  for (const [u, b] of unitBox) {
    const n = g.node(u) as any;
    placed.set(u, { x: n.x - b.width / 2, y: n.y - b.height / 2, width: b.width, height: b.height });
  }
  const after = bbox([...placed.values()] as El[]);
  // keep the drawing where it was (top-left of the arranged area)
  const ox = before.x - after.x;
  const oy = before.y - after.y;

  const changed = new Map<string, El>();
  for (const [u, els] of units) {
    const from = unitBox.get(u)!;
    const to = placed.get(u)!;
    const dx = to.x + ox - from.x;
    const dy = to.y + oy - from.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    for (const e of els) changed.set(e.id, bump({ ...e, x: e.x + dx, y: e.y + dy }));
  }
  const current = (id: string) => changed.get(id) ?? byId.get(id);

  // ---- group boxes refit around their members ----
  for (const gEl of groupBoxes) {
    const us = members.get(gEl.id) ?? [];
    if (!us.length) continue;
    const els = us.flatMap((u) => units.get(u)!.map((e) => current(e.id)!));
    const b = bbox(els);
    const labels = groupLabelOf.get(gEl.id) ?? [];
    const pad = 28;
    const top = labels.length ? 34 : 0;
    const nx = b.x - pad;
    const ny = b.y - pad - top;
    changed.set(gEl.id, bump({ ...gEl, x: nx, y: ny, width: b.width + pad * 2, height: b.height + pad * 2 + top }));
    for (const l of labels) changed.set(l.id, bump({ ...l, x: nx + (l.x - gEl.x), y: ny + (l.y - gEl.y) }));
  }

  // ---- re-route arrows ----
  for (const { arrow: a } of edges) {
    const s = current(a.startBinding.elementId)!;
    const t = current(a.endBinding.elementId)!;
    const routing = a.elbowed ? "orthogonal" : a.roundness ? "curved" : a.points?.length > 2 ? "orthogonal" : "straight";
    const r = routeEdge(s, t, vertical, routing === "curved" ? "straight" : routing);
    const [x0, y0] = r.pts[0];
    const rel = r.pts.map(([x, y]) => [x - x0, y - y0]);
    const xs = rel.map((p) => p[0]);
    const ys = rel.map((p) => p[1]);
    const elbowed = !!a.elbowed && rel.length === 4;
    const next: El = {
      ...a,
      x: x0,
      y: y0,
      points: rel,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
      elbowed,
      startBinding: { ...a.startBinding, ...(elbowed ? { fixedPoint: r.startFixed } : {}) },
      endBinding: { ...a.endBinding, ...(elbowed ? { fixedPoint: r.endFixed } : {}) },
      ...(elbowed ? { fixedSegments: null } : {}),
    };
    changed.set(a.id, bump(next));
    // arrow label: middle of the route
    const label = live.find((e) => e.containerId === a.id);
    if (label) {
      const i = Math.floor((r.pts.length - 1) / 2);
      const [ax, ay] = r.pts[i];
      const [bx, by] = r.pts[i + 1] ?? r.pts[i];
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      changed.set(label.id, bump({ ...label, x: mx - label.width / 2, y: my - label.height / 2 }));
    }
  }
  return [...changed.values()];
}
