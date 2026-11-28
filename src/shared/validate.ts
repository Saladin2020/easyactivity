/** Check an easyactivity/1 document: ids, references, ranges, and halal-only rules handled by Easy Items. */
import type { ActivityDoc } from "./types.js";
import { toMin } from "./rng.js";

export interface Issue { path: string; message: string; level: "error" | "warning" }
const SEASONS = ["hot", "rainy", "cool"], PARTS = ["dawn", "day", "dusk", "night"], KINDS = ["canal", "pier", "sea", "reef", "deep"];
export function validateDoc(doc: ActivityDoc, known?: { items?: Set<string>; towns?: Set<string> }): Issue[] {
  const out: Issue[] = [];
  const err = (path: string, message: string) => out.push({ path, message, level: "error" });
  const warn = (path: string, message: string) => out.push({ path, message, level: "warning" });
  if (doc.format !== "easyactivity/1") err("format", "must be easyactivity/1");
  const seen = new Set<string>();
  const uniq = (path: string, id: string) => { if (seen.has(id)) err(path, `duplicate id ${id}`); seen.add(id); };
  const item = (path: string, id: string) => { if (known?.items && !known.items.has(id)) err(path, `unknown Easy Items id ${id}`); };
  const town = (path: string, id: string) => { if (known?.towns && !known.towns.has(id)) warn(path, `town ${id} not on the map`); };
  const name = (path: string, n: { th?: string; en?: string }) => { if (!n?.th || !n?.en) err(path, "name needs th and en"); };
  doc.crops.forEach((c, i) => {
    const p = `crops[${i}]`; uniq(p, `crop:${c.id}`); name(`${p}.name`, c.name); item(`${p}.seed`, c.seed); item(`${p}.produce`, c.produce);
    if (!(c.days >= 1)) err(`${p}.days`, "days ≥ 1");
    if (!c.seasons.length || c.seasons.some((s) => !SEASONS.includes(s))) err(`${p}.seasons`, "seasons ⊂ hot, rainy, cool");
    if (c.yield[0] < 1 || c.yield[1] < c.yield[0]) err(`${p}.yield`, "yield [min ≥ 1, max ≥ min]");
    if (c.regrow != null && (c.regrow < 1 || c.regrow > c.days)) err(`${p}.regrow`, "1 ≤ regrow ≤ days");
  });
  doc.fish.forEach((f, i) => {
    const p = `fish[${i}]`; uniq(p, `fish:${f.id}`); name(`${p}.name`, f.name); item(`${p}.item`, f.item);
    if (f.where.some((w) => !KINDS.includes(w))) err(`${p}.where`, `spot kinds ⊂ ${KINDS.join(", ")}`);
    if (!f.time.length || f.time.some((t) => !PARTS.includes(t))) err(`${p}.time`, "time ⊂ dawn, day, dusk, night");
    if (f.power < 1 || f.power > 5) err(`${p}.power`, "power 1–5");
  });
  doc.spots.forEach((s, i) => {
    const p = `spots[${i}]`; uniq(p, `spot:${s.id}`); name(`${p}.name`, s.name); if (s.town) town(`${p}.town`, s.town);
    if (!doc.fish.some((f) => f.where.includes(s.kind))) warn(p, `no fish live at a ${s.kind} spot`);
  });
  const stops = new Map(doc.stops.map((s) => [s.id, s]));
  doc.stops.forEach((s, i) => { const p = `stops[${i}]`; uniq(p, `stop:${s.id}`); name(`${p}.name`, s.name); town(`${p}.town`, s.town); });
  doc.routes.forEach((r, i) => {
    const p = `routes[${i}]`; uniq(p, `route:${r.id}`); name(`${p}.name`, r.name);
    if (r.stops.length < 2) err(`${p}.stops`, "a route needs 2+ stops");
    r.stops.forEach((s, j) => { const st = stops.get(s); if (!st) err(`${p}.stops[${j}]`, `unknown stop ${s}`); else if (st.kind !== r.kind) warn(`${p}.stops[${j}]`, `${r.kind} route stops at a ${st.kind} stop`); });
    if (toMin(r.last) < toMin(r.first)) err(`${p}.last`, "last departure before first");
    if (r.every < 5 || r.hop < 1 || r.dwell < 1) err(p, "every ≥ 5, hop ≥ 1, dwell ≥ 1 minutes");
  });
  doc.boats.forEach((b, i) => {
    const p = `boats[${i}]`; uniq(p, `boat:${b.id}`); name(`${p}.name`, b.name);
    if (stops.get(b.from)?.kind !== "pier") err(`${p}.from`, `${b.from} is not a pier stop`);
    b.spots.forEach((s, j) => { const sp = doc.spots.find((x) => x.id === s); if (!sp) err(`${p}.spots[${j}]`, `unknown spot ${s}`); else if (!["sea", "reef", "deep"].includes(sp.kind)) err(`${p}.spots[${j}]`, "boat spots must be sea / reef / deep"); });
  });
  doc.forage.forEach((f, i) => { const p = `forage[${i}]`; uniq(p, `forage:${f.id}`); name(`${p}.name`, f.name); town(`${p}.town`, f.town); f.table.forEach((e, j) => item(`${p}.table[${j}].item`, e.item)); });
  doc.kite?.reward.forEach((r, j) => item(`kite.reward[${j}].item`, r.item));
  return out;
}
