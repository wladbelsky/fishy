'use strict';
/* ===== Fish: where they are, and what a haul is made of =====
   **A pure file**, like js/world.js, which it asks for the depth and the warmth: no THREE, no DOM, no Date, no
   Math.random — the time is given to it (seconds), a stream of chance too.
   - **Shoals** (`near`): each cell of `CELL` m holds none, one or two, for `SPAN` s; then they are gone and others
     stand elsewhere. A shoal comes together and thins out (`k` 0 … 1), drifts some hundred metres in its time, and is
     of a kind that lives in that water at that depth. The cells' times are staggered: the sea never changes at once.
   - **A haul** (`haul`): the shoal's kind above all, and what else lives on that ground.
   `KINDS` is stage 4's working table; stage 5 brings the whole one (some sixty species, agreed with the user), the
   atlas and the records. A row: the warmth it lives in (js/world.js: −1 the ice … +1 the tropics), the depth of the
   water it is caught over, `top`: it schools near the surface (gulls find it, it leaps), kg: [usual, the largest],
   how common, its back's and its belly's colour, its shape: [height / length, the tail's fork], `flat`: a flatfish. */
const FISH = (() => {
  const ss = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const kind = (id, name, t, d, top, kg, w, back, belly, sh, flat) => ({
    id,
    name,
    t,
    d,
    top,
    kg,
    w,
    back,
    belly,
    sh,
    flat: !!flat,
  });
  const F = {
    CELL: 1250, // m
    SPAN: 2400, // s: how long a shoal stands
    EDGE: 0.1, // of that time it gathers, and as much it thins out
    DRIFT: 320, // m it moves in its time, at most
    START_CLEAR: 700, // m round the world's start without any: the first minutes are the sea's
    MAX: 900, // kg: what the richest shoal gives a full tow
    KINDS: [
      kind('cod', 'Atlantic cod', [-1, 0.15], [40, 420], false, [4, 45], 1, 0x7d7a52, 0xe6e0cb, [0.24, 0.25]),
      kind('haddock', 'Haddock', [-0.9, 0.2], [40, 260], false, [1.3, 9], 1, 0x5f6670, 0xe4e4e0, [0.23, 0.45]),
      kind('redfish', 'Golden redfish', [-1, -0.1], [150, 600], false, [1, 9], 0.9, 0xd8492f, 0xf1a08a, [0.34, 0.3]),
      kind(
        'ghalibut',
        'Greenland halibut',
        [-1, -0.2],
        [200, 600],
        false,
        [4, 38],
        0.6,
        0x4a4742,
        0x6d6860,
        [0.42, 0.2],
        1
      ),
      kind('capelin', 'Capelin', [-1, -0.3], [20, 600], true, [0.03, 0.05], 0.9, 0x5d7f5a, 0xd9e2e4, [0.14, 0.7]),
      kind(
        'herring',
        'Atlantic herring',
        [-0.7, 0.3],
        [20, 600],
        true,
        [0.25, 0.8],
        1,
        0x3f6285,
        0xdfe8ee,
        [0.21, 0.8]
      ),
      kind('mackerel', 'Atlantic mackerel', [-0.3, 0.5], [20, 600], true, [0.6, 3], 1, 0x2f6b6a, 0xe2ebe8, [0.18, 1]),
      kind('whiting', 'Whiting', [-0.3, 0.4], [20, 220], false, [0.4, 2.8], 0.8, 0x8c8a6c, 0xeceae0, [0.2, 0.2]),
      kind(
        'plaice',
        'European plaice',
        [-0.45, 0.35],
        [10, 130],
        false,
        [0.7, 6.5],
        0.8,
        0x7a5b36,
        0xb98a52,
        [0.55, 0.1],
        1
      ),
      kind('hake', 'European hake', [-0.15, 0.65], [70, 600], false, [2.4, 14], 0.9, 0x6d7076, 0xdedfdd, [0.17, 0.15]),
      kind('saithe', 'Saithe', [-0.8, 0.2], [60, 400], false, [3.5, 28], 0.8, 0x3c4a45, 0xcfd6d2, [0.23, 0.5]),
      kind('sardine', 'European pilchard', [0.1, 0.8], [20, 600], true, [0.08, 0.2], 1, 0x3b6f86, 0xe4ebee, [0.2, 0.8]),
      kind('bream', 'Gilt-head bream', [0.15, 0.8], [15, 160], false, [0.9, 8], 0.8, 0x77838a, 0xdfe3e2, [0.42, 0.7]),
      kind('mullet', 'Red mullet', [0.1, 0.8], [10, 180], false, [0.3, 1.2], 0.7, 0xc9553f, 0xf0b8a2, [0.25, 0.6]),
      kind('tuna', 'Yellowfin tuna', [0.4, 1], [40, 600], true, [32, 160], 0.5, 0x233a5c, 0xd9dfe2, [0.27, 1]),
      kind('mahi', 'Mahi-mahi', [0.45, 1], [30, 600], true, [8, 32], 0.7, 0x2f9a63, 0xe3cf4a, [0.24, 1]),
      kind(
        'snapper',
        'Northern red snapper',
        [0.45, 1],
        [15, 600],
        false,
        [3, 20],
        0.9,
        0xc43a35,
        0xefb0a4,
        [0.36, 0.4]
      ),
      kind('grouper', 'Goliath grouper', [0.5, 1], [15, 200], false, [30, 260], 0.25, 0x6f6446, 0xa89a70, [0.36, 0.05]),
    ],

    /* what lives where the sea is so deep and so warm, each with its weight */
    living(depth, temp) {
      return this.KINDS.filter(k => temp >= k.t[0] && temp <= k.t[1] && depth >= k.d[0] && depth <= k.d[1]);
    },
    choose(list, r) {
      let s = 0;
      for (const k of list) s += k.w;
      s *= r;
      for (const k of list) if ((s -= k.w) <= 0) return k;
      return list[list.length - 1] || null;
    },

    memo: new Map(),
    seed: null,
    /* the shoals of a cell in its time `e`: their middles half way through it, their drift */
    cell(i, j, e) {
      if (this.seed !== WORLD.SEED || this.memo.size > 900) {
        this.memo.clear();
        this.seed = WORLD.SEED;
      }
      const key = i + ',' + j + ',' + e;
      let c = this.memo.get(key);
      if (c) return c;
      c = [];
      const r = WORLD.stream(i, j, 5000 + e),
        p = r(),
        n = p < 0.28 ? 0 : p < 0.8 ? 1 : 2;
      for (let q = 0; q < n; q++) {
        const x = (i + 0.1 + 0.8 * r()) * this.CELL,
          z = (j + 0.1 + 0.8 * r()) * this.CELL,
          a = r() * Math.PI * 2,
          l = r() * this.DRIFT,
          R = 50 + r() * 70,
          rich = 0.35 + 0.65 * r(),
          pickR = r(),
          deepR = r(),
          dR = r();
        if (Math.hypot(x, z) < this.START_CLEAR) continue;
        const g = WORLD.depth(x, z);
        // (too shoal for a net; and over the deeps there are fewer than on the banks)
        if (g < 18 || (g > 220 && deepR < 0.3)) continue;
        const k = this.choose(this.living(g, WORLD.temp(x, z)), pickR);
        if (!k) continue;
        c.push({
          id: key + ',' + q,
          x0: x,
          z0: z,
          dx: Math.cos(a) * l,
          dz: Math.sin(a) * l,
          R,
          rich,
          kind: k,
          d: k.top ? 4 + dR * Math.min(16, g * 0.4) : g * (0.74 + 0.18 * dR),
        });
      }
      this.memo.set(key, c);
      return c;
    },
    /* the shoals within R m of (x, z) of the world at the time t (s), the nearest first: { id, x, z, R, k, d, rich,
       kind, dist } */
    near(x, z, R, t) {
      const C = this.CELL,
        m = R + this.DRIFT,
        out = [];
      for (let i = Math.floor((x - m) / C); i <= Math.floor((x + m) / C); i++)
        for (let j = Math.floor((z - m) / C); j <= Math.floor((z + m) / C); j++) {
          const u = t / this.SPAN + WORLD.hash(i, j, 77),
            e = Math.floor(u),
            f = u - e;
          for (const s of this.cell(i, j, e)) {
            const sx = s.x0 + s.dx * (f - 0.5),
              sz = s.z0 + s.dz * (f - 0.5),
              dist = Math.hypot(sx - x, sz - z);
            if (dist > R) continue;
            const k = ss(0, this.EDGE, f) * ss(1, 1 - this.EDGE, f);
            out.push({ id: s.id, x: sx, z: sz, R: s.R, k, d: s.d, rich: s.rich, kind: s.kind, dist });
          }
        }
      return out.sort((a, b) => a.dist - b.dist);
    },

    /* what comes up: `main` the shoal's kind (null: none was met), `got` 0 … 1 how much of it the net took, over such a
       ground; `rnd` a stream → { kg, rows: [{ kind, kg, n, best }] the heaviest first, top: the row of its finest fish } */
    haul({ main, rich = 0.5, got = 0, depth, temp }, rnd) {
      const rows = [],
        add = (k, kg) => {
          const n = Math.max(1, Math.round(kg / k.kg[0])),
            // (the best of many is better than the best of few; a record is rare)
            best = k.kg[0] + (k.kg[1] - k.kg[0]) * Math.min(1, Math.log(1 + n) / 9) * (0.2 + 0.75 * rnd());
          rows.push({ kind: k, n, best, kg: Math.max(kg, best) });
        };
      const here = this.living(depth, temp).filter(k => k !== main);
      if (main && got > 0.02) add(main, this.MAX * rich * got * (0.85 + 0.3 * rnd()));
      const others = Math.min(here.length, main ? 1 + Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * 2));
      for (let i = 0; i < others; i++) {
        const k = this.choose(here, rnd());
        here.splice(here.indexOf(k), 1);
        add(k, (6 + 46 * rnd() * rnd()) * (0.6 + 0.8 * got));
      }
      rows.sort((a, b) => b.kg - a.kg);
      let top = rows[0] || null;
      // the finest: the nearest to the largest of its kind — a fish to speak of before a sprat
      const fine = w => (w.best / w.kind.kg[1]) * (w.kind.kg[0] < 0.4 ? 0.4 : 1);
      for (const w of rows) if (fine(w) > fine(top)) top = w;
      return { kg: rows.reduce((s, w) => s + w.kg, 0), rows, top };
    },
  };
  return F;
})();
