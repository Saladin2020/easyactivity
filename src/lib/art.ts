/**
 * Easy Activity sprites, all code-made pixel art (CC0): crop growth stages, soil plots, fish, fishing float /
 * splash / gauges, a bamboo rod, a pakpao kite and a shell. Side view, lit from the upper left, tone ramps with
 * ordered dither and own-colour outlines, to sit next to the Easy Scene town art.
 */
import type { CropArt, FishDef } from "../shared/types.js";
import type { Stage } from "../shared/farm.js";
import { type RgbaImage, type Rgb, blob, createImage, hash, hex, leaf, mix, pick, ramp, rect, selOutline, setPx, stroke } from "./raster.js";

export const CROP_W = 32, CROP_H = 40, SOIL_W = 32, SOIL_H = 12;
const LEAF = ramp("#3f8a3e"), LEAF_Y = ramp("#7aa83a"), STEM = ramp("#4f7a2c"), DRY = ramp("#9a7a3a"), DEAD = ramp("#7a5a34");
const SOIL = ramp("#7a4e2e"), MUD = ramp("#5a3c2a"), WATER = ramp("#4f86a8"), GOLD = ramp("#d8a83a"), RED = ramp("#c8302a");
const CORN = ramp("#e8c040"), HUSK = ramp("#a8b858"), MELON = ramp("#2e7a3a"), STRAW = ramp("#c8a060");

/** Soil strip under a plot: "dry" tilled ridges, "wet" darker with water glints, "paddy" flooded mud with a bund. */
export function soil(state: "dry" | "wet" | "paddy"): RgbaImage {
  const img = createImage(SOIL_W, SOIL_H);
  for (let y = 0; y < SOIL_H; y++) for (let x = 0; x < SOIL_W; x++) {
    const ridge = Math.sin((x / SOIL_W) * Math.PI * 3) * 0.5 + 0.5;
    const top = 3 - Math.round(ridge * 2);
    if (y < top) continue;
    if (state === "paddy") {
      if (y < 5) { setPx(img, x, y, pick(WATER, 0.62 - y * 0.05 + (hash(x, y, 3) > 0.9 ? 0.3 : 0), x, y)); continue; }
      setPx(img, x, y, pick(MUD, 0.55 - (y - 5) * 0.06, x, y));
      continue;
    }
    const r = state === "wet" ? MUD : SOIL;
    let t = 0.72 - (y - top) * 0.07 + ridge * 0.12 + (hash(x, y, 7) - 0.5) * 0.18;
    if (y === top) t += 0.14;
    setPx(img, x, y, pick(r, t, x, y));
    if (state === "wet" && y === top + 1 && hash(x, 1, 9) > 0.8) setPx(img, x, y, hex("#9ac4dc"));
  }
  if (state !== "paddy") for (const [x, y] of [[5, 6], [17, 8], [26, 7]] as const) { setPx(img, x, y, hex("#b8a088")); setPx(img, x + 1, y, hex("#8a7058")); }
  selOutline(img, 0.45, true);
  return img;
}

const GROUND = CROP_H - 2;
function seedDots(img: RgbaImage, cx: number, pal: Rgb[] = STRAW): void {
  for (const dx of [-5, 0, 5]) { setPx(img, cx + dx, GROUND, pal[4]!); setPx(img, cx + dx + 1, GROUND, pal[2]!); }
  for (let x = cx - 8; x <= cx + 8; x++) setPx(img, x, GROUND + 1, pick(SOIL, 0.5, x, GROUND + 1));
}
function sprout(img: RgbaImage, cx: number, h: number, pal = LEAF): void {
  stroke(img, cx, GROUND, cx, GROUND - h, STEM, 1);
  leaf(img, cx, GROUND - h, -Math.PI * 0.85, 4, 1.8, pal, 0.1);
  leaf(img, cx, GROUND - h, -Math.PI * 0.15, 4, 1.8, pal, 0.1);
}
/** Arrow-shaped morning-glory leaves on hollow stems, spreading low. */
function leafy(img: RgbaImage, s: number, dead: boolean): void {
  const cx = 16, n = [0, 0, 5, 8, 11][s] ?? 11, pal = dead ? DEAD : LEAF;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 2.4 + (hash(i, s, 1) - 0.5) * 0.3;
    const len = 6 + s * 2 + hash(i, 2, 3) * 4;
    const x1 = cx + Math.cos(a) * len, y1 = GROUND + Math.sin(a) * len * (dead ? 0.55 : 1);
    stroke(img, cx + (i % 3) - 1, GROUND, x1, y1, dead ? DRY : ramp("#8ab45a"), 1, 0.6);
    leaf(img, Math.round(x1), Math.round(y1), a + (dead ? 0.9 : 0), 5 + s, 2.6 + s * 0.3, pal, i % 2 ? 0.06 : -0.04);
  }
}
function chili(img: RgbaImage, s: number, dead: boolean): void {
  const cx = 16, h = [0, 0, 12, 18, 22][s] ?? 22;
  stroke(img, cx, GROUND, cx, GROUND - h, dead ? DRY : STEM, 2);
  for (let i = 0; i < 3 + s; i++) {
    const y = GROUND - 4 - (i * h) / (3 + s), side = i % 2 ? 1 : -1;
    stroke(img, cx, y, cx + side * 5, y - 3, dead ? DRY : STEM, 1);
    leaf(img, cx + side * 5, Math.round(y - 3), side > 0 ? -0.5 : -Math.PI + 0.5, 6, 2.6, dead ? DEAD : LEAF);
  }
  if (s >= 3 && !dead) for (let i = 0; i < (s === 4 ? 6 : 3); i++) {
    const x = cx + (i % 2 ? 4 : -5) + (hash(i, 5, 2) - 0.5) * 4, y = GROUND - 6 - i * 3;
    if (s === 3) { setPx(img, x, y, hex("#f4f0e4")); setPx(img, x + 1, y, hex("#d8d0c0")); continue; }
    const pod = i % 3 === 2 ? ramp("#5a9a3a") : RED;
    for (let k = 0; k < 6; k++) { setPx(img, x, y + k, pick(pod, 0.7 - k * 0.06, x, y + k)); setPx(img, x + 1, y + k, pick(pod, 0.45 - k * 0.04, x + 1, y + k)); }
    setPx(img, x, y - 1, STEM[4]!); setPx(img, x, y + 6, pod[1]!);
  }
}
/** Rice: a clump of upright blades; ripe heads turn gold and droop. */
function rice(img: RgbaImage, s: number, dead: boolean): void {
  const cx = 16, n = [3, 4, 7, 10, 12][s] ?? 12, h = [5, 8, 15, 20, 22][s] ?? 22;
  for (let i = 0; i < n; i++) {
    const dx = (i / Math.max(1, n - 1) - 0.5) * (6 + s * 2.4);
    const lean = dx * 0.35 + (hash(i, 4, 1) - 0.5) * 2;
    const pal = dead ? DRY : s === 4 ? (i % 3 ? LEAF_Y : GOLD) : LEAF;
    stroke(img, cx + dx * 0.3, GROUND, cx + dx + lean, GROUND - h + hash(i, 1, 2) * 4, pal, 1, 0.55 + (i % 2) * 0.15);
  }
  if (s >= 3 && !dead) for (let i = 0; i < (s === 4 ? 6 : 3); i++) {
    const x = cx - 7 + i * 3, top = GROUND - h - 1;
    for (let k = 0; k < 7; k++) {
      const yy = top + k, xx = x + (s === 4 ? Math.round((k * k) / 9) : 0);
      setPx(img, xx, yy, pick(s === 4 ? GOLD : LEAF_Y, 0.75 - k * 0.05, xx, yy));
      if (k % 2) setPx(img, xx + 1, yy, pick(s === 4 ? GOLD : LEAF_Y, 0.4, xx + 1, yy));
    }
  }
}
/** Curved tapered blade (corn / rice leaves): steps along, bending by `droop` rad per px. */
function blade(img: RgbaImage, x: number, y: number, ang: number, len: number, wid: number, droop: number, pal: Rgb[]): void {
  let a = ang, px = x, py = y;
  for (let i = 0; i < len; i++) {
    const w = wid * (1 - i / len) + 0.4;
    const nx = -Math.sin(a), ny = Math.cos(a);
    for (let k = -w; k <= w; k += 0.5) setPx(img, px + nx * k, py + ny * k, pick(pal, 0.62 - (k / Math.max(1, w)) * 0.22 * Math.sign(Math.cos(a)) - (Math.abs(k) < 0.5 ? 0.15 : 0), Math.round(px), Math.round(py)));
    px += Math.cos(a); py += Math.sin(a);
    a += droop * Math.sign(Math.cos(ang) || 1);
  }
}
function corn(img: RgbaImage, s: number, dead: boolean): void {
  const cx = 16, h = [0, 0, 16, 28, 34][s] ?? 34;
  stroke(img, cx, GROUND, cx, GROUND - h, dead ? DRY : STEM, 2, 0.55);
  for (let i = 0; i < 2 + s; i++) {
    const y = GROUND - 3 - i * (h / (2 + s)), side = i % 2 ? 1 : -1;
    blade(img, cx + (side > 0 ? 1 : 0), Math.round(y), side > 0 ? -0.9 : -Math.PI + 0.9, 9 + s * 1.5, 1.6, dead ? 0.16 : 0.09, dead ? DEAD : LEAF);
  }
  if (s >= 3 && !dead) {
    // tassel
    for (let k = 0; k < 5; k++) setPx(img, cx - 2 + k, GROUND - h - 1 - (k % 2), STRAW[4]!);
    if (s === 4) for (const [ex, ey] of [[cx + 3, GROUND - 18], [cx - 6, GROUND - 13]] as const) {
      blob(img, ex + 2, ey + 4, 2.6, 5, HUSK);
      for (let k = 0; k < 6; k++) setPx(img, ex + 2 + (k % 2), ey + 1 + k, pick(CORN, 0.8 - k * 0.07, ex, ey + k));
      setPx(img, ex + 2, ey - 2, hex("#c86a3a")); setPx(img, ex + 3, ey - 3, hex("#a8503a"));
    }
  }
}
/** Watermelon: a creeping vine with round leaves; ripe = a striped melon on the ground. */
function melon(img: RgbaImage, s: number, dead: boolean): void {
  const cx = 16;
  const reach = [0, 0, 7, 11, 13][s] ?? 13;
  for (let i = -1; i <= 1; i += 2) {
    for (let k = 0; k < reach; k++) setPx(img, cx + i * k, GROUND - 1 - Math.round(Math.sin(k / 2) * 1.2), (dead ? DRY : STEM)[3]!);
    for (let k = 3; k < reach; k += 4) blob(img, cx + i * k, GROUND - 5, 3.4, 3, dead ? DEAD : LEAF);
  }
  if (s >= 3 && !dead) {
    if (s === 3) { setPx(img, cx + 5, GROUND - 7, hex("#f6d040")); setPx(img, cx + 6, GROUND - 7, hex("#e0a020")); }
    else blob(img, cx + 3, GROUND - 6, 9, 6.5, MELON, (nx, ny) => 0.6 - ny * 0.3 - nx * 0.2 + (Math.abs(Math.sin(nx * 6)) < 0.32 ? -0.42 : 0.12));
  }
}
function grass(img: RgbaImage, s: number, dead: boolean): void {
  const cx = 16, n = [0, 0, 6, 9, 12][s] ?? 12, h = [0, 0, 12, 18, 24][s] ?? 24;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 1.1;
    const len = h * (0.7 + hash(i, 3, 3) * 0.3);
    const x1 = cx + Math.cos(a) * len + (dead ? (i % 2 ? 5 : -5) : 0), y1 = GROUND + Math.sin(a) * len * (dead ? 0.5 : 1);
    stroke(img, cx + (i % 3) - 1, GROUND, x1, y1, dead ? DRY : i % 2 ? ramp("#7ab04a") : ramp("#5a9a48"), 1, 0.6);
  }
  if (s >= 3 && !dead) for (let x = cx - 3; x <= cx + 3; x++) for (let y = GROUND - 3; y <= GROUND; y++) setPx(img, x, y, pick(ramp("#c8c098"), 0.7 - (y - GROUND + 3) * 0.1, x, y));
}
const CROP_DRAW: Record<CropArt, (img: RgbaImage, s: number, dead: boolean) => void> = { leafy, chili, rice, corn, melon, grass };

/** One crop frame (32 × 40, feet at the bottom) for a growth stage. */
export function cropFrame(art: CropArt, stage: Exclude<Stage, "empty">): RgbaImage {
  const img = createImage(CROP_W, CROP_H);
  const s = { seed: 0, sprout: 1, young: 2, budding: 3, ripe: 4, withered: 3 }[stage];
  if (stage === "seed") art === "rice" ? CROP_DRAW.rice(img, 0, false) : seedDots(img, 16);
  else if (stage === "sprout") art === "rice" ? CROP_DRAW.rice(img, 1, false) : (sprout(img, 16, 4), sprout(img, 9, 2), sprout(img, 23, 3));
  else CROP_DRAW[art](img, s, stage === "withered");
  selOutline(img, 0.5, true);
  return img;
}

// ---------------- fish (head left, 40 × 20) ----------------
export const FISH_W = 40, FISH_H = 20;
export function fishSprite(f: FishDef): RgbaImage {
  const img = createImage(FISH_W, FISH_H);
  const B = ramp(f.art.body), L = ramp(f.art.belly), FN = ramp(f.art.fin);
  const cy = 10;
  const shape = f.art.shape;
  if (shape === "squid") {
    blob(img, 24, cy, 13, 5, B, (nx, ny) => 0.7 - ny * 0.3 + nx * 0.1);
    for (let k = 0; k < 5; k++) for (let x = 3; x < 12; x++) setPx(img, x, cy - 3 + k * 1.6 + Math.sin(x / 2 + k) * 0.7, pick(B, 0.5 - k * 0.05, x, k));
    for (let x = 34; x < 39; x++) for (let y = cy - 4; y <= cy + 4; y++) if (Math.abs(y - cy) < (39 - x)) setPx(img, x, y, pick(FN, 0.6, x, y));
    for (const [x, y] of [[18, 8], [24, 9], [29, 11], [21, 12]]) setPx(img, x!, y!, FN[2]!);
    blob(img, 13, cy - 1, 1.6, 1.6, ramp("#202030"), () => 0.2); setPx(img, 12, cy - 2, hex("#ffffff"));
  } else if (shape === "shrimp") {
    for (let k = 0; k < 7; k++) {
      const x = 8 + k * 4, y = cy + Math.round(Math.sin((k / 6) * Math.PI) * -3) + (k > 4 ? (k - 4) * 2 : 0);
      blob(img, x, y, 3, 3.4 - k * 0.2, B, (nx, ny) => 0.66 - ny * 0.35 + (nx > 0.6 ? -0.2 : 0));
    }
    for (let x = 36; x < 40; x++) for (let y = cy + 5; y < cy + 10; y++) if (y - cy - 5 < x - 35) setPx(img, x, y, pick(FN, 0.6, x, y));
    for (let x = 0; x < 9; x++) { setPx(img, x, cy - 3 - x * 0.35, FN[3]!); setPx(img, x + 1, cy + 3 + x * 0.2, FN[2]!); }
    setPx(img, 8, cy - 2, hex("#101018"));
  } else {
    const long = shape === "long";
    const rx = long ? 15 : 12, ry = long ? 4.2 : shape === "flat" ? 3.4 : 6;
    const bx = long ? 18 : 17;
    // tail fin
    for (let x = bx + rx - 2; x < bx + rx + 8 && x < FISH_W; x++) {
      const k = x - (bx + rx - 2);
      for (let y = cy - k * 0.8; y <= cy + k * 0.8; y++) if (k > 1 || Math.abs(y - cy) < 2) setPx(img, x, y, pick(FN, 0.65 - Math.abs(y - cy) * 0.04 + (k % 3 === 0 ? -0.15 : 0), x, Math.round(y)));
    }
    // dorsal + belly fins
    for (let x = bx - 4; x < bx + 6; x++) for (let y = cy - ry - 3 + (x - bx + 4) * 0.25; y < cy - ry + 1; y++) setPx(img, x, y, pick(FN, 0.6, x, Math.round(y)));
    for (let x = bx; x < bx + 4; x++) for (let y = cy + ry - 1; y < cy + ry + 2; y++) setPx(img, x, y, pick(FN, 0.45, x, y));
    blob(img, bx, cy, rx, ry, B, (nx, ny) => 0.66 - ny * 0.5 - nx * 0.08);
    // belly
    for (let x = Math.ceil(bx - rx); x < bx + rx; x++) for (let y = cy + 1; y <= cy + ry; y++) {
      const nx = (x + 0.5 - bx) / rx, ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 0.86) setPx(img, x, y, pick(L, 0.75 - ny * 0.35, x, y));
    }
    if (f.art.stripe) {
      const S = hex(f.art.stripe);
      if (long) for (let x = Math.ceil(bx - rx + 3); x < bx + rx - 2; x++) setPx(img, x, cy - 1, mix(S, B[3]!, (x % 4) / 6));
      else for (let k = 0; k < 4; k++) for (let y = cy - ry + 2; y < cy + 1; y++) setPx(img, bx - 4 + k * 4 + Math.round((y - cy) * 0.3), y, mix(S, B[2]!, 0.2));
    }
    // gill, eye, mouth
    for (let y = cy - ry + 2; y < cy + ry - 1; y++) setPx(img, bx - rx + 6 + Math.round(Math.abs(y - cy) * 0.3), y, B[1]!);
    const ex = Math.round(bx - rx + 4), ey = cy - 2;
    setPx(img, ex, ey, hex("#f0f0e8")); setPx(img, ex + 1, ey, hex("#101018")); setPx(img, ex, ey + 1, hex("#101018")); setPx(img, ex + 1, ey + 1, hex("#101018")); setPx(img, ex, ey - 0, hex("#ffffff"));
    setPx(img, Math.round(bx - rx), cy + 1, B[0]!);
  }
  selOutline(img, 0.55);
  return img;
}

// ---------------- fishing UI + props ----------------
export function bobber(dip: 0 | 1): RgbaImage {
  const img = createImage(8, 14);
  const off = dip ? 4 : 0;
  for (let y = 0; y < 3; y++) setPx(img, 3, y + off, hex("#f4f0e4"));
  blob(img, 3.5, 6 + off, 3, 3.4, ramp("#e04030"), (nx, ny) => (ny > 0.15 ? 0.95 - ny * 0.2 : 0.6 - nx * 0.3));
  for (let x = 1; x < 7; x++) setPx(img, x, 6 + off, hex("#f8f4ec"));
  selOutline(img, 0.5);
  return img;
}
export function splash(frame: number): RgbaImage {
  const img = createImage(24, 12);
  const W = ramp("#6aa8d0");
  const r = 3 + frame * 3;
  for (let x = 0; x < 24; x++) {
    const d = Math.abs(x - 12);
    if (d > r) continue;
    const h = Math.round((1 - d / r) * (frame === 0 ? 7 : frame === 1 ? 5 : 2));
    for (let y = 0; y < h; y++) if (hash(x, y, frame) > 0.25) setPx(img, x, 10 - y - (d > r - 2 ? 0 : 1), pick(W, 0.95 - y * 0.08, x, y));
  }
  for (let x = 12 - r; x <= 12 + r; x++) setPx(img, x, 11, W[5]!);
  if (frame < 2) for (const [x, y] of [[6, 2], [17, 3], [10, 0], [14, 1]]) setPx(img, x! + (frame ? (x! < 12 ? -2 : 2) : 0), y! + frame * 2, W[5]!);
  return img;
}
/** Vertical tension gauge (teak frame, green → amber → red), 14 × 72. */
export function tensionFrame(): RgbaImage {
  const img = createImage(14, 72);
  const T = ramp("#8c5630");
  for (let y = 0; y < 72; y++) for (let x = 0; x < 14; x++) {
    const edge = x < 2 || x > 11 || y < 2 || y > 69;
    if (edge) setPx(img, x, y, pick(T, x < 2 || y < 2 ? 0.8 : 0.35, x, y));
    else if (x < 4 || x > 9 || y < 4 || y > 67) setPx(img, x, y, T[0]!);
    else {
      const t = 1 - (y - 4) / 63;
      const c = t > 0.8 ? ramp("#d8402e") : t > 0.55 ? ramp("#e8a830") : ramp("#4a9a4a");
      setPx(img, x, y, pick(c, 0.32 + (x === 4 ? 0.12 : 0), x, y));
    }
  }
  for (const y of [16, 32]) for (let x = 2; x < 12; x++) setPx(img, x, y, hex("#f4ead0"));
  return img;
}
/** Bamboo rod held at the lower left, tip at the upper right (28 × 28). Tip at (26, 1). */
export function rod(): RgbaImage {
  const img = createImage(28, 28);
  stroke(img, 1, 27, 26, 1, ramp("#c8a050"), 2, 0.6);
  for (let k = 4; k < 26; k += 6) setPx(img, 1 + k, 27 - k, hex("#7a5a24"));
  for (let k = 0; k < 4; k++) { setPx(img, 2 + k, 26 - k, hex("#5a3a1c")); setPx(img, 3 + k, 26 - k, hex("#3a2412")); }
  blob(img, 6, 22, 2, 2, ramp("#87919f"));
  selOutline(img, 0.5);
  return img;
}
/** ว่าวปักเป้า-style diamond kite with tail (20 × 30). */
export function kite(): RgbaImage {
  const img = createImage(20, 30);
  const R = ramp("#d84a3a"), Y = ramp("#f0c040"), BL = ramp("#3a6ab0");
  for (let y = 0; y < 18; y++) for (let x = 0; x < 20; x++) {
    const dx = Math.abs(x - 9.5), dy = y < 7 ? (7 - y) / 7 : (y - 7) / 11;
    if (dx / 9.5 + dy > 1) continue;
    const pal = x < 10 ? (y < 7 ? R : Y) : y < 7 ? BL : R;
    setPx(img, x, y, pick(pal, 0.68 - dy * 0.2 - (x > 9 ? 0.12 : 0), x, y));
  }
  for (let y = 0; y < 18; y++) setPx(img, 9, y, hex("#5a3a1c"));
  for (let x = 2; x < 18; x++) setPx(img, x, 7, hex("#5a3a1c"));
  for (let y = 18; y < 30; y++) { const x = 9 + Math.round(Math.sin(y / 2) * 2); setPx(img, x, y, hex("#f4f0e4")); if (y % 4 === 0) { setPx(img, x - 1, y, R[3]!); setPx(img, x + 1, y, R[3]!); } }
  selOutline(img, 0.5);
  return img;
}
export function shell(): RgbaImage {
  const img = createImage(14, 12);
  const S = ramp("#e8b8a0");
  for (let y = 0; y < 11; y++) for (let x = 0; x < 14; x++) {
    const dx = (x - 6.5) / 6.5, dy = (10 - y) / 10;
    if (dx * dx + dy * dy * 0.9 > 1 || y > 10) continue;
    const rib = Math.abs(Math.sin(Math.atan2(10 - y, x - 6.5) * 5)) < 0.3;
    setPx(img, x, y, pick(S, 0.72 - dy * 0.15 - (rib ? 0.28 : 0), x, y));
  }
  rect(img, 5, 10, 4, 2, S[1]!);
  selOutline(img, 0.5);
  return img;
}
