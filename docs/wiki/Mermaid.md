# Mermaid

Open **Create → Mermaid** in the side panel (`Alt+Shift+M`).

## Mermaid → diagram

Paste Mermaid code and choose:

- **Insert styled**: flowcharts become styled, auto-laid-out diagrams in the selected style, with icons.
- **Replace**: the same, replacing the whole canvas.
- **Native**: the generic converter, which also supports sequence, class and other diagram types (plain shapes, no DrawMind styling).

Icons and roles in flowcharts:

```mermaid
flowchart LR
  user@{ icon: "lucide:user", label: "User" }
  api@{ icon: "lucide:server", label: "API" }
  db[(Database)]
  user --> api --> db
```

Subgraphs become groups. Node shapes (`[ ]`, `( )`, `{ }`, `[( )]`…) map to boxes, pills, diamonds and so on.

You can also open `.mmd` files with `Ctrl+O`; each one becomes a new styled diagram.

## Diagram → Mermaid

**Export canvas to Mermaid** turns shapes, labels and connected arrows into a flowchart. Icons and styles are kept in `%% dm:` comments, so importing the result again restores them.

Every diagram saved in a git project also gets a `.mmd` sidecar file, which makes git diffs readable.
