# Projects and files

Open the file browser with `Alt+Shift+F`, the folder button in the footer, or **Main menu → Files & projects**.

## Projects

- A **project** is a set of diagrams with its own git repository. The selector at the top switches projects; the folder button creates one.
- Diagrams have a **path** inside the project (for example `arch/overview.drawmind`), so you can organize them in folders. Use **Rename / move** to change the name or the path.

## Diagrams

- **New** creates an empty diagram in the current project; it takes the selected style's background.
- Click a diagram to open it. The URL (`#/d/<id>`) links straight to it, and DrawMind reopens the last one you used.
- **Duplicate** copies a diagram; **Delete** removes it (it asks first).
- **Search diagrams…** filters by name and path.
- **Open file…** and drag & drop import `.drawmind`, `.excalidraw`/`.json`, `.mmd`, PNG/SVG with an embedded scene, `docker-compose.yml`, `.tf` and `package.json`. Each becomes a new diagram.

## On disk

- On the server, diagrams live in SQLite. Each project's git repository holds one `.drawmind` file per diagram plus a `.mmd` sidecar for readable diffs.
- `Ctrl+S` downloads the current diagram as a `.drawmind` file. Open it later with `Ctrl+O`, on this or another DrawMind instance.
