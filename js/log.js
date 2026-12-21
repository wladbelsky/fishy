'use strict';
/* ===== The ship's log: what is kept from one start to the next =====
   One record in localStorage (`fishy.log.v1`): how much has been caught, every species found — how many, how heavy, the
   largest, when and in what water the first —, what is in the hold, and where she is, so that a voyage goes on where
   the PC was put out. Written after each haul and every `EVERY` s (the place), never more.
   - What is read is not trusted: a record half written, of a later version or of nonsense starts an empty log and is
     not a reason to stop (`read`). Without storage (private mode; Wallpaper Engine's screensaver wipes it) the log
     lasts for the page.
   - `take(haul)` enters a haul and marks its rows: `fresh` — a species not seen before, `record` — the largest yet.
   - `quest(t)`: the warmth of the water that still hides species — the skipper's reason to go north or south. */
const LOG = {
  KEY: 'fishy.log.v1',
  EVERY: 30, // s between two notes of her place
  FULL: 0.06, // of a month to either side of a full moon that is still one
  DAWN: 1.25, // h to either side of sunrise
  d: null,
  t: 0,
  lull: 0, // s she has lain so now

  blank: () => ({
    v: 1,
    seed: WORLD.SEED,
    began: Date.now(),
    hauls: 0,
    kg: 0,
    hold: 0,
    cargo: {},
    landings: 0,
    landed: 0,
    kinds: {},
    at: null,
    bound: null, // the grounds the skipper is bound for: [x, z]
    // (what the awards ask about, js/awards.js: the largest haul, the deepest, how many by night, at dawn, under a full
    // moon, in which waters, the harbours landed at, how far she has sailed — m)
    big: 0,
    deep: 0,
    nights: 0,
    dawns: 0,
    moons: 0,
    waters: {},
    ports: {},
    sailed: 0,
    still: 0, // s: the longest she lay with her engine stopped by the user's order
    stormy: 0, // s in a storm, under an aurora, in a glowing sea
    aurora: 0,
    glow: 0,
    met: {}, // what she has come by at sea (an id of MEET.KINDS) → how many times
    fest: {}, // s at sea in a feast's days, the page in sight (an id of AWARDS.FESTS)
    awards: {}, // id → when
    look: null,
  }),
  read() {
    let o = null;
    try {
      o = JSON.parse(localStorage.getItem(this.KEY) || 'null');
    } catch (e) {
      /* no storage, or not a record */
    }
    const d = this.blank(),
      num = v => (Number.isFinite(v) && v >= 0 ? v : 0);
    if (!o || o.v !== 1) {
      d.look = AWARDS.look(null, d);
      return d;
    }
    d.began = num(o.began) || d.began;
    d.hauls = Math.floor(num(o.hauls));
    d.kg = num(o.kg);
    d.hold = num(o.hold);
    d.landings = Math.floor(num(o.landings));
    d.landed = num(o.landed);
    for (const k of FISH.KINDS) if (o.cargo && num(o.cargo[k.id]) > 0) d.cargo[k.id] = num(o.cargo[k.id]);
    for (const k of FISH.KINDS) {
      const q = o.kinds && o.kinds[k.id];
      if (!q || !(num(q.n) > 0)) continue;
      d.kinds[k.id] = {
        n: Math.floor(num(q.n)),
        kg: num(q.kg),
        best: Math.min(num(q.best), k.kg[1]),
        first: num(q.first),
        water: String(q.water || '').slice(0, 40),
      };
    }
    for (const k of ['big', 'deep', 'sailed', 'still', 'stormy', 'aurora', 'glow']) d[k] = num(o[k]);
    for (const k of ['nights', 'dawns', 'moons']) d[k] = Math.floor(num(o[k]));
    for (const z of WORLD.ZONES)
      if (o.waters && num(o.waters[z.name]) > 0) d.waters[z.name] = Math.floor(o.waters[z.name]);
    for (const id of Object.keys(o.ports || {}).slice(0, 500))
      if (num(o.ports[id]) > 0) d.ports[id.slice(0, 40)] = Math.floor(o.ports[id]);
    for (const id of MEET.KINDS) if (o.met && num(o.met[id]) > 0) d.met[id] = Math.floor(o.met[id]);
    for (const f of AWARDS.FESTS) if (o.fest && num(o.fest[f.id]) > 0) d.fest[f.id] = num(o.fest[f.id]);
    for (const q of AWARDS.LIST) if (o.awards && num(o.awards[q.id]) > 0) d.awards[q.id] = o.awards[q.id];
    d.look = AWARDS.look(o.look, d);
    const a = o.at,
      g = o.bound;
    if (o.seed === WORLD.SEED && Array.isArray(g) && g.length === 2 && g.every(Number.isFinite)) d.bound = g;
    // (a place in another world is no place in this one)
    if (o.seed === WORLD.SEED && Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) d.at = a;
    return d;
  },
  init() {
    this.d = this.read();
    addEventListener('pagehide', () => this.save());
  },
  save() {
    // (in a harbour's hands she is noted at the end of its fairway: she is started in open water)
    const b = PORT.holds() ? PORT.p.way.out.at(-1) : [ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z];
    this.d.at = [b[0], b[1], SHIP.hdg].map(v => Math.round(v * 100) / 100);
    this.d.bound = HELM.bound ? [Math.round(HELM.bound.x), Math.round(HELM.bound.z)] : null;
    this.d.seed = WORLD.SEED;
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.d));
    } catch (e) {
      /* no storage: kept while the page lives */
    }
  },
  date: () => new Date(), // (a test gives another day)
  tick(dt) {
    this.d.sailed += Math.max(0, SHIP.v) * dt;
    this.lull = HELM.eng && HELM.eng.k === 0 && !PORT.holds() ? this.lull + dt : 0;
    this.d.still = Math.max(this.d.still, this.lull);
    if (WEATHER.now.storm > 0.6) this.d.stormy += dt;
    if (WEATHER.aurora > 0.45) this.d.aurora += dt;
    if (WEATHER.glow > 0.45) this.d.glow += dt;
    // (a feast is kept with somebody to see it, as what is met at sea)
    if (!AWAY.on) {
      const t = this.date(),
        f = AWARDS.fest(t.getMonth() + 1, t.getDate());
      if (f) this.d.fest[f] = (this.d.fest[f] || 0) + dt;
    }
    if ((this.t += dt) < this.EVERY) return;
    this.t = 0;
    this.save();
  },
  /* where she was, if she may be there still: [x, z, heading] */
  place() {
    const a = this.d.at;
    return a && WORLD.clear(a[0], a[1], HELM.SAFE + 2) ? a : null;
  },
  has(id) {
    return this.d.kinds[id] || null;
  },
  found() {
    return Object.keys(this.d.kinds).length;
  },
  take(h) {
    const d = this.d,
      water = WORLD.zone(WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z)).name;
    d.hauls++;
    d.kg += h.kg;
    if (h.kg > 0) {
      const hour = sceneHour(T);
      d.big = Math.max(d.big, h.kg);
      d.deep = Math.max(d.deep, WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z));
      d.waters[water] = (d.waters[water] || 0) + 1;
      if (SKYB.night > 0.6) {
        d.nights++;
        if (Math.abs(SKY.phase - 0.5) < this.FULL) d.moons++;
      }
      if (Math.abs(hour - SUNRISE) < this.DAWN) d.dawns++;
    }
    for (const r of h.rows) {
      const was = d.kinds[r.kind.id];
      r.fresh = !was;
      r.record = !!was && r.best > was.best;
      const q = was || (d.kinds[r.kind.id] = { n: 0, kg: 0, best: 0, first: Date.now(), water });
      q.n += r.n;
      q.kg += r.kg;
      q.best = Math.max(q.best, r.best);
      d.cargo[r.kind.id] = (d.cargo[r.kind.id] || 0) + r.kg;
    }
    this.save();
  },
  /* so many kilos landed at a harbour (its island's id); `left`: the part of the hold that stayed in it */
  land(kg, left, port) {
    const d = this.d;
    d.landings++;
    d.landed += kg;
    if (port) d.ports[port] = (d.ports[port] || 0) + 1;
    for (const id in d.cargo)
      if (left > 0) d.cargo[id] *= left;
      else delete d.cargo[id];
    d.hold *= left;
    this.save();
  },
  /* the warmth to make for from water of the warmth t: where the species not yet found live — the commoner and the
     nearer, the sooner; null: nothing is missing, or it is here */
  quest(t) {
    let best = 0,
      want = null;
    for (const k of FISH.KINDS) {
      if (this.d.kinds[k.id]) continue;
      // (well inside its water, not on the edge of it)
      const in0 = k.t[0] <= -1 ? -1 : k.t[0] + 0.08,
        in1 = k.t[1] >= 1 ? 1 : k.t[1] - 0.08,
        to = clamp(t, in0, in1),
        v = k.w / (1 + 4 * Math.abs(to - t));
      if (v > best) {
        best = v;
        want = to;
      }
    }
    return want === null || Math.abs(want - t) < 0.02 ? null : want;
  },
};
