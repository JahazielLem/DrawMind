// Copies the canvas engine's fonts next to the app so DrawMind works fully offline / self-hosted.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const entry = require.resolve("@excalidraw/excalidraw"); const pkg = entry.slice(0, entry.lastIndexOf("dist"));
const src = path.join(pkg, "dist", "prod", "fonts");
const dst = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "public", "fonts");
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log(`[drawmind] fonts copied to ${dst}`);
