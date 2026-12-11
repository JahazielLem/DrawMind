// Renders public/logo.svg into the PNG app icons (run: npm run icons -w apps/web).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const svg = fs.readFileSync(path.join(pub, "logo.svg"), "utf8");
const out = { "icon-512.png": 512, "icon-192.png": 192, "apple-touch-icon.png": 180, "favicon-32.png": 32 };
for (const [name, size] of Object.entries(out)) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  fs.writeFileSync(path.join(pub, name), png);
  console.log(`[drawmind] ${name} (${size}px)`);
}
