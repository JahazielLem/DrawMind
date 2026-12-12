/**
 * Change history of a diagram: saved versions and git commits in time order,
 * each with what changed since the previous entry. Used by the timeline in the
 * Versions panel, the "insert timeline" canvas block and the MCP `get_timeline` tool.
 */
import { diffScenes, type El, type SceneChange } from "@drawmind/core";
import { db } from "./db.js";
import { getDiagram, getProject } from "./diagrams.js";
import * as git from "./git.js";

export interface TimelineEntry {
  source: "version" | "commit" | "current";
  /** version id or commit hash */
  ref: string;
  label: string;
  author: string;
  at: number;
  counts: { added: number; removed: number; modified: number };
  /** a few human-readable changes, e.g. "Added Redis", "Changed API Gateway (text)" */
  highlights: string[];
}

const describe = (c: SceneChange) =>
  c.kind === "added" ? `Added ${c.label}` : c.kind === "removed" ? `Removed ${c.label}` : `Changed ${c.label} (${c.aspects.join(", ")})`;

function highlights(changes: SceneChange[], max = 5) {
  // structure first (added / removed), then edits; skip anonymous arrows when there is something better to say
  const rank = (c: SceneChange) => (c.kind === "modified" ? 2 : 0) + (c.type === "arrow" || c.label === c.type ? 1 : 0);
  const sorted = [...changes].sort((a, b) => rank(a) - rank(b));
  const out = sorted.slice(0, max).map(describe);
  if (changes.length > max) out.push(`…and ${changes.length - max} more`);
  return out;
}

export async function timeline(diagramId: string, opts: { limit?: number; includeCommits?: boolean; includeEmpty?: boolean } = {}): Promise<TimelineEntry[] | null> {
  const doc = getDiagram(diagramId);
  if (!doc) return null;
  const limit = opts.limit ?? 30;
  const points: { source: TimelineEntry["source"]; ref: string; label: string; author: string; at: number; elements: El[] }[] = [];

  const rows = db
    .prepare("SELECT id, version, message, author, created_at, snapshot FROM diagram_versions WHERE diagram_id = ? ORDER BY id DESC LIMIT ?")
    .all(diagramId, limit * 3) as any[];
  for (const r of rows) {
    points.push({ source: "version", ref: String(r.id), label: r.message || `v${r.version}`, author: r.author, at: r.created_at, elements: JSON.parse(r.snapshot).elements ?? [] });
  }

  if (opts.includeCommits !== false) {
    const p = getProject(doc.projectId);
    if (p) {
      for (const c of await git.log(p, doc.path, limit)) {
        try {
          const content = await git.show(p, c.hash, doc.path);
          points.push({ source: "commit", ref: c.hash, label: c.message, author: c.author, at: new Date(c.date).getTime(), elements: JSON.parse(content).elements ?? [] });
        } catch {
          /* file missing in that commit */
        }
      }
    }
  }

  points.sort((a, b) => a.at - b.at);
  points.push({ source: "current", ref: "current", label: "Current drawing", author: "", at: doc.updatedAt, elements: doc.elements });

  const out: TimelineEntry[] = [];
  let prev: El[] = [];
  for (const [i, pt] of points.entries()) {
    const d = diffScenes(prev, pt.elements);
    const changed = d.counts.added + d.counts.removed + d.counts.modified > 0;
    // autosaves and commits with no visible change are noise
    if (changed || i === 0 || opts.includeEmpty || pt.source === "current") {
      out.push({ source: pt.source, ref: pt.ref, label: pt.label, author: pt.author, at: pt.at, counts: d.counts, highlights: highlights(d.changes) });
    }
    prev = pt.elements;
  }
  // an unchanged "current" adds nothing
  const last = out[out.length - 1];
  if (last?.source === "current" && out.length > 1 && !last.counts.added && !last.counts.removed && !last.counts.modified) out.pop();
  return out.slice(-limit);
}
