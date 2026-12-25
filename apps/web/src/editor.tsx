/**
 * The canvas engine DrawMind is built on (an open-source, MIT-licensed
 * whiteboard; see README → Acknowledgements). Its source is vendored in
 * packages/engine with a few extension points (packages/engine/UPSTREAM.md).
 * Every part of the app talks to the engine through this module only.
 */
import { Excalidraw, exportToSvg as engineExportToSvg } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from "@excalidraw/excalidraw/types";

// the engine resolves its bundled font URLs against the site root (never a CDN)
(window as any).EXCALIDRAW_ASSET_PATH = "/";

/** The editor component; `onReady` receives the imperative API. */
export function Editor({ onReady, ...rest }: Omit<ExcalidrawProps, "excalidrawAPI"> & { onReady: (api: ExcalidrawImperativeAPI) => void }) {
  return <Excalidraw excalidrawAPI={onReady} {...rest} />;
}

export {
  DefaultSidebar,
  Footer,
  MainMenu,
  Sidebar,
  WelcomeScreen,
  CaptureUpdateAction,
  convertToExcalidrawElements as skeletonToElements,
  exportToBlob,
  loadFromBlob,
  restoreElements,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
export type { ExcalidrawImperativeAPI as EditorAPI } from "@excalidraw/excalidraw/types";

// DrawMind extension points of the engine: context menu entries, the command palette
export { menuItem, type ExtraMenuItem } from "@excalidraw/excalidraw/extensions";
export { CONTEXT_MENU_SEPARATOR, type ContextMenuItems } from "@excalidraw/excalidraw/components/ContextMenu";
export { CommandPalette } from "@excalidraw/excalidraw/components/CommandPalette/CommandPalette";
export type { CommandPaletteItem } from "@excalidraw/excalidraw/components/CommandPalette/types";

/** Scene files written by DrawMind carry this type; the engine's own type is accepted too. */
export const SCENE_TYPE = "drawmind";
const ENGINE_SCENE_TYPE = "excalidraw";
/** Scene files saved by the engine's own app open too. */
export const ENGINE_FILE_EXT = ".excalidraw";

/** Export to SVG without the engine's source comments. */
export async function exportToSvg(opts: Parameters<typeof engineExportToSvg>[0]) {
  const svg = await engineExportToSvg(opts);
  const walker = document.createTreeWalker(svg, NodeFilter.SHOW_COMMENT);
  const comments: Node[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  for (const c of comments) c.parentNode?.removeChild(c);
  return svg;
}

/** Turn a serialized engine scene into a DrawMind scene file (and back). */
export function toDrawMindScene(json: string): any {
  const data = JSON.parse(json);
  data.type = SCENE_TYPE;
  data.source = "drawmind";
  return data;
}
export function toEngineScene(data: any): any {
  return data?.type === SCENE_TYPE ? { ...data, type: ENGINE_SCENE_TYPE } : data;
}

/** Mermaid → engine elements (generic converter for any Mermaid diagram type). */
export async function mermaidToSkeleton(code: string) {
  const { parseMermaidToExcalidraw } = await import("@excalidraw/mermaid-to-excalidraw");
  return parseMermaidToExcalidraw(code, { themeVariables: { fontSize: "16px" } } as any);
}
