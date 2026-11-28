// Easy Activity · PixiJS v8 runtime. MIT. Sprites are CC0 code-made pixel art from the Easy Activity atlas.
//   const act = await loadActivities(PIXI, "activity/", "three_towns");
//   act.farm(state?) · act.plot(farm, plotId, {x, y}) → view.refresh(day)
//   act.fishing({parent, x, y, waterY, dir, label}) → widget.start(ctx) / update(dt, {hold, press}) / done / result
//   act.kite({parent, x, y, weather, seed}) · act.core (engine: nextArrivals, ride, sail, forage, pickFish …)
import * as core from "./easyactivity-core.js";
export * from "./easyactivity-core.js";

export async function loadActivities(PIXI, base = "activity/", id = "three_towns") {
  const join = (f) => (base.endsWith("/") ? base : base + "/") + f;
  const [doc, atlas] = await Promise.all([fetch(join(`${id}.easyactivity.json`)).then((r) => r.json()), fetch(join("atlas.json")).then((r) => r.json())]);
  const sheet = await PIXI.Assets.load(join("atlas.png"));
  sheet.source.scaleMode = "nearest";
  const cache = new Map();
  const tex = (name) => {
    if (!cache.has(name)) {
      const f = atlas.frames[name];
      cache.set(name, f ? new PIXI.Texture({ source: sheet.source, frame: new PIXI.Rectangle(f.x, f.y, f.w, f.h) }) : PIXI.Texture.EMPTY);
    }
    return cache.get(name);
  };
  const sprite = (name, ax = 0.5, ay = 1) => { const s = new PIXI.Sprite(tex(name)); s.anchor.set(ax, ay); return s; };

  /** One farm plot: soil strip + crop stage sprite + a water-drop marker when it needs watering. */
  function plot(farm, plotId, at) {
    const view = new PIXI.Container();
    view.position.set(at.x, at.y);
    const crop = () => farm.crop(farm.state.plots[plotId]?.crop ?? "");
    const soilS = sprite("soil_dry", 0.5, 0.5);
    soilS.y = -3;
    const plant = sprite("crop_morning_glory_seed");
    plant.y = -4;
    const drop = new PIXI.Graphics().circle(0, 0, 2.5).fill(0x6ab4e8).moveTo(-2, -1).lineTo(0, -6).lineTo(2, -1).fill(0x6ab4e8);
    drop.y = -44;
    view.addChild(soilS, plant, drop);
    view.refresh = (day, wet = false) => {
      const st = farm.stage(plotId), c = crop();
      soilS.texture = tex(c?.paddy ? "soil_paddy" : farm.state.plots[plotId]?.wateredOn === day || wet ? "soil_wet" : "soil_dry");
      plant.visible = st !== "empty";
      if (c && st !== "empty") plant.texture = tex(`crop_${c.id}_${st}`);
      drop.visible = farm.thirsty(plotId, day) && !wet;
      view.stage = st;
    };
    view.bob = (t) => { drop.y = -44 + Math.round(Math.sin(t * 4) * 1.5); };
    return view;
  }

  /** Cast / bite / reel widget. `x, y`: rod hand position; `waterY`: the water line in the same space. */
  function fishing(o) {
    const view = new PIXI.Container();
    o.parent.addChild(view);
    const dir = o.dir ?? 1;
    const rodS = sprite("rod", 0, 1);
    rodS.scale.x = dir;
    rodS.position.set(o.x, o.y);
    const line = new PIXI.Graphics();
    const float = sprite("bobber", 0.5, 0.5);
    const splashS = sprite("splash_0", 0.5, 1);
    splashS.visible = false;
    const gauge = new PIXI.Container();
    const frame = sprite("tension", 0, 0);
    const needle = new PIXI.Graphics();
    const progress = new PIXI.Graphics();
    gauge.addChild(frame, needle, progress);
    const power = new PIXI.Graphics();
    const card = new PIXI.Container();
    view.addChild(line, rodS, float, splashS, power, gauge, card);
    const W = { session: null, view, done: false, result: null, t: 0 };
    const tip = () => ({ x: o.x + dir * 26, y: o.y - 27 });
    W.start = (ctx) => {
      W.session = new core.FishingSession(doc, ctx);
      W.done = false; W.result = null; W.t = 0;
      card.removeChildren();
      gauge.visible = false; float.visible = false; splashS.visible = false;
    };
    W.update = (dt, inp) => {
      const s = W.session;
      if (!s) return;
      const before = s.phase;
      if (!s.done) s.step(dt, inp);
      W.t += dt;
      const t = tip();
      const dist = 40 + s.cast * 150;
      const fx = t.x + dir * dist;
      // float position: flying arc → resting on the water (dip on nibble / bite) → pulled in while reeling
      let bx = fx, by = o.waterY;
      if (s.phase === "fly") { const k = Math.min(1, s.t / 0.5); bx = t.x + dir * dist * k; by = t.y + (o.waterY - t.y) * k - Math.sin(k * Math.PI) * 30; }
      if (s.phase === "reel") bx = t.x + dir * (20 + dist * (1 - s.progress)), by = o.waterY + Math.sin(W.t * 18) * s.tension * 2;
      if (s.phase === "wait" || s.phase === "bite") by = o.waterY + Math.round(s.dip * 4) + Math.round(Math.sin(W.t * 2.4));
      const showFloat = ["fly", "wait", "bite", "reel"].includes(s.phase);
      float.visible = showFloat;
      float.texture = tex(s.dip > 0.5 ? "bobber_dip" : "bobber");
      float.position.set(Math.round(bx), Math.round(by) - 4);
      line.clear();
      if (showFloat) {
        const sag = s.phase === "reel" ? 2 + (1 - s.tension) * 8 : 14;
        line.moveTo(t.x, t.y).quadraticCurveTo((t.x + bx) / 2, Math.max(t.y, by) + sag - 14 + (by - t.y) * 0.5, bx, by - 4).stroke({ width: 1, color: s.phase === "reel" && s.tension > 0.8 ? 0xffb0a0 : 0xf4f0e4, alpha: 0.9 });
      }
      rodS.rotation = dir * (s.phase === "charge" ? -0.5 * s.power : s.phase === "reel" ? 0.25 + s.tension * 0.25 : 0);
      if ((before === "fly" && s.phase === "wait") || (before === "wait" && s.phase === "bite")) { splashS.visible = true; splashS.__t = 0; splashS.position.set(Math.round(bx), o.waterY + 2); }
      if (splashS.visible) { splashS.__t += dt; const k = Math.floor(splashS.__t / 0.12); if (k > 2) splashS.visible = false; else splashS.texture = tex(`splash_${k}`); }
      power.clear();
      if (s.phase === "charge") power.rect(o.x - 24, o.y - 60, 48, 6).fill(0x2e1a12).rect(o.x - 23, o.y - 59, Math.round(46 * s.power), 4).fill(s.power > 0.75 ? 0xf6c840 : 0x6cb455);
      gauge.visible = s.phase === "reel";
      if (gauge.visible) {
        gauge.position.set(o.gaugeX ?? o.x - dir * 34, o.y - 92);
        needle.clear().rect(-2, 4 + Math.round((1 - s.tension) * 63), 18, 2).fill(0xffffff);
        progress.clear().rect(18, 4, 4, 64).fill(0x2e1a12).rect(19, 4 + Math.round(64 * (1 - s.progress)), 2, Math.round(64 * s.progress)).fill(0x7ad0ff);
      }
      if (s.done && !W.done) {
        W.done = true;
        W.result = { phase: s.phase, fish: s.phase === "caught" ? s.result : null };
        line.clear(); float.visible = false; gauge.visible = false;
        if (s.phase === "caught") {
          const fsp = sprite(`fish_${s.result.fish.id}`, 0.5, 0.5);
          fsp.scale.set(-dir, 1);
          fsp.position.set(o.x + dir * 6, o.y - 54);
          card.addChild(fsp);
        }
        o.onDone?.(W.result);
      }
      if (W.done && card.children[0]) card.children[0].y = o.y - 54 + Math.round(Math.sin(W.t * 6) * 1.5);
    };
    W.destroy = () => view.destroy({ children: true });
    return W;
  }

  /** Kite flying: hold to pull into the wind; the kite climbs on a string from the hand. */
  function kite(o) {
    const view = new PIXI.Container();
    o.parent.addChild(view);
    const k = sprite("kite", 0.5, 0.3);
    const str = new PIXI.Graphics();
    view.addChild(str, k);
    const s = new core.KiteSession(doc.kite, o.weather, o.seed);
    const W = { session: s, view, t: 0 };
    W.update = (dt, hold) => {
      s.step(dt, hold); W.t += dt;
      const kx = o.x + 60 + s.height * 80 + Math.sin(W.t * 1.7) * 6, ky = o.y - 30 - s.height * 150 + Math.cos(W.t * 2.3) * 4;
      k.position.set(Math.round(kx), Math.round(ky)); k.rotation = Math.sin(W.t * 2.1) * 0.18;
      str.clear().moveTo(o.x, o.y).quadraticCurveTo((o.x + kx) / 2, (o.y + ky) / 2 + 18, kx, ky).stroke({ width: 1, color: 0xf4f0e4, alpha: 0.85 });
    };
    W.destroy = () => view.destroy({ children: true });
    return W;
  }

  return { doc, core, atlas, tex, sprite, farm: (state) => new core.Farm(doc, state), plot, fishing, kite };
}
