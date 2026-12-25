// DRAWMIND: extension points added to the engine.
//
// Everything DrawMind adds to the engine goes through the props declared here,
// so upstream merges stay small. Each patch in the engine source is marked with
// a "DRAWMIND" comment; UPSTREAM.md lists them.

import type { ReactNode } from "react";

import { CaptureUpdateAction } from "./store";

import type { Action } from "./actions/types";
import type { ContextMenuItems } from "./components/ContextMenu";
import type { ExcalidrawElement } from "./element/types";
import type { AppState, UIAppState } from "./types";

/** A context-menu entry defined by the host app. */
export type ExtraMenuItem = {
  /** Unique id, used as the action name and test id. */
  id: string;
  /** Text shown as is (it is not looked up in the engine's translations). */
  label: string;
  /** Shortcut hint shown on the right, for example "Alt+1". */
  shortcut?: string;
  /** Show the entry in the danger color. */
  danger?: boolean;
  /** Hide the entry when this returns false. */
  predicate?: (
    elements: readonly ExcalidrawElement[],
    appState: AppState,
  ) => boolean;
  perform: () => void;
};

/** Action created by {@link menuItem}; the context menu renders its label verbatim. */
export type ExtraMenuAction = Action & {
  literalLabel: string;
  shortcutHint?: string;
  danger?: boolean;
};

export const isExtraMenuAction = (item: unknown): item is ExtraMenuAction =>
  !!item && typeof item === "object" && "literalLabel" in item;

/** Turns a host-defined entry into an engine action for the context menu. */
export const menuItem = (item: ExtraMenuItem): ExtraMenuAction => ({
  name: item.id as Action["name"],
  label: item.label,
  literalLabel: item.label,
  shortcutHint: item.shortcut,
  danger: item.danger,
  trackEvent: false,
  predicate: item.predicate
    ? (elements, appState) => item.predicate!(elements, appState)
    : undefined,
  perform: () => {
    // run after the menu has closed, so the host can update the scene freely
    queueMicrotask(item.perform);
    return { captureUpdate: CaptureUpdateAction.EVENTUALLY };
  },
});

export type ExtensionProps = {
  /**
   * Edit the context menu before it opens: return the list to show. `items`
   * holds the engine's own entries (actions and "separator"); add entries made
   * with {@link menuItem}.
   */
  extendContextMenu?: (
    type: "canvas" | "element",
    items: ContextMenuItems,
  ) => ContextMenuItems;
  /** Extra content at the end of the properties panel of the selection. */
  renderPropertiesExtra?: (
    appState: UIAppState,
    selected: readonly ExcalidrawElement[],
  ) => ReactNode;
  /** Extra buttons at the end of the main toolbar (desktop layout). */
  renderToolbarExtra?: (appState: UIAppState) => ReactNode;
};
