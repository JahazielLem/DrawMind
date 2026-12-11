/**
 * Style presets ("themes" for diagrams).
 *
 * A preset describes how generated / restyled elements look. Each preset has
 * a set of node variants so that a diagram can mix primary, accent and muted
 * boxes while staying consistent (for example cyan-outlined navy boxes for the important nodes and
 * graphite cards for the rest).
 */

export const FONT = {
  Virgil: 1,
  Helvetica: 2,
  Cascadia: 3,
  Excalifont: 5,
  Nunito: 6,
  LilitaOne: 7,
  ComicShanns: 8,
  LiberationSans: 9,
} as const;

export type Variant = "default" | "primary" | "accent" | "muted" | "highlight" | "danger" | "success";
export const VARIANTS: Variant[] = ["default", "primary", "accent", "muted", "highlight", "danger", "success"];

export interface VariantStyle {
  stroke: string;
  fill: string;
  /** main label color */
  title: string;
  /** secondary line color */
  subtitle: string;
  /** third line (small, muted) */
  detail: string;
  /** icon color */
  icon: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
}

export interface StylePreset {
  id: string;
  name: string;
  description: string;
  /** 0 = architect (clean), 1 = artist, 2 = cartoonist (hand drawn) */
  roughness: 0 | 1 | 2;
  fontFamily: number;
  fillStyle: "solid" | "hachure" | "cross-hatch" | "zigzag";
  strokeWidth: number;
  /** rounded corners for boxes */
  rounded: boolean;
  /** keep the colors identical in light and dark UI themes */
  lockColors: boolean;
  /** suggested canvas background (light UI theme value) */
  canvas: string;
  edge: { stroke: string; strokeWidth: number; label: string; style: "solid" | "dashed" | "dotted" };
  group: { stroke: string; fill: string; label: string; strokeStyle: "solid" | "dashed" | "dotted" };
  variants: Record<Variant, VariantStyle>;
}

const neon = (
  stroke: string,
  fill: string,
  title: string,
  subtitle = "#e6edf3",
  detail = "#8b98a5",
): VariantStyle => ({ stroke, fill, title, subtitle, detail, icon: title });

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "neon",
    name: "Neon",
    description: "Navy boxes with neon cyan borders on a dark canvas, clean type.",
    roughness: 0,
    fontFamily: FONT.Nunito,
    fillStyle: "solid",
    strokeWidth: 2,
    rounded: true,
    lockColors: true,
    canvas: "#0b0d10",
    edge: { stroke: "#22d3ee", strokeWidth: 2, label: "#9fb3c8", style: "solid" },
    group: { stroke: "#22d3ee", fill: "#0b1a2e", label: "#e6edf3", strokeStyle: "solid" },
    variants: {
      default: neon("#6b7280", "#161616", "#ffffff", "#e6edf3", "#9ca3af"),
      primary: neon("#00e5ff", "#0a1f3c", "#00e5ff", "#e6edf3", "#9fb3c8"),
      accent: neon("#00e5ff", "#161616", "#00e5ff", "#e6edf3", "#9ca3af"),
      muted: neon("#3f3f46", "#111214", "#d4d4d8", "#a1a1aa", "#71717a"),
      highlight: neon("#1e3a5f", "#0d2340", "#bfdbfe", "#93c5fd", "#7aa2c8"),
      danger: neon("#f43f5e", "#2a0d14", "#fb7185", "#fecdd3", "#9f7a82"),
      success: neon("#22c55e", "#0b2416", "#4ade80", "#dcfce7", "#86a993"),
    },
  },
  {
    id: "graphite",
    name: "Graphite Cards",
    description: "Graphite cards with cyan icons, great for components and services.",
    roughness: 0,
    fontFamily: FONT.Nunito,
    fillStyle: "solid",
    strokeWidth: 1,
    rounded: true,
    lockColors: true,
    canvas: "#0e0e10",
    edge: { stroke: "#6b7280", strokeWidth: 1, label: "#9ca3af", style: "solid" },
    group: { stroke: "#2a2a2e", fill: "#121214", label: "#e5e7eb", strokeStyle: "dashed" },
    variants: {
      default: neon("#2e2e33", "#18181b", "#f4f4f5", "#a1a1aa", "#71717a"),
      primary: { ...neon("#0e7490", "#0f1d2b", "#f4f4f5", "#a1a1aa", "#71717a"), icon: "#22d3ee" },
      accent: { ...neon("#22d3ee", "#18181b", "#22d3ee", "#a1a1aa", "#71717a") },
      muted: neon("#27272a", "#111113", "#a1a1aa", "#71717a", "#52525b"),
      highlight: { ...neon("#1d4ed8", "#0f1a33", "#dbeafe", "#93c5fd", "#64748b"), icon: "#60a5fa" },
      danger: neon("#be123c", "#1f0b10", "#fda4af", "#a1a1aa", "#71717a"),
      success: neon("#15803d", "#0b1a11", "#86efac", "#a1a1aa", "#71717a"),
    },
  },
  {
    id: "sketch",
    name: "Sketch",
    description: "Classic hand-drawn whiteboard look. Adapts to light/dark theme.",
    roughness: 1,
    fontFamily: FONT.Excalifont,
    fillStyle: "hachure",
    strokeWidth: 2,
    rounded: true,
    lockColors: false,
    canvas: "#ffffff",
    edge: { stroke: "#1e1e1e", strokeWidth: 2, label: "#1e1e1e", style: "solid" },
    group: { stroke: "#868e96", fill: "transparent", label: "#495057", strokeStyle: "dashed" },
    variants: {
      default: neon("#1e1e1e", "transparent", "#1e1e1e", "#343a40", "#868e96"),
      primary: neon("#1971c2", "#a5d8ff", "#1864ab", "#1e1e1e", "#495057"),
      accent: neon("#e8590c", "#ffd8a8", "#d9480f", "#1e1e1e", "#495057"),
      muted: neon("#868e96", "#e9ecef", "#495057", "#495057", "#868e96"),
      highlight: neon("#6741d9", "#d0bfff", "#5f3dc4", "#1e1e1e", "#495057"),
      danger: neon("#e03131", "#ffc9c9", "#c92a2a", "#1e1e1e", "#495057"),
      success: neon("#2f9e44", "#b2f2bb", "#2b8a3e", "#1e1e1e", "#495057"),
    },
  },
  {
    id: "blueprint",
    name: "Blueprint",
    description: "Technical blueprint: thin white lines on blue.",
    roughness: 0,
    fontFamily: FONT.Cascadia,
    fillStyle: "solid",
    strokeWidth: 1,
    rounded: false,
    lockColors: true,
    canvas: "#0b3d91",
    edge: { stroke: "#dbeafe", strokeWidth: 1, label: "#bfdbfe", style: "solid" },
    group: { stroke: "#93c5fd", fill: "transparent", label: "#dbeafe", strokeStyle: "dashed" },
    variants: {
      default: neon("#dbeafe", "#0b3d91", "#ffffff", "#dbeafe", "#93c5fd"),
      primary: neon("#ffffff", "#1e4fa8", "#ffffff", "#dbeafe", "#93c5fd"),
      accent: neon("#fde047", "#0b3d91", "#fde047", "#dbeafe", "#93c5fd"),
      muted: neon("#60a5fa", "#0b3d91", "#bfdbfe", "#93c5fd", "#60a5fa"),
      highlight: neon("#67e8f9", "#0e4aa8", "#67e8f9", "#dbeafe", "#93c5fd"),
      danger: neon("#fca5a5", "#0b3d91", "#fca5a5", "#dbeafe", "#93c5fd"),
      success: neon("#86efac", "#0b3d91", "#86efac", "#dbeafe", "#93c5fd"),
    },
  },
  {
    id: "clean-light",
    name: "Clean Light",
    description: "Light and minimal with soft edges. Adapts to dark theme automatically.",
    roughness: 0,
    fontFamily: FONT.Nunito,
    fillStyle: "solid",
    strokeWidth: 1,
    rounded: true,
    lockColors: false,
    canvas: "#ffffff",
    edge: { stroke: "#64748b", strokeWidth: 1, label: "#475569", style: "solid" },
    group: { stroke: "#cbd5e1", fill: "#f8fafc", label: "#334155", strokeStyle: "solid" },
    variants: {
      default: neon("#cbd5e1", "#ffffff", "#0f172a", "#475569", "#94a3b8"),
      primary: neon("#2563eb", "#eff6ff", "#1d4ed8", "#334155", "#64748b"),
      accent: neon("#0891b2", "#ecfeff", "#0e7490", "#334155", "#64748b"),
      muted: neon("#e2e8f0", "#f8fafc", "#475569", "#64748b", "#94a3b8"),
      highlight: neon("#7c3aed", "#f5f3ff", "#6d28d9", "#334155", "#64748b"),
      danger: neon("#dc2626", "#fef2f2", "#b91c1c", "#334155", "#64748b"),
      success: neon("#16a34a", "#f0fdf4", "#15803d", "#334155", "#64748b"),
    },
  },
  {
    id: "pastel-sketch",
    name: "Pastel Sketch",
    description: "Hand-drawn, solid pastel fills and a handwritten font.",
    roughness: 2,
    fontFamily: FONT.Virgil,
    fillStyle: "solid",
    strokeWidth: 2,
    rounded: true,
    lockColors: false,
    canvas: "#fffdf7",
    edge: { stroke: "#495057", strokeWidth: 2, label: "#495057", style: "solid" },
    group: { stroke: "#adb5bd", fill: "transparent", label: "#495057", strokeStyle: "dashed" },
    variants: {
      default: neon("#495057", "#fff9db", "#212529", "#495057", "#868e96"),
      primary: neon("#1c7ed6", "#d0ebff", "#1864ab", "#343a40", "#868e96"),
      accent: neon("#f76707", "#ffe8cc", "#d9480f", "#343a40", "#868e96"),
      muted: neon("#adb5bd", "#f1f3f5", "#495057", "#495057", "#868e96"),
      highlight: neon("#ae3ec9", "#f3d9fa", "#862e9c", "#343a40", "#868e96"),
      danger: neon("#f03e3e", "#ffe3e3", "#c92a2a", "#343a40", "#868e96"),
      success: neon("#37b24d", "#d3f9d8", "#2b8a3e", "#343a40", "#868e96"),
    },
  },
];

export function getPreset(id?: string | null): StylePreset {
  return STYLE_PRESETS.find((p) => p.id === id) ?? STYLE_PRESETS[0];
}
