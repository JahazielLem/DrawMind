// Types of the extension points DrawMind adds to the vendored engine
// (packages/engine/excalidraw/extensions.ts). The rest of the engine's types come
// from the published package of the same version; keep this file in step with
// extensions.ts.

declare module "@excalidraw/excalidraw/extensions" {
  import type { ReactNode } from "react";
  import type { AppState, UIAppState } from "@excalidraw/excalidraw/types";
  import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
  import type { ContextMenuItems } from "@excalidraw/excalidraw/components/ContextMenu";
  import type { Action } from "@excalidraw/excalidraw/actions/types";

  export type ExtraMenuItem = {
    id: string;
    label: string;
    shortcut?: string;
    danger?: boolean;
    predicate?: (elements: readonly ExcalidrawElement[], appState: AppState) => boolean;
    perform: () => void;
  };
  export type ExtraMenuAction = Action & { literalLabel: string; shortcutHint?: string; danger?: boolean };
  export function menuItem(item: ExtraMenuItem): ExtraMenuAction;
  export function isExtraMenuAction(item: unknown): item is ExtraMenuAction;

  export type ExtensionProps = {
    extendContextMenu?: (type: "canvas" | "element", items: ContextMenuItems) => ContextMenuItems;
    renderPropertiesExtra?: (appState: UIAppState, selected: readonly ExcalidrawElement[]) => ReactNode;
    renderToolbarExtra?: (appState: UIAppState) => ReactNode;
  };
}
