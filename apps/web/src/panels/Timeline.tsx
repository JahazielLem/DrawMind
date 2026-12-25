import { useEffect, useState } from "react";
import type { DiagramSpec } from "@drawmind/core";
import { api } from "../api";
import { board } from "../board";
import { startDiff } from "../diffview";
import { Icon, Section, toast } from "../ui";

interface Entry {
  source: "version" | "commit" | "current";
  ref: string;
  label: string;
  author: string;
  at: number;
  counts: { added: number; removed: number; modified: number };
  highlights: string[];
}

const SOURCE_ICON = { version: "lucide:bookmark", commit: "lucide:git-commit-horizontal", current: "lucide:pencil" } as const;
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const time = (t: number) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** A diagram block that tells the history: one card per change, left to right. */
export function timelineSpec(entries: Entry[], name: string, max = 8): DiagramSpec {
  const shown = entries.slice(-max);
  const nodes = shown.map((e, i) => {
    const { added, removed, modified } = e.counts;
    const counts = [added && `+${added}`, modified && `~${modified}`, removed && `−${removed}`].filter(Boolean).join(" ");
    return {
      id: `t${i}`,
      label: e.label.length > 30 ? `${e.label.slice(0, 29)}…` : e.label,
      sublabel: `${day(e.at)}${e.author ? ` · ${e.author}` : ""}`,
      detail: [counts, e.highlights[0]].filter(Boolean).join(" · ").slice(0, 60) || "no changes",
      icon: SOURCE_ICON[e.source],
      variant: (e.source === "current" ? "primary" : e.source === "commit" ? "accent" : removed > added ? "danger" : undefined) as any,
    };
  });
  return {
    title: `Change history · ${name}`,
    direction: "LR",
    nodes,
    edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })),
  };
}

export function TimelineSection({ diagramId, projectId, path, name, style }: { diagramId: string; projectId: string | null; path: string; name: string; style: string }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = async () => {
    try {
      await board.saveNow();
      setEntries(await api(`/api/diagrams/${diagramId}/timeline?limit=40`));
    } catch (e) {
      toast((e as Error).message);
    }
  };
  useEffect(() => {
    setEntries(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagramId]);

  const compare = async (e: Entry) => {
    try {
      if (e.source === "version") {
        const r = await api(`/api/diagrams/${diagramId}/versions/${e.ref}`);
        startDiff(e.label, r.snapshot.elements ?? []);
      } else if (e.source === "commit" && projectId) {
        const r = await api(`/api/projects/${projectId}/git/show?ref=${e.ref}&path=${encodeURIComponent(path)}`);
        startDiff(`commit ${e.ref.slice(0, 7)}`, JSON.parse(r.content).elements ?? []);
      }
    } catch (err) {
      toast((err as Error).message);
    }
  };

  const insert = async () => {
    if (!entries?.length) return;
    await board.insertSpec(timelineSpec(entries, name), { style, below: true });
    toast("Timeline added below the drawing");
  };

  return (
    <Section
      title="Timeline"
      collapsible
      actions={
        <span className="dm-row dm-row--tight">
          <button className="dm-btn dm-btn--icon" title="Add the last changes to the canvas as a timeline block (for reviews)" onClick={insert} disabled={!entries?.length}>
            <Icon name="lucide:milestone" />
          </button>
          <button className="dm-btn dm-btn--icon" title="Refresh" onClick={load}>
            <Icon name="lucide:refresh-cw" />
          </button>
        </span>
      }
    >
      {!entries && <p className="dm-hint">Loading…</p>}
      {entries && !entries.length && <p className="dm-hint">No history yet. Save a version or commit to start the timeline.</p>}
      <ol className="dm-timeline">
        {[...(entries ?? [])].reverse().map((e) => {
          const key = `${e.source}:${e.ref}`;
          const { added, removed, modified } = e.counts;
          return (
            <li key={key} className={`dm-timeline__item dm-timeline__item--${e.source}`}>
              <span className="dm-timeline__dot">
                <Icon name={SOURCE_ICON[e.source]} size={12} />
              </span>
              <div className="dm-timeline__body">
                <button className="dm-timeline__head" onClick={() => setOpen(open === key ? null : key)} title="Show what changed">
                  <strong>{e.label}</strong>
                  <span className="dm-timeline__counts">
                    {added > 0 && <b className="add">+{added}</b>}
                    {modified > 0 && <b className="mod">~{modified}</b>}
                    {removed > 0 && <b className="del">−{removed}</b>}
                  </span>
                </button>
                <small>
                  {time(e.at)}
                  {e.author ? ` · ${e.author}` : ""}
                  {e.source === "commit" ? ` · ${e.ref.slice(0, 7)}` : ""}
                </small>
                {open === key && (
                  <>
                    <ul className="dm-timeline__changes">
                      {e.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                      {!e.highlights.length && <li>No changes</li>}
                    </ul>
                    {e.source !== "current" && (
                      <button className="dm-btn dm-btn--small" onClick={() => compare(e)}>
                        <Icon name="lucide:git-compare" /> Compare with now
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
