/** mulberry32 + string hash: the same seed always gives the same catches, bites and drops. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function seedOf(...parts: Array<string | number>): number {
  let h = 2166136261;
  for (const ch of parts.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function weighted<T extends { weight: number }>(rows: T[], r: number): T | undefined {
  const total = rows.reduce((s, x) => s + Math.max(0, x.weight), 0);
  if (total <= 0) return undefined;
  let k = r * total;
  for (const x of rows) { k -= Math.max(0, x.weight); if (k < 0) return x; }
  return rows[rows.length - 1];
}
export const toMin = (s: string) => { const [h, m] = s.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
export const hhmm = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
/** dawn 05:00–07:59 · day 08:00–16:59 · dusk 17:00–19:29 · night. */
export function daypart(minute: number): "dawn" | "day" | "dusk" | "night" {
  const m = ((minute % 1440) + 1440) % 1440;
  if (m >= 300 && m < 480) return "dawn";
  if (m >= 480 && m < 1020) return "day";
  if (m >= 1020 && m < 1170) return "dusk";
  return "night";
}
