# Drawing and editing

## The canvas

- The canvas is infinite. Scroll to pan, `Ctrl` + scroll to zoom, or hold `Space` and drag. `Shift+1` fits everything on screen and `Shift+2` zooms to the selection.
- Pick tools with the number keys: `1` select, `2` rectangle, `3` diamond, `4` ellipse, `5` arrow, `6` line, `7` pencil, `8` text, `9` image, `0` eraser. Letters work too (`R`, `D`, `O`, `A`, `L`, `P`, `T`).
- Double-click a shape to type a label inside it. Double-click the empty canvas to add free text.
- Arrows that start or end on a shape stay attached when you move it. Hold `Ctrl` while drawing to avoid attaching.
- With a shape selected, `Ctrl` + an arrow key creates a connected shape in that direction (a quick way to build a flowchart).

## Selecting and arranging

- Drag a box to select several elements, or `Shift`+click to add to the selection.
- `Ctrl+G` groups and `Ctrl+Shift+G` ungroups. Cards inserted by DrawMind (box, title, icon) are groups, so they move together.
- Align and distribute from the properties panel on the left when more than one element is selected.
- `Ctrl+D` duplicates, `Delete` removes, `Ctrl+Z` / `Ctrl+Y` undo and redo.
- `Ctrl+Shift+L` locks an element so it can't be moved by accident.
- For automatic arrangement along the arrows, see [Templates and layout](Templates-and-Layout.md).

## Properties

The panel on the left (visible when something is selected) changes stroke and background color, fill, stroke width and style, sloppiness (hand-drawn level), edges (sharp or round), arrow type, font, size and opacity.

To apply a whole designed look at once, use the [style presets and variants](Styles-and-Themes.md) instead.

## Copy, paste and images

- `Ctrl+C` / `Ctrl+V` copy and paste elements on the canvas, between tabs and between diagrams.
- Paste images or SVG from other apps directly onto the canvas.
- **Copy as PNG / SVG**: select the part you want (or nothing for everything), then **Main menu → Copy as PNG** or **Copy as SVG**. Paste it anywhere.
- **Copy in the other theme**: **Main menu → Copy PNG in light/dark theme** copies a light image while you work in dark mode, or the other way round.
- **Main menu → Save as image** exports a file with background and scale options.

## Opening and saving files

- `Ctrl+O` opens files from disk. Each file becomes a new diagram in the current project:
  - `.drawmind` (DrawMind scene), compatible `.excalidraw` / `.json` scenes, PNG or SVG with an embedded scene;
  - Mermaid `.mmd` / `.mermaid` / `.md` (see [Mermaid](Mermaid.md));
  - `docker-compose.yml`, Terraform `.tf` and `package.json` (see [Diagrams from code](Diagrams-from-Code.md)).
- You can also drag files onto the file browser (`Alt+Shift+F`).
- `Ctrl+S` saves the current diagram to a `.drawmind` file on your computer. The diagram is also always saved on the server.

## Search

**Main menu → Find on canvas** (or `Ctrl+F`) finds text in the current diagram. To find diagrams by name, use the search box in the file browser.
