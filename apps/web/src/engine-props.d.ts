// Adds DrawMind's extension props (see engine-extensions.d.ts) to the editor's props.
import type { ExtensionProps } from "@excalidraw/excalidraw/extensions";

declare module "@excalidraw/excalidraw/types" {
  interface ExcalidrawProps extends ExtensionProps {}
}
