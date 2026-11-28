/** Load docs and write the Pixi export folder: core + runtime JS, the document, the atlas PNG / JSON. */
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ActivityDoc } from "../shared/types.js";
import { buildAtlas } from "./atlas.js";
import { writePng } from "./png.js";
import { createImage, stamp } from "./raster.js";

export const HOME = process.env.EASYACTIVITY_HOME?.trim() || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SAMPLE = path.join(HOME, "samples", "activities", "three_towns.easyactivity.json");

export async function loadDoc(file = SAMPLE): Promise<ActivityDoc> {
  return JSON.parse(await readFile(file, "utf8")) as ActivityDoc;
}
/** Item ids from every easyitems/1 doc in a folder (for reference checks). */
export async function itemIds(dir: string): Promise<Set<string>> {
  const out = new Set<string>();
  for (const f of await readdir(dir).catch(() => [] as string[])) {
    if (!f.endsWith(".easyitems.json")) continue;
    const d = JSON.parse(await readFile(path.join(dir, f), "utf8"));
    for (const it of d.items ?? []) out.add(it.id);
  }
  return out;
}
export async function exportPixi(doc: ActivityDoc, out: string): Promise<string[]> {
  await mkdir(out, { recursive: true });
  const a = buildAtlas(doc);
  const files = ["atlas.png", "atlas.json", `${doc.id}.easyactivity.json`, "easyactivity-core.js", "easyactivity-pixi.js"];
  await writePng(path.join(out, "atlas.png"), a.image);
  await writeFile(path.join(out, "atlas.json"), JSON.stringify({ format: "easyactivity-atlas/1", image: "atlas.png", frames: a.frames }, null, 1));
  await writeFile(path.join(out, `${doc.id}.easyactivity.json`), JSON.stringify(doc, null, 1));
  for (const f of ["easyactivity-core.js", "easyactivity-pixi.js"]) await copyFile(path.join(HOME, "runtime", "pixi", f), path.join(out, f));
  return files;
}
/** Contact sheet of the atlas on a soft field colour, scaled for review. */
export async function renderSheet(doc: ActivityDoc, out: string, scale = 3): Promise<void> {
  const a = buildAtlas(doc);
  const bg = createImage(a.image.width, a.image.height);
  for (let i = 0; i < bg.data.length; i += 4) bg.data.set([152, 186, 150, 255], i);
  stamp(bg, a.image, 0, 0);
  const big = createImage(bg.width * scale, bg.height * scale);
  stamp(big, bg, 0, 0, scale);
  await writePng(out, big);
}

/** Folder with the bundled sample documents (works from dist/ and from src/ under tsx). */
export function samplesDir(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    const p = path.join(dir, "samples", "activities");
    if (existsSync(p)) return p;
    dir = path.dirname(dir);
  }
  return path.join(HOME, "samples", "activities");
}

/** `init`: create a workspace with activities/ (sample documents, existing files kept) and exports/. */
export async function initWorkspace(ws: string): Promise<string[]> {
  const out = path.join(ws, "activities");
  await mkdir(out, { recursive: true });
  await mkdir(path.join(ws, "exports"), { recursive: true });
  const written: string[] = [];
  for (const f of await readdir(samplesDir())) {
    if (!f.endsWith(".easyactivity.json")) continue;
    const dst = path.join(out, f);
    if (existsSync(dst)) continue;
    await copyFile(path.join(samplesDir(), f), dst);
    written.push(path.relative(ws, dst));
  }
  return written;
}
