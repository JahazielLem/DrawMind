import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Files of the canvas engine package (see src/editor.tsx). */
const ENGINE = /@excalidraw[\\/](excalidraw|mermaid-to-excalidraw)[\\/]/;

/**
 * The engine runs with theme="light" so it never applies its invert filter to
 * the canvas (DrawMind handles dark mode per element, see src/engine.ts).
 * Its dark UI chrome is still wanted, so every `.theme--dark` selector of the
 * engine stylesheet also matches anything inside `html.dm-dark`.
 */
function darkChrome(): Plugin {
  return {
    name: "drawmind-dark-chrome",
    enforce: "pre",
    transform(code, id) {
      if (!ENGINE.test(id) || !/\.css($|\?)/.test(id)) return null;
      return code.replace(/\.theme--dark(?![\w-])/g, ":is(.theme--dark,.dm-dark *)");
    },
  };
}

/** User-facing texts of the engine, rewritten so the UI speaks as DrawMind. */
const TEXTS: [string, string][] = [
  ["Mermaid to Excalidraw", "Mermaid to diagram"],
  ["Excalidraw Library", "Library"],
  ["Excalidraw library files", "Library files"],
  ["Excalidraw library file", "Library file"],
  ["Excalidraw files", "DrawMind files"],
  ["Excalidraw file", "DrawMind file"],
  ["Excalidraw links", "Links"],
  ["Excalidraw Embedded Content", "Embedded content"],
  ["Made with Excalidraw", "Made with DrawMind"],
  ["Install Excalidraw locally (PWA)", "Install locally (PWA)"],
  ["will be rendered as image in Excalidraw.", "will be rendered as an image."],
  ["valid Excalidraw JSON data.", "valid scene data."],
];
function rebrand(code: string) {
  let out = code;
  for (const [a, b] of TEXTS) out = out.split(`"${a}`).join(`"${b}`);
  return out;
}
const rebrandPlugin = (): Plugin => ({
  name: "drawmind-rebrand",
  transform(code, id) {
    if (!ENGINE.test(id) || !/\.m?js($|\?)/.test(id)) return null;
    const out = rebrand(code);
    return out === code ? null : { code: out, map: null };
  },
});

/** DrawMind server the dev proxy talks to. */
const API = process.env.DRAWMIND_API ?? "http://localhost:3210";

export default defineConfig({
  plugins: [react(), darkChrome(), rebrandPlugin()],
  // dev pre-bundles dependencies, so the same rewrite runs there too
  optimizeDeps: { rolldownOptions: { plugins: [rebrandPlugin() as any] } },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API, changeOrigin: true },
      "/mcp": { target: API, changeOrigin: true },
    },
  },
  build: { chunkSizeWarningLimit: 4000 },
});
