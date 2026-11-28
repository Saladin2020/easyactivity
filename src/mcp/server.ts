/**
 * Easy Activity MCP server (stdio by default; optional Streamable HTTP).
 *   npx tsx src/mcp/server.ts            npx tsx src/mcp/server.ts --http --port 9009
 */
import { createServer } from "node:http";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { FishingSession, autoplay, daypart, fishTable, nextArrivals, ride, sail, toMin, validateDoc, type SpotKind, type Weather } from "../shared/core.js";
import { exportPixi, loadDoc } from "../lib/export.js";

const text = (o: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(o, null, 2) }] });
const allowed = () => (process.env.EASYACTIVITY_ALLOWED_DIRS ?? "").split(path.delimiter).filter(Boolean).map((d) => path.resolve(d));
const inside = (p: string) => { const r = path.resolve(p); const a = allowed(); return !a.length || a.some((d) => r === d || r.startsWith(d + path.sep)); };

export function createEasyActivityMcp(): McpServer {
  const s = new McpServer({ name: "easyactivity", version: "0.1.0" });
  const doc = z.string().optional().describe("easyactivity/1 file (default: three-towns sample)");
  s.registerTool("activity_info", { title: "Activities", description: "Crops, fish, spots, stops, routes, boat trips and forage spots in a document, plus validation issues.", inputSchema: { doc } }, async (a) => {
    const d = await loadDoc(a.doc);
    return text({ crops: d.crops, spots: d.spots, stops: d.stops, routes: d.routes, boats: d.boats, forage: d.forage.map((f) => f.id), fish: d.fish.map((f) => ({ id: f.id, item: f.item, where: f.where, time: f.time })), issues: validateDoc(d) });
  });
  s.registerTool("fish_table", { title: "Fish table", description: "Which fish bite at a spot kind, clock time and weather (weights).", inputSchema: { doc, at: z.enum(["canal", "pier", "sea", "reef", "deep"]), time: z.string().default("06:30"), weather: z.string().default("clear"), level: z.number().int().default(1) } }, async (a) => {
    const d = await loadDoc(a.doc);
    return text({ daypart: daypart(toMin(a.time)), rows: fishTable(d, a.at as SpotKind, daypart(toMin(a.time)), a.weather as Weather, a.level).map((r) => ({ fish: r.fish.id, item: r.fish.item, weight: r.weight })) });
  });
  s.registerTool("simulate_fishing", { title: "Simulate fishing", description: "Autoplay casts (steady player) and tally the outcomes.", inputSchema: { doc, spot: z.string(), time: z.string().default("06:30"), weather: z.string().default("clear"), casts: z.number().int().min(1).max(200).default(20), seed: z.number().int().default(1) } }, async (a) => {
    const d = await loadDoc(a.doc);
    const tally: Record<string, number> = {};
    for (let i = 0; i < a.casts; i++) { const ss = new FishingSession(d, { spot: a.spot, minute: toMin(a.time), weather: a.weather as Weather, seed: a.seed * 1000 + i }); const e = autoplay(ss); const k = e === "caught" ? ss.result!.fish.id : e; tally[k] = (tally[k] ?? 0) + 1; }
    return text(tally);
  });
  s.registerTool("next_vehicles", { title: "Next bus / songthaew", description: "Next arrivals at a stop, optionally only towards another stop.", inputSchema: { doc, stop: z.string(), time: z.string().default("08:00"), to: z.string().optional() } }, async (a) => text(nextArrivals(await loadDoc(a.doc), a.stop, toMin(a.time), 4, a.to)));
  s.registerTool("plan_ride", { title: "Ride", description: "Minutes and fare between two stops on a route.", inputSchema: { doc, route: z.string(), from: z.string(), to: z.string() } }, async (a) => text(ride(await loadDoc(a.doc), a.route, a.from, a.to)));
  s.registerTool("boat_trip", { title: "Boat trip", description: "Whether the sea trip sails at a time / weather, and where it goes.", inputSchema: { doc, trip: z.string().default("sea_trip"), time: z.string().default("07:00"), weather: z.string().default("clear") } }, async (a) => text(sail(await loadDoc(a.doc), a.trip, toMin(a.time), a.weather as Weather)));
  s.registerTool("export_pixi", { title: "Export Pixi", description: "Write the Pixi runtime folder (core, widgets, atlas, document).", inputSchema: { doc, out: z.string() } }, async (a) => {
    if (!inside(a.out)) return text({ error: "out is outside EASYACTIVITY_ALLOWED_DIRS" });
    return text({ files: await exportPixi(await loadDoc(a.doc), a.out) });
  });
  return s;
}

const argv = process.argv.slice(2);
const http = argv.includes("--http");
const port = Number(argv[argv.indexOf("--port") + 1] || 9009);
if (http) {
  createServer(async (req, res) => {
    const t = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => void t.close());
    await createEasyActivityMcp().connect(t);
    await t.handleRequest(req, res);
  }).listen(port, "127.0.0.1", () => console.error(`easyactivity MCP on http://127.0.0.1:${port}`));
} else if (process.env.EASYACTIVITY_NO_STDIO !== "1") {
  await createEasyActivityMcp().connect(new StdioServerTransport());
}
