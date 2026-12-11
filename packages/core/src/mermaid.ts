/**
 * Mermaid <-> DrawMind spec <-> canvas elements.
 *
 * - mermaidToSpec: parses Mermaid flowcharts (graph/flowchart) into a spec so
 *   they can be rendered with DrawMind styles and icons (server + browser).
 * - elementsToSpec: reverse-engineers a scene (any drawing made of
 *   shapes, texts and bound arrows) into a spec.
 * - specToMermaid: serializes a spec as a Mermaid flowchart. DrawMind extras
 *   (icons, sublabels, variants, style) are kept in `%% dm:` comments so a
 *   round trip does not lose them.
 */
import type { DiagramSpec, DiagramNode, DiagramEdge, DiagramGroup } from "./spec.js";
import type { El } from "./elements.js";

// ------------------------------------------------------------------ parse --

const SHAPES: [RegExp, DiagramNode["shape"]][] = [
  [/^\(\(\((.*)\)\)\)$/s, "ellipse"],
  [/^\(\((.*)\)\)$/s, "ellipse"],
  [/^\(\[(.*)\]\)$/s, "pill"],
  [/^\[\[(.*)\]\]$/s, "box"],
  [/^\[\((.*)\)\]$/s, "box"],
  [/^\{\{(.*)\}\}$/s, "diamond"],
  [/^\{(.*)\}$/s, "diamond"],
  [/^\[\/(.*)\/\]$/s, "box"],
  [/^\[\\(.*)\\\]$/s, "box"],
  [/^\[(.*)\]$/s, "box"],
  [/^\((.*)\)$/s, "pill"],
  [/^>(.*)\]$/s, "box"],
];

function cleanLabel(raw: string): string {
  let s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1);
  return s.replace(/<br\s*\/?>/gi, "\n").replace(/&quot;/g, '"').replace(/#quot;/g, '"').trim();
}

function parseAttrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/(\w+)\s*:\s*("([^"]*)"|'([^']*)'|[^,}]+)/g)) {
    out[m[1]] = (m[3] ?? m[4] ?? m[2]).trim();
  }
  return out;
}

const NODE_RE = /^([A-Za-z0-9_\-.]+)(?:@\{([^}]*)\}|(\(\(\(.*?\)\)\)|\(\(.*?\)\)|\(\[.*?\]\)|\[\[.*?\]\]|\[\(.*?\)\]|\{\{.*?\}\}|\{.*?\}|\[\/.*?\/\]|\[\\.*?\\\]|\[.*?\]|\(.*?\)|>.*?\]))?(?::::[\w-]+)?/s;
const EDGE_RE = /^\s*(<?)(-{2,}|-\.+-|={2,}|~{3,}|-\.-)(>|x|o)?(?:\|([^|]*)\|)?\s*/;
const EDGE_TEXT_RE = /^\s*(<?)(--|-\.|==)\s+(.+?)\s+(-{2,}|\.-|={2,})(>|x|o)?\s*/;

export function mermaidToSpec(source: string): DiagramSpec {
  const lines = source.replace(/\r/g, "").split("\n");
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const groups: DiagramGroup[] = [];
  const groupStack: string[] = [];
  let direction: DiagramSpec["direction"] = "TB";
  let style: string | undefined;
  let title: string | undefined;

  const touch = (id: string, labelPart?: string, attrs?: string) => {
    let n = nodes.get(id);
    if (!n) {
      n = { id, label: id };
      nodes.set(id, n);
    }
    if (groupStack.length && !n.group) n.group = groupStack[groupStack.length - 1];
    if (attrs !== undefined) {
      const a = parseAttrs(attrs);
      if (a.label) n.label = cleanLabel(a.label);
      if (a.icon) n.icon = a.icon;
      if (a.shape) {
        const map: Record<string, DiagramNode["shape"]> = { rect: "box", rounded: "pill", stadium: "pill", circle: "ellipse", diam: "diamond", diamond: "diamond", text: "text" };
        n.shape = map[a.shape] ?? n.shape;
      }
      if (a.icon && !a.shape) n.shape = n.shape ?? "card";
    } else if (labelPart) {
      for (const [re, shp] of SHAPES) {
        const m = re.exec(labelPart);
        if (m) {
          n.label = cleanLabel(m[1]);
          n.shape = shp === "box" ? undefined : shp;
          break;
        }
      }
    }
    return n;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const dmComment = /^%%\s*dm:\s*(\S+)\s+(.*)$/.exec(line);
    if (dmComment) {
      const [, key, rest] = dmComment;
      if (key === "style") style = rest.trim();
      else if (key === "title") title = rest.trim();
      else {
        const n = nodes.get(key) ?? touch(key);
        try {
          Object.assign(n, JSON.parse(rest));
        } catch { /* ignore */ }
      }
      continue;
    }
    if (line.startsWith("%%")) continue;
    let m = /^(?:graph|flowchart)\s*(TB|TD|BT|LR|RL)?/i.exec(line);
    if (m) {
      const d = (m[1] ?? "TB").toUpperCase();
      direction = (d === "TD" ? "TB" : d) as DiagramSpec["direction"];
      continue;
    }
    if (line === "---") continue;
    m = /^title:?\s+(.+)$/.exec(line);
    if (m) { title = m[1]; continue; }
    m = /^subgraph\s+([^\s[]+)\s*(?:\[(.*)\])?\s*(.*)$/.exec(line);
    if (m) {
      const id = m[1].replace(/"/g, "");
      const label = cleanLabel(m[2] ?? (m[3] || m[1]));
      groups.push({ id, label });
      groupStack.push(id);
      continue;
    }
    if (line === "end") { groupStack.pop(); continue; }
    m = /^direction\s+(TB|TD|BT|LR|RL)/.exec(line);
    if (m) continue;
    if (/^(classDef|class|style|linkStyle|click)\b/.test(line)) continue;

    // statement: node (edge node)*  — also "A & B --> C"
    let rest = line.replace(/;$/, "");
    let prevIds: string[] | null = null;
    let pending: { label?: string; style?: DiagramEdge["style"]; arrow?: DiagramEdge["arrow"] } | null = null;
    let guard = 0;
    while (rest.length && guard++ < 50) {
      const ids: string[] = [];
      // one or more nodes joined by &
      for (;;) {
        const nm = NODE_RE.exec(rest);
        if (!nm) break;
        touch(nm[1], nm[3], nm[2]);
        ids.push(nm[1]);
        rest = rest.slice(nm[0].length).trimStart();
        if (rest.startsWith("&")) { rest = rest.slice(1).trimStart(); continue; }
        break;
      }
      if (!ids.length) break;
      if (prevIds && pending) {
        for (const a of prevIds) for (const b of ids) edges.push({ from: a, to: b, ...pending });
      }
      prevIds = ids;
      pending = null;
      const et = EDGE_TEXT_RE.exec(rest);
      const e = et ? null : EDGE_RE.exec(rest);
      if (!et && !e) break;
      if (et) {
        const dotted = et[2] === "-." ;
        pending = { label: cleanLabel(et[3]), style: dotted ? "dashed" : undefined, arrow: et[1] ? "both" : et[5] ? "end" : "none" };
        rest = rest.slice(et[0].length);
      } else if (e) {
        const dotted = e[2].includes(".");
        pending = { label: e[4] ? cleanLabel(e[4]) : undefined, style: dotted ? "dashed" : undefined, arrow: e[1] ? "both" : e[3] ? "end" : "none" };
        rest = rest.slice(e[0].length);
      }
      const pe = pending!;
      for (const k of Object.keys(pe) as (keyof typeof pe)[]) if (pe[k] === undefined) delete pe[k];
      if (pe.arrow === "end") delete pe.arrow;
    }
  }
  return { title, direction, style, nodes: [...nodes.values()], edges, groups: groups.length ? groups : undefined };
}

// --------------------------------------------------------------- serialize --

function esc(label: string) {
  return `"${label.replace(/"/g, "#quot;").replace(/\n/g, "<br/>")}"`;
}

export function specToMermaid(spec: DiagramSpec): string {
  const out: string[] = [];
  if (spec.title) out.push(`---\ntitle: ${spec.title}\n---`);
  out.push(`flowchart ${spec.direction ?? "TB"}`);
  if (spec.style) out.push(`  %% dm: style ${spec.style}`);
  const nodeLine = (n: DiagramNode, indent: string) => {
    const label = esc([n.label, n.sublabel].filter(Boolean).join("\n"));
    let s: string;
    switch (n.shape) {
      case "ellipse": s = `((${label}))`; break;
      case "diamond": s = `{${label}}`; break;
      case "pill": s = `([${label}])`; break;
      default: s = `[${label}]`;
    }
    out.push(`${indent}${n.id}${s}`);
    const extra: Record<string, unknown> = {};
    for (const k of ["sublabel", "detail", "icon", "variant", "shape"] as const) if (n[k]) extra[k] = n[k];
    if (Object.keys(extra).length) out.push(`${indent}%% dm: ${n.id} ${JSON.stringify({ label: n.label, ...extra })}`);
  };
  const grouped = new Map<string, DiagramNode[]>();
  for (const n of spec.nodes) {
    if (n.group) grouped.set(n.group, [...(grouped.get(n.group) ?? []), n]);
    else nodeLine(n, "  ");
  }
  for (const [gid, members] of grouped) {
    const meta = spec.groups?.find((g) => g.id === gid);
    out.push(`  subgraph ${gid} [${esc(meta?.label ?? gid)}]`);
    for (const n of members) nodeLine(n, "    ");
    out.push("  end");
  }
  for (const e of spec.edges) {
    const dashed = e.style === "dashed" || e.style === "dotted";
    let link = e.arrow === "none" ? (dashed ? "-.-" : "---") : dashed ? "-.->" : "-->";
    if (e.arrow === "both") link = dashed ? "<-.->" : "<-->";
    out.push(`  ${e.from} ${link}${e.label ? `|${esc(e.label)}|` : ""} ${e.to}`);
  }
  return out.join("\n");
}

// ------------------------------------------------------- elements -> spec --

export function elementsToSpec(all: readonly El[]): DiagramSpec {
  const els = all.filter((e) => !e.isDeleted);
  const byId = new Map(els.map((e) => [e.id, e]));
  const isShape = (e: El) => ["rectangle", "ellipse", "diamond"].includes(e.type);
  const groupContainers = els.filter((e) => isShape(e) && e.customData?.dm?.kind === "group");
  const frames = els.filter((e) => e.type === "frame" || e.type === "magicframe");
  const containerEls = [...groupContainers, ...frames];

  // nodes: shapes that are not group containers, plus image-only icon nodes
  const shapes = els.filter((e) => isShape(e) && e.customData?.dm?.kind !== "group");
  // big unlabeled shapes that contain other shapes are treated as groups
  const contains = (a: El, b: El) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
  const extraGroups = shapes.filter((s) => !s.boundElements?.some((b: any) => b.type === "text") && shapes.some((o) => o !== s && contains(s, o)));
  containerEls.push(...extraGroups);
  const nodeShapes = shapes.filter((s) => !extraGroups.includes(s));

  const ids = new Map<string, string>();
  const used = new Set<string>();
  const slug = (s: string, fallback: string) => {
    let base = s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || fallback;
    if (/^\d/.test(base)) base = `n_${base}`;
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}_${i}`;
    used.add(id);
    return id;
  };

  const nodes: DiagramNode[] = [];
  const groupOf = (e: El) => e.groupIds?.[e.groupIds.length - 1];
  for (const s of nodeShapes) {
    const bound = s.boundElements?.find((b: any) => b.type === "text");
    const boundEl = bound ? byId.get(bound.id) : null;
    const g = groupOf(s);
    const siblings = g ? els.filter((e) => e !== s && e.groupIds?.includes(g)) : [];
    const texts = siblings.filter((e) => e.type === "text").sort((a, b) => a.y - b.y);
    const icon = siblings.find((e) => e.type === "image" && e.customData?.dm?.icon)?.customData?.dm?.icon?.name;
    const lines = boundEl ? [boundEl.originalText ?? boundEl.text] : texts.map((t) => t.originalText ?? t.text);
    const label = lines[0] ?? "";
    const dmNode = s.customData?.dm;
    const id = slug(dmNode?.nodeId ?? label, `n${nodes.length + 1}`);
    ids.set(s.id, id);
    for (const t of siblings) ids.set(t.id, id);
    if (boundEl) ids.set(boundEl.id, id);
    const node: DiagramNode = { id, label };
    if (lines[1]) node.sublabel = lines[1];
    if (lines[2]) node.detail = lines.slice(2).join(" · ");
    if (icon) node.icon = icon;
    if (s.type === "ellipse") node.shape = "ellipse";
    else if (s.type === "diamond") node.shape = "diamond";
    else if (s.roundness?.value && s.roundness.value >= s.height / 2 - 1) node.shape = "pill";
    else if (node.sublabel || node.icon) node.shape = "card";
    if (dmNode?.variant) node.variant = dmNode.variant;
    // group membership
    const parent = containerEls
      .filter((c) => contains(c, s))
      .sort((a, b) => a.width * a.height - b.width * b.height)[0];
    if (parent) node.group = parent.id;
    (node as any)._center = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
    nodes.push(node);
  }

  const groups: DiagramGroup[] = [];
  for (const c of containerEls) {
    if (!nodes.some((n) => n.group === c.id)) continue;
    let label = c.name as string | undefined;
    if (!label) {
      const t = els.find((e) => e.type === "text" && !e.containerId && e.x >= c.x && e.y >= c.y && e.y < c.y + 50 && e.x < c.x + c.width);
      label = t?.originalText ?? t?.text;
      if (t) ids.set(t.id, "__group_label__");
    }
    const id = slug(label ?? "group", `g${groups.length + 1}`);
    for (const n of nodes) if (n.group === c.id) n.group = id;
    groups.push({ id, label });
  }

  const edges: DiagramEdge[] = [];
  for (const a of els.filter((e) => e.type === "arrow" || (e.type === "line" && (e.startBinding || e.endBinding)))) {
    const from = a.startBinding && ids.get(a.startBinding.elementId);
    const to = a.endBinding && ids.get(a.endBinding.elementId);
    if (!from || !to) continue;
    const bound = a.boundElements?.find((b: any) => b.type === "text");
    const label = bound ? byId.get(bound.id)?.originalText : undefined;
    const e: DiagramEdge = { from, to };
    if (label) e.label = label;
    if (a.strokeStyle !== "solid") e.style = a.strokeStyle;
    if (a.startArrowhead && a.endArrowhead) e.arrow = "both";
    else if (!a.endArrowhead && !a.startArrowhead) e.arrow = "none";
    else if (a.startArrowhead && !a.endArrowhead) { e.from = to; e.to = from; }
    edges.push(e);
  }

  // direction heuristic
  let dx = 0, dy = 0;
  const center = new Map(nodes.map((n) => [n.id, (n as any)._center]));
  for (const e of edges) {
    const a = center.get(e.from), b = center.get(e.to);
    if (a && b) { dx += Math.abs(b.x - a.x); dy += Math.abs(b.y - a.y); }
  }
  for (const n of nodes) delete (n as any)._center;
  const preset = els.find((e) => e.customData?.dm?.preset)?.customData?.dm?.preset;
  return {
    direction: dx > dy ? "LR" : "TB",
    style: preset,
    nodes,
    edges,
    groups: groups.length ? groups : undefined,
  };
}

export function elementsToMermaid(els: readonly El[]): string {
  return specToMermaid(elementsToSpec(els));
}
