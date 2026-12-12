# Styles and themes

## Style presets

Open **Styles** (`Alt+Shift+Y`). A preset defines colors, fills, stroke, font, corner rounding, the canvas background and whether the look is hand-drawn.

| Preset | Look |
|---|---|
| **Neon** | Cyan neon outlines on navy, glowing org-chart look. Fixed colors. |
| **Graphite** | Dark graphite cards with soft borders. |
| **Sketch** | Hand-drawn strokes and handwritten font on white. |
| **Blueprint** | White lines on blueprint blue. |
| **Clean light** | Crisp, minimal light diagrams. |
| **Pastel sketch** | Hand-drawn with soft pastel fills. |

### The selected style

Clicking a preset makes it **the selected style**. It is used by:

- new shapes you draw (stroke, fill, font, roughness, corners);
- icons, cards and templates you insert;
- the AI generator and Mermaid import;
- AI agents connected through MCP, when they don't ask for a specific style;
- an empty canvas, which takes the preset's background.

Existing elements don't change until you apply the style to them.

### Applying a style

- **Apply style**: restyles the selection (or everything when nothing is selected) with the selected preset.
- **Whole canvas**: restyles everything and sets the canvas background.
- **Reset drawing colors & stroke**: puts the drawing defaults back to the selected preset after you changed them by hand.

## Variants

Every preset has seven variants: **default, primary, accent, muted, highlight, danger, success**. Use them to tell a story:

- *primary* for the main path, *accent* for data stores, *muted* for external systems, *danger* for threats, *success* for the happy end.

Click a variant in the Styles panel, or press **`Alt+1` … `Alt+7`** with something selected. The shortcuts keep each element's own preset and only change the variant, so a Graphite card stays Graphite.

Variants are role-aware: a card's box, title, subtitle, details and icon each get the right color.

## Copy and paste style

1. Select an element (a card, an arrow or a text) and press **`Ctrl+Alt+C`**.
2. Select other elements and press **`Ctrl+Alt+V`**.

If the source has a DrawMind style, the target gets the same preset and variant applied by role, so a card stays a card. Otherwise its colors, fill, stroke, roughness, corners and font are copied. Both work the same in light and dark mode. The buttons **Copy style** / **Paste style** in the Styles panel do the same.

## Hand-drawn or clean

**Stroke → Hand-drawn / Clean** switches the selection (or everything) between the sketchy stroke with a handwritten font and crisp lines with a clean font, without touching the colors.

## Light and dark theme

- The **sun/moon button** at the top right (or `Alt+Shift+D`) toggles light and dark.
- **Main menu → Theme** offers *Automatic (system)*, *Light* or *Dark*. Automatic follows your operating system.

### Adaptive and fixed colors

- **Adaptive** colors are inverted for dark mode, like a classic whiteboard: black lines become light lines.
- **Fixed** colors look identical in both themes. Neon or brand palettes use fixed colors so they never get washed out.

In **Styles → Light / dark theme**, *Fix colors* and *Adaptive* change the selection. *Fixed canvas background* keeps the background color in both themes. Presets like Neon are fixed by default.

Diagrams are always stored in their light-theme colors, so git diffs and exports stay consistent; dark mode is only a display.
