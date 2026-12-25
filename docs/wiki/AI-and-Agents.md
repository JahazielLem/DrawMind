# AI and agents

There are two ways to let an AI draw: the built-in generator, and external agents (Codex, Claude Code or any MCP client) that connect to DrawMind.

## Built-in generator

Open **Create → AI** in the side panel (`Alt+Shift+A`).

1. Describe the diagram, for example *"OAuth login flow with MFA, including decisions"*, and press `Ctrl+Enter`.
2. Choose the style (it defaults to the selected style).
3. **Edit current** sends the current diagram (or the selection) and replaces it with the edited version: *"add a Redis cache between the API and the database"*.

The generator needs an Anthropic API key on the server (`ANTHROPIC_API_KEY`, see [Self-hosting](Self-Hosting.md)). It uses `claude-opus-5-5` by default. The panel shows the last result as Mermaid.

## External agents (MCP)

DrawMind runs an MCP server at `http://localhost:3210/mcp`. Agents can list, read, create and edit diagrams, and **you see their changes live** in the browser.

### Connect Codex

```bash
codex mcp add drawmind --url http://localhost:3210/mcp
codex mcp list        # drawmind should appear
```

If your Codex version only supports stdio servers, use the bridge included in the repository:

```bash
codex mcp add drawmind --env DRAWMIND_URL=http://localhost:3210 -- node /path/to/DrawMind/bin/drawmind-mcp.mjs
```

Codex loads MCP servers when a session starts: restart an open session (`codex resume` brings the conversation back) and check `/mcp` lists the DrawMind tools.

### Connect Claude Code

```bash
claude mcp add --transport http drawmind http://localhost:3210/mcp
```

If you set `DRAWMIND_TOKEN`, pass it as a bearer token (`--bearer-token-env-var DRAWMIND_TOKEN` in Codex, `--header "Authorization: Bearer …"` in Claude Code).

### What to ask

- *"Using DrawMind, draw this repository's architecture with icons."*
- *"Read docker-compose.yml and infra/*.tf and draw them in DrawMind."* (uses `diagram_from_code`)
- *"Start from the threat model template and adapt it to our API."* (uses `use_template`)
- *"Make the boxes I have selected in DrawMind use the danger variant."* (uses `get_user_selection`)
- *"Tidy the diagram left to right."* (uses `auto_layout`)
- *"What changed in the diagram since yesterday?"* (uses `get_timeline` / `compare_versions`)
- *"Commit the diagrams with the message 'Q3 architecture'."* (uses `git`)

To pass diagrams from a chat where you design them, paste this into the chat:

> Connect to DrawMind with the `drawmind` MCP tools. Call `drawmind_guide` first. For each diagram we made in this conversation: create it with `create_diagram` in the folder `chat/`, draw it with `apply_mermaid` if it is Mermaid or with `apply_spec` otherwise, look up an icon for each node with `search_icons`, check it with `get_diagram`, and list the diagrams you created.

Agents use the style you selected in DrawMind unless you ask for another.

### Tools

| Tool | What it does |
|---|---|
| `drawmind_guide` | How to design good diagrams, the spec schema and the styles. Agents call this first. |
| `list_styles`, `search_icons` | Discover presets (and the selected one) and icons. |
| `list_projects`, `list_diagrams`, `create_diagram` | Find or create diagrams. |
| `get_diagram` | Read a diagram as spec + Mermaid + compact elements. |
| `apply_spec`, `apply_mermaid` | Draw or replace a diagram with automatic layout and styling. |
| `add_elements`, `update_elements` | Fine-grained edits. |
| `get_user_selection` | What you have selected in the browser right now. |
| `list_templates`, `use_template` | Starter diagrams. |
| `diagram_from_code` | Draw Docker Compose, Terraform or package.json files. |
| `auto_layout` | Arrange a diagram or a selection along its arrows. |
| `get_timeline`, `compare_versions` | History and differences between versions. |
| `save_version`, `git` | Snapshots, and commit / push / pull / log. |

The repository's `AGENTS.md` gives coding agents the recommended workflow; Codex reads it automatically.
