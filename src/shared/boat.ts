/** Boat trips from a pier to open-sea fishing spots (weather and hours permitting). */
import type { ActivityDoc, BoatTrip, Weather } from "./types.js";
import { toMin } from "./rng.js";

export function tripsFrom(doc: ActivityDoc, pier: string): BoatTrip[] { return doc.boats.filter((b) => b.from === pier); }
export function canSail(trip: BoatTrip, minute: number, weather: Weather): { ok: boolean; reason?: string } {
  if (trip.blocked.includes(weather)) return { ok: false, reason: "weather" };
  const m = ((minute % 1440) + 1440) % 1440;
  if (m < toMin(trip.from_time) || m > toMin(trip.to_time)) return { ok: false, reason: "hours" };
  return { ok: true };
}
export function sail(doc: ActivityDoc, tripId: string, minute: number, weather: Weather, spotIndex = 0): { ok: boolean; reason?: string; arrive?: number; spot?: string; scene?: string; fare?: number } {
  const t = doc.boats.find((b) => b.id === tripId);
  if (!t) return { ok: false, reason: "unknown_trip" };
  const c = canSail(t, minute, weather);
  if (!c.ok) return c;
  return { ok: true, arrive: minute + t.minutes, spot: t.spots[spotIndex % t.spots.length], scene: t.scene, fare: t.fare };
}
