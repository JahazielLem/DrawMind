# Troubleshooting

**New shapes are hand-drawn although I selected a clean style.**
Open Styles and click the preset again, or **Reset drawing colors & stroke**. Changing stroke or sloppiness by hand in the properties panel overrides the defaults until you reset them.

**Colors look wrong in dark mode.**
Adaptive colors are inverted in dark mode on purpose. Select the elements and use **Styles → Fix colors** to keep them identical in both themes. Diagrams are stored in light-theme colors either way.

**The theme button does nothing.**
If the theme is set to *Automatic*, the button switches to an explicit light or dark theme. Use **Main menu → Theme** to go back to Automatic.

**"Offline" or "Save failed" at the top right.**
The server is not reachable. DrawMind retries loading for a while and saves again when it's back; keep the tab open. Check `docker compose ps` and `docker compose logs`.

**The AI panel says the generator is not configured.**
Set `ANTHROPIC_API_KEY` on the server and restart the container. MCP agents don't need it.

**Codex or Claude Code doesn't see DrawMind.**
DrawMind must be running, and the agent must be restarted after adding the server (`codex mcp list` / `/mcp`). If `--url` doesn't work in your Codex version, use the stdio bridge (`bin/drawmind-mcp.mjs`). With `DRAWMIND_TOKEN` set, the agent must send the token.

**An agent drew in a different style than I wanted.**
Agents use the style selected in the Styles panel unless they pass one. Select the style first, or tell the agent which preset to use.

**"Diagrams from code" found nothing.**
Only `docker-compose*.yml` / `compose*.yaml`, `*.tf` and `package.json` are read, and `node_modules`, `.git`, `.terraform`, `dist` and `build` are skipped. A pasted file is recognized by its content.

**Ctrl+Alt+C / Ctrl+Alt+V don't work.**
On some keyboard layouts `Ctrl+Alt` acts as `AltGr`. Use the **Copy style** / **Paste style** buttons in the Styles panel.

**Git push fails.**
Check the remote URL, branch and token in the gear menu of Versions & Git. The token needs write access to the repository.

**Where are my files?**
In the server's `/data` volume (Docker) or `apps/server/data` (development). See [Self-hosting](Self-Hosting.md).
