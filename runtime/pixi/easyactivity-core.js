/* Easy Activity core — generated from src/shared/core.ts by scripts/build-core.mjs. Do not edit. MIT. */
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/shared/rng.ts
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function seedOf(...parts) {
  let h = 2166136261;
  for (const ch of parts.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function weighted(rows, r) {
  const total = rows.reduce((s, x) => s + Math.max(0, x.weight), 0);
  if (total <= 0) return void 0;
  let k = r * total;
  for (const x of rows) {
    k -= Math.max(0, x.weight);
    if (k < 0) return x;
  }
  return rows[rows.length - 1];
}
var toMin = (s) => {
  const [h, m] = s.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
var hhmm = (m) => {
  m = (Math.round(m) % 1440 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
function daypart(minute) {
  const m = (minute % 1440 + 1440) % 1440;
  if (m >= 300 && m < 480) return "dawn";
  if (m >= 480 && m < 1020) return "day";
  if (m >= 1020 && m < 1170) return "dusk";
  return "night";
}

// src/shared/farm.ts
var STAGES = ["seed", "sprout", "young", "budding", "ripe", "withered"];
var Farm = class {
  constructor(doc, state) {
    __publicField(this, "doc");
    __publicField(this, "state");
    this.doc = doc;
    this.state = state ?? { plots: {} };
  }
  crop(id) {
    return this.doc.crops.find((c) => c.id === id);
  }
  bySeed(item) {
    return this.doc.crops.find((c) => c.seed === item);
  }
  inSeason(id, season) {
    return Boolean(this.crop(id)?.seasons.includes(season));
  }
  plant(plot, cropId, day, season) {
    const c = this.crop(cropId);
    if (!c) return { ok: false, reason: "unknown_crop" };
    const p = this.state.plots[plot];
    if (p && !p.withered) return { ok: false, reason: "occupied" };
    if (!c.seasons.includes(season)) return { ok: false, reason: "out_of_season" };
    this.state.plots[plot] = { crop: c.id, planted: day, grown: 0, dry: 0, wateredOn: -1, withered: false, harvests: 0 };
    return { ok: true };
  }
  water(plot, day) {
    const p = this.state.plots[plot];
    if (!p) return { ok: false, reason: "empty" };
    if (p.withered) return { ok: false, reason: "withered" };
    if (p.wateredOn === day) return { ok: false, reason: "already" };
    p.wateredOn = day;
    return { ok: true };
  }
  /** Close day `day` (the one that just ended): grow watered plots, dry the rest. */
  endDay(day, o) {
    const changed = [];
    for (const [id, p] of Object.entries(this.state.plots)) {
      if (!p || p.withered) continue;
      const c = this.crop(p.crop);
      const wet = o.rained || p.wateredOn === day || c.paddy && o.season === "rainy";
      const ripe = p.grown >= c.days;
      if (!c.seasons.includes(o.season) && !ripe) {
        p.dry += 1;
      } else if (wet) {
        if (!ripe) p.grown += 1;
        p.dry = 0;
      } else p.dry += 1;
      if (p.dry >= 3) p.withered = true;
      changed.push(id);
    }
    return changed;
  }
  growth(plot) {
    const p = this.state.plots[plot];
    if (!p) return 0;
    return Math.min(1, p.grown / Math.max(1, this.crop(p.crop).days));
  }
  stage(plot) {
    const p = this.state.plots[plot];
    if (!p) return "empty";
    if (p.withered) return "withered";
    const days = this.crop(p.crop).days;
    if (p.grown >= days) return "ripe";
    if (p.grown <= 0) return "seed";
    return ["sprout", "young", "budding"][Math.min(2, Math.floor((p.grown - 1) / Math.max(1, days - 1) * 3))];
  }
  /** Needs water today? (planted, not ripe, not withered, not watered on `day`). */
  thirsty(plot, day) {
    const p = this.state.plots[plot];
    return Boolean(p && !p.withered && this.stage(plot) !== "ripe" && p.wateredOn !== day);
  }
  harvest(plot, seed) {
    const p = this.state.plots[plot];
    if (!p) return { ok: false, items: [], xp: 0, reason: "empty" };
    if (p.withered) {
      this.state.plots[plot] = null;
      return { ok: true, items: [], xp: 0, reason: "cleared" };
    }
    if (this.stage(plot) !== "ripe") return { ok: false, items: [], xp: 0, reason: "not_ripe" };
    const c = this.crop(p.crop);
    const r = mulberry32(seed);
    const n = c.yield[0] + Math.floor(r() * (c.yield[1] - c.yield[0] + 1));
    if (c.regrow) {
      p.grown = Math.max(0, c.days - c.regrow);
      p.harvests += 1;
    } else this.state.plots[plot] = null;
    return { ok: true, items: [{ item: c.produce, n }], xp: c.xp };
  }
};

// src/shared/fishing.ts
function fishTable(doc, kind, part, weather, level = 1) {
  return doc.fish.filter((f) => f.where.includes(kind) && f.time.includes(part) && (f.minLevel ?? 1) <= level).map((f) => ({ fish: f, weight: f.weight * (f.weather?.[weather] ?? 1) })).filter((x) => x.weight > 0);
}
function pickFish(doc, ctx) {
  const spot = doc.spots.find((s) => s.id === ctx.spot);
  if (!spot) return void 0;
  const r = mulberry32(ctx.seed);
  const row = weighted(fishTable(doc, spot.kind, daypart(ctx.minute), ctx.weather, ctx.level), r());
  if (!row) return void 0;
  const [a, b] = row.fish.size;
  return { fish: row.fish, cm: Math.round(a + (b - a) * r()) };
}
var HOOK_WINDOW = 0.85;
var FishingSession = class {
  constructor(doc, ctx) {
    __publicField(this, "doc", doc);
    __publicField(this, "ctx", ctx);
    __publicField(this, "phase", "ready");
    __publicField(this, "power", 0);
    __publicField(this, "cast", 0);
    __publicField(this, "t", 0);
    /** Seconds since the session started (all phases). */
    __publicField(this, "elapsed", 0);
    __publicField(this, "waitFor", 0);
    __publicField(this, "nibbles", []);
    __publicField(this, "tension", 0);
    __publicField(this, "progress", 0.3);
    __publicField(this, "over", 0);
    __publicField(this, "surge", 0);
    __publicField(this, "result");
    __publicField(this, "events", []);
    __publicField(this, "r");
    __publicField(this, "dir", 1);
    this.r = mulberry32(ctx.seed ^ 2654435769);
  }
  go(p) {
    this.phase = p;
    this.t = 0;
    this.events.push(p);
  }
  get done() {
    return ["caught", "escaped", "snapped", "missed", "empty"].includes(this.phase);
  }
  /** Bobber dip 0..1 for drawing (nibbles and the bite). */
  get dip() {
    if (this.phase === "bite") return 1;
    if (this.phase !== "wait") return 0;
    return this.nibbles.some((n) => this.t >= n && this.t < n + 0.25) ? 0.45 : 0;
  }
  step(dt, inp) {
    this.t += dt;
    this.elapsed += dt;
    const spot = this.doc.spots.find((s) => s.id === this.ctx.spot);
    switch (this.phase) {
      case "ready":
        if (inp.hold || inp.press) {
          this.go("charge");
          this.power = 0;
          this.dir = 1;
        }
        break;
      case "charge":
        this.power += this.dir * dt * 1.25;
        if (this.power >= 1) {
          this.power = 1;
          this.dir = -1;
        }
        if (this.power <= 0) {
          this.power = 0;
          this.dir = 1;
        }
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
          if (this.nibbles.some((n) => this.t >= n && this.t < n + 0.25)) {
            this.events.push("scared");
            this.t = 0;
          } else this.go("missed");
        } else if (this.t >= this.waitFor) this.go("bite");
        break;
      case "bite":
        if (inp.press) {
          this.tension = 0.35;
          this.progress = 0.3;
          this.over = 0;
          this.go("reel");
        } else if (this.t >= HOOK_WINDOW) this.go("escaped");
        break;
      case "reel": {
        const pw = this.result.fish.power;
        if (this.surge <= 0 && this.r() < dt * (0.25 + pw * 0.12)) this.surge = 0.5 + this.r() * 0.6;
        const tired = Math.max(0.35, 1 - this.t / 20);
        const pull = (this.surge > 0 ? 0.3 + pw * 0.14 : 0.04) * tired;
        this.surge = Math.max(0, this.surge - dt);
        this.tension += (inp.hold ? 0.5 : -1.3) * dt + pull * dt;
        this.tension = Math.max(0, Math.min(1, this.tension));
        const gain = inp.hold ? this.surge > 0 ? -0.025 * pw * tired : 0.32 - pw * 0.03 : -0.05 - (this.surge > 0 ? 0.05 * tired : 0);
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
};
function autoplay(s, dt = 1 / 30, max = 60) {
  for (let i = 0; i < max / dt && !s.done; i++) {
    const inp = { hold: false, press: false };
    if (s.phase === "ready") inp.hold = true;
    else if (s.phase === "charge") inp.hold = !(s.power > 0.78 && s.power < 0.85);
    else if (s.phase === "bite") inp.press = s.t > 0.2;
    else if (s.phase === "reel") inp.hold = s.tension < 0.72;
    s.step(dt, inp);
  }
  return s.phase;
}

// src/shared/transit.ts
function stopOf(doc, id) {
  return doc.stops.find((s) => s.id === id);
}
function routesAt(doc, stop) {
  return doc.routes.filter((r) => r.stops.includes(stop));
}
function arrivals(route, stop) {
  const i = route.stops.indexOf(stop);
  if (i < 0) return [];
  const out = [];
  const n = route.stops.length;
  for (let dep = toMin(route.first); dep <= toMin(route.last); dep += route.every) {
    if (i < n - 1) out.push({ route: route.id, stop, at: dep + i * route.hop, dir: 1, towards: route.stops[n - 1], leaves: dep + i * route.hop + route.dwell });
    if (i > 0) {
      const k = n - 1 - i;
      out.push({ route: route.id, stop, at: dep + k * route.hop, dir: -1, towards: route.stops[0], leaves: dep + k * route.hop + route.dwell });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
function nextArrivals(doc, stop, minute, n = 3, to) {
  const all = routesAt(doc, stop).flatMap((r) => arrivals(r, stop).filter((a) => {
    if (!to) return true;
    const i = r.stops.indexOf(stop), j = r.stops.indexOf(to);
    return j >= 0 && (a.dir === 1 ? j > i : j < i);
  }));
  const later = all.filter((a) => a.leaves > minute);
  const tomorrow = all.map((a) => ({ ...a, at: a.at + 1440, leaves: a.leaves + 1440 }));
  return [...later, ...tomorrow].sort((a, b) => a.at - b.at).slice(0, n);
}
function streetPhase(a, minute) {
  if (minute < a.at - 1.5) return { phase: "none", t: 0 };
  if (minute < a.at) return { phase: "approach", t: (minute - (a.at - 1.5)) / 1.5 };
  if (minute < a.leaves) return { phase: "boarding", t: (minute - a.at) / Math.max(1, a.leaves - a.at) };
  if (minute < a.leaves + 1) return { phase: "depart", t: minute - a.leaves };
  return { phase: "none", t: 0 };
}
function ride(doc, routeId, from, to) {
  const r = doc.routes.find((x) => x.id === routeId);
  if (!r) return { ok: false, minutes: 0, fare: 0, reason: "unknown_route" };
  const i = r.stops.indexOf(from), j = r.stops.indexOf(to);
  if (i < 0 || j < 0 || i === j) return { ok: false, minutes: 0, fare: 0, reason: "not_on_route" };
  const hops = Math.abs(j - i);
  return { ok: true, minutes: hops * r.hop, fare: r.fare * Math.max(1, Math.ceil(hops / 2)), town: stopOf(doc, to)?.town };
}

// src/shared/boat.ts
function tripsFrom(doc, pier) {
  return doc.boats.filter((b) => b.from === pier);
}
function canSail(trip, minute, weather) {
  if (trip.blocked.includes(weather)) return { ok: false, reason: "weather" };
  const m = (minute % 1440 + 1440) % 1440;
  if (m < toMin(trip.from_time) || m > toMin(trip.to_time)) return { ok: false, reason: "hours" };
  return { ok: true };
}
function sail(doc, tripId, minute, weather, spotIndex = 0) {
  const t = doc.boats.find((b) => b.id === tripId);
  if (!t) return { ok: false, reason: "unknown_trip" };
  const c = canSail(t, minute, weather);
  if (!c.ok) return c;
  return { ok: true, arrive: minute + t.minutes, spot: t.spots[spotIndex % t.spots.length], scene: t.scene, fare: t.fare };
}

// src/shared/forage.ts
function forage(doc, st, spotId, o) {
  const s = doc.forage.find((f) => f.id === spotId);
  if (!s) return { ok: false, items: [], reason: "unknown_spot", left: 0 };
  const rec = st.picked[spotId]?.day === o.day ? st.picked[spotId] : { day: o.day, n: 0 };
  if (rec.n >= s.perDay) return { ok: false, items: [], reason: "picked_clean", left: 0 };
  const part = daypart(o.minute);
  const rows = s.table.filter((e) => (!e.seasons || e.seasons.includes(o.season)) && (!e.time || e.time.includes(part)));
  const row = weighted(rows, mulberry32(o.seed)());
  rec.n += 1;
  st.picked[spotId] = rec;
  return { ok: Boolean(row), items: row ? [{ item: row.item, n: 1 }] : [], reason: row ? void 0 : "nothing", left: s.perDay - rec.n };
}
var KiteSession = class {
  constructor(def, weather, seed) {
    __publicField(this, "def", def);
    __publicField(this, "weather", weather);
    __publicField(this, "height", 0.15);
    __publicField(this, "best", 0.15);
    __publicField(this, "t", 0);
    __publicField(this, "done", false);
    __publicField(this, "r");
    __publicField(this, "gust", 0);
    this.r = mulberry32(seed);
  }
  get wind() {
    return this.def.wind[this.weather] ?? 0.5;
  }
  step(dt, hold) {
    if (this.done) return;
    this.t += dt;
    if (this.r() < dt * 0.8) this.gust = (this.r() - 0.35) * 1.4;
    this.gust *= Math.pow(0.4, dt);
    const lift = this.wind * (hold ? 0.32 + Math.max(0, this.gust) * 0.5 : -0.08) + this.gust * 0.1 - 0.06;
    this.height = Math.max(0, Math.min(1, this.height + lift * dt));
    this.best = Math.max(this.best, this.height);
    if (this.height <= 0 || this.t >= this.def.seconds) this.done = true;
  }
  reward() {
    return this.def.reward.filter((r) => this.best >= r.at).slice(-1).map((r) => ({ item: r.item, n: 1 }));
  }
};

// src/shared/validate.ts
var SEASONS = ["hot", "rainy", "cool"];
var PARTS = ["dawn", "day", "dusk", "night"];
var KINDS = ["canal", "pier", "sea", "reef", "deep"];
function validateDoc(doc, known) {
  const out = [];
  const err = (path, message) => out.push({ path, message, level: "error" });
  const warn = (path, message) => out.push({ path, message, level: "warning" });
  if (doc.format !== "easyactivity/1") err("format", "must be easyactivity/1");
  const seen = /* @__PURE__ */ new Set();
  const uniq = (path, id) => {
    if (seen.has(id)) err(path, `duplicate id ${id}`);
    seen.add(id);
  };
  const item = (path, id) => {
    if (known?.items && !known.items.has(id)) err(path, `unknown Easy Items id ${id}`);
  };
  const town = (path, id) => {
    if (known?.towns && !known.towns.has(id)) warn(path, `town ${id} not on the map`);
  };
  const name = (path, n) => {
    if (!n?.th || !n?.en) err(path, "name needs th and en");
  };
  doc.crops.forEach((c, i) => {
    const p = `crops[${i}]`;
    uniq(p, `crop:${c.id}`);
    name(`${p}.name`, c.name);
    item(`${p}.seed`, c.seed);
    item(`${p}.produce`, c.produce);
    if (!(c.days >= 1)) err(`${p}.days`, "days \u2265 1");
    if (!c.seasons.length || c.seasons.some((s) => !SEASONS.includes(s))) err(`${p}.seasons`, "seasons \u2282 hot, rainy, cool");
    if (c.yield[0] < 1 || c.yield[1] < c.yield[0]) err(`${p}.yield`, "yield [min \u2265 1, max \u2265 min]");
    if (c.regrow != null && (c.regrow < 1 || c.regrow > c.days)) err(`${p}.regrow`, "1 \u2264 regrow \u2264 days");
  });
  doc.fish.forEach((f, i) => {
    const p = `fish[${i}]`;
    uniq(p, `fish:${f.id}`);
    name(`${p}.name`, f.name);
    item(`${p}.item`, f.item);
    if (f.where.some((w) => !KINDS.includes(w))) err(`${p}.where`, `spot kinds \u2282 ${KINDS.join(", ")}`);
    if (!f.time.length || f.time.some((t) => !PARTS.includes(t))) err(`${p}.time`, "time \u2282 dawn, day, dusk, night");
    if (f.power < 1 || f.power > 5) err(`${p}.power`, "power 1\u20135");
  });
  doc.spots.forEach((s, i) => {
    const p = `spots[${i}]`;
    uniq(p, `spot:${s.id}`);
    name(`${p}.name`, s.name);
    if (s.town) town(`${p}.town`, s.town);
    if (!doc.fish.some((f) => f.where.includes(s.kind))) warn(p, `no fish live at a ${s.kind} spot`);
  });
  const stops = new Map(doc.stops.map((s) => [s.id, s]));
  doc.stops.forEach((s, i) => {
    const p = `stops[${i}]`;
    uniq(p, `stop:${s.id}`);
    name(`${p}.name`, s.name);
    town(`${p}.town`, s.town);
  });
  doc.routes.forEach((r, i) => {
    const p = `routes[${i}]`;
    uniq(p, `route:${r.id}`);
    name(`${p}.name`, r.name);
    if (r.stops.length < 2) err(`${p}.stops`, "a route needs 2+ stops");
    r.stops.forEach((s, j) => {
      const st = stops.get(s);
      if (!st) err(`${p}.stops[${j}]`, `unknown stop ${s}`);
      else if (st.kind !== r.kind) warn(`${p}.stops[${j}]`, `${r.kind} route stops at a ${st.kind} stop`);
    });
    if (toMin(r.last) < toMin(r.first)) err(`${p}.last`, "last departure before first");
    if (r.every < 5 || r.hop < 1 || r.dwell < 1) err(p, "every \u2265 5, hop \u2265 1, dwell \u2265 1 minutes");
  });
  doc.boats.forEach((b, i) => {
    const p = `boats[${i}]`;
    uniq(p, `boat:${b.id}`);
    name(`${p}.name`, b.name);
    if (stops.get(b.from)?.kind !== "pier") err(`${p}.from`, `${b.from} is not a pier stop`);
    b.spots.forEach((s, j) => {
      const sp = doc.spots.find((x) => x.id === s);
      if (!sp) err(`${p}.spots[${j}]`, `unknown spot ${s}`);
      else if (!["sea", "reef", "deep"].includes(sp.kind)) err(`${p}.spots[${j}]`, "boat spots must be sea / reef / deep");
    });
  });
  doc.forage.forEach((f, i) => {
    const p = `forage[${i}]`;
    uniq(p, `forage:${f.id}`);
    name(`${p}.name`, f.name);
    town(`${p}.town`, f.town);
    f.table.forEach((e, j) => item(`${p}.table[${j}].item`, e.item));
  });
  doc.kite?.reward.forEach((r, j) => item(`kite.reward[${j}].item`, r.item));
  return out;
}
export {
  Farm,
  FishingSession,
  HOOK_WINDOW,
  KiteSession,
  STAGES,
  arrivals,
  autoplay,
  canSail,
  daypart,
  fishTable,
  forage,
  hhmm,
  mulberry32,
  nextArrivals,
  pickFish,
  ride,
  routesAt,
  sail,
  seedOf,
  stopOf,
  streetPhase,
  toMin,
  tripsFrom,
  validateDoc,
  weighted
};
