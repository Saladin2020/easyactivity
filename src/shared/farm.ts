/**
 * Farm plots: plant a seed, water it each day (rain counts), it grows one stage-day per watered day in season.
 * Three dry days in a row (or out of season) and it withers. Ripe crops harvest into Easy Items stacks.
 */
import type { ActivityDoc, CropDef, ItemStack, Season } from "./types.js";
import { mulberry32 } from "./rng.js";

export type Stage = "empty" | "seed" | "sprout" | "young" | "budding" | "ripe" | "withered";
export const STAGES: Array<Exclude<Stage, "empty">> = ["seed", "sprout", "young", "budding", "ripe", "withered"];
export interface Plot { crop: string; planted: number; grown: number; dry: number; wateredOn: number; withered: boolean; harvests: number }
export interface FarmState { plots: Record<string, Plot | null> }

export class Farm {
  readonly doc: ActivityDoc;
  state: FarmState;
  constructor(doc: ActivityDoc, state?: FarmState) {
    this.doc = doc;
    this.state = state ?? { plots: {} };
  }
  crop(id: string): CropDef | undefined { return this.doc.crops.find((c) => c.id === id); }
  bySeed(item: string): CropDef | undefined { return this.doc.crops.find((c) => c.seed === item); }
  inSeason(id: string, season: Season): boolean { return Boolean(this.crop(id)?.seasons.includes(season)); }

  plant(plot: string, cropId: string, day: number, season: Season): { ok: boolean; reason?: string } {
    const c = this.crop(cropId);
    if (!c) return { ok: false, reason: "unknown_crop" };
    const p = this.state.plots[plot];
    if (p && !p.withered) return { ok: false, reason: "occupied" };
    if (!c.seasons.includes(season)) return { ok: false, reason: "out_of_season" };
    this.state.plots[plot] = { crop: c.id, planted: day, grown: 0, dry: 0, wateredOn: -1, withered: false, harvests: 0 };
    return { ok: true };
  }
  water(plot: string, day: number): { ok: boolean; reason?: string } {
    const p = this.state.plots[plot];
    if (!p) return { ok: false, reason: "empty" };
    if (p.withered) return { ok: false, reason: "withered" };
    if (p.wateredOn === day) return { ok: false, reason: "already" };
    p.wateredOn = day;
    return { ok: true };
  }
  /** Close day `day` (the one that just ended): grow watered plots, dry the rest. */
  endDay(day: number, o: { rained: boolean; season: Season }): string[] {
    const changed: string[] = [];
    for (const [id, p] of Object.entries(this.state.plots)) {
      if (!p || p.withered) continue;
      const c = this.crop(p.crop)!;
      const wet = o.rained || p.wateredOn === day || (c.paddy && o.season === "rainy");
      const ripe = p.grown >= c.days;
      if (!c.seasons.includes(o.season) && !ripe) { p.dry += 1; }
      else if (wet) { if (!ripe) p.grown += 1; p.dry = 0; }
      else p.dry += 1;
      if (p.dry >= 3) p.withered = true;
      changed.push(id);
    }
    return changed;
  }
  growth(plot: string): number {
    const p = this.state.plots[plot];
    if (!p) return 0;
    return Math.min(1, p.grown / Math.max(1, this.crop(p.crop)!.days));
  }
  stage(plot: string): Stage {
    const p = this.state.plots[plot];
    if (!p) return "empty";
    if (p.withered) return "withered";
    const days = this.crop(p.crop)!.days;
    if (p.grown >= days) return "ripe";
    if (p.grown <= 0) return "seed";
    return (["sprout", "young", "budding"] as const)[Math.min(2, Math.floor(((p.grown - 1) / Math.max(1, days - 1)) * 3))]!;
  }
  /** Needs water today? (planted, not ripe, not withered, not watered on `day`). */
  thirsty(plot: string, day: number): boolean {
    const p = this.state.plots[plot];
    return Boolean(p && !p.withered && this.stage(plot) !== "ripe" && p.wateredOn !== day);
  }
  harvest(plot: string, seed: number): { ok: boolean; items: ItemStack[]; xp: number; reason?: string } {
    const p = this.state.plots[plot];
    if (!p) return { ok: false, items: [], xp: 0, reason: "empty" };
    if (p.withered) { this.state.plots[plot] = null; return { ok: true, items: [], xp: 0, reason: "cleared" }; }
    if (this.stage(plot) !== "ripe") return { ok: false, items: [], xp: 0, reason: "not_ripe" };
    const c = this.crop(p.crop)!;
    const r = mulberry32(seed);
    const n = c.yield[0] + Math.floor(r() * (c.yield[1] - c.yield[0] + 1));
    if (c.regrow) { p.grown = Math.max(0, c.days - c.regrow); p.harvests += 1; }
    else this.state.plots[plot] = null;
    return { ok: true, items: [{ item: c.produce, n }], xp: c.xp };
  }
}
