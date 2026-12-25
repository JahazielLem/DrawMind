# Projects and files

Projects and diagrams live in the **workspace**, the sidebar on the left. Hide or show it with `Alt+Shift+F`, the button in the footer or **Main menu → Show workspace**. On narrow windows it slides over the canvas.

## Projects

- A **project** is a set of diagrams with its own git repository. The project name at the top of the workspace opens a menu to switch projects or create one.
- Diagrams have a **path** inside the project (for example `arch/overview.drawmind`), so you can organize them in folders. Folders show as a tree you can fold. Hover a diagram for **Rename or move** (name and folder), **Duplicate** and **Delete**; hover a folder to add a diagram to it or rename it (every diagram inside moves with it).

## Diagrams

- **New diagram** asks for a name and an optional folder (`architecture/cloud` creates subfolders); it takes the selected style's background.
- **Recent** lists the diagrams you opened last. The footer's back / forward buttons (`Alt+Shift+←` / `→`) move through the diagrams you opened in this session, like a browser.
- Click a diagram to open it. The URL (`#/d/<id>`) links straight to it, and DrawMind reopens the last one you used.
- **Duplicate** copies a diagram; **Delete** removes it (it asks first).
- **Search diagrams…** filters by name and path.
- **Open file…** and drag & drop import `.drawmind`, `.excalidraw`/`.json`, `.mmd`, PNG/SVG with an embedded scene, `docker-compose.yml`, `.tf` and `package.json`. Each becomes a new diagram.

## On disk

- On the server, diagrams live in SQLite. Each project's git repository holds one `.drawmind` file per diagram plus a `.mmd` sidecar for readable diffs.
- `Ctrl+S` downloads the current diagram as a `.drawmind` file. Open it later with `Ctrl+O`, on this or another DrawMind instance.
