import dagre from "@dagrejs/dagre";
import type { DiagramSpec, DiagramNode } from "./spec.js";
import { getPreset, type StylePreset, type Variant } from "./styles.js";
import { arrow, boundText, image, measureText, randomId, shape, text, type DmData, type El } from "./elements.js";
import { makeIconFile, type BinaryFileData, type IconResolver } from "./icons.js";

export interface BuildOptions {
  style?: string;
  origin?: { x: number; y: number };
  icons?: IconResolver;
}

export interface BuildResult {
  elements: El[];
  files: Record<string, BinaryFileData>;
  bounds: { x: number; y: number; width: number; height: number };
  preset: StylePreset;
}

interface NodeBox {
  node: DiagramNode;
  width: number;
  height: number;
  kind: "simple" | "card" | "icon" | "text";
}

const TITLE = 20;
const SUB = 16;
const DETAIL = 13;
const ICON = 30;

function sizeNode(node: DiagramNode, p: StylePreset): NodeBox {
  const f = p.fontFamily;
  const shapeName = node.shape ?? (node.sublabel || node.detail || node.icon ? "card" : "box");
  if (shapeName === "text") {
    const m = measureText(node.label, TITLE, f);
    return { node, width: m.width, height: m.height, kind: "text" };
  }
  if (shapeName === "icon") {
    const m = measureText(node.label || " ", 14, f);
    return { node, width: node.width ?? Math.max(64, m.width), height: node.height ?? 64 + (node.label ? 8 + m.height : 0), kind: "icon" };
  }
  const isCard = shapeName === "card" || !!(node.sublabel || node.detail || node.icon);
  if (!isCard) {
    const m = measureText(node.label, 18, f);
    let w = m.width + 48;
    let h = Math.max(60, m.height + 32);
    if (shapeName === "ellipse") { w *= 1.35; h *= 1.3; }
    if (shapeName === "diamond") { w *= 1.6; h = Math.max(h * 1.6, 96); }
    if (shapeName === "pill") w += 24;
    return { node, width: node.width ?? Math.max(w, 140), height: node.height ?? h, kind: "simple" };
  }
  const widths = [measureText(node.label, TITLE, f).width];
  let h = 24 + TITLE * 1.25;
  if (node.icon) h += ICON + 10;
  if (node.sublabel) { widths.push(measureText(node.sublabel, SUB, f).width); h += 6 + SUB * 1.25; }
  if (node.detail) { widths.push(measureText(node.detail, DETAIL, f).width); h += 6 + DETAIL * 1.25; }
  h += 20;
  return { node, width: node.width ?? Math.max(200, Math.max(...widths) + 56), height: node.height ?? h, kind: "card" };
}

function dm(p: StylePreset, extra: DmData, stroke: string, bg: string): DmData {
  return { preset: p.id, ...extra, ...(p.lockColors ? { lock: true, trueColors: { stroke, bg } } : {}) };
}

export function buildDiagram(spec: DiagramSpec, opts: BuildOptions = {}): BuildResult {
  // an explicitly chosen style (UI selection, tool argument) wins over one written in the spec
  const p = getPreset(opts.style ?? spec.style);
  const dir = spec.direction ?? "TB";
  const routing = spec.edgeRouting ?? "orthogonal";
  const boxes = new Map<string, NodeBox>();
  for (const n of spec.nodes) boxes.set(n.id, sizeNode(n, p));

  // ---------- layout ----------
  const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  g.setGraph({ rankdir: dir, nodesep: 60, ranksep: 90, edgesep: 30, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  const groupIds = new Set((spec.groups ?? []).map((gr) => gr.id));
  for (const n of spec.nodes) if (n.group) groupIds.add(n.group);
  for (const gid of groupIds) g.setNode(`group:${gid}`, { paddingTop: 40 });
  for (const [id, b] of boxes) {
    g.setNode(id, { width: b.width, height: b.height });
    if (b.node.group) g.setParent(id, `group:${b.node.group}`);
  }
  spec.edges.forEach((e, i) => {
    if (boxes.has(e.from) && boxes.has(e.to)) {
      const label = e.label ? measureText(e.label, 14, p.fontFamily) : null;
      g.setEdge(e.from, e.to, label ? { width: label.width + 8, height: label.height, labelpos: "c" } : {}, `e${i}`);
    }
  });
  dagre.layout(g);

  const ox = opts.origin?.x ?? 0;
  const oy = opts.origin?.y ?? 0;
  const elements: El[] = [];
  const files: Record<string, BinaryFileData> = {};
  const containers = new Map<string, El>();
  const nodeEls: El[] = [];

  const addIcon = (name: string, color: string, x: number, y: number, size: number, groupId: string, nodeId: string) => {
    if (!opts.icons) return;
    const file = makeIconFile(name, opts.icons, color);
    if (!file) return;
    files[file.id] = file;
    const el = image(file.id, x, y, size, size, dm(p, { kind: "icon", nodeId, icon: { name, color } }, "transparent", "transparent"));
    if (p.lockColors && el.customData?.dm) el.customData.dm.icon = { name, color };
    el.groupIds = [groupId];
    nodeEls.push(el);
  };

  // ---------- nodes ----------
  for (const [id, b] of boxes) {
    const pos = g.node(id);
    const x = ox + pos.x - b.width / 2;
    const y = oy + pos.y - b.height / 2;
    const v = p.variants[(b.node.variant as Variant) ?? "default"] ?? p.variants.default;
    const gid = randomId();
    const common = {
      strokeColor: v.stroke,
      backgroundColor: v.fill,
      fillStyle: p.fillStyle,
      strokeWidth: v.strokeWidth ?? p.strokeWidth,
      strokeStyle: v.strokeStyle ?? "solid",
      roughness: p.roughness,
    } as const;
    const txt = (color: string, role: DmData["role"]) => ({
      fontFamily: p.fontFamily,
      color,
      roughness: p.roughness,
      dm: dm(p, { kind: "label", nodeId: id, role, variant: b.node.variant }, color, "transparent"),
    });

    if (b.kind === "text") {
      const t = text(b.node.label, x, y, { ...txt(v.title, "title"), fontSize: TITLE, align: "left" });
      t.customData.dm.kind = "node";
      containers.set(id, t);
      nodeEls.push(t);
      continue;
    }

    const shapeType = b.node.shape === "ellipse" ? "ellipse" : b.node.shape === "diamond" ? "diamond" : "rectangle";
    const boxH = b.kind === "icon" ? 64 : b.height;
    const boxW = b.kind === "icon" ? 64 : b.width;
    const bx = b.kind === "icon" ? x + (b.width - 64) / 2 : x;
    const container = shape(shapeType, bx, y, boxW, boxH, common, p.rounded || b.node.shape === "pill",
      dm(p, { kind: "node", nodeId: id, role: "shape", variant: b.node.variant }, v.stroke, v.fill));
    if (b.node.shape === "pill") container.roundness = { type: 3, value: boxH / 2 };
    containers.set(id, container);
    nodeEls.push(container);

    if (b.kind === "simple") {
      const t = boundText(container, b.node.label, { ...txt(v.title, "title"), fontSize: 18 });
      nodeEls.push(t);
      continue;
    }
    container.groupIds = [gid];
    const cx = x + b.width / 2;
    if (b.kind === "icon") {
      if (b.node.icon) addIcon(b.node.icon, v.icon, bx + 17, y + 17, 30, gid, id);
      if (b.node.label) {
        const t = text(b.node.label, x - 20, y + 72, { ...txt(v.subtitle, "title"), fontSize: 14, width: b.width + 40, align: "center" });
        t.groupIds = [gid];
        nodeEls.push(t);
      }
      continue;
    }
    // card
    let cy = y + 20;
    if (b.node.icon) {
      addIcon(b.node.icon, v.icon, cx - ICON / 2, cy, ICON, gid, id);
      cy += ICON + 10;
    }
    const lines: [string | undefined, number, string, DmData["role"]][] = [
      [b.node.label, TITLE, v.title, "title"],
      [b.node.sublabel, SUB, v.subtitle, "subtitle"],
      [b.node.detail, DETAIL, v.detail, "detail"],
    ];
    let first = true;
    for (const [content, size, color, role] of lines) {
      if (!content) continue;
      if (!first) cy += 6;
      const t = text(content, x + 8, cy, { ...txt(color, role), fontSize: size, width: b.width - 16, align: "center" });
      t.groupIds = [gid];
      nodeEls.push(t);
      cy += size * 1.25;
      first = false;
    }
  }

  // ---------- groups (containers behind nodes) ----------
  const groupEls: El[] = [];
  const groupMeta = new Map((spec.groups ?? []).map((gr) => [gr.id, gr]));
  for (const gidName of groupIds) {
    const members = spec.nodes.filter((n) => n.group === gidName).map((n) => containers.get(n.id)!).filter(Boolean);
    if (!members.length) continue;
    const meta = groupMeta.get(gidName);
    const pad = 28;
    const minX = Math.min(...members.map((m) => m.x)) - pad;
    const minY = Math.min(...members.map((m) => m.y)) - pad - (meta?.label ? 34 : 0);
    const maxX = Math.max(...members.map((m) => m.x + m.width)) + pad;
    const maxY = Math.max(...members.map((m) => m.y + m.height)) + pad;
    const v = meta?.variant ? p.variants[meta.variant as Variant] : null;
    const stroke = v?.stroke ?? p.group.stroke;
    const fill = v ? v.fill : p.group.fill;
    const rect = shape("rectangle", minX, minY, maxX - minX, maxY - minY, {
      strokeColor: stroke,
      backgroundColor: fill,
      fillStyle: p.fillStyle,
      strokeWidth: p.strokeWidth,
      strokeStyle: p.group.strokeStyle,
      roughness: p.roughness,
    }, p.rounded, dm(p, { kind: "group", nodeId: gidName }, stroke, fill));
    groupEls.push(rect);
    if (meta?.label) {
      const label = text(meta.label + (meta.sublabel ? `  ·  ${meta.sublabel}` : ""), minX + 16, minY + 12, {
        fontSize: 16,
        fontFamily: p.fontFamily,
        color: v?.title ?? p.group.label,
        align: "left",
        roughness: p.roughness,
        dm: dm(p, { kind: "label", nodeId: gidName, role: "title" }, v?.title ?? p.group.label, "transparent"),
      });
      groupEls.push(label);
    }
  }

  // ---------- edges ----------
  const edgeEls: El[] = [];
  const vertical = dir === "TB" || dir === "BT";
  spec.edges.forEach((e, i) => {
    const s = containers.get(e.from);
    const t = containers.get(e.to);
    if (!s || !t) return;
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
    if (routing === "curved") {
      const de = g.edge({ v: e.from, w: e.to, name: `e${i}` }) as any;
      if (de?.points?.length >= 3) {
        const inner = de.points.slice(1, -1).map((pt: any) => [ox + pt.x, oy + pt.y] as [number, number]);
        pts = [pts[0], ...inner, pts[pts.length - 1]];
      }
    }
    const stroke = p.edge.stroke;
    const a = arrow(pts, {
      strokeColor: stroke,
      backgroundColor: "transparent",
      strokeWidth: p.edge.strokeWidth,
      strokeStyle: e.style ?? p.edge.style,
      roughness: p.roughness,
    }, {
      start: s.type === "text" ? null : s,
      end: t.type === "text" ? null : t,
      startHead: e.arrow === "both" ? "arrow" : null,
      endHead: e.arrow === "none" ? null : "arrow",
      elbowed: routing === "orthogonal" && pts.length === 4,
      curved: routing === "curved",
      startFixed,
      endFixed,
      dm: dm(p, { kind: "edge" }, stroke, "transparent"),
    });
    edgeEls.push(a);
    if (e.label) {
      edgeEls.push(boundText(a, e.label, {
        fontSize: 14,
        fontFamily: p.fontFamily,
        color: p.edge.label,
        roughness: p.roughness,
        dm: dm(p, { kind: "label", role: "label" }, p.edge.label, "transparent"),
      }));
    }
  });

  // ---------- title ----------
  const all = [...groupEls, ...edgeEls, ...nodeEls];
  if (spec.title) {
    const minX = Math.min(...all.map((el) => el.x));
    const minY = Math.min(...all.map((el) => el.y));
    const titleColor = p.variants.primary.title;
    elements.push(text(spec.title, minX, minY - 64, {
      fontSize: 28,
      fontFamily: p.fontFamily,
      color: titleColor,
      align: "left",
      roughness: p.roughness,
      dm: dm(p, { kind: "label", role: "title" }, titleColor, "transparent"),
    }));
  }
  elements.push(...all);

  const minX = Math.min(...elements.map((el) => el.x));
  const minY = Math.min(...elements.map((el) => el.y));
  const maxX = Math.max(...elements.map((el) => el.x + el.width));
  const maxY = Math.max(...elements.map((el) => el.y + el.height));
  return { elements, files, bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY }, preset: p };
}
