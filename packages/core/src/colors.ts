/**
 * Color helpers.
 *
 * The canvas engine renders dark mode by applying the CSS filter
 * `invert(93%) hue-rotate(180deg)` to the whole canvas. That is great for
 * "adaptive" drawings, but it destroys hand-picked palettes such as a neon
 * cyan-on-navy diagram. DrawMind supports *color-locked* elements: we keep
 * the intended ("true") colors in `customData.dm.trueColors` and, while the
 * UI is in dark mode, store the pre-image of those colors under the filter so
 * that after the engine's filter is applied the user sees the intended color.
 */

export type RGB = [number, number, number];

export function parseColor(input: string): { rgb: RGB; alpha: number } | null {
  const c = input.trim().toLowerCase();
  if (c === "transparent") return { rgb: [0, 0, 0], alpha: 0 };
  let m = /^#([0-9a-f]{3,4})$/.exec(c);
  if (m) {
    const h = m[1];
    const rgb = [0, 1, 2].map((i) => parseInt(h[i] + h[i], 16) / 255) as RGB;
    const alpha = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
    return { rgb, alpha };
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(c);
  if (m) {
    const h = m[1];
    const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
    const alpha = m[2] ? parseInt(m[2], 16) / 255 : 1;
    return { rgb, alpha };
  }
  m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return {
      rgb: [parts[0] / 255, parts[1] / 255, parts[2] / 255],
      alpha: parts.length > 3 ? parts[3] : 1,
    };
  }
  return null;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function toHex(rgb: RGB, alpha = 1): string {
  const hex = rgb
    .map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0"))
    .join("");
  if (alpha >= 1) return `#${hex}`;
  return `#${hex}${Math.round(clamp01(alpha) * 255).toString(16).padStart(2, "0")}`;
}

// hue-rotate(180deg) matrix as defined by the Filter Effects spec.
const HUE_180 = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856],
];

function invertMatrix(m: number[][]): number[][] {
  const [a, b, c] = m[0];
  const [d, e, f] = m[1];
  const [g, h, i] = m[2];
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    [A / det, -(b * i - c * h) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, -(a * f - c * d) / det],
    [C / det, -(a * h - b * g) / det, (a * e - b * d) / det],
  ];
}
const HUE_180_INV = invertMatrix(HUE_180);

const mul = (m: number[][], v: RGB): RGB => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

const INVERT = 0.93;

/** What a stored color looks like on screen in the engine's dark mode. */
export function darkFilter(color: string): string {
  if (color === "transparent") return color;
  const p = parseColor(color);
  if (!p) return color;
  const inv = p.rgb.map((x) => INVERT * (1 - x) + (1 - INVERT) * x) as RGB;
  return toHex(mul(HUE_180, inv).map(clamp01) as RGB, p.alpha);
}

/** Color to store so that, after the dark filter, `color` is displayed. */
export function darkFilterInverse(color: string): string {
  if (color === "transparent") return color;
  const p = parseColor(color);
  if (!p) return color;
  const beforeHue = mul(HUE_180_INV, p.rgb);
  const raw = beforeHue.map((y) => (INVERT - y) / (2 * INVERT - 1)) as RGB;
  return toHex(raw.map(clamp01) as RGB, p.alpha);
}

export function withAlpha(color: string, alpha: number): string {
  const p = parseColor(color);
  if (!p) return color;
  return toHex(p.rgb, alpha);
}
