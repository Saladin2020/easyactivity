/** Tiny RGBA raster + painterly helpers (tone ramps, ordered dither, own-colour outlines). */
export interface RgbaImage { width: number; height: number; data: Uint8Array }
export type Rgb = [number, number, number];
export const createImage = (w: number, h: number): RgbaImage => ({ width: w, height: h, data: new Uint8Array(w * h * 4) });
export const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as Rgb;
const DEEP: Rgb = [26, 20, 44], LIGHT: Rgb = [255, 246, 214];
/** Six-step ramp around a base colour: shadows lean violet, lights lean warm. */
export function ramp(base: string): Rgb[] {
  const b = hex(base);
  return [mix(b, DEEP, 0.62), mix(b, DEEP, 0.4), mix(b, DEEP, 0.18), b, mix(b, LIGHT, 0.28), mix(b, LIGHT, 0.56)];
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Pick a ramp tone for t∈[0,1] with 4×4 ordered dither between neighbours. */
export function pick(r: Rgb[], t: number, x: number, y: number): Rgb {
  const v = Math.max(0, Math.min(0.999, t)) * (r.length - 1);
  const i = Math.floor(v), f = v - i;
  const th = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
  return r[Math.min(r.length - 1, f > th ? i + 1 : i)]!;
}
export function setPx(img: RgbaImage, x: number, y: number, c: Rgb, a = 255): void {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = a;
}
export function getPx(img: RgbaImage, x: number, y: number): [number, number, number, number] {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return [0, 0, 0, 0];
  const i = (y * img.width + x) * 4;
  return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!, img.data[i + 3]!];
}
export const alpha = (img: RgbaImage, x: number, y: number) => getPx(img, x, y)[3];
export function rect(img: RgbaImage, x: number, y: number, w: number, h: number, c: Rgb, a = 255): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(img, xx, yy, c, a);
}
/** Fill an ellipse, shading each pixel with `shade(nx, ny)` → t (nx, ny in −1..1). */
export function blob(img: RgbaImage, cx: number, cy: number, rx: number, ry: number, r: Rgb[], shade: (nx: number, ny: number) => number = (nx, ny) => 0.62 - ny * 0.35 - nx * 0.15): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    if (nx * nx + ny * ny > 1) continue;
    setPx(img, x, y, pick(r, shade(nx, ny), x, y));
  }
}
/** Rotated leaf (pointed ellipse) from base (x, y) along angle `ang` (rad); midrib darker, lit edge on top. */
export function leaf(img: RgbaImage, x: number, y: number, ang: number, len: number, wid: number, r: Rgb[], light = 0): void {
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const R = Math.ceil(len + wid);
  for (let yy = -R; yy <= R; yy++) for (let xx = -R; xx <= R; xx++) {
    const a = xx * ux + yy * uy, b = -xx * uy + yy * ux;
    if (a < 0 || a > len) continue;
    const half = wid * Math.sin((a / len) * Math.PI) ** 0.8;
    if (Math.abs(b) > half) continue;
    const side = b / Math.max(0.5, half);
    let t = 0.55 + light - side * 0.22 * Math.sign(uy || 1) - (a / len) * 0.05 + (side < 0 ? 0.12 : -0.08);
    if (Math.abs(b) < 0.6 && a > 1 && a < len - 1) t -= 0.22;
    setPx(img, x + xx, y + yy, pick(r, t, x + xx, y + yy));
  }
}
/** Thick line (stems, rods) with a lit left edge. */
export function stroke(img: RgbaImage, x0: number, y0: number, x1: number, y1: number, r: Rgb[], w = 1, t = 0.5): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    for (let k = 0; k < w; k++) setPx(img, x + k - Math.floor(w / 2), y, pick(r, t + (k === 0 ? 0.18 : 0) - (k === w - 1 && w > 1 ? 0.15 : 0), Math.round(x) + k, Math.round(y)));
  }
}
/** Selective outline: each empty pixel next to paint takes a darkened copy of that paint (own-colour outline). */
export function selOutline(img: RgbaImage, amount = 0.5, skipBottom = false): void {
  const src = new Uint8Array(img.data);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= img.width || y >= img.height ? 0 : src[(y * img.width + x) * 4 + 3]!);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    if (at(x, y)) continue;
    const nb = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([dx, dy]) => at(x + dx!, y + dy!) && !(skipBottom && dy === -1 && y === img.height - 1));
    if (!nb) continue;
    const j = ((y + nb[1]!) * img.width + x + nb[0]!) * 4;
    const c: Rgb = mix([src[j]!, src[j + 1]!, src[j + 2]!], DEEP, amount);
    setPx(img, x, y, c);
  }
}
/** Copy `src` into `dst` at (x, y), alpha-over. */
export function stamp(dst: RgbaImage, src: RgbaImage, x: number, y: number, scale = 1): void {
  for (let yy = 0; yy < src.height * scale; yy++) for (let xx = 0; xx < src.width * scale; xx++) {
    const [r, g, b, a] = getPx(src, Math.floor(xx / scale), Math.floor(yy / scale));
    if (!a) continue;
    if (a === 255) { setPx(dst, x + xx, y + yy, [r, g, b]); continue; }
    const [dr, dg, db, da] = getPx(dst, x + xx, y + yy);
    const t = a / 255;
    setPx(dst, x + xx, y + yy, [Math.round(dr + (r - dr) * t), Math.round(dg + (g - dg) * t), Math.round(db + (b - db) * t)], Math.max(da, a));
  }
}
export function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + s * 2246822519, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
