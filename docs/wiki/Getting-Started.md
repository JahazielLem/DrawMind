# Getting started

## Install

### With Docker (recommended)

```bash
git clone https://github.com/JahazielLem/DrawMind.git
cd DrawMind
docker compose up -d --build
```

Open <http://localhost:3210>. Your diagrams and git repositories are stored in the `/data` volume, so rebuilding or updating the container keeps them.

To update later: `git pull`, then `docker compose up -d --build` again.

### For development

Requires Node 22.13 or newer and `git`.

```bash
npm install
npm run dev:server   # API + MCP on http://localhost:3210
npm run dev:web      # web app on http://localhost:5173
```

## Your first diagram in five minutes

1. **Pick a style.** Open the side panel (**DrawMind** button, top right) → **Styles** (`Alt+Shift+Y`) and click a preset, for example *Neon* or *Sketch*. New shapes, inserted icons, templates and AI results all use this style.
2. **Start from a template** (`Alt+Shift+T`): click **Insert** on *Web app architecture*. Or draw boxes yourself with `R` (rectangle) and connect them with `A` (arrow): drag from one shape to another and the arrow stays attached.
3. **Add icons** (`Alt+Shift+I`): search "postgres" or "server" and click a result. Choose *icon*, *tile* or *card* at the top of the panel.
4. **Highlight the main path**: select a card and press `Alt+2` (primary). `Alt+6` marks something as a danger, `Alt+4` mutes it.
5. **Tidy up**: with nothing selected, press `Alt+Shift+R` to arrange everything along the arrows.
6. **Share it**: select part of the diagram and use **Main menu → Copy as PNG**, then paste it into a document or chat.

## Where your work goes

- Every change is saved to the server a moment after you make it (the status at the top right shows *Saving…* / *Saved*).
- A version snapshot is taken automatically every 10 minutes of editing. You can also save named versions. See [Versions, timeline and git](Versions-Timeline-and-Git.md).
- Diagrams belong to a **project**. Each project is a git repository you can commit and push. See [Projects and files](Projects-and-Files.md).

## Next steps

- Let an AI draw for you: [AI and agents](AI-and-Agents.md).
- Draw your infrastructure from its code: [Diagrams from code](Diagrams-from-Code.md).
- Learn the shortcuts: [Keyboard shortcuts](Keyboard-Shortcuts.md).
