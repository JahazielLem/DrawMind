import * as z from "zod/v4";

/**
 * DrawMind Diagram Spec (DMS): a compact, semantic description of a diagram.
 * It is what the AI generator produces, what the MCP `create_diagram` tool
 * accepts and what the Mermaid importer can target. `buildDiagram()` turns it
 * into styled canvas elements with an automatic layout.
 */

export const NodeShape = z.enum([
  "box", // rectangle (rounded if the preset says so)
  "card", // rectangle with title / subtitle / detail lines, optional icon on top
  "pill", // very rounded rectangle
  "ellipse",
  "diamond",
  "icon", // icon tile only (like a sidebar icon), label below
  "text", // free text, no border
]);

export const NodeVariant = z.enum(["default", "primary", "accent", "muted", "highlight", "danger", "success"]);

export const SpecNode = z.object({
  id: z.string().describe("Unique id, referenced by edges (e.g. 'api', 'db')."),
  label: z.string().describe("Main title. Short, may be UPPERCASE for emphasis."),
  sublabel: z.string().optional().describe("Second line, e.g. the role: 'Lead Architect'."),
  detail: z.string().optional().describe("Third, small muted line, e.g. 'Backend · Docker · APIs'."),
  icon: z
    .string()
    .optional()
    .describe("Iconify name 'set:icon', e.g. 'lucide:cloud', 'lucide:database', 'logos:aws'. Use search_icons to find names."),
  shape: NodeShape.optional(),
  variant: NodeVariant.optional().describe("Visual emphasis inside the style preset."),
  group: z.string().optional().describe("Id of the group/container this node belongs to."),
  width: z.number().optional(),
  height: z.number().optional(),
});

export const SpecEdge = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string().optional(),
  style: z.enum(["solid", "dashed", "dotted"]).optional(),
  arrow: z.enum(["end", "both", "none"]).optional(),
});

export const SpecGroup = z.object({
  id: z.string(),
  label: z.string().optional(),
  sublabel: z.string().optional(),
  variant: NodeVariant.optional(),
});

export const DiagramSpecSchema = z.object({
  title: z.string().optional(),
  direction: z.enum(["TB", "LR", "BT", "RL"]).optional().describe("Layout direction. TB = top to bottom."),
  style: z
    .string()
    .optional()
    .describe("Style preset id (neon | graphite | sketch | blueprint | clean-light | pastel-sketch). Leave it out to use the style the user selected in the app; set it only when the user asks for a specific look."),
  edgeRouting: z.enum(["orthogonal", "curved", "straight"]).optional(),
  nodes: z.array(SpecNode),
  edges: z.array(SpecEdge),
  groups: z.array(SpecGroup).optional(),
});

export type DiagramSpec = z.infer<typeof DiagramSpecSchema>;
export type DiagramNode = z.infer<typeof SpecNode>;
export type DiagramEdge = z.infer<typeof SpecEdge>;
export type DiagramGroup = z.infer<typeof SpecGroup>;

/** Guide shared by the built-in AI generator and the MCP server. */
export const DRAWING_GUIDE = `# DrawMind drawing guide

You create diagrams by producing a DrawMind Diagram Spec (JSON). DrawMind lays
it out automatically (dagre) and renders it in the chosen style preset.

## Principles
- Prefer 4-20 nodes. Split bigger systems into groups.
- Node ids: short, lowercase, unique ('api', 'auth_db').
- label = what it is (short; UPPERCASE works well for org charts / titles).
  sublabel = its role. detail = 2-4 keywords joined with ' · '.
- Use variant to express importance: 'primary' for the key node(s), 'accent'
  for second tier, 'default' for the rest, 'muted' for external/optional,
  'danger'/'success' for status.
- Use shape 'card' when a node has sublabel/detail and/or an icon,
  'box' for simple steps, 'diamond' for decisions, 'pill' for start/end,
  'icon' for a compact icon tile, 'text' for free annotations.
- Icons use Iconify names. Good general sets: lucide (outline UI icons),
  tabler, mdi, simple-icons (monochrome brand logos), logos (colored brand
  logos: logos:aws, logos:kubernetes, logos:postgresql, logos:docker-icon ...).
  Common lucide names: cloud, database, server, shield-check, lock, key, user,
  users, globe, network, cpu, hard-drive, file-text, folder, mail, bell,
  radar, fingerprint, book-open, file-check, git-branch, box, boxes,
  container, layers, workflow, bot, brain, search, settings, activity,
  alert-triangle, check-circle, monitor, smartphone, credit-card, chart-bar.
- Groups become labeled containers. Put a node in a group with node.group.
- direction: 'TB' for hierarchies/flows, 'LR' for pipelines.
- edgeRouting: 'orthogonal' (default, elbow lines like architecture diagrams),
  'curved' or 'straight'.
- Edge labels should be 1-3 words. Use style 'dashed' for optional/async links.

## Style presets
Leave "style" out unless the user asks for a specific look: DrawMind then uses
the style the user selected in the app, or the existing style of the diagram
you are adding to.
- neon: navy boxes, neon cyan borders, dark canvas (architecture, org charts)
- graphite: graphite cards with cyan icons (components, products)
- sketch: classic hand-drawn whiteboard look
- blueprint: technical blueprint
- clean-light: minimal light
- pastel-sketch: hand-drawn with pastel fills
`;
