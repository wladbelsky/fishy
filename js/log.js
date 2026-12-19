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
  d: null,
  t: 0,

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
    if (!o || o.v !== 1) return d;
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
    const a = o.at;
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
    this.d.seed = WORLD.SEED;
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.d));
    } catch (e) {
      /* no storage: kept while the page lives */
    }
  },
  tick(dt) {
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
  /* so many kilos landed at a harbour; `left`: the part of the hold that stayed in it */
  land(kg, left) {
    const d = this.d;
    d.landings++;
    d.landed += kg;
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
