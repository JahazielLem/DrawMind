import type { El } from "./elements.js";

/**
 * Merge two versions of a scene element-by-element (same rule the editor's
 * collaboration uses): the higher `version` wins, ties are broken by the
 * lower `versionNonce`. Deleted elements are kept as tombstones so deletions
 * propagate. Order follows the fractional `index` when present.
 */
export function mergeElements(local: readonly El[], remote: readonly El[]): El[] {
  const map = new Map<string, El>();
  for (const e of local) map.set(e.id, e);
  for (const r of remote) {
    const l = map.get(r.id);
    if (!l || r.version > l.version || (r.version === l.version && r.versionNonce < l.versionNonce)) map.set(r.id, r);
  }
  const out = [...map.values()];
  const order = new Map<string, number>();
  remote.forEach((e, i) => order.set(e.id, i));
  local.forEach((e, i) => { if (!order.has(e.id)) order.set(e.id, remote.length + i); });
  out.sort((a, b) => {
    if (a.index && b.index && a.index !== b.index) return a.index < b.index ? -1 : 1;
    return (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
  });
  return out;
}

export function sceneHash(elements: readonly El[]): string {
  let h = 5381;
  for (const e of elements) {
    const s = `${e.id}:${e.version}:${e.versionNonce}`;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}
