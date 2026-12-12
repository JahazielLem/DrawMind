# Icons

Open **Icons** (`Alt+Shift+I`). DrawMind serves 22,132 icons from your own server, with no external CDN.

| Set | Good for |
|---|---|
| **Lucide** | Clean UI icons: server, database, user, shield, cloud… |
| **Tabler** | A large set of outline icons, many security and dev topics. |
| **Material Design Icons** | Very broad coverage, filled and outline. |
| **Simple Icons** | Brand logos in one color. |
| **Logos** | Full-color technology logos: Docker, PostgreSQL, AWS, React… |

## Inserting

1. Search in English ("database", "lock", "kafka"). Filter by set with the chips.
2. Choose how to insert at the top of the panel:
   - **Icon**: just the icon;
   - **Tile**: the icon in a rounded square, with a label below;
   - **Card**: a box with the icon on top and a title, in the selected style.
3. Click the icon. It is placed in the middle of the screen.

To change the color of icons already on the canvas, select them, pick a color and click **Selection → Recolor selected icons**.

## Color and size

- Icons take the selected style's icon color. Pick a **custom color** with the swatch; the choice is remembered per style.
- **Keep the same color in light and dark theme** fixes the icon color (on by default in fixed-color presets).
- **Size** sets the inserted size. Resize later like any element.
- Full-color logos (the *Logos* set) keep their brand colors.

## Icons in specs, Mermaid and agents

Icons are named `set:name`, for example `lucide:server`, `tabler:shield-lock` or `logos:docker-icon`.

- In Mermaid: `A@{ icon: "lucide:cloud", label: "Cloud" }`.
- AI agents look icons up with the `search_icons` tool.
