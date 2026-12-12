/**
 * Minimal, DOM-free canvas element factories. They produce valid
 * scene JSON that the editor finalizes with `restoreElements(…,
 * { refreshDimensions: true, repairBindings: true })` (text metrics,
 * fractional indices, …). Usable both in the browser and on the server.
 */

export type El = Record<string, any>;

export interface DmData {
  kind?: "node" | "edge" | "group" | "icon" | "label";
  nodeId?: string;
  /** id of the group (container) a node belongs to */
  group?: string;
  role?: "title" | "subtitle" | "detail" | "shape" | "label";
  variant?: string;
  preset?: string;
  /** keep colors identical in light and dark UI theme */
  lock?: boolean;
  /** canonical (light theme) colors of a locked element */
  trueColors?: { stroke: string; bg: string };
  icon?: { name: string; color: string };
  layer?: string;
  baseOpacity?: number;
}

let counter = 0;
export function randomId(): string {
  counter = (counter + 1) % 1e6;
  return (
    Math.random().toString(36).slice(2, 10) +
    Date.now().toString(36).slice(-4) +
    counter.toString(36)
  );
}
const seed = () => Math.floor(Math.random() * 2 ** 31);

export interface CommonStyle {
  strokeColor: string;
  backgroundColor: string;
  fillStyle: string;
  strokeWidth: number;
  strokeStyle: "solid" | "dashed" | "dotted";
  roughness: number;
  opacity: number;
}

export const ROUNDNESS = { LEGACY: 1, PROPORTIONAL: 2, ADAPTIVE: 3 } as const;

function base(type: string, x: number, y: number, w: number, h: number, style: Partial<CommonStyle>, dm?: DmData): El {
  return {
    id: randomId(),
    type,
    x,
    y,
    width: w,
    height: h,
    angle: 0,
    strokeColor: style.strokeColor ?? "#1e1e1e",
    backgroundColor: style.backgroundColor ?? "transparent",
    fillStyle: style.fillStyle ?? "solid",
    strokeWidth: style.strokeWidth ?? 2,
    strokeStyle: style.strokeStyle ?? "solid",
    roughness: style.roughness ?? 0,
    opacity: style.opacity ?? 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: seed(),
    version: 1,
    versionNonce: seed(),
    isDeleted: false,
    boundElements: [],
    updated: Date.now(),
    link: null,
    locked: false,
    customData: dm ? { dm } : undefined,
  };
}

export function shape(
  type: "rectangle" | "ellipse" | "diamond",
  x: number,
  y: number,
  w: number,
  h: number,
  style: Partial<CommonStyle>,
  rounded: boolean,
  dm?: DmData,
): El {
  const el = base(type, x, y, w, h, style, dm);
  if (rounded) el.roundness = { type: type === "rectangle" ? ROUNDNESS.ADAPTIVE : ROUNDNESS.PROPORTIONAL };
  return el;
}

/** Rough text metrics; the editor refreshes the real ones on load. */
export function measureText(text: string, fontSize: number, fontFamily: number) {
  const lines = text.split("\n");
  const factor = fontFamily === 3 ? 0.6 : fontFamily === 1 || fontFamily === 5 ? 0.58 : 0.54;
  const width = Math.max(
    ...lines.map((l) => {
      let w = 0;
      for (const ch of l) w += (/[A-Z0-9]/.test(ch) ? 1.22 : /[il.,'· ]/.test(ch) ? 0.6 : 1) * factor * fontSize;
      return w;
    }),
  );
  return { width: Math.ceil(width) + 2, height: Math.ceil(lines.length * fontSize * 1.25) };
}

export function text(
  content: string,
  x: number,
  y: number,
  opts: {
    fontSize: number;
    fontFamily: number;
    color: string;
    align?: "left" | "center" | "right";
    valign?: "top" | "middle" | "bottom";
    containerId?: string | null;
    roughness?: number;
    /** fixed box width: text wraps and is aligned inside it (autoResize off) */
    width?: number;
    dm?: DmData;
  },
): El {
  const m = measureText(content, opts.fontSize, opts.fontFamily);
  const el = base("text", x, y, opts.width ?? m.width, m.height, { strokeColor: opts.color, roughness: opts.roughness ?? 0, strokeWidth: 1 }, opts.dm);
  Object.assign(el, {
    text: content,
    originalText: content,
    fontSize: opts.fontSize,
    fontFamily: opts.fontFamily,
    textAlign: opts.align ?? "center",
    verticalAlign: opts.valign ?? "top",
    containerId: opts.containerId ?? null,
    lineHeight: 1.25,
    autoResize: opts.width === undefined,
  });
  return el;
}

/** Centered text placed so that its center is at (cx, top) horizontally. */
export function centeredText(content: string, cx: number, top: number, opts: Parameters<typeof text>[3]): El {
  const m = measureText(content, opts.fontSize, opts.fontFamily);
  return text(content, cx - m.width / 2, top, opts);
}

/** Text bound inside a container (rectangle / ellipse / diamond / arrow). */
export function boundText(container: El, content: string, opts: Omit<Parameters<typeof text>[3], "containerId">): El {
  const m = measureText(content, opts.fontSize, opts.fontFamily);
  let cx = container.x + container.width / 2;
  let cy = container.y + container.height / 2;
  if (container.type === "arrow") {
    const pts: [number, number][] = container.points;
    const mid = pts[Math.floor(pts.length / 2)];
    const prev = pts[Math.floor(pts.length / 2) - 1] ?? mid;
    cx = container.x + (pts.length % 2 ? mid[0] : (mid[0] + prev[0]) / 2);
    cy = container.y + (pts.length % 2 ? mid[1] : (mid[1] + prev[1]) / 2);
  }
  const el = text(content, cx - m.width / 2, cy - m.height / 2, {
    ...opts,
    containerId: container.id,
    valign: "middle",
    align: "center",
  });
  container.boundElements = [...(container.boundElements ?? []), { id: el.id, type: "text" }];
  return el;
}

export function image(fileId: string, x: number, y: number, w: number, h: number, dm?: DmData): El {
  const el = base("image", x, y, w, h, { strokeColor: "transparent", backgroundColor: "transparent", strokeWidth: 1 }, dm);
  Object.assign(el, { fileId, status: "saved", scale: [1, 1], crop: null });
  return el;
}

export function arrow(
  points: [number, number][],
  style: Partial<CommonStyle>,
  opts: {
    start?: El | null;
    end?: El | null;
    startHead?: string | null;
    endHead?: string | null;
    elbowed?: boolean;
    curved?: boolean;
    startFixed?: [number, number];
    endFixed?: [number, number];
    dm?: DmData;
  },
): El {
  const [ox, oy] = points[0];
  const rel = points.map(([x, y]) => [x - ox, y - oy]);
  const xs = rel.map((p) => p[0]);
  const ys = rel.map((p) => p[1]);
  const el = base("arrow", ox, oy, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), style, opts.dm);
  const binding = (target: El | null | undefined, fixed?: [number, number]) =>
    target
      ? opts.elbowed
        ? { elementId: target.id, focus: 0, gap: 1, fixedPoint: fixed ?? [0.5, 0.5] }
        : { elementId: target.id, focus: 0, gap: 6 }
      : null;
  Object.assign(el, {
    points: rel,
    lastCommittedPoint: null,
    startBinding: binding(opts.start, opts.startFixed),
    endBinding: binding(opts.end, opts.endFixed),
    startArrowhead: opts.startHead ?? null,
    endArrowhead: opts.endHead === undefined ? "arrow" : opts.endHead,
    elbowed: !!opts.elbowed,
    roundness: opts.curved ? { type: ROUNDNESS.PROPORTIONAL } : null,
  });
  if (opts.elbowed) Object.assign(el, { fixedSegments: null, startIsSpecial: null, endIsSpecial: null });
  for (const t of [opts.start, opts.end]) if (t) t.boundElements = [...(t.boundElements ?? []), { id: el.id, type: "arrow" }];
  return el;
}
