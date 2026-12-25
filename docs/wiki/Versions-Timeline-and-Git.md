# Versions, timeline and git

Open **History** in the side panel (`Alt+Shift+H`). Its Timeline, Diagram versions and Git sections fold with a click on their title.

## Timeline

The timeline shows how the diagram evolved: saved versions (bookmark icon) and git commits (commit icon) in time order, newest first, ending with your current drawing.

- Each entry shows **`+added ~changed −removed`** compared with the previous entry. Autosaves with no visible change are skipped.
- Click an entry to see the main changes, for example *Added Redis*, *Removed Legacy API*, *Changed API Gateway (text, style)*.
- **Compare with now** opens the visual diff for that point.
- The **milestone button** in the section header adds the last eight steps to the canvas as a **timeline block** below the drawing, styled like the rest of the diagram. It's made for architecture reviews: the history becomes part of the document you present or export.

Agents can read the same history with `get_timeline`.

## Saved versions

- A snapshot is taken automatically after every 10 minutes of editing.
- Type a name and click **Save** to save a named version before a big change. Agents can do this with `save_version`.
- **Restore** brings a version back. DrawMind saves the current state first, so a restore can be undone by restoring again.

## Visual diff

Click **Compare** on a version or a commit (or **Compare with now** in the timeline).

- On the canvas, **added** elements are outlined in green, **changed** ones in amber with what changed (*moved*, *resized*, *text*, *style*, *shape*), and **removed** ones as dashed red boxes where they used to be. Moved elements also show their old position as a dotted outline.
- A bar at the top shows the totals. The **refresh** button recomputes after you keep editing.
- The panel lists every change by card name. Click one to select it and scroll to it.
- `Esc` or **Close** ends the comparison. Nothing is written to the diagram.

## Git

Each project is a git repository.

1. Click the **gear** to set the remote (GitHub, Gitea, Forgejo, GitLab or a local path), branch, username, access token and author.
2. Type a message and click **Commit**. DrawMind writes each diagram as `.drawmind` plus a `.mmd` sidecar.
3. **Push** and **Pull** sync with the remote. A pull imports changed diagrams into DrawMind.

The list below shows the commits that touched the open diagram: **Compare** diffs one with the current drawing; **Load** puts the drawing back to that commit (as a new change, so it can be undone).

Tokens are stored on your server and never shown again after saving. Use a token with access only to the diagrams repository.
