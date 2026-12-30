# Canvas engine

This package is the source of the [Excalidraw](https://github.com/excalidraw/excalidraw) editor, MIT license, copyright (c) 2020 Excalidraw (see `LICENSE`). DrawMind vendors it so that its features can live inside the editor's own UI: the right-click menu, the command palette, the properties panel and the toolbar.

| | |
|---|---|
| Upstream | https://github.com/excalidraw/excalidraw |
| Base | tag `v0.18.1` (commit `a2ec2889babf7d2295469c6d90ebe77fae57df84`) |
| Folders | `packages/excalidraw` → `excalidraw/`, `packages/math` → `math/`, `packages/utils` → `utils/` |
| Removed | tests, snapshots and changelogs |

## Rule: keep the patches small

DrawMind code does not live here. The engine gets a few generic extension points, and everything DrawMind-specific goes through them from `apps/web/src/native.tsx`. Every change to the upstream files is marked with a `DRAWMIND` comment:

```
git grep -n DRAWMIND packages/engine
```

## Patches

| File | Change |
|---|---|
| `excalidraw/extensions.ts` | **New.** The extension API: `ExtensionProps`, `menuItem()` and `isExtraMenuAction()`. |
| `excalidraw/types.ts` | `ExcalidrawProps` extends `ExtensionProps`. |
| `excalidraw/index.tsx` | Forwards the three extension props to `App`. |
| `excalidraw/components/App.tsx` | `extendContextMenu(type, items)` edits the context menu before it opens. |
| `excalidraw/components/ContextMenu.tsx` | Entries made with `menuItem()` show their own label, shortcut hint and danger color instead of a translation key. |
| `excalidraw/components/Actions.tsx` | `renderPropertiesExtra(appState, selected)` at the end of the properties panel. |
| `excalidraw/components/LayerUI.tsx` | `renderToolbarExtra(appState)` after the shape tools (desktop layout). |
| `excalidraw/components/TTDDialog/TTDDialogOutput.tsx` | Ref type for React 18 typings (upstream types against React 19). |

The command palette needs no patch: it is upstream's own `CommandPalette` component, mounted by the app with DrawMind commands.

The web app's types for the extension points are in `apps/web/src/engine-extensions.d.ts` and `engine-props.d.ts`. The rest of the engine's types come from the published `@excalidraw/excalidraw` package of the same version, a dev dependency of `apps/web`. Keep both in step with `extensions.ts`.

## How the app uses it

- `apps/web/vite.config.ts` aliases `@excalidraw/excalidraw`, `@excalidraw/math` and `@excalidraw/utils` to this source. It also compiles the SCSS, rewrites the dark-theme selectors and rewrites the user-facing texts, so the upstream files stay untouched.
- Fonts are bundled from `excalidraw/fonts` by Vite and served from the app itself: nothing loads from a CDN.
- `npm run typecheck -w @drawmind/engine` checks this package with the TypeScript version upstream uses (4.9).

## Dependency maintenance

DrawMind pins Nano ID 3 in both engine manifests and uses a root npm override for the Mermaid adapters that still request Nano ID 4. Keep the two lines separate so CommonJS consumers can still use version 3. The nested editor manifest also pairs esbuild with a compatible Sass plugin. It is not a separate workspace in the DrawMind build.

When refreshing upstream, review the root overrides for Nano ID, Lodash ES, KaTeX and glob. Remove each override once its parent resolves a patched release on its own. Check the resulting lockfile with `npm ls nanoid lodash-es katex glob minimatch hono esbuild`, then run the CI checks.

## Updating to a new upstream version

1. Clone upstream at the new tag. Copy `packages/excalidraw`, `packages/math` and `packages/utils` over `excalidraw/`, `math/` and `utils/` in a branch, and delete the tests again.
2. Re-apply the patches listed above. `git diff` against the previous base shows each one, and each is a few lines.
3. Update the dependency versions in `package.json` from upstream's `packages/excalidraw/package.json`, and the `@excalidraw/excalidraw` dev dependency of `apps/web`.
4. Run `npm install`, `npm run typecheck` and `npm run build`. Then check the context menu, the command palette (`Ctrl+/`), the properties panel and the toolbar in the browser.
5. Update the base tag and commit at the top of this file.
