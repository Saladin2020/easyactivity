/** CLI smoke: every command runs on the sample and the Pixi export has its files. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const run = (...a) => execFileSync(process.execPath, ["dist/cli.js", ...a], { encoding: "utf8" });
const out = mkdtempSync(path.join(tmpdir(), "easyactivity-smoke-"));
try {
  const must = (s, what) => { if (!s.includes(what)) throw new Error(`expected "${what}" in:\n${s}`); };
  must(run("check"), "OK");
  must(run("info"), "songthaew_1");
  must(run("fish", "--at", "sea", "--time", "21:00"), "ปลาหมึก");
  must(run("simulate-farm", "--crop", "corn", "--season", "hot"), "ripe");
  must(run("stops", "--stop", "st_kb", "--time", "08:00"), "รถสองแถว");
  must(run("ride", "--route", "songthaew_1", "--from", "st_bnd", "--to", "st_kb"), '"ok": true');
  must(run("sail", "--weather", "storm"), "weather");
  must(run("simulate-fish", "--spot", "pier_kb", "--casts", "5"), "{");
  must(run("init", "--workspace", path.join(out, "ws")), "three_towns.easyactivity.json");
  must(run("init", "--workspace", path.join(out, "ws")), "already initialised");
  run("render", "--out", path.join(out, "sheet.png"));
  must(run("export", "--preset", "pixi", "--out", path.join(out, "pixi")), "exported 5 files");
  for (const f of ["ws/activities/three_towns.easyactivity.json", "ws/exports", "sheet.png", "pixi/atlas.png", "pixi/atlas.json", "pixi/easyactivity-pixi.js", "pixi/easyactivity-core.js", "pixi/three_towns.easyactivity.json"]) if (!existsSync(path.join(out, f))) throw new Error(`missing ${f}`);
  console.log("easyactivity CLI smoke OK");
} finally {
  rmSync(out, { recursive: true, force: true });
}
