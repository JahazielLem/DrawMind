import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const here = path.dirname(fileURLToPath(import.meta.url));
/** The canvas engine's source, vendored in packages/engine (see its UPSTREAM.md). */
const ENGINE_SRC = path.resolve(here, "../../packages/engine");
const engineAlias = [
  { find: /^@excalidraw\/excalidraw$/, replacement: path.join(ENGINE_SRC, "excalidraw/index.tsx") },
  { find: /^@excalidraw\/excalidraw\/(.*)$/, replacement: path.join(ENGINE_SRC, "excalidraw/$1") },
  { find: /^@excalidraw\/math$/, replacement: path.join(ENGINE_SRC, "math/index.ts") },
  { find: /^@excalidraw\/math\/(.*)$/, replacement: path.join(ENGINE_SRC, "math/$1") },
  { find: /^@excalidraw\/utils$/, replacement: path.join(ENGINE_SRC, "utils/index.ts") },
  { find: /^@excalidraw\/utils\/(.*)$/, replacement: path.join(ENGINE_SRC, "utils/$1") },
];

/** Files of the canvas engine package (see src/editor.tsx). */
const ENGINE = /packages[\\/]engine[\\/]|@excalidraw[\\/]mermaid-to-excalidraw[\\/]/;

/**
 * The engine runs with theme="light" so it never applies its invert filter to
 * the canvas (DrawMind handles dark mode per element, see src/engine.ts).
 * Its dark UI chrome is still wanted, so every `.theme--dark` selector of the
 * engine stylesheet also matches anything inside `html.dm-dark`.
 */
function darkChrome(): Plugin {
  return {
    name: "drawmind-dark-chrome",
    // runs after the CSS plugin, on compiled CSS (the engine's Sass partials are inlined by then)
    transform(code, id) {
      if (!ENGINE.test(id) || !/\.s?css($|\?)/.test(id)) return null;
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
    if (!ENGINE.test(id) || !/\.(m?js|tsx?|json)($|\?)/.test(id)) return null;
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
  resolve: { alias: engineAlias },
  define: {
    "process.env.IS_PREACT": JSON.stringify("false"),
    "import.meta.env.PKG_NAME": JSON.stringify("@drawmind/engine"),
    "import.meta.env.PKG_VERSION": JSON.stringify("0.18.1"),
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API, changeOrigin: true },
      "/mcp": { target: API, changeOrigin: true },
    },
  },
  build: { chunkSizeWarningLimit: 4000 },
});
