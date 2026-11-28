#!/usr/bin/env node
/** Easy Activity CLI: crops, fish tables, fishing / farm simulations, transit timetables, boat trips, export. */
import { Command } from "commander";
import path from "node:path";
import { Farm, FishingSession, autoplay, fishTable, hhmm, nextArrivals, ride, sail, toMin, validateDoc, daypart, type Season, type SpotKind, type Weather } from "./shared/core.js";
import { exportPixi, initWorkspace, itemIds, loadDoc, renderSheet } from "./lib/export.js";

const prog = new Command("easyactivity").description("Farming, fishing, bus / songthaew stops, boat trips, foraging and kites for Easy Suite games").version("0.1.0");
const docOpt = (c: Command) => c.option("--doc <file>", "easyactivity/1 document (default: the three-towns sample)");
const json = (o: unknown) => console.log(JSON.stringify(o, null, 2));

docOpt(prog.command("info").description("Summary of a document")).action(async (o) => {
  const d = await loadDoc(o.doc);
  json({ id: d.id, name: d.name, crops: d.crops.map((c) => c.id), fish: d.fish.map((f) => f.id), spots: d.spots.map((s) => `${s.id}:${s.kind}`), stops: d.stops.map((s) => `${s.id}:${s.kind}@${s.town}`), routes: d.routes.map((r) => r.id), boats: d.boats.map((b) => b.id), forage: d.forage.map((f) => f.id) });
});
docOpt(prog.command("check").description("Validate a document (optionally against an Easy Items folder)").option("--items <dir>", "folder of *.easyitems.json")).action(async (o) => {
  const d = await loadDoc(o.doc);
  const issues = validateDoc(d, o.items ? { items: await itemIds(o.items) } : undefined);
  for (const i of issues) console.log(`${i.level === "error" ? "ERROR" : "warn "} ${i.path}: ${i.message}`);
  const n = issues.filter((i) => i.level === "error").length;
  console.log(n ? `${n} error(s)` : "OK");
  process.exitCode = n ? 1 : 0;
});
docOpt(prog.command("crops").description("Crops: days, seasons, yield")).action(async (o) => {
  for (const c of (await loadDoc(o.doc)).crops) console.log(`${c.id.padEnd(14)} ${c.name.th.padEnd(10)} ${c.days} วัน · ${c.seasons.join("/")} · ${c.yield.join("–")} ${c.produce}${c.paddy ? " · นาข้าว" : ""}${c.regrow ? ` · regrow ${c.regrow}` : ""}`);
});
docOpt(prog.command("fish").description("Fish table for a spot kind, time and weather").option("--at <kind>", "canal|pier|sea|reef|deep", "canal").option("--time <hh:mm>", "clock", "06:30").option("--weather <w>", "clear|cloudy|rain|storm|wind|fog", "clear").option("--level <n>", "fishing level", "1")).action(async (o) => {
  const d = await loadDoc(o.doc);
  const rows = fishTable(d, o.at as SpotKind, daypart(toMin(o.time)), o.weather as Weather, Number(o.level));
  const tot = rows.reduce((s, r) => s + r.weight, 0);
  console.log(`${o.at} · ${o.time} (${daypart(toMin(o.time))}) · ${o.weather}`);
  for (const r of rows.sort((a, b) => b.weight - a.weight)) console.log(`  ${((r.weight / tot) * 100).toFixed(0).padStart(3)}%  ${r.fish.name.th} (${r.fish.item}) · ${r.fish.size.join("–")} cm · แรง ${r.fish.power}`);
});
docOpt(prog.command("simulate-fish").description("Autoplay N casts at a spot").option("--spot <id>", "fishing spot id", "canal_bnd").option("--time <hh:mm>", "clock", "06:30").option("--weather <w>", "weather", "clear").option("--casts <n>", "casts", "10").option("--seed <n>", "seed", "1")).action(async (o) => {
  const d = await loadDoc(o.doc);
  const tally: Record<string, number> = {};
  for (let i = 0; i < Number(o.casts); i++) {
    const s = new FishingSession(d, { spot: o.spot, minute: toMin(o.time), weather: o.weather, seed: Number(o.seed) * 1000 + i });
    const end = autoplay(s);
    const k = end === "caught" ? s.result!.fish.name.th : end;
    tally[k] = (tally[k] ?? 0) + 1;
  }
  json(tally);
});
docOpt(prog.command("simulate-farm").description("Plant, water daily and harvest one crop").requiredOption("--crop <id>", "crop id").option("--season <s>", "hot|rainy|cool", "rainy").option("--skip <days>", "comma list of days not watered", "")).action(async (o) => {
  const d = await loadDoc(o.doc);
  const f = new Farm(d);
  const skip = new Set(String(o.skip).split(",").filter(Boolean).map(Number));
  console.log(JSON.stringify(f.plant("p1", o.crop, 1, o.season as Season)));
  for (let day = 1; day <= 12; day++) {
    if (!skip.has(day)) f.water("p1", day);
    f.endDay(day, { rained: false, season: o.season as Season });
    const st = f.stage("p1");
    console.log(`day ${day}: ${st}`);
    if (st === "ripe") { console.log(JSON.stringify(f.harvest("p1", day))); break; }
    if (st === "withered" || st === "empty") break;
  }
});
docOpt(prog.command("stops").description("Next vehicles at a stop").requiredOption("--stop <id>", "stop id").option("--time <hh:mm>", "clock", "08:00").option("--to <stop>", "only vehicles going to this stop")).action(async (o) => {
  const d = await loadDoc(o.doc);
  for (const a of nextArrivals(d, o.stop, toMin(o.time), 4, o.to)) {
    const r = d.routes.find((x) => x.id === a.route)!;
    console.log(`${hhmm(a.at)}  ${r.name.th} → ${d.stops.find((s) => s.id === a.towards)?.name.th}`);
  }
});
docOpt(prog.command("ride").description("Fare and minutes between two stops").requiredOption("--route <id>", "route").requiredOption("--from <stop>", "from").requiredOption("--to <stop>", "to")).action(async (o) => json(ride(await loadDoc(o.doc), o.route, o.from, o.to)));
docOpt(prog.command("sail").description("Can the boat go out now?").option("--trip <id>", "trip", "sea_trip").option("--time <hh:mm>", "clock", "07:00").option("--weather <w>", "weather", "clear")).action(async (o) => json(sail(await loadDoc(o.doc), o.trip, toMin(o.time), o.weather as Weather)));
docOpt(prog.command("render").description("Contact sheet PNG of every sprite").requiredOption("--out <png>", "output").option("--scale <n>", "scale", "3")).action(async (o) => {
  await renderSheet(await loadDoc(o.doc), path.resolve(o.out), Number(o.scale));
  console.log(`wrote ${o.out}`);
});
docOpt(prog.command("export").description("Write the Pixi runtime folder").option("--preset <p>", "pixi", "pixi").requiredOption("--out <dir>", "output folder")).action(async (o) => {
  if (o.preset !== "pixi") { console.error("only --preset pixi (Godot is a known gap)"); process.exitCode = 1; return; }
  const files = await exportPixi(await loadDoc(o.doc), path.resolve(o.out));
  console.log(`exported ${files.length} files to ${o.out}: ${files.join(", ")}`);
});
prog.command("init").description("Create a workspace: activities/ with the sample documents (existing files kept) + exports/").option("--workspace <dir>", "workspace folder (default: EASYACTIVITY_WORKSPACE or the current folder)").action(async (o) => {
  const ws = path.resolve(o.workspace ?? process.env.EASYACTIVITY_WORKSPACE ?? process.cwd());
  const files = await initWorkspace(ws);
  console.log(`workspace ${ws}: ${files.length ? files.join(", ") : "already initialised"}`);
});
prog.command("mcp").description("Run the MCP server (stdio; --http --port 9009)").allowUnknownOption().action(async () => { await import("./mcp/server.js"); });
await prog.parseAsync();
