/**
 * Icon helpers built on Iconify JSON collections (lucide, tabler, mdi,
 * simple-icons, logos ...). Collections are loaded by the host (browser:
 * dynamic import, server: node_modules) and handed to these helpers.
 */

export interface IconifyIcon {
  body: string;
  width?: number;
  height?: number;
  hidden?: boolean;
}

export interface IconifyCollection {
  prefix: string;
  icons: Record<string, IconifyIcon>;
  aliases?: Record<string, { parent: string }>;
  width?: number;
  height?: number;
  info?: { name?: string; total?: number; palette?: boolean };
  categories?: Record<string, string[]>;
}

export interface IconSetInfo {
  prefix: string;
  name: string;
  /** true when icons carry their own colors (e.g. logos) and cannot be recolored */
  palette: boolean;
}

export const ICON_SETS: IconSetInfo[] = [
  { prefix: "lucide", name: "Lucide", palette: false },
  { prefix: "tabler", name: "Tabler", palette: false },
  { prefix: "mdi", name: "Material Design", palette: false },
  { prefix: "simple-icons", name: "Simple Icons (brands)", palette: false },
  { prefix: "logos", name: "Logos (color)", palette: true },
];

export type IconResolver = (name: string) => { svgBody: string; width: number; height: number; palette: boolean } | null;

export function resolveFromCollection(col: IconifyCollection, name: string, palette = false) {
  let key = name;
  for (let i = 0; i < 5 && !col.icons[key] && col.aliases?.[key]; i++) key = col.aliases[key].parent;
  const icon = col.icons[key];
  if (!icon) return null;
  return {
    svgBody: icon.body,
    width: icon.width ?? col.width ?? 24,
    height: icon.height ?? col.height ?? 24,
    palette,
  };
}

export function iconSvg(
  icon: { svgBody: string; width: number; height: number; palette: boolean },
  color: string,
  size = 96,
): string {
  const body = icon.palette ? icon.svgBody : icon.svgBody.replace(/currentColor/g, color);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${icon.width} ${icon.height}" style="color:${color}">${body}</svg>`;
}

function toBase64(str: string): string {
  const B = (globalThis as any).Buffer;
  if (B) return B.from(str, "utf8").toString("base64");
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function svgDataURL(svg: string): string {
  return `data:image/svg+xml;base64,${toBase64(svg)}`;
}

/** Stable file id so identical icons are stored once. */
export function iconFileId(name: string, color: string): string {
  return `dmicon_${name.replace(/[^a-z0-9]/gi, "_")}_${color.replace(/[^a-z0-9]/gi, "")}`;
}

export interface BinaryFileData {
  id: string;
  mimeType: string;
  dataURL: string;
  created: number;
}

export function makeIconFile(name: string, resolver: IconResolver, color: string): BinaryFileData | null {
  const icon = resolver(name);
  if (!icon) return null;
  const effective = icon.palette ? "palette" : color;
  return {
    id: iconFileId(name, effective),
    mimeType: "image/svg+xml",
    dataURL: svgDataURL(iconSvg(icon, color)),
    created: Date.now(),
  };
}
