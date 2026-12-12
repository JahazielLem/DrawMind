import { useEffect, useState } from "react";
import { STYLE_PRESETS, elementsToSpec, specToMermaid, type DiagramSpec } from "@drawmind/core";
import { api } from "../api";
import { board } from "../board";
import { Icon, Section, toast } from "../ui";
import { useBoard } from "../App";

const EXAMPLES = [
  "Org chart of an AI agent team: Project Owner on top, an architect agent below, then backend and frontend agents, and a shared repository at the bottom",
  "E-commerce platform architecture: web app, API gateway, services, database, cache and payment provider",
  "OAuth2 login flow with MFA, including decisions",
  "CI/CD pipeline with GitHub Actions, Docker and Kubernetes",
];

export function AiPanel() {
  const [prompt, setPrompt] = useState("");
  const { style } = useBoard();
  const setStyle = (id: string) => board.setStyle(id);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ configured: boolean; model: string } | null>(null);
  const [last, setLast] = useState<DiagramSpec | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/ai/status").then(setStatus).catch(() => {});
  }, []);

  const generate = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    setError("");
    try {
      let currentSpec: DiagramSpec | undefined;
      if (edit) {
        const sel = board.selectedIds();
        const canon = board.canonicalElements().filter((e) => !e.isDeleted);
        currentSpec = elementsToSpec(sel.size ? canon.filter((e) => sel.has(e.id) || (e.containerId && sel.has(e.containerId)) || e.groupIds?.length) : canon);
      }
      const { spec } = await api("/api/ai/generate", { method: "POST", json: { prompt, style, currentSpec } });
      setLast(spec);
      await board.insertSpec(spec, { style, replace: edit });
      toast(`Diagram generated: ${spec.nodes.length} nodes`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const mcpUrl = `${location.origin}/mcp`;
  return (
    <div className="dm-panel">
      <Section title="Generate with AI">
        <textarea
          className="dm-textarea"
          rows={5}
          placeholder="Describe the diagram… (Ctrl+Enter to generate)"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && generate()}
        />
        <div className="dm-row">
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {STYLE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <label className="dm-check" title="Sends the current diagram (or the selection) and replaces it with the edited version">
            <input type="checkbox" checked={edit} onChange={(e) => setEdit(e.target.checked)} /> Edit current
          </label>
        </div>
        <button className="dm-btn dm-btn--primary dm-btn--wide" disabled={busy || !prompt.trim()} onClick={generate}>
          <Icon name={busy ? "lucide:loader" : "lucide:sparkles"} className={busy ? "dm-spin" : ""} /> {busy ? "Generating…" : "Generate diagram"}
        </button>
        {error && <p className="dm-error">{error}</p>}
        {status && !status.configured && (
          <p className="dm-hint">
            Set <code>ANTHROPIC_API_KEY</code> on the server to use the built-in generator ({status.model}). You can also bring your own agent over MCP.
          </p>
        )}
        <div className="dm-examples">
          {EXAMPLES.map((ex) => (
            <button key={ex} className="dm-example" onClick={() => setPrompt(ex)}>
              {ex}
            </button>
          ))}
        </div>
      </Section>
      {last && (
        <Section title="Last result (Mermaid)">
          <pre className="dm-code">{specToMermaid(last)}</pre>
        </Section>
      )}
      <Section title="External agents (MCP)">
        <p className="dm-hint">Claude Code, Codex or any MCP client can read and draw on this board live:</p>
        <pre className="dm-code">{`# Claude Code\nclaude mcp add --transport http drawmind ${mcpUrl}`}</pre>
        <pre className="dm-code">{`# Codex\ncodex mcp add drawmind --url ${mcpUrl}`}</pre>
        <button className="dm-btn" onClick={() => navigator.clipboard.writeText(mcpUrl).then(() => toast("URL copied"))}>
          <Icon name="lucide:copy" /> Copy MCP URL
        </button>
        <p className="dm-hint">This diagram's id: <code>{board.state.diagramId}</code></p>
      </Section>
    </div>
  );
}
