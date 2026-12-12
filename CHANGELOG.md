# Changelog

All notable changes to DrawMind are listed here. Versions follow [semantic versioning](https://semver.org/).

## 0.2.0 — 2026-12-12

### Added
- **Diagrams from code**: draw `docker-compose.yml` (services, ports, dependencies, networks, volumes), Terraform `*.tf` (resources, modules and data sources linked by references, grouped by VPC) and `package.json` workspaces (packages, internal dependencies, notable libraries). From a project folder, files or pasted text, or by opening the files with `Ctrl+O`.
- **Timeline**: saved versions and git commits in time order with `+added ~changed −removed` counts and the main changes; insert the history into the canvas as a timeline block for reviews.
- **Visual diff**: compare the drawing with any saved version or git commit, with changes highlighted on the canvas and a clickable list.
- **Templates**: nine starter diagrams (web architecture, microservices, data pipeline, CI/CD, login flow, org chart, threat model, incident response, C4 context), previewed and inserted in the selected style.
- **Auto layout**: arrange the selection or the canvas along its arrows in four directions and three spacings (`Alt+Shift+R` repeats it).
- **Style shortcuts**: copy and paste style (`Ctrl+Alt+C` / `Ctrl+Alt+V`) and variants with `Alt+1`…`Alt+7`.
- **MCP tools**: `diagram_from_code`, `get_timeline`, `compare_versions`, `list_templates`, `use_template`, `auto_layout` (20 tools in total).
- **Wiki** in `docs/wiki` covering every feature.

### Changed
- The selected style is the drawing default and is shared by every panel and by MCP agents.
- Auto zoom when opening a diagram is capped at 100%.

### Fixed
- New shapes used the hand-drawn look even with a clean style selected.
- The light/dark toggle could ignore clicks, and `Alt+Shift+D` did nothing.
- Drawing colors could revert after switching style or theme in dark mode.
- A diagram stayed empty if the server restarted while it was loading.
- Long git paths overflowed the Versions panel.

## 0.1.0 — 2026-12-11

First release: infinite canvas with style presets and a hand-drawn mode, 22,000+ icons, per-element dark mode, layers with opacity, Mermaid import and export, AI generator, MCP server, projects in SQLite, version history, git per project and a Docker image.
