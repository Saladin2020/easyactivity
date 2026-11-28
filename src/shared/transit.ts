/**
 * Bus and รถสองแถว (songthaew) stops: timetables both ways along a route, the next vehicle at a stop,
 * in-street arrival states (approach → doors open → depart) and riding between stops or towns.
 */
import type { ActivityDoc, Route, Stop } from "./types.js";
import { toMin } from "./rng.js";

export interface Arrival { route: string; stop: string; at: number; dir: 1 | -1; towards: string; leaves: number }
export function stopOf(doc: ActivityDoc, id: string): Stop | undefined { return doc.stops.find((s) => s.id === id); }
export function routesAt(doc: ActivityDoc, stop: string): Route[] { return doc.routes.filter((r) => r.stops.includes(stop)); }

/** Every arrival of `route` at `stop` on one day, both directions, in minutes of day. */
export function arrivals(route: Route, stop: string): Arrival[] {
  const i = route.stops.indexOf(stop);
  if (i < 0) return [];
  const out: Arrival[] = [];
  const n = route.stops.length;
  for (let dep = toMin(route.first); dep <= toMin(route.last); dep += route.every) {
    if (i < n - 1) out.push({ route: route.id, stop, at: dep + i * route.hop, dir: 1, towards: route.stops[n - 1]!, leaves: dep + i * route.hop + route.dwell });
    if (i > 0) { const k = n - 1 - i; out.push({ route: route.id, stop, at: dep + k * route.hop, dir: -1, towards: route.stops[0]!, leaves: dep + k * route.hop + route.dwell }); }
  }
  return out.sort((a, b) => a.at - b.at);
}
/** The next vehicles at a stop from `minute` (still boarding counts), optionally only those going to `to`. */
export function nextArrivals(doc: ActivityDoc, stop: string, minute: number, n = 3, to?: string): Arrival[] {
  const all = routesAt(doc, stop).flatMap((r) => arrivals(r, stop).filter((a) => {
    if (!to) return true;
    const i = r.stops.indexOf(stop), j = r.stops.indexOf(to);
    return j >= 0 && (a.dir === 1 ? j > i : j < i);
  }));
  const later = all.filter((a) => a.leaves > minute);
  const tomorrow = all.map((a) => ({ ...a, at: a.at + 1440, leaves: a.leaves + 1440 }));
  return [...later, ...tomorrow].sort((a, b) => a.at - b.at).slice(0, n);
}
export type StreetPhase = "none" | "approach" | "boarding" | "depart";
/** Where the vehicle is in the street for an arrival: approach 1.5 min before, doors open for `dwell`, then pulls away. */
export function streetPhase(a: Arrival, minute: number): { phase: StreetPhase; t: number } {
  if (minute < a.at - 1.5) return { phase: "none", t: 0 };
  if (minute < a.at) return { phase: "approach", t: (minute - (a.at - 1.5)) / 1.5 };
  if (minute < a.leaves) return { phase: "boarding", t: (minute - a.at) / Math.max(1, a.leaves - a.at) };
  if (minute < a.leaves + 1) return { phase: "depart", t: minute - a.leaves };
  return { phase: "none", t: 0 };
}
/** Ride `route` from one stop to another: minutes on board and fare (per hop, minimum 1 fare). */
export function ride(doc: ActivityDoc, routeId: string, from: string, to: string): { ok: boolean; minutes: number; fare: number; reason?: string; town?: string } {
  const r = doc.routes.find((x) => x.id === routeId);
  if (!r) return { ok: false, minutes: 0, fare: 0, reason: "unknown_route" };
  const i = r.stops.indexOf(from), j = r.stops.indexOf(to);
  if (i < 0 || j < 0 || i === j) return { ok: false, minutes: 0, fare: 0, reason: "not_on_route" };
  const hops = Math.abs(j - i);
  return { ok: true, minutes: hops * r.hop, fare: r.fare * Math.max(1, Math.ceil(hops / 2)), town: stopOf(doc, to)?.town };
}
