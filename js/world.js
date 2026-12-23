'use strict';
/* ===== The world: an endless sea from a seed =====
   **A pure file**: no THREE, no DOM, no Date, no Math.random — a seed is the same sea everywhere, and the rules can be
   tested without a screen (tests/world.spec.js runs this file alone). Everything is a function of a place in the
   world (metres; +X east, +Z south: the scene's place + ORIGIN) and of `WORLD.SEED`.
   - **The zones** (`temp`): the further north the colder, the further south the warmer, with a wandering edge —
     −1 the ice, +1 the tropics; `zone` names them.
   - **The ground** (`ground`, `depth`): the open sea floor from noise (deeps and gentle banks), and on it what the
     cells (`CELL` m square) put there — islands, skerries, shoals. One function for everything that asks: the islands'
     meshes, the sea's colour by depth, the helm keeping her off the rocks.
   - **What stands on the sea**: a lighthouse on most islands, buoys marking shoals and rocks (the cardinal marks as at
     sea: a north mark north of the danger), icebergs in cold water, floes on the ice (`floes`, cells of `FLOE` m).
   A cell is worked out once and kept (`cell`); what it holds never depends on the order it is asked in. The start
   (0, 0) is open water with an island and its light in sight. */
const WORLD = (() => {
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
    lp = (a, b, t) => a + (b - a) * t,
    ss = (e0, e1, x) => {
      const t = cl((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };
  const W = {
    SEED: 1,
    CELL: 6000, // m: a cell of the world holds at most one island or one cluster of skerries, a shoal, bergs
    FLOE: 180, // m: the floes' own cells
    ZONE: 14000, // m north or south of the start where the ice or the tropics begin
    START_CLEAR: 2600, // m round the start kept open (but for the start's own island)
    /* the zones, by the temperature they begin below */
    ZONES: [
      { upTo: -0.6, name: 'Arctic waters', short: 'ARCTIC' },
      { upTo: -0.2, name: 'Cold waters', short: 'COLD' },
      { upTo: 0.2, name: 'Temperate waters', short: 'TEMPERATE' },
      { upTo: 0.6, name: 'Warm waters', short: 'WARM' },
      { upTo: 9, name: 'Tropical waters', short: 'TROPICAL' },
    ],
    /* the cardinal and other marks: the colours of their bands bottom to top, their topmark, their light's rhythm —
       [on, off] seconds in turn, repeated */
    MARKS: {
      N: { bands: ['yellow', 'black'], top: 'up', rhythm: [0.4, 0.6] },
      S: {
        bands: ['black', 'yellow'],
        top: 'down',
        rhythm: [0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 2, 7],
      },
      E: { bands: ['black', 'yellow', 'black'], top: 'apart', rhythm: [0.4, 0.6, 0.4, 0.6, 0.4, 7.6] },
      W: {
        bands: ['yellow', 'black', 'yellow'],
        top: 'together',
        rhythm: [0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 5.6],
      },
      danger: { bands: ['black', 'red', 'black'], top: 'balls', rhythm: [0.5, 1, 0.5, 3] },
      safe: { bands: ['red', 'white', 'red', 'white'], top: 'ball', rhythm: [2, 8] },
      // the sides of a fairway, for who comes in from the sea: red to port, green to starboard
      port: { bands: ['red'], top: 'can', rhythm: [1, 2], light: [1, 0.22, 0.14] },
      starboard: { bands: ['green'], top: 'cone', rhythm: [1, 2], light: [0.2, 1, 0.45] },
    },
    /* oil rigs: of the cells with no island in them so many have one, where the water is neither shoal nor deep, and no
       ice comes; she is kept so far off (and from what it stands on) */
    RIG: { SHARE: 0.1, DEPTH: [50, 340], ICE: -0.5, OFF: 130 },
    RIGS: ['Halfway', 'Long Tom', 'Bluewater', 'Old Nick', 'Merry Widow', 'Far Corner', 'Seven Wells', 'Lonely Jack'],
    /* the names of islands, by the water they lie in */
    NAMES: {
      cold: [
        [
          'Skarv',
          'Ravn',
          'Ulv',
          'Kval',
          'Torsk',
          'Lunde',
          'Sel',
          'Orn',
          'Bjorn',
          'Mork',
          'Grim',
          'Kald',
          'Hval',
          'Stor',
        ],
        ['holm', 'sker', 'oy', 'nes', 'oya', 'fles'],
      ],
      mild: [
        [
          'Gannet',
          'Curlew',
          'Kittiwake',
          'Whaup',
          'Black',
          'Long',
          'Muckle',
          'Seal',
          'Heron',
          'Kettle',
          'Shag',
          'Bramble',
          'Wren',
          'Grey',
        ],
        [' Holm', ' Island', ' Rock', ' Isle', ' Head', ' Point'],
      ],
      warm: [
        [
          'Coral',
          'Pelican',
          'Frigate',
          'Turtle',
          'Conch',
          'Palm',
          'Ibis',
          'Mangrove',
          'Tern',
          'Booby',
          'Sand',
          'Parrot',
          'Lime',
          'Jasper',
        ],
        [' Cay', ' Key', ' Island', ' Reef', ' Point'],
      ],
    },

    /* ---- noise: a hash of whole numbers, value noise and its octaves ---- */
    hash(i, j, k) {
      let h =
        Math.imul(i | 0, 0x27d4eb2d) ^
        Math.imul(j | 0, 0x165667b1) ^
        Math.imul((k + Math.imul(this.SEED, 0x9e3779b1)) | 0, 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
      h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
      h ^= h >>> 15;
      return (h >>> 0) / 4294967296;
    },
    /* a seeded stream of its own for one thing (mulberry32): a cell's contents, a floe cell's */
    stream(i, j, k) {
      let s = (this.hash(i, j, k) * 4294967296) >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    noise(x, z, k) {
      const i = Math.floor(x),
        j = Math.floor(z),
        fx = x - i,
        fz = z - j,
        u = fx * fx * (3 - 2 * fx),
        v = fz * fz * (3 - 2 * fz),
        a = this.hash(i, j, k),
        b = this.hash(i + 1, j, k),
        c = this.hash(i, j + 1, k),
        d = this.hash(i + 1, j + 1, k);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    },
    fbm(x, z, k, n = 4) {
      let s = 0,
        a = 1,
        t = 0;
      for (let o = 0; o < n; o++) {
        s += this.noise(x, z, k + o * 101) * a;
        t += a;
        a *= 0.5;
        // (each octave turned and shifted: their lattices never line up)
        const x2 = x * 1.6 - z * 1.2 + 17.1;
        z = x * 1.2 + z * 1.6 - 9.7;
        x = x2;
      }
      return s / t;
    },

    /* ---- the zones ---- */
    /* −1 the ice … +1 the tropics: south is warmer, the edge wanders by some kilometres */
    temp(x, z) {
      const w = (this.fbm(x / 11000, z / 11000, 3, 3) - 0.5) * 2;
      return cl((z + w * 7000) / this.ZONE, -1, 1);
    },
    zone(t) {
      for (const Z of this.ZONES) if (t < Z.upTo) return Z;
      return this.ZONES[this.ZONES.length - 1];
    },

    /* ---- the ground ---- */
    /* the open sea floor: its depth, m (deeps, and gentle banks of the noise's own) */
    base(x, z) {
      const m = ss(0.3, 0.72, this.fbm(x / 5200, z / 5200, 11, 4)),
        deep = 40 + 480 * Math.pow(m, 1.6),
        b = ss(0.58, 0.72, this.fbm(x / 2600, z / 2600, 23, 3));
      return deep - (deep - 32 - 25 * m) * b * 0.8;
    },
    /* the height of the ground at (x, z), m: under the sea negative. `out` (optional) gets the id of what made it:
       the land feature whose rise is highest there, or 0 (the open floor) */
    ground(x, z, out) {
      let e = -this.base(x, z),
        who = 0;
      const C = this.CELL,
        i0 = Math.floor(x / C),
        j0 = Math.floor(z / C);
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          const L = this.cell(i0 + di, j0 + dj).land;
          for (let n = 0; n < L.length; n++) {
            const f = L[n];
            if (Math.abs(x - f.x) > f.reach || Math.abs(z - f.z) > f.reach) continue;
            const r = this.rise(f, x, z);
            if (r > e) {
              e = r;
              who = f.id;
            }
          }
        }
      if (out) out.id = who;
      return e;
    },
    depth(x, z) {
      return -this.ground(x, z);
    },
    /* how high a land feature lifts the ground at (x, z) (−Infinity: not at all there) */
    rise(f, x, z) {
      const dx = x - f.x,
        dz = z - f.z,
        r = Math.hypot(dx, dz);
      if (r > f.reach) return -Infinity;
      if (f.kind === 'bank') {
        const s = r / f.R + (this.fbm(x / (f.R * 0.8), z / (f.R * 0.8), f.seed, 3) - 0.5) * 0.7;
        return -lp(f.top, f.top + 520, ss(0.45, 1.9, s));
      }
      // an island or a rock: its coast wanders (bays, points), its top has hills
      const R = f.R,
        s =
          r / R +
          (this.fbm(x / (R * 1.1), z / (R * 1.1), f.seed, 3) - 0.5) * 1.7 +
          (this.fbm(x / (R * 0.26), z / (R * 0.26), f.seed + 7, 2) - 0.5) * 0.36;
      if (f.style === 'rock') {
        // (a bare rock: steep all round, a top that still rises inland)
        if (s >= 1) return -(s - 1) * R * f.shelf;
        const hills = (this.fbm(x / (R * 0.38), z / (R * 0.38), f.seed + 3, 3) - 0.5) * 2 * ss(1, 0.55, s);
        return f.H * (ss(1, 0.955, s) * 0.62 + 0.38 * (1 - s * s) + 0.38 * hills);
      }
      /* an island. `d`: metres inland of its coast (negative: out to sea). **The shore is a beach**, some thirty metres
         of it rising two; behind it the land goes up the way its style does; and only on its heads (`bluff`) does it
         end in a cliff, which comes down to the beach on either side */
      const S = this.STYLES[f.style],
        d = (1 - s) * R,
        u = 1 - s,
        head = u < 0.75 && s < 1.6 ? this.bluff(f, dx, dz) : 0;
      if (d <= 0) return d * lp(S.shelf, 0.3, head) - ((d * d) / R) * S.deep;
      const hills = this.fbm(x / (R * 0.38), z / (R * 0.38), f.seed + 3, 4),
        // (ridges: where a soft noise crosses its middle)
        ridge = 1 - Math.abs(2 * this.fbm(x / (R * 0.55), z / (R * 0.55), f.seed + 5, 3) - 1) * 2.2,
        mass = S.base + S.hills * ss(0.25, 0.8, hills) + S.ridge * Math.pow(cl(ridge, 0, 1), 1.5),
        body = f.H * Math.pow(ss(0.015, S.top, u), S.pow) * mass,
        // (its top is uneven, and a large island's is a little less sheer: no steeper than its mesh can draw)
        cliff =
          head *
          f.bluffH *
          (0.4 + 1.1 * ss(0.2, 0.8, this.noise(x / (f.R * 0.13), z / (f.R * 0.13), f.seed + 11))) *
          ss(0.5, Math.max(11, f.R * 0.026), d) *
          ss(0.75, 0.2, u);
      return S.beach * (1 - Math.exp(-d / S.strand)) + body + cliff;
    },
    /* how the land goes up behind the beach, by the island's style. beach, strand: the beach's height and how wide it
       is, m; shelf, deep: how the ground falls away under the sea (near the shore, and further the faster); top: how far
       in (of its radius) it is at its full height, pow: the higher the flatter its foot; base, hills, ridge: what its
       height is made of; cliffs: [how many heads end in one, how wide (radians to each side), how high, m] */
    STYLES: {
      // high moorland, a good part of its coast cliffs
      cliff: {
        beach: 2.4,
        strand: 20,
        shelf: 0.08,
        deep: 0.3,
        top: 0.7,
        pow: 0.9,
        base: 0.35,
        hills: 0.6,
        ridge: 0.15,
        cliffs: [2, 0.36, 22],
      },
      // green hills down to the beaches
      hill: {
        beach: 2.4,
        strand: 24,
        shelf: 0.06,
        deep: 0.3,
        top: 0.8,
        pow: 1.1,
        base: 0.12,
        hills: 0.85,
        ridge: 0.2,
        cliffs: [1, 0.3, 14],
      },
      // a mountain with its ridges, its feet in the shingle
      fjell: {
        beach: 2.6,
        strand: 22,
        shelf: 0.09,
        deep: 0.4,
        top: 1,
        pow: 1.05,
        base: 0.16,
        hills: 0.45,
        ridge: 0.55,
        cliffs: [1, 0.35, 20],
      },
      // a cay: sand and scrub, a shelf that goes on for long
      low: {
        beach: 2.2,
        strand: 30,
        shelf: 0.03,
        deep: 0.06,
        top: 0.75,
        pow: 1.3,
        base: 0.15,
        hills: 0.8,
        ridge: 0,
        cliffs: [0, 0, 0],
      },
    },
    /* 0 … 1: how much of a head the coast is on this side of an island — its cliffs' sectors, their edges wandering */
    bluff(f, dx, dz) {
      if (!f.heads || !f.heads.length) return 0;
      const a =
        Math.atan2(dx, -dz) + (this.noise((f.x + dx) / (f.R * 0.3), (f.z + dz) / (f.R * 0.3), f.seed + 9) - 0.5) * 0.5;
      let k = 0;
      for (const [c, w, h] of f.heads) {
        let q = Math.abs(a - c) % (Math.PI * 2);
        if (q > Math.PI) q = Math.PI * 2 - q;
        k = Math.max(k, h * ss(w * 1.35, w * 0.6, q));
      }
      return k;
    },
    /* where an island's heads are: its light stands on one, the others anywhere (hashes: the cell's stream is not
       asked, so nothing else in the world moves) */
    heads(f) {
      const [n, w, h] = this.STYLES[f.style].cliffs,
        q = k => this.hash(f.id, 31 + k, 7);
      f.heads = [];
      f.bluffH = h * (0.7 + 0.8 * q(0));
      // (a light's own head is a narrow one, and no high one)
      if (f.light && n) f.heads.push([f.light.a, 0.14 + 0.08 * q(1), 0.55]);
      for (let i = 0; i < n; i++)
        if (i || q(2) < 0.75) f.heads.push([q(3 + i) * Math.PI * 2, w * (0.7 + 0.6 * q(6 + i)), 1]);
    },
    /* water at least `need` m deep there, and no berg within reach of her — where she may go */
    clear(x, z, need) {
      if (this.depth(x, z) < need) return false;
      const C = this.CELL,
        i0 = Math.floor(x / C),
        j0 = Math.floor(z / C);
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          const c = this.finish(this.cell(i0 + di, j0 + dj));
          for (const b of c.bergs)
            if (Math.abs(x - b.x) < b.r + 40 && Math.hypot(x - b.x, z - b.z) < b.r * 1.15 + 25) return false;
          for (const f of c.rigs) if (Math.hypot(x - f.x, z - f.z) < this.RIG.OFF) return false;
        }
      return true;
    },

    /* ---- the cells ---- */
    memo: new Map(),
    cell(i, j) {
      const key = (i + 32768) * 65536 + (j + 32768);
      let c = this.memo.get(key);
      if (c) return c;
      if (this.memo.size > 600) this.memo.clear();
      c = this.make(i, j);
      this.memo.set(key, c);
      return c;
    },
    /* a new seed is a new world */
    reseed(s) {
      this.SEED = s | 0;
      this.memo.clear();
    },
    /* a name of the water's own; `first`: its first word only (skerries are "… Skerries") */
    name(t, r, first) {
      const set = t < -0.25 ? this.NAMES.cold : t > 0.3 ? this.NAMES.warm : this.NAMES.mild,
        a = set[0][Math.floor(r() * set[0].length)],
        b = set[1][Math.floor(r() * set[1].length)];
      return first ? a : a + b;
    },
    make(i, j) {
      const C = this.CELL,
        r = this.stream(i, j, 1),
        id = n => ((i & 0xfff) << 20) | ((j & 0xfff) << 8) | n,
        land = [],
        buoys = [],
        bergs = [],
        sights = [],
        rigs = [],
        x0 = i * C,
        z0 = j * C,
        start = i === 0 && j === 0,
        // (a place in the cell, kept off its edges by m)
        at = m => [x0 + m + r() * (C - 2 * m), z0 + m + r() * (C - 2 * m)],
        nearStart = (x, z, R) => Math.hypot(x, z) < this.START_CLEAR + R * 1.6;
      let n = 1;
      const isle = (x, z, R, H, style, k) => {
        const f = {
          kind: k || 'island',
          id: id(n++),
          x,
          z,
          R,
          H,
          style,
          seed: Math.floor(r() * 1e6),
          shelf: 0.35, // (a rock's; an island's is its style's)
        };
        // (beyond this nothing of it reaches above the open floor: 4.6 coast radii)
        f.reach = R * 4.6;
        land.push(f);
        return f;
      };
      const p = r(),
        [cx, cz] = at(1400),
        t = this.temp(cx, cz),
        // (mild water has always drawn one number here: what the cell's stream gives after it stays where it was)
        _ = t < -0.25 || t > 0.3 ? 0 : r(),
        q = this.hash(i, j, 21),
        style =
          t < -0.25
            ? q < 0.55
              ? 'fjell'
              : q < 0.8
                ? 'hill'
                : 'cliff'
            : t > 0.3
              ? q < 0.62
                ? 'low'
                : 'hill'
              : q < 0.65
                ? 'hill'
                : q < 0.85
                  ? 'cliff'
                  : 'fjell';
      if (start) {
        // the start: an island some 3 km off on her starboard bow, its light towards her
        const f = isle(-1395, 2990, 430, 74, 'hill');
        f.name = 'Gannet Rock';
        f.light = { a: Math.atan2(-f.x, f.z), kind: 0 };
        sights.push(f);
      } else if (p < 0.34) {
        const R = 220 + r() * 680,
          H =
            (style === 'low' ? 10 : style === 'fjell' ? 80 : 40) +
            r() * (style === 'low' ? 12 : style === 'fjell' ? 150 : 80) * Math.min(1, R / 600);
        if (!nearStart(cx, cz, R * 3)) {
          const f = isle(cx, cz, R, H, style);
          f.name = this.name(t, r);
          if (r() < 0.7) f.light = { a: r() * Math.PI * 2, kind: Math.floor(r() * 3) };
          sights.push(f);
        }
      } else if (p < 0.56 && !nearStart(cx, cz, 900)) {
        // skerries: a cluster of rocks, a mark north and south of them
        const k = 3 + Math.floor(r() * 6),
          spread = 140 + r() * 280,
          group = { kind: 'skerries', id: id(n++), x: cx, z: cz, name: this.name(t, r, true) + ' Skerries', rocks: [] };
        for (let q = 0; q < k; q++) {
          const a = r() * Math.PI * 2,
            d = Math.sqrt(r()) * spread,
            f = isle(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 14 + r() * 48, 2.5 + r() * 9, 'rock', 'rock');
          f.group = group.id;
          group.rocks.push(f);
        }
        sights.push(group);
        buoys.push(
          { id: id(n++), x: cx, z: cz - spread - 140, type: 'N' },
          { id: id(n++), x: cx, z: cz + spread + 140, type: 'S' }
        );
      }
      // a shoal: most of them a fishing bank; a shallow one is marked
      if (r() < 0.42) {
        const [bx, bz] = at(1600),
          R = 700 + r() * 1100,
          top = r() < 0.25 ? 4 + r() * 6 : 16 + r() * 22;
        if (!nearStart(bx, bz, top < 10 ? R : 0)) {
          land.push({ kind: 'bank', id: id(n++), x: bx, z: bz, R, top, seed: Math.floor(r() * 1e6), reach: R * 2.2 });
          if (top < 10)
            r() < 0.5
              ? buoys.push(
                  { id: id(n++), x: bx, z: bz - R * 0.95, type: 'N' },
                  { id: id(n++), x: bx, z: bz + R * 0.95, type: 'S' }
                )
              : buoys.push(
                  { id: id(n++), x: bx + R * 0.95, z: bz, type: 'E' },
                  { id: id(n++), x: bx - R * 0.95, z: bz, type: 'W' }
                );
        }
      }
      // now and then a fairway's safe-water mark, or a lone danger mark on a wreck
      if (r() < 0.16) {
        const [bx, bz] = at(400);
        if (!nearStart(bx, bz, 0)) buoys.push({ id: id(n++), x: bx, z: bz, type: r() < 0.6 ? 'safe' : 'danger' });
      }
      // icebergs in cold water, more the colder
      const cold = ss(-0.25, -0.85, t);
      if (cold > 0) {
        const k = Math.floor(cold * 7 + r() * 1.5);
        for (let q = 0; q < k; q++) {
          const [bx, bz] = at(300),
            tab = r() < 0.45;
          if (nearStart(bx, bz, 0)) continue;
          bergs.push({
            kind: 'berg',
            id: id(n++),
            x: bx,
            z: bz,
            r: tab ? 40 + r() * 70 : 18 + r() * 40,
            h: tab ? 14 + r() * 16 : 16 + r() * 30,
            tab,
            seed: Math.floor(r() * 1e6),
            rot: r() * Math.PI * 2,
          });
        }
      }
      // (drawn from hashes, not from the cell's stream: what was there before stays where it was)
      const G = this.RIG;
      if (!start && !land.some(f => f.kind === 'island') && this.hash(i, j, 61) < G.SHARE && t > G.ICE) {
        const x = x0 + C * (0.3 + 0.4 * this.hash(i, j, 62)),
          z = z0 + C * (0.3 + 0.4 * this.hash(i, j, 63)),
          name = this.RIGS[Math.floor(this.hash(i, j, 64) * this.RIGS.length)] + ' Rig';
        rigs.push({ kind: 'rig', id: id(n++), x, z, name, rot: this.hash(i, j, 65) * Math.PI * 2 });
      }
      for (const f of land)
        if (f.kind === 'island') {
          this.heads(f);
          // (whether there is a harbour on it; where it lies is worked out when it is asked for: `port`)
          f.harbour = start || (f.R > this.PORT.ISLE && this.hash(f.id, 51, 7) < this.PORT.SHARE);
        }
      return { i, j, land, buoys, bergs, rigs, sights, done: false };
    },
    /* what the land took: a buoy or a berg on the rocks or in the shallows is not there; a light stands on its island.
       Worked out when first asked (the ground asks only the cells' land: a cell made never makes its neighbours') */
    finish(c) {
      if (c.done) return c;
      c.done = true;
      c.buoys = c.buoys.filter(b => this.depth(b.x, b.z) > 8);
      c.bergs = c.bergs.filter(
        b => this.ground(b.x, b.z) < -40 && this.ground(b.x + b.r, b.z) < -25 && this.ground(b.x - b.r, b.z) < -25
      );
      // (no ice before a harbour)
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (const f of this.cell(c.i + di, c.j + dj).land)
            if (f.harbour) c.bergs = c.bergs.filter(b => Math.hypot(b.x - f.x, b.z - f.z) > f.R * 1.5 + 700);
      for (const b of c.buoys)
        Object.assign(b, { kind: 'buoy', mark: this.MARKS[b.type], phase: this.hash(b.id, 5, 9) * 20 });
      for (const f of c.land) if (f.light) this.lightOn(f);
      c.rigs = c.rigs.filter(f => {
        const d = this.depth(f.x, f.z);
        return d > this.RIG.DEPTH[0] && d < this.RIG.DEPTH[1];
      });
      c.sights.push(...c.rigs);
      return c;
    },
    /* where an island's light stands: along its bearing `a` from the middle, at the last of the high ground before the
       coast, a little inland */
    lightOn(f) {
      const L = f.light,
        dx = Math.sin(L.a),
        dz = -Math.cos(L.a);
      let best = 0;
      for (let d = 0; d < f.R * 2; d += f.R / 60) {
        const e = this.rise(f, f.x + dx * d, f.z + dz * d);
        if (e > 3.5) best = d;
        else if (best && e < 0) break;
      }
      const d = Math.max(0, best - 9);
      L.x = f.x + dx * d;
      L.z = f.z + dz * d;
      L.y = this.ground(L.x, L.z);
      L.name = f.name + ' Light';
      // its rhythm: one to three beams turning together, a turn in `period` s
      const q = this.hash(f.id, 3, 3);
      L.beams = 1 + Math.floor(q * 3);
      L.period = 8 + Math.floor(this.hash(f.id, 4, 4) * 8);
      L.phase = this.hash(f.id, 6, 6) * Math.PI * 2;
    },
    /* ---- harbours ---- */
    PORT: {
      ISLE: 240, // m: an island smaller than this has none
      SHARE: 0.75, // of the others that have one
      DEEP: 6.2, // m of water off the pier's head
      WAY: 5.2, // m: the least along the fairway (she draws 3)
      SEA: [9, 650], // m of water, and for how far, some way out from either end of it (she keeps 7 under her at sea)
      SHORT: 34, // m: no pier is shorter (there are boats behind it) …
      LONG: 190, // … or longer
      HEAD: 64, // m: its head, along which she lies
      OFF: 9.8, // m from the head's middle line to hers
      /* the way in and out, from the berth: [m along it, m out to sea of it] */
      IN: [
        [-235, 430],
        [-222, 260],
        [-178, 116],
        [-112, 30],
        [-56, 3],
        [0, 0],
      ],
      OUT: [
        [0, 0],
        [60, 4],
        [122, 34],
        [182, 122],
        [216, 262],
        [232, 430],
      ],
      HOUSES: 46, // at most, in a village
    },
    /* a village (stage 13): m unless said */
    VILLAGE: {
      WARM: 0.3, // the water's warmth over which it is of the south (plaster, flat roofs, a market) …
      COLD: -0.3, // … under which of the north (firewood at every house, racks of drying fish)
      HALF: [55, 125], // its shore street either way of the road: a hamlet's … a little town's
      HOUSES: [12, 46], // a hamlet's … a little town's
      DRY: 1.9, // the ground a thing stands on is higher than this over the sea …
      HIGH: 34, // … and lower than this
      STEEP: 0.5, // m it may rise a metre under a thing
      DECK: 2.0, // where the land comes up to the pier's deck, its arm ends
      STEP: 8, // between a street's points
      FRONT: 13, // the shore street behind the beach's top
      GAP: 34, // between two streets, one above the other
      W: [6, 5, 3.5], // breadth: the shore street and the road, the streets above, a lane
      LANE: 0.55, // of the shore street's half, either side of the road: a lane up
      SQ: [12, 9], // the square's half-breadths: along the shore, up
      GAPS: [2.5, 7], // between two houses of a row
      SKIP: 0.1, // of a row's places left for a garden
      SET: 3.5, // a house from its street's edge
      LAMP: 30, // between two street lamps
      MOLE: 82, // where the moles meet the shore, either side of the pier
    },
    /* the harbour of an island: where its pier stands, the way in and out, its village — or null, where there is no
       room for one. Worked out once, when first asked. Its frame: the origin on the water in the middle of the pier's
       head, `Z` towards the land, `X` along the shore; she lies on the seaward side heading `s` · X.
       { f, x, z, X, Z, D (m from the shore to the head), s, berth: { x, z, h }, way: { in, out }, marks, houses } */
    port(f) {
      const job = this.portJob(f);
      let r;
      do r = job.next();
      while (!r.done);
      return r.value;
    },
    /* the same a piece at a time (it is some 60 ms of looking at the ground) */
    *portJob(f) {
      if (f.port !== undefined) return f.port;
      if (!f.harbour) return (f.port = null);
      const P = this.PORT,
        own = (x, z) => Math.max(-this.base(x, z), this.rise(f, x, z)),
        sites = [],
        a0 = this.hash(f.id, 52, 7);
      for (let n = 0; n < 24; n++) {
        yield;
        const a = ((n + a0) / 24) * Math.PI * 2,
          dx = Math.sin(a),
          dz = -Math.cos(a);
        if (f.light) {
          const q = Math.abs(((a - f.light.a + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
          if (q < 0.4) continue;
        }
        // the coast on that bearing
        let s = f.R * 1.9;
        while (s > 0 && this.rise(f, f.x + dx * s, f.z + dz * s) <= 0) s -= f.R * 0.05;
        if (s <= 0) continue;
        let lo = s,
          hi = s + f.R * 0.05;
        for (let k = 0; k < 5; k++) {
          const m = (lo + hi) / 2;
          if (this.rise(f, f.x + dx * m, f.z + dz * m) > 0) lo = m;
          else hi = m;
        }
        if (this.bluff(f, dx * lo, dz * lo) > 0.02) continue;
        const x = f.x + dx * lo,
          z = f.z + dz * lo,
          // straight out to sea from it
          gx = own(x + 45, z) - own(x - 45, z),
          gz = own(x, z + 45) - own(x, z - 45),
          gl = Math.hypot(gx, gz) || 1,
          ox = -gx / gl,
          oz = -gz / gl;
        if (ox * dx + oz * dz < 0.4) continue;
        let D = P.SHORT;
        while (D < P.LONG && own(x + ox * D, z + oz * D) > -P.DEEP) D += 5;
        if (D >= P.LONG) continue;
        // a village needs ground: neither a bog nor a wall behind the shore
        let good = 0;
        for (const u of [-90, -30, 30, 90])
          for (const v of [40, 80, 125]) {
            const e = own(x - ox * v - oz * u, z - oz * v + ox * u);
            if (e > 2.2 && e < 8 + v * 0.16) good++;
          }
        sites.push({ x, z, ox, oz, D, score: good * 10 - D * 0.45 });
      }
      sites.sort((a, b) => b.score - a.score);
      for (const q of sites.slice(0, 6))
        // (so that the land is to starboard of her, if it may be: then the view from off her quarter has it)
        for (const s of [1, -1]) {
          yield;
          const p = this.berthAt(f, q, s);
          if (!p) continue;
          p.houses = [];
          yield* this.village(p);
          return (f.port = p);
        }
      return (f.port = null);
    },
    /* ---- a way over the sea ---- */
    ROUTE: {
      CELL: 120, // m: the chart's squares
      ROUND: 45, // m round a square's middle that is looked at too
      STEP: 30, // m between two soundings on a line
      SIDE: 30, // m to either side of a line that has to be clear too …
      ENDS: 70, // … but for this far from its ends
      MOST: 9000, // squares looked at before it is given up
      WORK: 6, // squares between two rests
    },
    /* may a ship that wants `need` m of water sail the straight line? */
    runs(x, z, tx, tz, need) {
      const R = this.ROUTE,
        l = Math.hypot(tx - x, tz - z);
      if (l < 1) return true;
      const dx = (tx - x) / l,
        dz = (tz - z) / l,
        n = Math.ceil(l / R.STEP);
      for (let i = 1; i <= n; i++) {
        const d = (l * i) / n,
          px = x + dx * d,
          pz = z + dz * d;
        if (!this.clear(px, pz, need)) return false;
        if (d < R.ENDS || l - d < R.ENDS) continue;
        if (!this.clear(px - dz * R.SIDE, pz + dx * R.SIDE, need)) return false;
        if (!this.clear(px + dz * R.SIDE, pz - dx * R.SIDE, need)) return false;
      }
      return true;
    },
    /* the way from one place to another round all that lies between — islands, shoals, rocks, ice: the points to steer
       for one after the other, the last the place itself; null: none was found. A* over the squares of a chart, then
       the corners that are not needed left out. A piece at a time: a large island is tens of milliseconds */
    *routeJob(x, z, tx, tz, need) {
      const R = this.ROUTE,
        C = R.CELL;
      if (this.runs(x, z, tx, tz, need)) return [[tx, tz]];
      yield;
      // squares by their place from the start, whose middle she is in: the key of (i, j) is a number
      const W = 4096,
        key = (i, j) => (i + W / 2) * W + j + W / 2,
        at = k => [x + (Math.floor(k / W) - W / 2) * C, z + ((k % W) - W / 2) * C],
        far = (px, pz) => Math.hypot(tx - px, tz - pz),
        fits = new Map(),
        fit = (k, px, pz) => {
          let f = fits.get(k);
          if (f === undefined) {
            f = this.clear(px, pz, need);
            for (let a = 0; a < 8 && f; a++)
              f = this.clear(
                px + Math.sin((a * Math.PI) / 4) * R.ROUND,
                pz + Math.cos((a * Math.PI) / 4) * R.ROUND,
                need
              );
            fits.set(k, f);
          }
          return f;
        },
        cost = new Map(),
        from = new Map(),
        done = new Set(),
        // a heap of [how long the way through it is at least, key]
        heap = [],
        push = e => {
          let i = heap.push(e) - 1;
          while (i > 0) {
            const p = (i - 1) >> 1;
            if (heap[p][0] <= heap[i][0]) break;
            [heap[p], heap[i]] = [heap[i], heap[p]];
            i = p;
          }
        },
        pop = () => {
          const top = heap[0],
            last = heap.pop();
          if (heap.length) {
            heap[0] = last;
            for (let i = 0; ;) {
              let c = 2 * i + 1;
              if (c >= heap.length) break;
              if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
              if (heap[i][0] <= heap[c][0]) break;
              [heap[c], heap[i]] = [heap[i], heap[c]];
              i = c;
            }
          }
          return top;
        },
        k0 = key(0, 0);
      cost.set(k0, 0);
      push([far(x, z), k0]);
      let end = -1;
      while (heap.length && done.size < R.MOST) {
        const k = pop()[1];
        if (done.has(k)) continue;
        done.add(k);
        if (done.size % R.WORK === 0) yield;
        const [px, pz] = at(k);
        if (far(px, pz) < C * 1.5 && this.runs(px, pz, tx, tz, need)) {
          end = k;
          break;
        }
        for (let di = -1; di <= 1; di++)
          for (let dj = -1; dj <= 1; dj++) {
            const q = k + di * W + dj;
            if (q === k || done.has(q)) continue;
            const [qx, qz] = at(q);
            if (!fit(q, qx, qz)) continue;
            const c = cost.get(k) + C * Math.hypot(di, dj);
            if (c >= (cost.get(q) ?? Infinity)) continue;
            cost.set(q, c);
            from.set(q, k);
            push([c + far(qx, qz), q]);
          }
      }
      if (end < 0) return null;
      const all = [[tx, tz]];
      for (let k = end; k !== k0; k = from.get(k)) all.unshift(at(k));
      // from where she is, the furthest point she can make for straight; from there the next
      const way = [];
      let px = x,
        pz = z;
      for (let i = 0; i < all.length;) {
        let j = all.length - 1;
        while (j > i && !this.runs(px, pz, ...all[j], need)) {
          yield;
          j = i + ((j - i) >> 1);
        }
        yield;
        way.push(all[j]);
        [px, pz] = all[j];
        i = j + 1;
      }
      return way;
    },
    /* is there a way from here to the open sea — a few of sixteen bearings with deep water all along? */
    open(x, z) {
      const [deep, far] = this.PORT.SEA;
      let n = 0;
      for (let k = 0; k < 16 && n < 3; k++) {
        const a = (k / 16) * Math.PI * 2,
          dx = Math.sin(a),
          dz = -Math.cos(a);
        let d = 0;
        while (d <= far && this.depth(x + dx * d, z + dz * d) > deep) d += 50;
        if (d > far) n++;
      }
      return n >= 3;
    },
    berthAt(f, q, s) {
      const P = this.PORT,
        x = q.x + q.ox * q.D,
        z = q.z + q.oz * q.D,
        Z = [-q.ox, -q.oz],
        X = [Z[1], -Z[0]],
        at = (u, v) => [x + X[0] * s * u - Z[0] * (P.OFF + v), z + X[1] * s * u - Z[1] * (P.OFF + v)],
        way = { in: P.IN.map(w => at(w[0], w[1])), out: P.OUT.map(w => at(w[0], w[1])) };
      for (const w of [way.in, way.out])
        for (let i = 0; i < w.length - 1; i++) {
          const n = Math.ceil(Math.hypot(w[i + 1][0] - w[i][0], w[i + 1][1] - w[i][1]) / 14);
          for (let k = 0; k <= n; k++)
            if (this.depth(lp(w[i][0], w[i + 1][0], k / n), lp(w[i][1], w[i + 1][1], k / n)) < P.WAY) return null;
        }
      // … and to its sea buoy, and away from its end, by herself: there must be open deep water before them
      if (!this.open(...way.in[0]) || !this.open(...way.out[way.out.length - 1])) return null;
      const b = at(0, 0),
        mark = (u, v, type) => {
          const [mx, mz] = at(u, v);
          return {
            kind: 'buoy',
            id: f.id + ':' + type + u,
            x: mx,
            z: mz,
            type,
            mark: this.MARKS[type],
            phase: this.hash(f.id, u | 0, 9) * 20,
          };
        },
        p = {
          f,
          x,
          z,
          X,
          Z,
          D: q.D,
          s,
          temp: this.temp(f.x, f.z),
          name: f.name + ' harbour',
          berth: { x: b[0], z: b[1], h: Math.atan2(X[0] * s, -X[1] * s) },
          way,
          // (coming in she has the land to starboard for s = 1: the green mark on that side)
          marks: [
            mark(-262, 452, 'safe'),
            mark(-196, 112, s > 0 ? 'starboard' : 'port'),
            mark(-158, 134, s > 0 ? 'port' : 'starboard'),
            mark(150, 106, s > 0 ? 'port' : 'starboard'),
          ],
        };
      return p;
    },
    /* a place of a harbour's frame in the world */
    inPort: (p, u, v) => [p.x + p.X[0] * u + p.Z[0] * v, p.z + p.X[1] * u + p.Z[1] * v],
    /* the village behind a pier (the user, 2026-12-20: "the houses just stand in the grass"). Streets first — one along
       the shore behind the beach, the road up from the pier, a street or two above, lanes between them —, a square where
       the road meets the first street above with its church; houses in rows along the streets, facing them; what is
       round them; what the place lives by; and one thing of its own. All in the port's frame (u along the shore, v
       inland). p: `streets` [{ pts: [[u, v]], w, kind }], `square`, `houses` [{ u, v, y, turn, w, d, h, floors, tone,
       kind, … }], `things` [{ kind, u, v, y, turn, … }], `mark`, `foot` (where the pier's arm meets the land), `reach`
       (how far it all goes: no tree of the island's grows there), `size` (0 a hamlet … 1 a little town) */
    *village(p) {
      const V = this.VILLAGE,
        r = this.stream(p.f.id, 53, 3),
        out = p.houses,
        things = (p.things = []),
        e = (u, v) => {
          const [x, z] = this.inPort(p, u, v);
          return this.ground(x, z);
        },
        size = (p.size = r()),
        warm = p.temp > V.WARM,
        cold = p.temp < V.COLD,
        L = lp(V.HALF[0], V.HALF[1], size),
        rows = size < 0.3 ? 1 : size < 0.7 ? 2 : 3,
        most = Math.round(lp(V.HOUSES[0], V.HOUSES[1], size)),
        // (where a thing may stand: dry, not too high, not too steep under its corners)
        fits = (u, v, rad) => {
          const c = e(u, v),
            q = [e(u + rad, v), e(u - rad, v), e(u, v + rad), e(u, v - rad)],
            lo = Math.min(c, ...q);
          return lo >= V.DRY && c <= V.HIGH && Math.max(c, ...q) - lo <= V.STEEP * rad ? lo : null;
        },
        // (what is placed is kept off what is there: houses, things, streets)
        taken = [],
        free = (u, v, rad) => taken.every(t => Math.hypot(t[0] - u, t[1] - v) > t[2] + rad),
        take = (u, v, rad) => taken.push([u, v, rad]);
      p.streets = [];
      p.square = null;
      p.mark = null;
      // ---- the shore: where the beach ends, along it
      const shore = u => {
        for (let v = p.D - 10; v < p.D + 90; v += 2) if (e(u, v) >= V.DRY) return v;
        return null;
      };
      let foot = p.D;
      while (foot < p.D + 60 && e(0, foot) < V.DECK) foot += 2;
      p.foot = foot;
      // ---- the street along the shore, from the road out either way while the ground lets it
      const line = (v0, k, far) => {
        const pts = [];
        for (const s of [1, -1])
          for (let u = s > 0 ? 0 : -V.STEP; Math.abs(u) <= far; u += s * V.STEP) {
            const v = v0(u);
            if (v === null) break;
            const g = e(u, v),
              up = e(u, v + 5) - e(u, v - 5);
            if (g < V.DRY || g > V.HIGH || Math.abs(up) > V.STEEP * 10) break;
            if (s > 0) pts.push([u, v]);
            else pts.unshift([u, v]);
          }
        // (smoothed: a street does not follow every wrinkle of a beach)
        for (let n = 0; n < 2; n++)
          for (let i = 1; i < pts.length - 1; i++) pts[i][1] = (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4;
        return pts.length >= 3 ? { pts, w: k ? V.W[1] : V.W[0], kind: k ? 'street' : 'front' } : null;
      };
      const at = (s, u) => {
        const P = s.pts;
        if (u < P[0][0] || u > P[P.length - 1][0]) return null;
        for (let i = 0; i < P.length - 1; i++)
          if (u <= P[i + 1][0]) return lp(P[i][1], P[i + 1][1], (u - P[i][0]) / (P[i + 1][0] - P[i][0]));
        return null;
      };
      const front = line(
        u => {
          const s = shore(u);
          return s === null ? null : Math.max(s + V.FRONT, foot + V.W[0]);
        },
        0,
        L
      );
      if (!front) return;
      p.streets.push(front);
      yield;
      const ups = [front];
      for (let k = 1; k < rows; k++) {
        const below = ups[k - 1],
          s = line(u => (at(below, u) === null ? null : at(below, u) + V.GAP), k, L * (1 - 0.18 * k));
        // (a street above that does not cross the road's line is none: the road would end in nothing, the square under
        // the water at the pier's head)
        if (!s || at(s, 0) === null) break;
        ups.push(s);
        p.streets.push(s);
      }
      yield;
      const top = ups[ups.length - 1],
        topV = at(top, 0) ?? at(front, 0);
      // ---- the road up from the pier, to the last street (and a little past it, to the church)
      // (with a square, the road ends in it, under the church; the streets above are come to by the lanes)
      const roadTo = ups.length > 1 ? at(ups[1], 0) : at(front, 0) + 6;
      p.streets.push({
        pts: [
          [0, foot - 2],
          [0, roadTo],
        ],
        w: V.W[0],
        kind: 'road',
      });
      for (const s of p.streets)
        for (let i = 0; i < s.pts.length - 1; i++) {
          const [a, b] = [s.pts[i], s.pts[i + 1]],
            n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
          for (let k = 0; k <= n; k++) take(lp(a[0], b[0], k / n), lp(a[1], b[1], k / n), s.w / 2 + 0.2);
        }
      // ---- lanes up between the streets, either side of the road
      if (ups.length > 1)
        for (const s of [1, -1]) {
          const u = s * Math.round(L * V.LANE),
            a = at(front, u),
            b = at(top, u);
          if (a === null || b === null) continue;
          const lane = {
            pts: [
              [u, a],
              [u, b],
            ],
            w: V.W[2],
            kind: 'lane',
          };
          p.streets.push(lane);
          for (let v = a; v <= b; v += 4) take(u, v, V.W[2] / 2 + 0.6);
        }
      // ---- the square, where the road meets the first street above; the church at its head, facing it
      if (ups.length > 1) {
        const v0 = at(ups[1], 0),
          [a, b] = V.SQ;
        p.square = { u: 0, v: v0, a, b, y: e(0, v0) };
        take(0, v0, Math.min(a, b));
        for (const [du, dv] of [
          [a * 0.6, 0],
          [-a * 0.6, 0],
          [0, b * 0.6],
        ])
          take(du, v0 + dv, Math.min(a, b) * 0.6);
        const cv = v0 + b + 9.5,
          y = fits(0, cv, 7);
        if (y !== null && free(0, cv, 4)) {
          out.push({ u: 0, v: cv, y, turn: -Math.PI / 2, w: 13, d: 7, h: 5, floors: 1, tone: r(), kind: 'church' });
          take(0, cv, 9.5);
        }
      }
      yield;
      // ---- houses along the streets, facing them: a row a side, gaps for gardens
      const house = (u, v, turn, along) => {
        const floors = r() < (warm ? 0.55 : 0.4) ? 2 : 1,
          w = (warm ? 7 : 8) + r() * 4.5,
          d = 6 + r() * 1.8,
          h = floors > 1 ? 5.3 + r() * 0.9 : 2.8 + r() * 1.2;
        return {
          u,
          v,
          turn,
          w,
          d,
          h,
          floors,
          tone: r(),
          kind: 'house',
          wing: r() < 0.25 ? (r() < 0.5 ? 1 : -1) : 0,
          porch: !warm && r() < 0.4,
          dormers: !warm && floors === 1 && r() < 0.45 ? 1 + Math.floor(r() * 2) : 0,
          flat: warm && r() < 0.45,
          arch: warm && floors > 1 && r() < 0.35,
          awning: warm && r() < 0.4 ? r() : -1,
          along,
        };
      };
      const row = (s, sides) => {
        for (const side of sides) {
          let u = s.pts[0][0] + 3;
          const end = s.pts[s.pts.length - 1][0] - 3;
          while (u < end && out.length < most) {
            const h = house(0, 0, side > 0 ? 0 : Math.PI, 'u'),
              uc = u + h.w / 2,
              sv = at(s, uc);
            u += h.w + V.GAPS[0] + r() * (V.GAPS[1] - V.GAPS[0]);
            if (sv === null || r() < V.SKIP) continue;
            const vc = sv + side * (s.w / 2 + V.SET + h.d / 2),
              rad = Math.hypot(h.w, h.d) / 2;
            if (!free(uc, vc, rad * 0.85)) continue;
            const y = fits(uc, vc, rad);
            if (y === null) continue;
            h.u = uc;
            h.v = vc;
            h.y = y;
            out.push(h);
            take(uc, vc, rad * 0.85);
            yard(h, side);
          }
        }
      };
      // what is round a house, behind it (away from its street): a garden in a fence, a shed, firewood, washing, a tree
      const yard = (h, side) => {
        const back = h.v + side * (h.d / 2 + 4.5),
          q = r();
        if (q < 0.45) {
          const gw = Math.min(h.w, 7 + r() * 3),
            gd = 4 + r() * 2,
            gv = h.v + side * (h.d / 2 + 1 + gd / 2),
            y = fits(h.u, gv, Math.max(gw, gd) / 2);
          if (y !== null && free(h.u, gv, Math.min(gw, gd) / 2)) {
            things.push({ kind: 'garden', u: h.u, v: gv, y, turn: h.turn, w: gw, d: gd, fence: r() < 0.75 });
            take(h.u, gv, Math.min(gw, gd) / 2);
          }
        } else if (q < 0.65) {
          const su = h.u + (r() < 0.5 ? 1 : -1) * (h.w / 2 - 1.5),
            y = fits(su, back, 2);
          if (y !== null && free(su, back, 1.8)) {
            things.push({ kind: 'shed', u: su, v: back, y, turn: h.turn });
            take(su, back, 1.8);
          }
        }
        if (cold || (!warm && r() < 0.5)) {
          if (r() < 0.55)
            things.push({
              kind: 'wood',
              u: h.u + (h.w / 2 + 0.6) * (r() < 0.5 ? 1 : -1),
              v: h.v,
              y: h.y,
              turn: h.turn + Math.PI / 2,
            });
        }
        if (r() < 0.25) {
          const y = fits(h.u, back + 2, 3);
          if (y !== null && free(h.u, back + 2, 2.5)) {
            things.push({ kind: 'wash', u: h.u, v: back + side * 2, y, turn: h.turn, n: 3 + Math.floor(r() * 4) });
            take(h.u, back + side * 2, 2.5);
          }
        }
        if (r() < 0.32) {
          const tu = h.u + (r() - 0.5) * h.w,
            tv = back + side * (1 + r() * 3),
            y = fits(tu, tv, 1.5);
          if (y !== null && free(tu, tv, 1.6)) {
            things.push({ kind: 'tree', u: tu, v: tv, y, turn: r() * Math.PI * 2, s: 0.8 + r() * 0.5 });
            take(tu, tv, 1.6);
          }
        }
      };
      row(front, [1]);
      yield;
      for (let k = 1; k < ups.length; k++) {
        row(ups[k], [-1, 1]);
        yield;
      }
      // beside the road and the lanes, facing them
      for (const s of p.streets.filter(q => q.kind === 'road' || q.kind === 'lane')) {
        const [a, b] = s.pts,
          u0 = a[0];
        for (const side of [1, -1]) {
          let v = a[1] + 4;
          while (v < b[1] - 4 && out.length < most) {
            const h = house(0, 0, side * (Math.PI / 2), 'v'),
              vc = v + h.w / 2;
            v += h.w + V.GAPS[0] + r() * (V.GAPS[1] - V.GAPS[0]);
            if (r() < V.SKIP) continue;
            const uc = u0 + side * (s.w / 2 + V.SET + h.d / 2),
              rad = Math.hypot(h.w, h.d) / 2;
            if (!free(uc, vc, rad * 0.85)) continue;
            const y = fits(uc, vc, rad);
            if (y === null) continue;
            Object.assign(h, { u: uc, v: vc, y });
            out.push(h);
            take(uc, vc, rad * 0.85);
          }
        }
      }
      yield;
      // ---- what the place lives by: a tavern and a shop on the shore street, nearest the road
      const shoreRow = out
        .filter(h => h.kind === 'house' && h.along === 'u' && Math.abs(h.v - (at(front, h.u) ?? 1e9)) < 12)
        .sort((a, b) => Math.abs(a.u) - Math.abs(b.u));
      if (shoreRow[0]) shoreRow[0].kind = 'tavern';
      if (shoreRow[1]) shoreRow[1].kind = 'shop';
      // on the beach below the shore street: a net loft, boats drawn up, racks of drying fish in the north
      const beach = (u, need) => {
        const sv = at(front, u);
        if (sv === null) return null;
        const v = sv - front.w / 2 - need,
          y = e(u, v);
        return y > 0.6 && y < V.DRY + 3 ? [v, y] : null;
      };
      const ends = [front.pts[0][0], front.pts[front.pts.length - 1][0]];
      for (const s of [1, -1]) {
        const u = s * (V.MOLE + 6 + r() * 10),
          b = beach(u, 5);
        if (b && free(u, b[0], 4)) {
          things.push({ kind: 'loft', u, v: b[0], y: b[1], turn: Math.PI });
          take(u, b[0], 4.5);
          break;
        }
      }
      for (let i = 0, n = 2 + Math.floor(r() * 4); i < n * 3 && things.filter(t => t.kind === 'boat').length < n; i++) {
        const u = (r() < 0.5 ? 1 : -1) * lp(V.MOLE + 4, Math.max(V.MOLE + 10, Math.abs(ends[r() < 0.5 ? 0 : 1])), r()),
          b = beach(u, 3 + r() * 3);
        if (b && free(u, b[0], 3)) {
          things.push({ kind: 'boat', u, v: b[0], y: b[1], turn: Math.PI / 2 + (r() - 0.5) * 0.6, up: r() < 0.35 });
          take(u, b[0], 3);
        }
      }
      if (cold || (!warm && r() < 0.4))
        for (const s of [1, -1]) {
          const u = ends[s > 0 ? 1 : 0] + s * 10,
            sv = shore(u);
          if (sv === null) continue;
          for (let k = 0; k < 3; k++) {
            const v = sv + 2 + k * 5,
              y = fits(u, v, 3);
            if (y !== null && free(u, v, 3)) {
              things.push({ kind: 'rack', u, v, y, turn: 0 });
              take(u, v, 3);
            }
          }
        }
      // a market under awnings on the square, in the south
      if (warm && p.square) {
        const q = p.square;
        for (let i = 0; i < 4; i++) {
          const u = (i - 1.5) * 4.2,
            v = q.v - q.b * 0.35 + (i % 2) * 2;
          things.push({ kind: 'stall', u, v, y: e(u, v), turn: 0, tone: r() });
        }
      }
      // ---- street lamps along the streets, a side and the other
      for (const s of p.streets) {
        if (s.kind === 'lane') continue;
        let left = V.LAMP * 0.5,
          side = 1;
        for (let i = 0; i < s.pts.length - 1; i++) {
          const [a, b] = [s.pts[i], s.pts[i + 1]],
            len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let t = left; t < len; t += V.LAMP) {
            const k = t / len,
              du = (b[0] - a[0]) / len,
              dv = (b[1] - a[1]) / len,
              u = lp(a[0], b[0], k) - dv * side * (s.w / 2 + 0.5),
              v = lp(a[1], b[1], k) + du * side * (s.w / 2 + 0.5);
            if (e(u, v) >= V.DRY - 0.5) things.push({ kind: 'lamp', u, v, y: e(u, v), turn: 0 });
            side = -side;
            left = t + V.LAMP - len;
          }
          if (left >= len) left -= len;
        }
      }
      yield;
      // ---- one thing of its own (its seed's): a windmill, a cannery's chimney, a wireless mast, a boatyard; if there
      // is no room for that one, the next that has room
      const kinds = ['windmill', 'chimney', 'mast', 'yard'],
        k0 = Math.floor(r() * kinds.length),
        spin = r() * Math.PI * 2;
      for (let n = 0; n < kinds.length && !p.mark; n++) {
        const kind = kinds[(k0 + n) % kinds.length];
        if (kind === 'windmill' || kind === 'mast') {
          for (const dv of [0.8, 0.5, 1.2, 1.6])
            for (const u of [0, -30, 30, -60, 60, -90, 90]) {
              const v = topV + V.GAP * dv,
                y = p.mark ? null : fits(u, v, 5);
              if (y !== null && free(u, v, 6)) {
                p.mark = { kind, u, v, y, turn: spin };
                take(u, v, 7);
              }
            }
        } else
          for (const u of [ends[1] + 16, ends[0] - 16, ends[1] + 30, ends[0] - 30, V.MOLE + 20, -V.MOLE - 20]) {
            const sv = shore(u);
            if (sv === null || p.mark) continue;
            const v = kind === 'yard' ? sv - 4 : sv + 10,
              y = kind === 'yard' ? (e(u, v) > 0 ? Math.max(0.6, e(u, v)) : null) : fits(u, v, 6);
            if (y !== null && free(u, v, 7)) {
              p.mark = { kind, u, v, y, turn: kind === 'yard' ? Math.PI / 2 : 0 };
              take(u, v, 8);
            }
          }
      }
      // how far it all goes
      let ru = 0,
        rv = foot;
      for (const t of [...out, ...things, ...(p.mark ? [p.mark] : [])]) {
        ru = Math.max(ru, Math.abs(t.u) + 12);
        rv = Math.max(rv, t.v + 14);
      }
      for (const s of p.streets)
        for (const q of s.pts) ((ru = Math.max(ru, Math.abs(q[0]) + 8)), (rv = Math.max(rv, q[1] + 8)));
      p.reach = { u: ru, v: rv };
    },
    /* everything a cell holds within R of (x, z), of a kind ('land', 'buoys', 'bergs', 'sights') */
    near(x, z, R, what) {
      const C = this.CELL,
        out = [];
      for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++)
        for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++)
          for (const f of this.finish(this.cell(i, j))[what]) if (Math.hypot(f.x - x, f.z - z) < R) out.push(f);
      return out;
    },
    /* the floes of one floe cell: [{ id, x, z, s (its size, m), rot, shape }] — the colder the more, none over shoals */
    floes(i, j) {
      const F = this.FLOE,
        cx = (i + 0.5) * F,
        cz = (j + 0.5) * F,
        k = ss(-0.48, -0.9, this.temp(cx, cz));
      if (k <= 0) return [];
      const r = this.stream(i, j, 2),
        n = Math.floor(k * 9 * r() + k * 3),
        out = [];
      for (let q = 0; q < n; q++) {
        const x = (i + r()) * F,
          z = (j + r()) * F;
        if (this.ground(x, z) > -5) continue;
        out.push({
          id: i * 7919 + j * 104729 + q * 31,
          x,
          z,
          s: 3 + Math.pow(r(), 2.2) * 18,
          rot: r() * Math.PI * 2,
          shape: Math.floor(r() * 4),
        });
      }
      return out;
    },
  };
  return W;
})();
