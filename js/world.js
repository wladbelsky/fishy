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
    },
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
      if (s >= 1) return -(s - 1) * R * f.shelf;
      let h;
      // (a cliff: most of its height within a few per cent of the coast, a top that still rises inland)
      if (f.style === 'cliff' || f.style === 'rock') h = ss(1, 0.955, s) * 0.62 + 0.38 * (1 - s * s);
      else if (f.style === 'low') h = Math.pow(ss(1, 0.62, s), 1.6) * 0.85 + 0.15 * (1 - s);
      else h = 1 - Math.pow(s, 1.7);
      const hills = (this.fbm(x / (R * 0.38), z / (R * 0.38), f.seed + 3, 3) - 0.5) * 2 * ss(1, 0.55, s);
      return f.H * (h + 0.38 * hills);
    },
    /* water at least `need` m deep there, and no berg within reach of her — where she may go */
    clear(x, z, need) {
      if (this.depth(x, z) < need) return false;
      const C = this.CELL,
        i0 = Math.floor(x / C),
        j0 = Math.floor(z / C);
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (const b of this.finish(this.cell(i0 + di, j0 + dj)).bergs)
            if (Math.abs(x - b.x) < b.r + 40 && Math.hypot(x - b.x, z - b.z) < b.r * 1.15 + 25) return false;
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
          shelf: style === 'low' ? 0.05 : style === 'rock' ? 0.35 : style === 'cliff' ? 0.22 : 0.12,
        };
        // (beyond this nothing of it reaches above the open floor: 4.6 coast radii, its shelf's fall)
        f.reach = R * 4.6;
        land.push(f);
        return f;
      };
      const p = r(),
        [cx, cz] = at(1400),
        t = this.temp(cx, cz),
        style = t < -0.25 ? 'cliff' : t > 0.3 ? 'low' : r() < 0.5 ? 'cliff' : 'hill';
      if (start) {
        // the start: an island some 3 km off on her starboard bow, its light towards her
        const f = isle(-1395, 2990, 430, 64, 'cliff');
        f.name = 'Gannet Rock';
        f.light = { a: Math.atan2(-f.x, f.z), kind: 0 };
        sights.push(f);
      } else if (p < 0.34) {
        const R = 220 + r() * 680,
          H =
            (style === 'low' ? 10 : style === 'cliff' ? 40 : 30) +
            r() * (style === 'low' ? 14 : 80) * Math.min(1, R / 600);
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
      return { i, j, land, buoys, bergs, sights, done: false };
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
      for (const b of c.buoys)
        Object.assign(b, { kind: 'buoy', mark: this.MARKS[b.type], phase: this.hash(b.id, 5, 9) * 20 });
      for (const f of c.land) if (f.light) this.lightOn(f);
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
