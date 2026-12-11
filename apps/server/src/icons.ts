import fs from "node:fs";
import { createRequire } from "node:module";
import { ICON_SETS, iconSvg, resolveFromCollection, type IconifyCollection, type IconResolver } from "@drawmind/core";

const require = createRequire(import.meta.url);
const collections = new Map<string, IconifyCollection>();
const index: { set: string; name: string; cats: string }[] = [];

function load(prefix: string): IconifyCollection | null {
  if (collections.has(prefix)) return collections.get(prefix)!;
  try {
    const file = require.resolve(`@iconify-json/${prefix}/icons.json`);
    const col = JSON.parse(fs.readFileSync(file, "utf8")) as IconifyCollection;
    try {
      const info = JSON.parse(fs.readFileSync(file.replace(/icons\.json$/, "info.json"), "utf8"));
      col.info = info;
    } catch { /* optional */ }
    try {
      const meta = JSON.parse(fs.readFileSync(file.replace(/icons\.json$/, "metadata.json"), "utf8"));
      col.categories = meta.categories;
    } catch { /* optional */ }
    collections.set(prefix, col);
    const catOf = new Map<string, string[]>();
    for (const [cat, names] of Object.entries(col.categories ?? {})) for (const n of names) catOf.set(n, [...(catOf.get(n) ?? []), cat]);
    for (const name of Object.keys(col.icons)) {
      if (col.icons[name].hidden) continue;
      index.push({ set: prefix, name, cats: (catOf.get(name) ?? []).join(" ").toLowerCase() });
    }
    return col;
  } catch (e) {
    console.warn(`[icons] could not load set ${prefix}:`, (e as Error).message);
    return null;
  }
}

export function initIcons() {
  for (const s of ICON_SETS) load(s.prefix);
  console.log(`[icons] ${index.length} icons in ${collections.size} sets`);
}

export const resolveIcon: IconResolver = (full) => {
  const [prefix, name] = full.includes(":") ? full.split(":", 2) : ["lucide", full];
  const col = load(prefix);
  if (!col) return null;
  const palette = ICON_SETS.find((s) => s.prefix === prefix)?.palette ?? false;
  return resolveFromCollection(col, name, palette);
};

export function renderIconSvg(full: string, color = "currentColor", size = 24): string | null {
  const icon = resolveIcon(full);
  return icon ? iconSvg(icon, color, size) : null;
}

export function searchIcons(q: string, opts: { set?: string; limit?: number; offset?: number } = {}) {
  const query = q.trim().toLowerCase();
  const limit = Math.min(opts.limit ?? 120, 500);
  const pool = opts.set ? index.filter((i) => i.set === opts.set) : index;
  if (!query) {
    return { total: pool.length, items: pool.slice(opts.offset ?? 0, (opts.offset ?? 0) + limit).map((i) => `${i.set}:${i.name}`) };
  }
  const terms = query.split(/\s+/);
  const scored: { id: string; score: number }[] = [];
  for (const i of pool) {
    let score = 0;
    for (const t of terms) {
      if (i.name === t) score += 100;
      else if (i.name.startsWith(t)) score += 40;
      else if (i.name.split("-").includes(t)) score += 30;
      else if (i.name.includes(t)) score += 15;
      else if (i.cats.includes(t)) score += 5;
      else { score = 0; break; }
    }
    if (score > 0) {
      // prefer outline UI sets for generic queries
      if (i.set === "lucide") score += 3;
      score -= i.name.length * 0.05;
      scored.push({ id: `${i.set}:${i.name}`, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const off = opts.offset ?? 0;
  return { total: scored.length, items: scored.slice(off, off + limit).map((s) => s.id) };
}

export function iconSets() {
  return ICON_SETS.map((s) => ({ ...s, total: index.filter((i) => i.set === s.prefix).length }));
}
