/**
 * Fishing: pick a fish for a spot / time / weather, then play cast → wait → bite → reel.
 * `FishingSession.step(dt, input)` is engine-free and deterministic for a seed; the Pixi widget only draws it.
 *   cast:  hold to charge (power swings 0..1), release to throw. Farther casts bite a little sooner.
 *   wait:  nibbles shake the float; pressing on a nibble scares the fish (back to wait).
 *   bite:  press within the hook window, or it gets away.
 *   reel:  hold to reel in (tension rises), let go to ease off. Tension 1 for 0.6 s snaps the line;
 *          progress 0 lets it escape; progress 1 lands it.
 */
import type { ActivityDoc, Daypart, FishDef, SpotKind, Weather } from "./types.js";
import { daypart, mulberry32, weighted } from "./rng.js";

export interface FishContext { spot: string; minute: number; weather: Weather; level?: number; seed: number }
export function fishTable(doc: ActivityDoc, kind: SpotKind, part: Daypart, weather: Weather, level = 1): Array<{ fish: FishDef; weight: number }> {
  return doc.fish
    .filter((f) => f.where.includes(kind) && f.time.includes(part) && (f.minLevel ?? 1) <= level)
    .map((f) => ({ fish: f, weight: f.weight * (f.weather?.[weather] ?? 1) }))
    .filter((x) => x.weight > 0);
}
export function pickFish(doc: ActivityDoc, ctx: FishContext): { fish: FishDef; cm: number } | undefined {
  const spot = doc.spots.find((s) => s.id === ctx.spot);
  if (!spot) return undefined;
  const r = mulberry32(ctx.seed);
  const row = weighted(fishTable(doc, spot.kind, daypart(ctx.minute), ctx.weather, ctx.level), r());
  if (!row) return undefined;
  const [a, b] = row.fish.size;
  return { fish: row.fish, cm: Math.round(a + (b - a) * r()) };
}

export type FishPhase = "ready" | "charge" | "fly" | "wait" | "bite" | "reel" | "caught" | "escaped" | "snapped" | "missed" | "empty";
export interface FishInput { hold: boolean; press: boolean }
export const HOOK_WINDOW = 0.85;

export class FishingSession {
  phase: FishPhase = "ready";
  power = 0;
  cast = 0;
  t = 0;
  /** Seconds since the session started (all phases). */
  elapsed = 0;
  waitFor = 0;
  nibbles: number[] = [];
  tension = 0;
  progress = 0.3;
  over = 0;
  surge = 0;
  result?: { fish: FishDef; cm: number };
  readonly events: string[] = [];
  private r: () => number;
  private dir = 1;
  constructor(readonly doc: ActivityDoc, readonly ctx: FishContext) {
    this.r = mulberry32(ctx.seed ^ 0x9e3779b9);
  }
  private go(p: FishPhase) { this.phase = p; this.t = 0; this.events.push(p); }
  get done(): boolean { return ["caught", "escaped", "snapped", "missed", "empty"].includes(this.phase); }
  /** Bobber dip 0..1 for drawing (nibbles and the bite). */
  get dip(): number {
    if (this.phase === "bite") return 1;
    if (this.phase !== "wait") return 0;
    return this.nibbles.some((n) => this.t >= n && this.t < n + 0.25) ? 0.45 : 0;
  }
  step(dt: number, inp: FishInput): FishPhase {
    this.t += dt;
    this.elapsed += dt;
    const spot = this.doc.spots.find((s) => s.id === this.ctx.spot);
    switch (this.phase) {
      case "ready":
        if (inp.hold || inp.press) { this.go("charge"); this.power = 0; this.dir = 1; }
        break;
      case "charge":
        this.power += this.dir * dt * 1.25;
        if (this.power >= 1) { this.power = 1; this.dir = -1; }
        if (this.power <= 0) { this.power = 0; this.dir = 1; }
        if (!inp.hold) {
          this.cast = Math.max(0.15, this.power);
          this.result = pickFish(this.doc, this.ctx);
          const bite = spot?.bite ?? 0.5;
          this.waitFor = (2.2 + this.r() * 4.5) * (1.2 - bite) * (1.15 - this.cast * 0.3);
          this.nibbles = [0.3, 0.55, 0.8].filter(() => this.r() < 0.6).map((k) => k * this.waitFor);
          this.go("fly");
        }
        break;
      case "fly":
        if (this.t >= 0.5) this.go(this.result ? "wait" : "empty");
        break;
      case "wait":
        if (inp.press) {
          if (this.nibbles.some((n) => this.t >= n && this.t < n + 0.25)) { this.events.push("scared"); this.t = 0; }
          else this.go("missed");
        } else if (this.t >= this.waitFor) this.go("bite");
        break;
      case "bite":
        if (inp.press) { this.tension = 0.35; this.progress = 0.3; this.over = 0; this.go("reel"); }
        else if (this.t >= HOOK_WINDOW) this.go("escaped");
        break;
      case "reel": {
        const pw = this.result!.fish.power;
        if (this.surge <= 0 && this.r() < dt * (0.25 + pw * 0.12)) this.surge = 0.5 + this.r() * 0.6;
        const tired = Math.max(0.35, 1 - this.t / 20);
        const pull = (this.surge > 0 ? 0.3 + pw * 0.14 : 0.04) * tired;
        this.surge = Math.max(0, this.surge - dt);
        this.tension += (inp.hold ? 0.5 : -1.3) * dt + pull * dt;
        this.tension = Math.max(0, Math.min(1, this.tension));
        const gain = inp.hold ? (this.surge > 0 ? -0.025 * pw * tired : 0.32 - pw * 0.03) : -0.05 - (this.surge > 0 ? 0.05 * tired : 0);
        this.progress = Math.max(0, Math.min(1, this.progress + gain * dt));
        this.over = this.tension >= 1 ? this.over + dt : 0;
        if (this.over >= 0.6) this.go("snapped");
        else if (this.progress >= 1) this.go("caught");
        else if (this.progress <= 0) this.go("escaped");
        break;
      }
      default:
        break;
    }
    return this.phase;
  }
}

/** A steady player: charge to ~0.8, hook on the bite, reel while tension < 0.72. Used by tests and `simulate`. */
export function autoplay(s: FishingSession, dt = 1 / 30, max = 60): FishPhase {
  for (let i = 0; i < max / dt && !s.done; i++) {
    const inp: FishInput = { hold: false, press: false };
    if (s.phase === "ready") inp.hold = true;
    else if (s.phase === "charge") inp.hold = !(s.power > 0.78 && s.power < 0.85);
    else if (s.phase === "bite") inp.press = s.t > 0.2;
    else if (s.phase === "reel") inp.hold = s.tension < 0.72;
    s.step(dt, inp);
  }
  return s.phase;
}
