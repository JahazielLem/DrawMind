# AGENTS.md

Instructions for AI coding agents (Codex, Claude Code, …) working **with** DrawMind (drawing diagrams through its MCP server) or **on** DrawMind (changing this repository).

## Drawing diagrams with DrawMind (MCP)

DrawMind exposes an MCP server at `http://localhost:3210/mcp` (Streamable HTTP, stateless). Setup for each client is in the README, section "Connect AI agents".

Workflow that gives good results:

1. Call `drawmind_guide` once per session. It returns the diagram spec schema, the style presets and the layout rules.
2. Find the target: `list_projects` → `list_diagrams`, or `create_diagram`. If the user refers to "this", "the selected boxes" or "what I have open", call `get_user_selection`.
3. Pick a style with `list_styles` (for example `neon`, `graphite` cards, `sketch` hand-drawn) and look icons up with `search_icons` (ids look like `lucide:server`, `tabler:shield-lock` or `logos:docker-icon`).
4. Draw:
   - `apply_spec` for new or restructured diagrams. You describe nodes, edges and groups, and DrawMind does the layout and styling. Prefer it over placing elements by hand.
   - `apply_mermaid` when the user gives Mermaid (flowcharts get the full styling and icons).
   - `use_template` to start from a template (`list_templates`), then adapt it.
   - `diagram_from_code` to draw a project's `docker-compose.yml`, `*.tf` or `package.json` files (read them, pass their contents).
   - `add_elements` / `update_elements` for small edits to an existing drawing, such as moving, recoloring or relabeling an element.
   - `auto_layout` to tidy a drawing after manual edits.
5. Read the result back with `get_diagram` (spec + Mermaid + compact elements) to check it.
6. Run `save_version` before large rewrites; `compare_versions` reports what changed since then and `get_timeline` gives the whole history. Use `git` for commit/push/pull of the project when the user asks.

Changes show up live in every open browser tab, so tell the user to look at the page rather than describing the diagram at length.

Good diagram rules (the guide has the full list):
- 3–15 nodes per diagram.
- A short `label` with an optional `sublabel` (role) and `detail` (keywords).
- One icon per node.
- Groups for boundaries such as cloud, VPC or team.
- `variant` to highlight: `primary` for the main path, `danger` for threats, `muted` for external systems.

## Working on this repository

```
packages/core   Pure TS shared by server and web: styles, color engine, diagram spec + layout, element factories, Mermaid ⇄ spec, scene merge
packages/engine Source of the canvas engine (MIT) with DrawMind's extension points; see its UPSTREAM.md
apps/server     Fastify + node:sqlite + simple-git + Claude API + MCP + icon sets (Iconify JSON)
apps/web        React app around the canvas engine, DrawMind panels (icons, styles, layers, AI, Mermaid, versions/git, files)
bin/            drawmind-mcp.mjs — dependency-free stdio ⇄ HTTP MCP bridge
```

Commands:
- `npm install`
- `npm run dev:server` serves the API and MCP on :3210.
- `npm run dev:web` serves Vite on :5173 and proxies /api and /mcp.
- `npm run typecheck` must pass before you commit.
- `npm run build` builds the web app.
- `docker compose up -d --build` runs the production image on :3210.

Conventions:
- All UI text, messages, comments and docs are in English.
- The canvas engine package is imported **only** from `apps/web/src/editor.tsx`. Use the names it re-exports (`Editor`, `EditorAPI`, `restoreElements`, `menuItem`, `CommandPalette`, …) everywhere else. Engine UI strings are rebranded in `apps/web/vite.config.ts`.
- Don't put DrawMind features in `packages/engine`. Use its extension points from `apps/web/src/native.tsx` (context menu, properties panel, toolbar, command palette). If a new extension point is unavoidable, keep it generic, mark it with a `DRAWMIND` comment, list it in `packages/engine/UPSTREAM.md` and add its types to `apps/web/src/engine-extensions.d.ts`.
- Diagrams are stored with **canonical (light-theme) colors**. Dark mode is a display transform done in `apps/web/src/engine.ts`. Never write display colors back to the server.
- Element metadata lives in `customData.dm` (see `packages/core/src/elements.ts`): `kind`, `role`, `variant`, `preset`, `lock` (fixed colors), `icon`, `layer`.
- Diagram files are `.drawmind` (JSON scene). `.mmd` sidecars are generated for readable git diffs.
- New MCP tools go in `apps/server/src/mcp.ts`. Keep their descriptions precise, because agents rely on them.
