/** Pack every Easy Activity sprite for a document into one atlas (PNG + frame map for Pixi / Godot). */
import type { ActivityDoc } from "../shared/types.js";
import { STAGES } from "../shared/farm.js";
import { bobber, cropFrame, fishSprite, kite, rod, shell, soil, splash, tensionFrame } from "./art.js";
import { type RgbaImage, createImage, stamp } from "./raster.js";

export interface Frame { x: number; y: number; w: number; h: number }
export interface Atlas { image: RgbaImage; frames: Record<string, Frame> }

export function spritesFor(doc: ActivityDoc): Array<[string, RgbaImage]> {
  const out: Array<[string, RgbaImage]> = [];
  for (const c of doc.crops) for (const s of STAGES) out.push([`crop_${c.id}_${s}`, cropFrame(c.art, s)]);
  for (const s of ["dry", "wet", "paddy"] as const) out.push([`soil_${s}`, soil(s)]);
  for (const f of doc.fish) out.push([`fish_${f.id}`, fishSprite(f)]);
  out.push(["bobber", bobber(0)], ["bobber_dip", bobber(1)], ["splash_0", splash(0)], ["splash_1", splash(1)], ["splash_2", splash(2)]);
  out.push(["tension", tensionFrame()], ["rod", rod()], ["kite", kite()], ["shell", shell()]);
  return out;
}
export function buildAtlas(doc: ActivityDoc, width = 512): Atlas {
  const sprites = spritesFor(doc);
  const frames: Record<string, Frame> = {};
  let x = 0, y = 0, rowH = 0;
  for (const [id, img] of sprites) {
    if (x + img.width > width) { x = 0; y += rowH + 1; rowH = 0; }
    frames[id] = { x, y, w: img.width, h: img.height };
    x += img.width + 1; rowH = Math.max(rowH, img.height);
  }
  const image = createImage(width, y + rowH);
  for (const [id, img] of sprites) stamp(image, img, frames[id]!.x, frames[id]!.y);
  return { image, frames };
}
