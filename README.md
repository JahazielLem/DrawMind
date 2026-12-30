<p align="center">
  <img src="docs/logo.png" width="96" alt="DrawMind logo" />
</p>

<h1 align="center">DrawMind</h1>

<p align="center">
  <strong>A self-hosted whiteboard for diagrams that evolve with your code.</strong><br/>
  Sketch by hand, import Mermaid or draw with an MCP agent. Review changes in Git.
</p>

<p align="center">
  <a href="https://github.com/JahazielLem/DrawMind/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/JahazielLem/DrawMind/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <a href="LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/license-Apache--2.0-3159a3" /></a>
  <a href="docs/wiki/Self-Hosting.md"><img alt="Self-host with Docker" src="https://img.shields.io/badge/Docker-self--hosted-1466ad?logo=docker&amp;logoColor=white" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/wiki/Home.md">User guide</a> ·
  <a href="#connect-ai-agents">Connect AI agents</a> ·
  <a href="SECURITY.md">Security</a>
</p>

## Quick start

With Docker Compose installed, clone the repository and start the app. The example uses a random token for this session. Keep it available for the browser prompt.

```bash
git clone https://github.com/JahazielLem/DrawMind.git
cd DrawMind
export DRAWMIND_TOKEN="$(openssl rand -hex 32)"
docker compose up -d --build
```

Open [localhost:3210](http://localhost:3210). Read the token locally with `printf '%s\n' "$DRAWMIND_TOKEN"`. For repeat use, store it in a private, untracked `.env` file. The editor works without an AI key.

> [!IMPORTANT]
> Compose publishes port 3210 on all interfaces by default. For a local-only install, change the port mapping to `127.0.0.1:3210:3210` before starting. Read the [deployment guidance](SECURITY.md#deployment-boundaries) before sharing an instance.

### Try your first diagram

Open **Create → Mermaid** with <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>. Copy the source of this example and choose **Insert styled**.

```mermaid
flowchart LR
  A[Browser] --> B[API]
  B --> C[SQLite]
```

Add a cache beside the API, save a version and open **History** to compare the two drawings. When you commit, DrawMind stores the editable scene and a Mermaid file you can review as text.

| Start with | What you can do |
| --- | --- |
| [A blank canvas](docs/wiki/Drawing-and-Editing.md) | Draw by hand or apply a style preset. Organize 22,000+ icons and shapes into layers. |
| [A codebase](docs/wiki/Diagrams-from-Code.md) | Turn Docker Compose, Terraform or npm workspaces into an editable architecture diagram. |
| [An AI agent](docs/wiki/AI-and-Agents.md) | Ask Codex or Claude Code to edit the selection through MCP and watch the canvas update. |
| [An existing project](docs/wiki/Versions-Timeline-and-Git.md) | Compare snapshots, restore earlier drawings or push to your own Git remote. |


## Features

<details>
<summary>Explore the full feature list</summary>

### Canvas & editing
- **Infinite canvas** with smooth pan/zoom and good performance on large scenes.
- **The full set of whiteboard shortcuts**: tools on number keys, `Ctrl+D` to duplicate, `Ctrl+G` to group, arrow binding, alignment, and so on. DrawMind adds its own shortcuts (table below).
- **DrawMind built into the editor**: style actions in the right-click menu, variant swatches and *Restyle* in the properties panel, Icons and Templates buttons in the toolbar, and every DrawMind command in the command palette (`Ctrl+/`).
- **Copy & paste** inside the canvas, between tabs and from other apps (text, images, SVG).
- **Copy as PNG / SVG**: select a block of the diagram and copy it as an image from the main menu. You can also copy it in the *other* theme, for example a light PNG while you work in dark mode.
- **Open and save files from the UI**: `Ctrl+O` opens `.drawmind`, compatible `.excalidraw`/`.json` scenes, Mermaid `.mmd` and PNG/SVG with an embedded scene. `Ctrl+S` saves a `.drawmind` file. You can also drag and drop files onto the workspace.

### Styles
- **Style presets**:
  - **Neon**: navy boxes with neon cyan borders.
  - **Graphite Cards**: dark cards with cyan icons.
  - **Sketch**: classic hand-drawn look.
  - **Blueprint**
  - **Clean Light**
  - **Pastel Sketch**
- **Variants** for each preset (primary, accent, muted, highlight, danger, success) that you apply to the selection with one click, or with `Alt+1`…`Alt+7`.
- **Copy & paste style** (`Ctrl+Alt+C` / `Ctrl+Alt+V`): copies the look of a card, arrow or text onto other elements. A styled card stays a card (box, title, subtitle and icon each get their role color), and it works the same in light and dark mode.
- **Hand-drawn ⇄ clean**: converts any selection between the sketchy stroke with a handwritten font and crisp lines.
- **Default drawing style**: new shapes you draw pick up the active preset.

### Templates & layout
- **Template gallery** (`Alt+Shift+T`): web architecture, microservices, data pipeline, CI/CD, login flow, org chart, threat model, incident response and C4 system context. Previews render in your selected style; insert next to your drawing or replace the canvas.
- **Auto layout**: arranges the selection (or the whole canvas) as a graph that follows its arrows, in any direction and with compact, normal or roomy spacing. Cards, groups and labels move together and arrows are re-routed. `Alt+Shift+R` repeats the last layout; `Ctrl+Z` undoes it.

- **Diagrams from code**: open a project folder, pick files or paste text, and DrawMind draws `docker-compose.yml` (services, ports, dependencies, networks, volumes), Terraform `*.tf` (resources and modules linked by their references, grouped by VPC) and `package.json` workspaces (packages, internal dependencies, notable libraries). Opening or dropping these files with `Ctrl+O` creates a diagram too. Parsing happens locally.

### Light / dark theme
- **Automatic**: follows the operating system, or you set it manually (`Alt+Shift+D` toggles it).
- **Adaptive or fixed colors**: adaptive colors invert in dark mode, like a classic whiteboard. Fixed colors look the same in both themes, so neon and brand palettes never get washed out. The canvas background can be fixed too.

### Icons
- **22,132 icons** served by your own instance, with no CDN:

  | Set | Icons |
  |---|---|
  | Lucide | 2,181 |
  | Tabler | 6,934 |
  | Material Design Icons | 7,447 |
  | Simple Icons | 3,477 brands |
  | SVG Logos | 2,093 full-color logos |

- Insert an icon as a **plain icon**, a **tile** or a **card** with a title and subtitle. Icons are recolorable and follow the theme.

### Layers
- Layers with **opacity (transparency)**, visibility, lock, ordering and an active layer.
- New elements go to the active layer. You can move a selection to another layer or select a whole layer.

### Mermaid ⇄ diagram
- **Mermaid → styled diagram**: flowcharts become styled, auto-laid-out diagrams, with icons through `A@{ icon: "lucide:cloud", label: "Cloud" }`.
- **Native import** for the other Mermaid diagram types (sequence, class, …).
- **Diagram → Mermaid**: exports shapes, labels and connected arrows as a flowchart. Icons and styles survive in `%% dm:` comments.

### AI
- **Built-in generator**: describe a diagram and get it laid out, styled and with icons. It can also edit the current diagram or the selection. It uses Claude (`claude-opus-5-5` by default) and needs `ANTHROPIC_API_KEY`.
- **MCP server** at `/mcp`: Codex, Claude Code and other agents can create, read and edit diagrams. They see what you have selected, and **their changes appear live** in your browser.
- Agents get a drawing guide (`drawmind_guide`) and a compact **diagram spec** (nodes, edges, groups, icons, variants). DrawMind does the layout and styling, so agents produce good diagrams instead of guessing pixel positions.

### Files, versions & git
- **Workspace**: a sidebar beside the canvas with projects, a folder tree, recent diagrams and search; back / forward move between the diagrams you opened. Diagrams live in SQLite.
- **Version history**: a snapshot every 10 minutes of editing, plus named snapshots on demand, each restorable.
- **Timeline**: versions and git commits in time order, each with `+added ~changed −removed` counts and the main changes ("Added Redis", "Changed API Gateway (text)"). Unchanged autosaves are skipped. One click adds the history to the canvas as a timeline block for architecture reviews.
- **Visual diff**: compare the drawing with any saved version or git commit. Added, removed and changed elements are highlighted on the canvas (moved ones also show where they were), with a clickable list of changes.
- **Git per project**:
  - commit, push, pull, per-file history, and loading the diagram as it was in any commit;
  - each diagram is written as a `.drawmind` file plus a `.mmd` Mermaid sidecar, so diffs are readable;
  - remotes: GitHub, Gitea, Forgejo, GitLab (HTTPS + token or SSH), or a local path / bare repository.
- **Live sync**: edits from other tabs and agents are merged per element and pushed over Server-Sent Events.

### Self-hosting
- **One Docker container** with no external services: SQLite and git repositories live in a single volume.
- An optional bundled **Forgejo** keeps your diagram repositories on your own server.
- An optional **access token** protects the API and the MCP endpoint.

</details>

## Documentation

The [wiki](docs/wiki/Home.md) explains every feature step by step: styles and themes, icons, templates and layout, diagrams from code, Mermaid, AI agents, versions, timeline and git, shortcuts and self-hosting.

### Docker configuration

Environment variables (put them in `.env` or your environment):

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Enables the built-in AI generator. Optional: MCP agents work without it. |
| `DRAWMIND_AI_MODEL` | Model for the generator, default `claude-opus-5-5`. |
| `DRAWMIND_AI_EFFORT` | `low` / `medium` / `high` / `xhigh` / `max`, default `medium`. |
| `DRAWMIND_TOKEN` | Protects the API and MCP with a bearer token. The web app asks for it once. |
| `PUBLIC_URL` | Public URL of the instance, used in links returned to agents. |

Data (SQLite + git repositories) is stored in the `/data` volume. To edit a project's repository from the host, mount it with `./my-diagrams:/data/repos/<project-slug>`. To also run a self-hosted Forgejo, use `docker compose --profile forgejo up -d`.

## Development

Use Node.js 24, npm and Git. Run the two development servers in separate terminals.

```bash
npm ci
npm run typecheck
npm test
npm run build
```

```bash
npm run dev:server   # API + MCP on http://localhost:3210
npm run dev:web      # web app on http://localhost:5173 (proxies to the API)
```

[CI](.github/workflows/ci.yml) runs on pull requests and pushes to main. It checks TypeScript, tests a Mermaid round trip, builds the production image and verifies web assets, API authentication and MCP initialization in a disposable container.

## Shortcuts

<details>
<summary>Keyboard reference</summary>

All standard whiteboard shortcuts work (press `?` in the app for the full list). DrawMind adds:

| Shortcut | Action |
|---|---|
| `Ctrl+/` | Command palette, with DrawMind's commands |
| `Ctrl+O` | Open a file from disk |
| `Ctrl+S` | Save to disk (`.drawmind`) |
| `Alt+Shift+F` | Show / hide the workspace (projects, folders, diagrams) |
| `Alt+Shift+←` / `Alt+Shift+→` | Back / forward between diagrams |
| `Alt+Shift+P` | Show / hide the side panel (last tab) |
| `Alt+Shift+I` | Icons |
| `Alt+Shift+Y` | Style |
| `Alt+Shift+T` | Create → Templates |
| `Alt+Shift+A` | Create → AI |
| `Alt+Shift+M` | Create → Mermaid |
| `Alt+Shift+C` | Create → From code |
| `Alt+Shift+L` | Layers |
| `Alt+Shift+H` | History (timeline, versions, git) |
| `Alt+Shift+B` | Library |
| `Alt+Shift+R` | Auto layout (last direction) |
| `Alt+1` … `Alt+7` | Variant: default, primary, accent, muted, highlight, danger, success |
| `Ctrl+Alt+C` / `Ctrl+Alt+V` | Copy / paste style |
| `Esc` | Close a version comparison |
| `Alt+Shift+D` | Toggle light/dark theme |

</details>

## Connect AI agents

DrawMind must be running first (`docker compose up -d` or `npm run dev:server`). The MCP endpoint is `http://localhost:3210/mcp`.

### Codex

**Option A: Streamable HTTP** (Codex CLI with HTTP MCP support, checked with 0.177):

```bash
codex mcp add drawmind --url http://localhost:3210/mcp
```

If you set `DRAWMIND_TOKEN`, add `--bearer-token-env-var DRAWMIND_TOKEN` and export that variable before you start Codex.

**Option B: stdio bridge** (works with any Codex version or other stdio-only client). The bridge is a single dependency-free script in this repository:

```bash
codex mcp add drawmind --env DRAWMIND_URL=http://localhost:3210 -- node /absolute/path/to/DrawMind/bin/drawmind-mcp.mjs
```

Both options write an entry to `~/.codex/config.toml`. You can also edit that file by hand:

```toml
# Option A
[mcp_servers.drawmind]
url = "http://localhost:3210/mcp"

# Option B (use one or the other, not both)
# [mcp_servers.drawmind]
# command = "node"
# args = ["/absolute/path/to/DrawMind/bin/drawmind-mcp.mjs"]
# env = { DRAWMIND_URL = "http://localhost:3210" }   # add DRAWMIND_TOKEN = "…" if needed
```

Then:

1. Check the connection with `codex mcp list` (or `/mcp` inside a Codex session). `drawmind` should be listed with its 20 tools.
2. Open DrawMind in the browser and keep the diagram visible.
3. Ask Codex, for example: *"Using DrawMind, draw the architecture of this repository in the graphite style with icons"*, or *"Make the boxes I have selected in DrawMind use the danger variant"*.
4. Watch the diagram change live. Codex follows [`AGENTS.md`](AGENTS.md), which tells it how to use the tools well.

### Claude Code

```bash
claude mcp add --transport http drawmind http://localhost:3210/mcp
# with a token: add  --header "Authorization: Bearer $DRAWMIND_TOKEN"
```

### Other MCP clients

Use the HTTP endpoint `http://localhost:3210/mcp`. If the client only supports stdio, use `node bin/drawmind-mcp.mjs` (configured with `DRAWMIND_URL` and `DRAWMIND_TOKEN`).

### Tools

<details>
<summary>MCP tool reference</summary>

| Tool | What it does |
|---|---|
| `drawmind_guide` | How to design good diagrams, the spec schema and the styles. Call this first. |
| `list_styles`, `search_icons` | Discover presets and icons. |
| `list_projects`, `list_diagrams`, `create_diagram` | Find or create diagrams. |
| `get_diagram` | Read a diagram as spec + Mermaid + compact elements. |
| `apply_spec`, `apply_mermaid` | Draw or replace a diagram with automatic layout and styling. |
| `add_elements`, `update_elements` | Fine-grained edits. |
| `list_templates`, `use_template` | Starter diagrams drawn in any style. |
| `diagram_from_code` | Draw Docker Compose, Terraform or package.json files as an architecture diagram. |
| `auto_layout` | Tidy a diagram or a selection along its arrows. |
| `compare_versions` | What changed since a saved version. |
| `get_timeline` | Versions and commits in time order with what changed at each step. |
| `get_user_selection` | What the user has selected in the browser right now. |
| `save_version`, `git` | Snapshots, and commit / push / pull / log. |

</details>

## Architecture

```
packages/core   Styles, color engine, diagram spec, layout, element factories, Mermaid ⇄ spec, scene merge
packages/engine The canvas editor's source with DrawMind's extension points (see UPSTREAM.md)
apps/server     Fastify + SQLite (node:sqlite) + git (simple-git) + Claude API + MCP + icon sets
apps/web        React app: canvas editor + DrawMind panels (files, icons, styles, layers, AI, Mermaid, versions/git)
bin/            drawmind-mcp.mjs, a stdio ⇄ HTTP MCP bridge
```

- **A small fork of the editor.** The canvas engine's source lives in `packages/engine`. Its changes are a handful of generic extension points: context-menu entries, a properties-panel section and toolbar buttons. Every DrawMind feature plugs into them from `apps/web/src/native.tsx`, which keeps upstream updates easy (`packages/engine/UPSTREAM.md`). Only `apps/web/src/editor.tsx` imports the engine.
- **Per-element dark mode.** A typical whiteboard dark mode inverts the whole canvas with a CSS filter, which ruins designed palettes. DrawMind runs the canvas in light mode, keeps the dark UI chrome, and converts colors element by element (`apps/web/src/engine.ts`). The server and git always store canonical (light-theme) colors.
- **Sync.** Saves carry a base version. If an agent changed the diagram in the meantime, changes are merged per element and the higher element version wins. Remote changes arrive over Server-Sent Events.

## Known limitations

- Styled Mermaid import covers flowcharts. Other Mermaid diagram types use the native converter, and export to Mermaid produces flowcharts.
- In dark mode the color picker shows light-theme swatches. A picked color is treated as a light-theme color and adapted.
- SVGs pasted by hand do not adapt to the theme. DrawMind icons do.
- There is no real-time multi-user collaboration with cursors. Changes from other tabs and agents are merged and shown live.

## Security

[Report a vulnerability privately](https://github.com/JahazielLem/DrawMind/security/advisories/new) or read the [security policy](SECURITY.md).

## License

DrawMind’s original code is licensed under [Apache 2.0](LICENSE). The bundled Excalidraw engine retains its [MIT license](packages/engine/LICENSE). See [NOTICE](NOTICE), the [engine changes](packages/engine/UPSTREAM.md) and the credits below for third-party materials.

## Acknowledgements

DrawMind exists thanks to **[Excalidraw](https://github.com/excalidraw/excalidraw)**, the open-source virtual whiteboard by the Excalidraw team and contributors. Its editor powers DrawMind's canvas, tools, shortcuts and hand-drawn rendering. Its source (v0.18.1) is included in `packages/engine` under the MIT license, copyright (c) 2020 Excalidraw, with a few small extension points that are listed in `packages/engine/UPSTREAM.md`. Thank you for building and open-sourcing such a great tool. If you like DrawMind, please support the original project.

DrawMind also builds on:

- [mermaid-to-excalidraw](https://github.com/excalidraw/mermaid-to-excalidraw) (MIT) for native Mermaid import.
- [Mermaid](https://mermaid.js.org/) (MIT).
- [Rough.js](https://roughjs.com/) (MIT), the hand-drawn rendering used by the editor.
- [Dagre](https://github.com/dagrejs/dagre) (MIT) for automatic layout.
- The icon sets through [Iconify](https://iconify.design/):
  - [Lucide](https://lucide.dev/) (ISC)
  - [Tabler Icons](https://tabler.io/icons) (MIT)
  - [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache 2.0)
  - [Simple Icons](https://simpleicons.org/) (CC0)
  - [SVG Logos](https://github.com/gilbarbara/logos) (CC0)

  Brand icons are trademarks of their owners.
- The editor's bundled fonts (Excalifont, Virgil, Nunito, Lilita One, Comic Shanns, Cascadia Code, Liberation Sans), under their respective open font licenses.
- [Fastify](https://fastify.dev/), [simple-git](https://github.com/steveukx/git-js), the [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk) and the [Anthropic SDK](https://github.com/anthropics/anthropic-sdk-typescript).

DrawMind is an independent project. It is not affiliated with or endorsed by Excalidraw.
