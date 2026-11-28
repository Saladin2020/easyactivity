import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Farm, FishingSession, KiteSession, arrivals, autoplay, canSail, daypart, fishTable, forage, nextArrivals, pickFish, ride, sail, streetPhase, toMin, validateDoc, type ActivityDoc } from "../src/shared/core.js";
import { buildAtlas } from "../src/lib/atlas.js";

const doc = JSON.parse(readFileSync(new URL("../samples/activities/three_towns.easyactivity.json", import.meta.url), "utf8")) as ActivityDoc;

describe("document", () => {
  it("validates clean", () => expect(validateDoc(doc).filter((i) => i.level === "error")).toEqual([]));
  it("flags a bad reference", () => {
    const bad = { ...doc, routes: [{ ...doc.routes[0]!, stops: ["st_bnd", "nowhere"] }] };
    expect(validateDoc(bad).some((i) => i.message.includes("unknown stop nowhere"))).toBe(true);
  });
});

describe("farm", () => {
  it("grows one stage-day per watered day and harvests into Easy Items stacks", () => {
    const f = new Farm(doc);
    expect(f.plant("a", "corn", 1, "hot").ok).toBe(true);
    const seen: string[] = [];
    for (let d = 1; d <= 4; d++) { f.water("a", d); f.endDay(d, { rained: false, season: "hot" }); seen.push(f.stage("a")); }
    expect(seen).toEqual(["sprout", "young", "budding", "ripe"]);
    const h = f.harvest("a", 7);
    expect(h.ok).toBe(true);
    expect(h.items[0]!.item).toBe("corn");
    expect(f.stage("a")).toBe("empty");
  });
  it("rain waters the plots, three dry days wither, regrow crops come back", () => {
    const f = new Farm(doc);
    f.plant("a", "chili", 1, "rainy"); f.plant("b", "chili", 1, "rainy");
    for (let d = 1; d <= 3; d++) f.endDay(d, { rained: true, season: "rainy" });
    expect(f.stage("a")).toBe("ripe");
    f.harvest("a", 1);
    expect(f.stage("a")).not.toBe("empty"); // regrow 2
    for (let d = 4; d <= 6; d++) f.endDay(d, { rained: false, season: "rainy" });
    expect(f.stage("b")).toBe("withered");
  });
  it("refuses out-of-season planting; paddy rice needs no watering in the rainy season", () => {
    const f = new Farm(doc);
    expect(f.plant("a", "watermelon", 1, "rainy").reason).toBe("out_of_season");
    f.plant("p", "rice", 1, "rainy");
    for (let d = 1; d <= 5; d++) f.endDay(d, { rained: false, season: "rainy" });
    expect(f.stage("p")).toBe("ripe");
  });
});

describe("fishing", () => {
  it("fish tables follow spot, time and weather", () => {
    expect(daypart(toMin("06:00"))).toBe("dawn");
    const night = fishTable(doc, "sea", "night", "clear").map((r) => r.fish.id);
    expect(night).toContain("squid");
    expect(night).not.toContain("mackerel");
    const rain = fishTable(doc, "canal", "night", "rain").find((r) => r.fish.id === "catfish")!.weight;
    expect(rain).toBeGreaterThan(fishTable(doc, "canal", "night", "clear").find((r) => r.fish.id === "catfish")!.weight);
    expect(fishTable(doc, "deep", "day", "clear", 1).map((r) => r.fish.id)).not.toContain("king_mackerel");
  });
  it("is deterministic and a steady player lands fish", () => {
    const a = pickFish(doc, { spot: "pier_kb", minute: 400, weather: "clear", seed: 5 });
    const b = pickFish(doc, { spot: "pier_kb", minute: 400, weather: "clear", seed: 5 });
    expect(a).toEqual(b);
    let caught = 0;
    for (let i = 0; i < 40; i++) if (autoplay(new FishingSession(doc, { spot: "open_sea", minute: 420, weather: "clear", seed: i })) === "caught") caught++;
    expect(caught).toBeGreaterThan(30);
  });
  it("missing the hook window or holding the line too tight loses the fish", () => {
    const s = new FishingSession(doc, { spot: "canal_bnd", minute: 400, weather: "clear", seed: 3 });
    s.step(0.1, { hold: true, press: false }); s.step(0.5, { hold: true, press: false }); s.step(0.1, { hold: false, press: false });
    for (let i = 0; i < 400 && s.phase !== "escaped"; i++) s.step(0.05, { hold: false, press: false });
    expect(s.phase).toBe("escaped");
    const t = new FishingSession(doc, { spot: "canal_bnd", minute: 400, weather: "clear", seed: 4 });
    t.step(0.1, { hold: true, press: false }); t.step(0.3, { hold: false, press: false });
    for (let i = 0; i < 400 && t.phase !== "bite"; i++) t.step(0.05, { hold: false, press: false });
    t.step(0.05, { hold: false, press: true });
    expect(t.phase).toBe("reel");
    for (let i = 0; i < 400 && !t.done; i++) t.step(0.05, { hold: true, press: false });
    expect(["snapped", "caught"]).toContain(t.phase);
    expect(t.events).toContain("reel");
  });
});

describe("transit and boats", () => {
  it("timetables run both ways and the next vehicle can be filtered by destination", () => {
    const r = doc.routes[0]!;
    const at = arrivals(r, "st_kb");
    expect(at.some((a) => a.dir === 1) && at.some((a) => a.dir === -1)).toBe(true);
    const n = nextArrivals(doc, "st_bnd", toMin("06:05"), 2, "st_tsh");
    expect(n[0]!.towards).toBe("st_tsh");
    expect(n[0]!.at).toBeGreaterThanOrEqual(toMin("06:00"));
    expect(streetPhase(n[0]!, n[0]!.at + 1).phase).toBe("boarding");
    expect(streetPhase(n[0]!, n[0]!.at - 1).phase).toBe("approach");
  });
  it("rides charge fares and boats stay in during storms", () => {
    expect(ride(doc, "songthaew_1", "st_bnd", "st_kb")).toMatchObject({ ok: true, minutes: 20, fare: 10, town: "kampung_bunga" });
    expect(ride(doc, "bus_8", "bus_tsh", "st_kb").ok).toBe(false);
    expect(canSail(doc.boats[0]!, toMin("07:00"), "storm").ok).toBe(false);
    expect(sail(doc, "sea_trip", toMin("07:00"), "clear", 1)).toMatchObject({ ok: true, spot: "reef", scene: "sea_trip" });
    expect(sail(doc, "sea_trip", toMin("21:00"), "clear").reason).toBe("hours");
  });
});

describe("forage, kite and art", () => {
  it("forage spots run out for the day", () => {
    const st = { picked: {} };
    const got = Array.from({ length: 5 }, (_, i) => forage(doc, st, "beach_kb", { day: 1, minute: 600, season: "hot", seed: i }));
    expect(got.filter((g) => g.ok).length).toBe(4);
    expect(got[4]!.reason).toBe("picked_clean");
    expect(forage(doc, st, "beach_kb", { day: 2, minute: 600, season: "hot", seed: 9 }).ok).toBe(true);
  });
  it("kites need wind", () => {
    const fly = (w: "wind" | "storm") => { const k = new KiteSession(doc.kite!, w, 2); for (let i = 0; i < 600 && !k.done; i++) k.step(1 / 30, true); return k.best; };
    expect(fly("wind")).toBeGreaterThan(0.7);
    expect(fly("storm")).toBeLessThan(0.3);
  });
  it("the atlas has every crop stage and fish", () => {
    const a = buildAtlas(doc);
    for (const c of doc.crops) for (const s of ["seed", "sprout", "young", "budding", "ripe", "withered"]) expect(a.frames[`crop_${c.id}_${s}`]).toBeTruthy();
    for (const f of doc.fish) expect(a.frames[`fish_${f.id}`]).toBeTruthy();
    let painted = 0;
    for (let i = 3; i < a.image.data.length; i += 4) if (a.image.data[i]) painted++;
    expect(painted).toBeGreaterThan(8000);
  });
});

describe("init", () => {
  it("creates activities/ with the samples and keeps existing files", async () => {
    const { mkdtempSync, existsSync, writeFileSync, readFileSync: rf } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");
    const { initWorkspace } = await import("../src/lib/export.js");
    const ws = mkdtempSync(path.join(tmpdir(), "ea-init-"));
    expect(await initWorkspace(ws)).toEqual([path.join("activities", "three_towns.easyactivity.json")]);
    expect(existsSync(path.join(ws, "exports"))).toBe(true);
    writeFileSync(path.join(ws, "activities", "three_towns.easyactivity.json"), "{}");
    expect(await initWorkspace(ws)).toEqual([]);
    expect(rf(path.join(ws, "activities", "three_towns.easyactivity.json"), "utf8")).toBe("{}");
  });
});
