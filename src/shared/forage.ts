/** Foraging (shells on the beach, bamboo shoots in the woods) and kite flying in the wind. */
import type { ActivityDoc, ItemStack, KiteDef, Season, Weather } from "./types.js";
import { daypart, mulberry32, weighted } from "./rng.js";

export interface ForageState { picked: Record<string, { day: number; n: number }> }
export function forage(doc: ActivityDoc, st: ForageState, spotId: string, o: { day: number; minute: number; season: Season; seed: number }): { ok: boolean; items: ItemStack[]; reason?: string; left: number } {
  const s = doc.forage.find((f) => f.id === spotId);
  if (!s) return { ok: false, items: [], reason: "unknown_spot", left: 0 };
  const rec = st.picked[spotId]?.day === o.day ? st.picked[spotId]! : { day: o.day, n: 0 };
  if (rec.n >= s.perDay) return { ok: false, items: [], reason: "picked_clean", left: 0 };
  const part = daypart(o.minute);
  const rows = s.table.filter((e) => (!e.seasons || e.seasons.includes(o.season)) && (!e.time || e.time.includes(part)));
  const row = weighted(rows, mulberry32(o.seed)());
  rec.n += 1; st.picked[spotId] = rec;
  return { ok: Boolean(row), items: row ? [{ item: row.item, n: 1 }] : [], reason: row ? undefined : "nothing", left: s.perDay - rec.n };
}

/** Kite: hold to pull into a gust (climbs), let go to let line out (drifts). Wind comes from the weather. */
export class KiteSession {
  height = 0.15;
  best = 0.15;
  t = 0;
  done = false;
  private r: () => number;
  private gust = 0;
  constructor(readonly def: KiteDef, readonly weather: Weather, seed: number) { this.r = mulberry32(seed); }
  get wind(): number { return this.def.wind[this.weather] ?? 0.5; }
  step(dt: number, hold: boolean): void {
    if (this.done) return;
    this.t += dt;
    if (this.r() < dt * 0.8) this.gust = (this.r() - 0.35) * 1.4;
    this.gust *= Math.pow(0.4, dt);
    const lift = this.wind * (hold ? 0.32 + Math.max(0, this.gust) * 0.5 : -0.08) + this.gust * 0.1 - 0.06;
    this.height = Math.max(0, Math.min(1, this.height + lift * dt));
    this.best = Math.max(this.best, this.height);
    if (this.height <= 0 || this.t >= this.def.seconds) this.done = true;
  }
  reward(): ItemStack[] { return this.def.reward.filter((r) => this.best >= r.at).slice(-1).map((r) => ({ item: r.item, n: 1 })); }
}
