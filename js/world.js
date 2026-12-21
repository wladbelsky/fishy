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
      ROWS: 5, // of houses
      HOUSES: 26, // at most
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
    /* the village behind a pier: rows of houses up from the shore, each where the ground carries it, a church among
       them; { u, v (in the port's frame), y, turn, w, d, h, tone, kind } */
    *village(p) {
      const P = this.PORT,
        r = this.stream(p.f.id, 53, 3),
        out = p.houses,
        most = Math.round(P.HOUSES * (0.45 + 0.55 * r())),
        e = (u, v) => {
          const [x, z] = this.inPort(p, u, v);
          return this.ground(x, z);
        };
      for (let row = 0; row < P.ROWS; row++) {
        yield;
        for (let i = -7; i <= 7; i++) {
          const u = (i + (row % 2 ? 0.5 : 0)) * 17.5 + (r() - 0.5) * 7,
            v = p.D + 26 + row * 25 + (r() - 0.5) * 8,
            keep = r(),
            w = 8 + r() * 4.5,
            d = 6 + r() * 1.8,
            h = 2.7 + r() * 1.5,
            turn = (r() - 0.5) * 0.5 + (r() < 0.25 ? Math.PI / 2 : 0),
            tone = r(),
            big = r();
          // (the road up from the pier is kept free)
          if (Math.abs(u) < 8.5 || keep > 0.86 - Math.abs(i) * 0.045 - row * 0.04 || out.length >= most) continue;
          const y = e(u, v),
            a = e(u + 6, v),
            b = e(u - 6, v),
            c = e(u, v + 6),
            g = e(u, v - 6),
            low = Math.min(y, a, b, c, g);
          if (low < 1.9 || Math.max(y, a, b, c, g) - low > 3.4 || y > 34) continue;
          const church = row >= 1 && Math.abs(i) < 5 && big > 0.6 && !out.some(q => q.kind === 'church');
          out.push({
            u,
            v,
            y: low,
            turn: church ? Math.PI / 2 : turn,
            w,
            d,
            h,
            tone,
            kind: church ? 'church' : 'house',
          });
        }
      }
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
