# Templates and layout

Templates are in **Create → Templates** (`Alt+Shift+T`); **Arrange** is at the end of the **Style** tab (`Alt+Shift+Y`).

## Templates

| Category | Templates |
|---|---|
| Architecture | Web app architecture, Microservices, Data pipeline |
| Process | CI/CD pipeline, Login flow |
| Organization | Team org chart |
| Security | Threat model, Incident response |
| Product | System context (C4) |

- Previews are rendered in the **selected style**; change it in Styles and the previews update.
- **Insert** adds the template in the middle of the screen, next to what you have.
- **Replace canvas** clears the canvas first (it asks before deleting anything).

After inserting, edit labels by double-clicking, recolor with `Alt+1…7`, and add or remove cards as usual.

AI agents can use the same templates with `list_templates` and `use_template`.

## Auto layout

Auto layout arranges shapes as a graph that follows their arrows. It's the quickest way to tidy a hand-drawn diagram or one you edited a lot.

1. Select the shapes to arrange, or select nothing to arrange the whole canvas.
2. Click a direction: **top → bottom**, **left → right**, **bottom → top** or **right → left**.
3. Choose the spacing: **compact**, **normal** or **roomy**.

What it does:

- Cards (box + texts + icon), grouped elements and labels move together.
- Group boxes (for example a VPC or a team) are resized to fit their members again.
- Arrows are re-routed between the shapes they connect, and their labels follow.
- The diagram title stays where it is, above the arranged area.
- Shapes without arrows are placed too, alongside the rest.

`Alt+Shift+R` repeats the last direction and spacing. `Ctrl+Z` undoes the layout in one step.

Agents can do the same with the `auto_layout` tool.
