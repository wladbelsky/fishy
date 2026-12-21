'use strict';
/* ===== The ships of others, and what stands in the sea =====
   Models only, of the kit (js/kit.js), in the land's kit material: js/traffic.js sails them, js/land.js puts the oil rig
   in its place. Model frame as hers: +X the bow, +Y up, +Z starboard, metres, y = 0 the waterline.
   Each gives { group, lamps: [{ p, c, s (its size, m), blink (s) }], len }. Lamps as the rule of the road has them: white
   at the masthead (two on a long ship, the after one higher), red to port, green to starboard, white astern.
   `seeded` streams only: a ship is the same at every start. */
const SHIPS = {
  WHITE: 0xfff4dc,
  RED: 0xff2a1a,
  GREEN: 0x2aff5a,

  /* ---- the parts ---- */
  /* a hull's half-breadth at u (0 the transom … 1 the stem) and y: a full body, a raked bow, a flat transom. `fine`:
     where forward of midships she begins to narrow */
  hull(L, B, D, F, u, y, fine = 0.7) {
    const b =
        u < 0.12
          ? lerp(0.82, 1, Math.sqrt(u / 0.12))
          : u > fine
            ? Math.sqrt(Math.max(0, 1 - Math.pow((u - fine) / (1 - fine), 2.2)))
            : 1,
      flare = y > 0 ? 1 + 0.05 * (y / F) * smoothstep(0.6, 1, u) : 1,
      under = y < 0 ? Math.pow(1 - Math.pow(-y / D, 2.5), 0.4) : 1;
    return Math.max(0.05, B * b * flare * under);
  },
  /* the kit's hull: both sides and the deck, `L` long, `B` half-broad, `D` under water, `F` freeboard; topsides and the
     bottom in their paints. `o`: sheer, stern (m the rail rises to the stem, to the transom), fine, deck (its colour),
     bulwark (m the deck lies under the rail), band (a stripe under the rail: its colour), rake (m the stem leans out for
     a metre up) */
  shell(L, B, D, F, top, bottom, o = {}) {
    const K = KIT,
      NI = 28,
      rake = o.rake ?? 0.35,
      over = Math.min(0.9, L * 0.02),
      rail = u => F + (o.sheer || 0) * Math.pow(smoothstep(0.35, 1, u), 1.6) + (o.stern || 0) * smoothstep(0.3, 0, u),
      ys = u => [-D, -D * 0.6, -0.4, 0.05 * F + 0.2, rail(u) * 0.5, rail(u) * 0.82, rail(u)],
      X = (u, y) =>
        lerp(-L / 2, L / 2, u) + (u > 0.85 ? ((u - 0.85) / 0.15) * over : 0) + (u > 0.9 && y > 0 ? y * rake : 0),
      Z = (u, y) => this.hull(L, B, D, F, u, y, o.fine);
    for (const side of [-1, 1]) {
      const g = [];
      for (let i = 0; i <= NI; i++) {
        const u = i / NI;
        g.push(ys(u).map(y => [X(u, y), y, side * Z(u, y)]));
      }
      const part = (a, b, c) => {
        K.ink(c, KIND.paint);
        K.skin(
          g.map(r => r.slice(a, b)),
          null,
          [0, 0, side]
        );
      };
      part(2, 6, top);
      part(5, 7, o.band ?? top);
      part(0, 3, bottom);
    }
    K.ink(o.deck ?? 0x5a5d58, KIND.deck);
    const lower = o.bulwark || 0;
    for (let i = 0; i < NI; i++) {
      const a = i / NI,
        b = (i + 1) / NI,
        ya = rail(a) - lower,
        yb = rail(b) - lower,
        za = Z(a, ya),
        zb = Z(b, yb);
      K.quad([X(a, ya), ya, -za], [X(a, ya), ya, za], [X(b, yb), yb, zb], [X(b, yb), yb, -zb]);
    }
    const r = rail(0);
    K.ink(top, KIND.paint).quad(
      [-L / 2, -0.4, -B * 0.82],
      [-L / 2, r, -B * 0.82],
      [-L / 2, r, B * 0.82],
      [-L / 2, -0.4, B * 0.82]
    );
    return { rail, X, Z };
  },
  /* the white water she makes going: along her bow and behind her transom, a little over the sea, so that the waves
     take it and give it back */
  foam(L, B, D, F, k = 1, o = {}) {
    const K = KIT,
      N = 14,
      h = 0.22 + 0.006 * L * k;
    K.ink(0xeef4f4, KIND.paint);
    for (const s of [-1, 1]) {
      const g = [];
      for (let i = 0; i <= N; i++) {
        const u = lerp(1, 0.45, i / N),
          z = this.hull(L, B, D, F, u, 0, o.fine),
          out = (0.12 + (0.5 + 0.018 * L) * k * (i / N)) * Math.sin(Math.PI * Math.min(1, 0.25 + (i / N) * 0.75)),
          x = lerp(-L / 2, L / 2, u) + (u > 0.85 ? ((u - 0.85) / 0.15) * Math.min(0.9, L * 0.02) : 0);
        g.push([
          [x, h * (1 - 0.7 * (i / N)), s * (z - 0.02)],
          [x - 0.4, -0.05, s * (z + out + 0.05)],
        ]);
      }
      K.skin(g, null, [0, 1, s]);
    }
    const w = B * 0.8,
      l = L * 0.22 * k + 2;
    K.fan([
      [-L / 2 + 0.1, 0.1, -w],
      [-L / 2 + 0.1, 0.1, w],
      [-L / 2 - l * 0.6, 0.02, w * 1.15],
      [-L / 2 - l, -0.25, 0],
      [-L / 2 - l * 0.6, 0.02, -w * 1.15],
    ]);
  },
  /* a row of windows along a wall, each with its own chance of being lit: from x0 to x1 at height y, on both sides */
  ports(x0, x1, n, y, z, w = 0.9, h = 0.9, seed = 1) {
    const r = seeded(seed * 131 + n);
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1])
        KIT.ink(0x1a2430, KIND.glass, 0, r()).box(lerp(x0, x1, n > 1 ? i / (n - 1) : 0.5), y, s * z, w, h, 0.1);
  },
  /* a house: decks stacked aft, windows round its top deck and the bridge's wings */
  house(x, F, w, d, tiers, col) {
    const K = KIT;
    let y = F;
    for (let t = 0; t < tiers; t++) {
      const h = 2.8,
        ww = w * (1 - t * 0.06);
      K.ink(col, KIND.paint).box(x, y + h / 2, 0, d, h, ww);
      for (let q = -2; q <= 2; q++)
        for (const s of [-1, 1])
          K.ink(0x1a2430, KIND.glass, 0, ((t * 7 + q * 3 + s + 9) % 10) / 10).box(
            x + q * (d / 5.5),
            y + h * 0.55,
            (s * ww) / 2,
            0.9,
            0.9,
            0.1
          );
      y += h;
    }
    // the bridge, its wings, windows all round
    K.ink(col, KIND.paint).box(x, y + 1.4, 0, d * 0.8, 2.8, w * 1.25);
    K.ink(0x1a2430, KIND.glass, 0, 0.2).box(x + d * 0.4, y + 1.6, 0, 0.12, 1.2, w * 1.15);
    K.ink(0x3a3d40, KIND.dark).box(x, y + 2.9, 0, d * 0.85, 0.2, w * 1.3);
    return y + 3;
  },
  /* her lights: mastheads, sides, stern */
  lights(masts, side, stern, s) {
    const l = masts.map(p => ({ p, c: this.WHITE, s }));
    l.push({ p: [side[0], side[1], -side[2]], c: this.RED, s }, { p: side, c: this.GREEN, s });
    l.push({ p: stern, c: this.WHITE, s });
    return l;
  },
  /* the writer closed into a ship */
  done(lamps, len, more = {}) {
    const m = KIT.mesh(LAND.kitMat);
    m.castShadow = m.receiveShadow = false;
    const group = new THREE.Group();
    group.add(m);
    return { group, lamps, len, ...more };
  },
  BOXES: [0xb03a2e, 0x2e6fa8, 0x3b8a4a, 0xd1a227, 0x8a8f94, 0xe0e0da, 0x7a3e86, 0xc45a1c],

  /* ---- merchantmen ---- */
  coaster() {
    const K = KIT,
      L = 92,
      B = 7.2,
      F = 5.4,
      r = seeded(77);
    K.open();
    this.shell(L, B, 4.5, F, 0x23415f, 0x7a2a22);
    this.foam(L, B, 4.5, F);
    const top = this.house(-36, F, 12, 9, 3, 0xe9e6dc);
    // the funnel: the company's band
    K.ink(0xe9e6dc, KIND.paint).box(-40, top + 2, 0, 4, 4, 3);
    K.ink(0xd38a1e, KIND.paint).box(-40, top + 3.2, 0, 4.05, 1, 3.05);
    K.ink(0x1e1f21, KIND.dark).box(-40, top + 4.2, 0, 4.1, 0.4, 3.1);
    // containers: bays along her, rows across, tiers up, each box its colour
    for (let bay = 0; bay < 6; bay++)
      for (let row = -2; row <= 2; row++) {
        const n = 1 + Math.floor(r() * 3);
        for (let t = 0; t < n; t++)
          K.ink(this.BOXES[Math.floor(r() * 8)], KIND.paint).box(
            -22 + bay * 12.4,
            F + 1.3 + t * 2.6,
            row * 2.5,
            12,
            2.5,
            2.4
          );
      }
    // the mast forward, the bulwark at the bow
    K.ink(0xe9e6dc, KIND.paint).cyl([38, F, 0], [38, F + 10, 0], 0.25, 0.18, 6);
    K.ink(0x23415f, KIND.paint).box(41, F + 0.7, 0, 6, 1.4, 9);
    return this.done(
      this.lights(
        [
          [38, F + 10.3, 0],
          [-36, top + 6, 0],
        ],
        [-36, top - 1.4, 7.6],
        [-46, F + 1.6, 0]
      ),
      L
    );
  },
  tanker() {
    const K = KIT,
      L = 136,
      B = 10.5,
      F = 4.2;
    K.open();
    this.shell(L, B, 6, F, 0x24302b, 0x8e2a24);
    this.foam(L, B, 6, F);
    const top = this.house(-54, F, 18, 12, 4, 0xece9df);
    K.ink(0xece9df, KIND.paint).box(-60, top + 3, 0, 5, 6, 4);
    K.ink(0x2c6a8a, KIND.paint).box(-60, top + 4.8, 0, 5.05, 1.4, 4.05);
    K.ink(0x1e1f21, KIND.dark).box(-60, top + 6.1, 0, 5.1, 0.4, 4.1);
    // the pipes along her middle, the manifold, the catwalk, hatches
    K.ink(0x8f938c, KIND.dark);
    for (const z of [-1.2, -0.4, 0.4, 1.2]) K.cyl([-46, F + 0.6, z], [58, F + 0.6, z], 0.22, 0.22, 6);
    K.ink(0xc9c3a8, KIND.paint).box(6, F + 1.6, 0, 3, 3.2, 14);
    K.ink(0x9a9d97, KIND.dark).box(6, F + 2.2, 0, 104, 0.15, 1.2);
    for (let i = 0; i < 8; i++)
      K.ink(0x6b8a5a, KIND.paint)
        .box(-40 + i * 12.5, F + 0.5, 5, 2.4, 1, 2.4)
        .box(-40 + i * 12.5, F + 0.5, -5, 2.4, 1, 2.4);
    K.ink(0xece9df, KIND.paint).cyl([58, F, 0], [58, F + 12, 0], 0.3, 0.2, 6);
    return this.done(
      this.lights(
        [
          [58, F + 12.3, 0],
          [-54, top + 7, 0],
        ],
        [-54, top - 1.4, 11.2],
        [-68, F + 1.6, 0]
      ),
      L
    );
  },
  /* a big container ship: a wall of boxes, the house aft of the middle */
  box() {
    const K = KIT,
      L = 214,
      B = 15,
      F = 9.5,
      r = seeded(411),
      W = 0xeae7dc;
    K.open();
    this.shell(L, B, 8, F, 0x1d5a49, 0x8c2f27, { sheer: 2.4, fine: 0.76 });
    this.foam(L, B, 8, F, 1, { fine: 0.76 });
    K.ink(W, KIND.paint).box(-52, F + 13, 0, 11, 26, 27);
    for (let t = 0; t < 8; t++) this.ports(-56, -48, 4, F + 3 + t * 2.9, 13.55, 1.1, 1, t + 3);
    K.ink(W, KIND.paint).box(-51, F + 27.4, 0, 9, 3, 33);
    K.ink(0x1a2430, KIND.glass, 0, 0.2).box(-46.4, F + 27.8, 0, 0.12, 1.4, 31);
    K.ink(0x3a3d40, KIND.dark).box(-51, F + 29.1, 0, 9.5, 0.3, 33.5);
    K.ink(0x1d5a49, KIND.paint).box(-63, F + 12, 0, 7, 24, 8);
    K.ink(0xe8b23a, KIND.paint).box(-63, F + 20, 0, 7.1, 3, 8.1);
    K.ink(0x1e1f21, KIND.dark).box(-63, F + 24.4, 0, 7.2, 0.8, 8.2);
    for (let bay = 0; bay < 14; bay++) {
      const x = -90 + bay * 13.2;
      if (Math.abs(x + 56) < 16) continue;
      const tall = 3 + Math.floor(r() * 3) - (bay > 12 ? 1 : 0),
        broad = bay === 13 ? 3 : 5;
      for (let row = -broad; row <= broad; row++) {
        const n = Math.max(1, tall - (r() < 0.3 ? 1 : 0));
        // (what stands inside is not seen: only the outer rows are whole)
        for (let t = Math.abs(row) === broad ? 0 : Math.max(0, n - 2); t < n; t++)
          K.ink(this.BOXES[Math.floor(r() * 8)], KIND.paint).box(x, F + 1.4 + t * 2.6, row * 2.5, 12.4, 2.5, 2.4);
      }
    }
    K.ink(W, KIND.paint).cyl([98, F + 1.5, 0], [98, F + 14, 0], 0.4, 0.25, 6);
    return this.done(
      this.lights(
        [
          [98, F + 14.4, 0],
          [-51, F + 35, 0],
        ],
        [-51, F + 26.4, 16.8],
        [-106, F + 2, 0],
        1.5
      ),
      L
    );
  },
  /* a ferry: white, three decks of windows, boats in their davits: by night a street of lights */
  ferry() {
    const K = KIT,
      L = 124,
      B = 10.4,
      F = 7.4,
      W = 0xf2f1ea;
    K.open();
    this.shell(L, B, 5, F, 0x1f4f86, 0x7d2d26, { band: W, sheer: 1.4, fine: 0.66 });
    this.foam(L, B, 5, F, 1.2, { fine: 0.66 });
    for (let t = 0; t < 3; t++) {
      const x0 = -50 + t * 3,
        x1 = 38 - t * 5,
        z = 9.6 - t * 0.35,
        y = F + t * 3;
      K.ink(W, KIND.paint).box((x0 + x1) / 2, y + 1.5, 0, x1 - x0, 3, z * 2);
      this.ports(x0 + 3, x1 - 3, 25 - t * 2, y + 1.7, z, 1.5, 1.1, t + 1);
      // (the dark line of the deck's edge)
      K.ink(0x39424a, KIND.dark).box((x0 + x1) / 2, y + 3.02, 0, x1 - x0 + 1, 0.16, z * 2 + 0.8);
    }
    const y = F + 9.1;
    K.ink(W, KIND.paint).box(22, y + 1.4, 0, 9, 2.8, 22);
    K.ink(0x1a2430, KIND.glass, 0, 0.15).box(26.6, y + 1.7, 0, 0.12, 1.3, 20.5);
    K.ink(0x39424a, KIND.dark).box(22, y + 2.9, 0, 9.6, 0.2, 22.6);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const x = -30 + i * 11;
        K.ink(0xe0641e, KIND.paint).box(x, y + 1.4, s * 8.6, 7.4, 1.5, 2.4, [0.8, 0.3]);
        K.ink(0xe0641e, KIND.paint).box(x, y + 0.5, s * 8.6, 6, 0.6, 1.6);
        for (const q of [-2.6, 2.6]) K.ink(W, KIND.paint).box(x + q, y + 1.2, s * 7.1, 0.3, 2.6, 0.4);
      }
    K.ink(0xb5342a, KIND.paint).box(-18, y + 4, 0, 9, 8, 4.6, [1, 0.3]);
    K.ink(W, KIND.paint).box(-18, y + 5, 0, 8.6, 1.8, 4.7, [0.3, 0.1]);
    K.ink(0x1e1f21, KIND.dark).box(-18, y + 8.1, 0, 7.2, 0.5, 4.2);
    K.ink(W, KIND.paint).cyl([19, y + 3, 0], [18, y + 11, 0], 0.35, 0.2, 6);
    const l = this.lights(
      [
        [18, y + 11.4, 0],
        [-40, y + 6, 0],
      ],
      [22, y + 1, 11.4],
      [-62, F + 1.5, 0],
      1.5
    );
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) l.push({ p: [-42 + i * 17, F + 9.6, s * 9.4], c: 0xffd9a0, s: 1.1 });
    return this.done(l, L);
  },
  /* an icebreaker: a black hull, a tall orange house forward, a deck for a helicopter aft */
  icebreaker() {
    const K = KIT,
      L = 108,
      B = 12.4,
      F = 8.2,
      O = 0xcf4a1f,
      W = 0xf0eee4;
    K.open();
    this.shell(L, B, 7, F, 0x1d2024, 0x6c2a24, { sheer: 2.2, fine: 0.6, rake: 0.8 });
    this.foam(L, B, 7, F, 1, { fine: 0.6 });
    for (let t = 0; t < 4; t++) {
      const z = 10.6 - t * 0.7,
        x0 = -14 + t * 2,
        x1 = 27 - t * 2.5;
      K.ink(O, KIND.paint).box((x0 + x1) / 2, F + 1.5 + t * 3, 0, x1 - x0, 3, z * 2);
      this.ports(x0 + 3, x1 - 3, 9, F + 1.8 + t * 3, z, 0.9, 0.9, t + 5);
    }
    const y = F + 12;
    K.ink(O, KIND.paint).box(13, y + 1.6, 0, 11, 3.2, 25);
    K.ink(0x1a2430, KIND.glass, 0, 0.1).box(18.6, y + 1.9, 0, 0.12, 1.5, 23.5);
    K.ink(W, KIND.paint).box(13, y + 3.4, 0, 11.4, 0.4, 25.4);
    for (const s of [-1, 1]) {
      K.ink(O, KIND.paint).box(-9, y + 2, s * 4.6, 5, 7, 3.2, [0.5, 0.2]);
      K.ink(0x1e1f21, KIND.dark).box(-9, y + 5.6, s * 4.6, 4.2, 0.5, 2.9);
    }
    K.ink(W, KIND.paint).cyl([10, y + 3, 0], [9, y + 16, 0], 0.5, 0.25, 6);
    K.box(9.6, y + 9, 0, 0.5, 0.4, 7).box(9.4, y + 12.5, 0, 0.4, 0.3, 4);
    // the helicopter's deck, its ring; a crane to each side
    K.ink(0x3e4a44, KIND.dark).box(-42, F + 1.5, 0, 21, 0.4, 21);
    K.ink(W, KIND.paint).torus([-42, F + 1.75, 0], 'y', 6.5, 0.25, 22, 4);
    for (const z of [-1.6, 1.6]) K.box(-42, F + 1.8, z, 4.6, 0.08, 0.6);
    K.box(-42, F + 1.8, 0, 0.6, 0.08, 3.2);
    for (const s of [-1, 1]) {
      K.ink(0xe0a526, KIND.paint).cyl([-24, F, s * 8], [-24, F + 5, s * 8], 0.8, 0.6, 8);
      K.cyl([-24, F + 5, s * 8], [-37, F + 8, s * 8], 0.35, 0.25, 6);
    }
    return this.done(
      this.lights(
        [
          [48, F + 9, 0],
          [9, y + 16.4, 0],
        ],
        [13, y + 1, 12.9],
        [-53, F + 2, 0],
        1.4
      ),
      L
    );
  },
  /* a tug with a barge on a long line; the line and the barge are in her own frame */
  tug() {
    const K = KIT,
      L = 27,
      B = 4.4,
      F = 2.3,
      X = -104;
    K.open();
    const H = this.shell(L, B, 3, F, 0x1f2a30, 0x7a2a22, { sheer: 1.9, band: 0xc9a13a, deck: 0x6b4a36, bulwark: 0.7 });
    this.foam(L, B, 3, F, 1.6);
    for (let i = 0; i < 7; i++)
      for (const s of [-1, 1]) {
        const u = 0.2 + i * 0.09;
        K.ink(0x15161a, KIND.dark).torus(
          [lerp(-L / 2, L / 2, u), H.rail(u) * 0.62, s * (H.Z(u, 1) + 0.12)],
          'z',
          0.5,
          0.2,
          10,
          5
        );
      }
    K.ink(0xe9e5d8, KIND.paint).box(2.6, F + 1.3, 0, 9.5, 2.9, 5.6);
    this.ports(-0.6, 5.8, 4, F + 1.7, 2.82, 0.6, 0.6, 9);
    K.ink(0xb5342a, KIND.paint).box(3.6, F + 4, 0, 5, 2.6, 4.4, [0.3, 0.2]);
    K.ink(0x1a2430, KIND.glass, 0, 0.1)
      .box(6.0, F + 4.3, 0, 0.12, 1.2, 3.9)
      .box(3.7, F + 4.3, 0, 3.9, 1.2, 4.35);
    K.ink(0x1f2a30, KIND.paint).cyl([-1.4, F + 2.7, 0], [-1.7, F + 6.2, 0], 1, 0.9, 12);
    K.ink(0xc9a13a, KIND.paint).cyl([-1.55, F + 4.4, 0], [-1.6, F + 5.2, 0], 1.02, 0.99, 12);
    K.ink(0xe9e5d8, KIND.paint).cyl([2.4, F + 5.2, 0], [2.2, F + 10.5, 0], 0.16, 0.1, 6);
    K.ink(0x2a2d30, KIND.dark).cyl([-6, F, 0], [-6, F + 1.3, 0], 0.6, 0.6, 8);
    // the line: slack, its middle in the water
    const a = [-6, F + 1.1, 0],
      b = [X + 27, 2.8, 0],
      pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 4.6 * 4 * t * (1 - t) * 0.78, 0]);
    }
    K.ink(0x2a2522, KIND.rope).tube(pts, 0.09, 4);
    // the barge: a steel box with heaps of sand in it, its own lamps
    K.ink(0x7a3b2a, KIND.paint)
      .box(X, 0.6, 0, 52, 3.6, 13)
      .box(X + 27, 1.2, 0, 4, 2.4, 13);
    K.ink(0x33383b, KIND.dark).box(X, 2.5, 0, 52.4, 0.35, 13.4);
    const r = seeded(91);
    for (let i = 0; i < 3; i++) {
      const g = [];
      for (let q = 0; q <= 8; q++) {
        const row = [];
        for (let j = 0; j <= 8; j++) {
          const u = q / 4 - 1,
            v = j / 4 - 1;
          row.push([
            X - 15.5 + i * 15.5 + u * 8,
            2.5 + 3.1 * Math.max(0, 1 - Math.hypot(u, v)) * (0.9 + 0.2 * r()),
            v * 5.8,
          ]);
        }
        g.push(row);
      }
      K.ink(0xc2a56c, KIND.paint).skin(g, null, [0, 1, 0]);
    }
    K.ink(0xeef4f4, KIND.paint).box(X + 29.3, 0.1, 0, 1.2, 0.5, 12, [0.4, 0.2]);
    const l = this.lights(
      [
        [2.2, F + 10.7, 0],
        [2.3, F + 9.2, 0],
      ],
      [3.6, F + 3.4, 2.6],
      [-13, F + 1.4, 0],
      1
    );
    l.push({ p: [X + 26, 4, 6], c: this.GREEN, s: 0.9 }, { p: [X + 26, 4, -6], c: this.RED, s: 0.9 });
    l.push({ p: [X - 25, 4, 0], c: this.WHITE, s: 0.9 });
    return this.done(l, 190);
  },

  /* ---- small craft ---- */
  /* a sail between its corners, bellied by `k` m along `to`: foot a b, head d c. `torn` (a stream of numbers): rags */
  sail(a, b, c, d, k, to, n = 6, torn = null) {
    const g = [];
    for (let i = 0; i <= n; i++) {
      const row = [];
      for (let j = 0; j <= n; j++) {
        const s = j / n,
          t = i / n,
          f = k * 4 * s * (1 - s) * Math.sin(Math.PI * lerp(0.12, 0.95, t)),
          p = q => lerp(lerp(a[q], b[q], s), lerp(d[q], c[q], s), t) + to[q] * f;
        row.push([p(0), p(1), p(2)]);
      }
      g.push(row);
    }
    if (!torn) {
      KIT.skin(g, null, to);
      return;
    }
    // (cells gone, more of them towards the foot)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (torn() > 0.5 - 0.42 * (i / n)) KIT.quad(g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]);
  },
  /* a sailing yacht, heeled to the wind */
  yacht() {
    const K = KIT,
      L = 13.6,
      B = 2,
      F = 1.15,
      M = 18.5;
    K.open();
    this.shell(L, B, 1.1, F, 0xf3f2ec, 0x1f3f66, {
      sheer: 0.35,
      fine: 0.42,
      band: 0x1f3f66,
      deck: 0xb98e58,
      rake: 0.5,
    });
    this.foam(L, B, 1.1, F, 0.6, { fine: 0.42 });
    K.ink(0xf3f2ec, KIND.paint).box(0.3, F + 0.35, 0, 5.2, 0.75, 2.1, [0.5, 0.2]);
    K.ink(0x1a2430, KIND.glass, 0, 0.3).box(0.3, F + 0.36, 0, 4, 0.3, 2.02);
    K.ink(0x24506e, KIND.paint).box(-2.2, F + 1.2, 0, 1.4, 0.14, 2.2);
    K.ink(0xd9dcdd, KIND.paint).cyl([1.2, F, 0], [1.1, M, 0], 0.1, 0.06, 6);
    K.cyl([1.2, F + 1.2, 0], [-4.7, F + 1.45, 0.7], 0.07, 0.06, 6);
    K.ink(0xf7f5ee, KIND.paint);
    this.sail([1.1, F + 1.4, 0], [-4.6, F + 1.6, 0.7], [0.7, M - 0.3, 0.05], [1.1, M - 0.2, 0], 0.75, [0, 0, 1], 8);
    this.sail([6.6, F + 0.7, 0], [0.6, F + 1.2, 1.2], [1.2, M * 0.9, 0.05], [1.3, M * 0.9, 0], 0.9, [0, 0, 1], 8);
    // (a red stripe across the mainsail)
    K.ink(0xc23a2a, KIND.paint).quad(
      [1.0, M - 2.4, 0.16],
      [-0.6, M - 4.2, 0.36],
      [-0.4, M - 3.3, 0.3],
      [1.0, M - 1.5, 0.14]
    );
    K.ink(0x8d9397, KIND.rope);
    for (const p of [
      [6.9, F + 0.5, 0],
      [-6.6, F + 0.3, 0],
      [1.0, F, 1.9],
      [1.0, F, -1.9],
    ])
      K.cyl([1.1, M, 0], p, 0.02, 0.02, 4, false);
    // one at the helm, one on the weather rail
    for (const [x, z, c] of [
      [-4.2, -0.4, 0xc8452c],
      [-2.9, -1.2, 0xe0b22c],
    ]) {
      K.ink(c, KIND.paint).box(x, F + 0.75, z, 0.4, 0.75, 0.5, [0.05, 0.05]);
      K.ink(0xd9a27c, KIND.paint).box(x, F + 1.27, z, 0.24, 0.26, 0.24);
    }
    return this.done(
      [
        { p: [1.1, M + 0.2, 0], c: this.WHITE, s: 0.7 },
        { p: [6.6, F + 0.8, 0.2], c: this.GREEN, s: 0.6 },
        { p: [6.6, F + 0.8, -0.2], c: this.RED, s: 0.6 },
      ],
      L,
      { heel: 0.2 }
    );
  },
  /* a fisherman's open boat with a wheelhouse forward; three liveries */
  boat(k = 0) {
    const K = KIT,
      L = 8.8,
      B = 1.55,
      F = 0.95,
      C = [
        [0x2a6a9c, 0xf0ede2],
        [0xb5402c, 0xf0ede2],
        [0x3b7d52, 0xe9d9ae],
      ][k % 3];
    K.open();
    this.shell(L, B, 0.7, F, C[0], 0x5b2a24, { sheer: 0.6, fine: 0.5, band: 0xf0ede2, deck: 0x8a6a48, bulwark: 0.45 });
    K.ink(C[1], KIND.paint).box(1.3, F + 0.75, 0, 1.9, 1.9, 1.9, [0.12, 0.1]);
    K.ink(0x1a2430, KIND.glass, 0, 0.1)
      .box(2.2, F + 1.2, 0, 0.1, 0.55, 1.5)
      .box(1.35, F + 1.2, 0, 1.2, 0.5, 1.86);
    K.ink(C[0], KIND.paint).box(1.3, F + 1.76, 0, 2.2, 0.12, 2.1);
    K.ink(0xd9dcdd, KIND.paint).cyl([0.5, F + 1.7, 0], [0.4, F + 4.1, 0], 0.05, 0.03, 5);
    // a hauler, boxes, floats, the man himself in oilskins
    K.ink(0x6d7478, KIND.dark).cyl([-0.7, F + 0.2, 1.2], [-0.7, F + 0.2, 1.6], 0.3, 0.3, 10);
    K.ink(0x2a6fb0, KIND.paint).box(-2.6, F - 0.1, -0.6, 0.8, 0.5, 0.6);
    K.ink(0xd9b23a, KIND.paint).box(-2.6, F - 0.1, 0.15, 0.8, 0.5, 0.6);
    for (let i = 0; i < 4; i++) K.ink(0xe0641e, KIND.paint).box(-3.5, F, -0.7 + i * 0.4, 0.3, 0.3, 0.3);
    K.ink(0xe0a526, KIND.paint).box(-1.2, F + 0.45, 0.5, 0.42, 1.3, 0.55, [0.06, 0.06]);
    K.ink(0xd9a27c, KIND.paint).box(-1.2, F + 1.24, 0.5, 0.25, 0.28, 0.25);
    return this.done([{ p: [0.4, F + 4.3, 0], c: this.WHITE, s: 0.8 }], L);
  },
  /* a lifeboat: navy and orange, shut up tight, driving through it; a blue light that flashes */
  lifeboat() {
    const K = KIT,
      L = 17.2,
      B = 2.75,
      F = 1.75;
    K.open();
    this.shell(L, B, 1.3, F, 0x1d3a6e, 0xa32c22, { sheer: 0.9, fine: 0.5, band: 0xb5342a, deck: 0x8c9499 });
    this.foam(L, B, 1.3, F, 3, { fine: 0.5 });
    K.ink(0xe8651c, KIND.paint).box(-0.6, F + 0.85, 0, 8.4, 1.8, 4, [0.9, 0.4]);
    K.ink(0xe8651c, KIND.paint).box(-1.2, F + 2.4, 0, 4.6, 1.5, 3.1, [0.7, 0.3]);
    K.ink(0x1a2430, KIND.glass, 0, 0)
      .box(0.9, F + 2.5, 0, 0.5, 0.8, 2.6)
      .box(-1.2, F + 2.5, 0, 3, 0.7, 2.95);
    K.ink(0xf0ede2, KIND.paint).box(-0.6, F + 0.35, 0, 8.45, 0.22, 4.02);
    K.ink(0xd9dcdd, KIND.paint).cyl([-2.6, F + 3, 0], [-3.2, F + 6, 0], 0.12, 0.08, 6);
    K.box(-3, F + 4.8, 0, 1.4, 0.16, 0.4);
    return this.done(
      [
        { p: [-3.2, F + 6.2, 0], c: this.WHITE, s: 1 },
        { p: [-1.2, F + 3.7, 0], c: 0x3a78ff, s: 2.2, blink: 0.7 },
        { p: [0.4, F + 1.9, 1.9], c: this.GREEN, s: 0.8 },
        { p: [0.4, F + 1.9, -1.9], c: this.RED, s: 0.8 },
        { p: [1.4, F + 3.3, 0], c: this.WHITE, s: 1.6 },
      ],
      L
    );
  },

  /* ---- under sail ---- */
  /* a full-rigged ship, written. `torn`: a stream of numbers, and her sails are rags, her timbers bleached: the ghost's */
  rigged(torn) {
    const K = KIT,
      L = 64,
      B = 5.6,
      F = 4.6,
      or = (a, b) => (torn ? a : b),
      H = this.shell(L, B, 4.6, F, or(0x8fa39a, 0x1d2328), or(0x6f8078, 0x7c3d2c), {
        sheer: 2.1,
        stern: 2.6,
        fine: 0.6,
        band: or(0x9fb3a8, 0xf0ecdf),
        deck: 0xa98355,
        rake: 0.6,
      });
    if (!torn) this.foam(L, B, 4.6, F, 1, { fine: 0.6 });
    // the stern's cabin, its lights; a boat amidships
    K.ink(or(0x93a69c, 0x7a4d2c), KIND.paint).box(-25, H.rail(0.1) + 0.9, 0, 11, 2, 8, [0.3, 0.3]);
    for (let i = -2; i <= 2; i++)
      K.ink(0x1a2430, KIND.glass, 0, or(9, 0.1)).box(-32.05, F + 0.9, i * 1.5, 0.12, 1.1, 0.95);
    K.ink(or(0x9fb3a8, 0xe8e2d0), KIND.paint).box(4, F + 1.4, 0, 6, 1, 2.2, [0.6, 0.4]);
    const spar = or(0x8d9f96, 0x9a6a3a),
      cloth = or(0xc2d2c8, 0xf1e9d3),
      // the masts: where, how high, how broad their yards
      step = [
        [17, 37, 1],
        [0, 41, 1.06],
        [-17, 33, 0.82],
      ],
      tip = [L / 2 + 14, F + 8.4, 0];
    K.ink(spar, KIND.paint).cyl([L / 2 - 2, F + 2.2, 0], tip, 0.34, 0.16, 8);
    for (const [x, h, w] of step) {
      K.ink(spar, KIND.paint).cyl([x, F - 1, 0], [x - 1.1, h, 0], 0.42, 0.14, 8);
      const X = q => x - (q / h) * 1.1 + 0.55;
      let y = F + 5.2;
      for (let i = 0; i < 5 && y < h - 3; i++) {
        const u = i / 4,
          tall = lerp(8.2, 3.4, u) * w,
          foot = lerp(11, 5, u) * w,
          head = lerp(10, 4.2, u) * w,
          t = y + tall;
        // (the yard, and the sail that hangs from it, bellied forward)
        K.ink(spar, KIND.paint).cyl([X(t), t, -head], [X(t), t, head], 0.15, 0.15, 6);
        if (!torn || torn() > 0.16) {
          K.ink(cloth, KIND.paint);
          this.sail(
            [X(y), y + 0.3, -foot],
            [X(y), y + 0.3, foot],
            [X(t), t, head],
            [X(t), t, -head],
            tall * 0.24,
            [1, 0, 0],
            or(9, 6),
            torn
          );
        }
        y = t + 0.25;
      }
    }
    // the jibs on the stays of the bowsprit, the spanker aft
    K.ink(cloth, KIND.paint);
    for (const [a, b] of [
      [0.94, 0.86],
      [0.62, 0.68],
      [0.3, 0.5],
    ]) {
      const p = lerp(L / 2 - 1, tip[0], a),
        q = lerp(F + 2.6, tip[1], a);
      this.sail([p, q, 0], [p - 9, q + 1.2, 1.6], [17.4, 37 * b, 0.1], [17.5, 37 * b, 0], 1, [0, 0, 1], or(8, 6), torn);
    }
    this.sail([-18, F + 5, 0], [-30, F + 6, 1.5], [-27, 22, 1.2], [-18, 18.5, 0], 1.1, [0, 0, 1], or(8, 6), torn);
    K.ink(0x2a2522, KIND.rope);
    for (const [x, h] of step)
      for (const s of [-1, 1])
        for (const d of [-2.4, -0.8])
          K.cyl([x - 0.9, h * 0.8, 0], [x + d, F + 0.6, s * B * 0.96], 0.05, 0.05, 4, false);
    K.cyl([16, 36, 0], tip, 0.05, 0.05, 4, false).cyl([-1, 40, 0], [17, F + 8, 0], 0.05, 0.05, 4, false);
    return L;
  },
  tall() {
    KIT.open();
    const L = this.rigged(null);
    return this.done(
      [
        { p: [17, 38, 0], c: this.WHITE, s: 1 },
        { p: [15, 8, 5.7], c: this.GREEN, s: 0.9 },
        { p: [15, 8, -5.7], c: this.RED, s: 0.9 },
        { p: [-32.4, 9.6, 0], c: 0xffc070, s: 1.4 },
      ],
      L,
      { heel: 0.07 }
    );
  },

  /* ---- a carrier group, after the user's own Carrier Strike Group wallpaper (its js/models.js: buildCarrier,
     buildDestroyer), at ten times its scale: the carrier and her two escorts, sailing as one. Their outlines are its own ---- */
  /* an outline [[x, z] …] stood up from y0, h high: its walls and its top */
  prism(pts, y0, h, c) {
    const K = KIT,
      n = pts.length;
    K.ink(c, KIND.paint);
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[(i + 1) % n];
      K.quad([ax, y0, az], [bx, y0, bz], [bx, y0 + h, bz], [ax, y0 + h, az]);
    }
    const tris = THREE.ShapeUtils.triangulateShape(
      pts.map(p => new THREE.Vector2(p[0], p[1])),
      []
    );
    for (const [a, b, d] of tris) {
      const P = q => [pts[q][0], y0 + h, pts[q][1]];
      // (wound up, whichever way the outline goes)
      const f = KIT.face(P(a), P(b), P(d));
      if (f[1] >= 0) K.tri(P(a), P(b), P(d));
      else K.tri(P(a), P(d), P(b));
    }
  },
  /* a box whose top is drawn in to tx, tz of its breadth (as Carrier Strike Group's `taper`) */
  taper(w, h, d, c, x, y, z, tx = 1, tz = 1) {
    KIT.ink(c, KIND.paint).box(x, y, z, w, h, d, [(w / 2) * (1 - tx), (d / 2) * (1 - tz)]);
  },
  pole(a, b, r, c) {
    KIT.ink(c, KIND.dark).cyl(a, b, r, r, 4, false);
  },
  /* a jet parked on her deck, wings folded: a dart of grey */
  jet(x, y, z, a) {
    const K = KIT,
      G = 0x8a929a;
    K.at([x, y, z, a], () => {
      K.ink(G, KIND.paint).box(0, 0.12, 0, 1.6, 0.18, 0.2, [0.02, 0.03]);
      K.fan([
        [0.3, 0.13, 0],
        [-0.35, 0.13, 0.38],
        [-0.5, 0.13, 0.36],
        [-0.45, 0.13, 0],
        [-0.5, 0.13, -0.36],
        [-0.35, 0.13, -0.38],
      ]);
      K.ink(0x5f676f, KIND.paint).box(-0.65, 0.3, 0, 0.3, 0.3, 0.04, [0.08, 0]);
      K.ink(0x1a2430, KIND.glass, 0, 9).box(0.45, 0.24, 0, 0.3, 0.06, 0.12);
    });
  },
  carrier() {
    const K = KIT,
      HULL = 0x5c636b,
      HULL2 = 0x4c535a,
      DECK = 0x3a3e44,
      TRIM = 0x6a7179,
      Y = 2.3,
      S = 10,
      MARK = 0xd8d8d0,
      line = (x0, z0, x1, z1, w, c) => {
        const L = Math.hypot(x1 - x0, z1 - z0);
        K.at([(x0 + x1) / 2, Y + 0.006, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0)], () =>
          K.ink(c, KIND.paint).box(0, 0, 0, L, 0.01, w)
        );
      };
    K.open();
    K.at([0, 0, 0, 0, 0, 0, S], () => {
      this.prism(
        [
          [-15.4, 2.5],
          [9, 2.7],
          [15.3, 0.2],
          [15.3, -0.2],
          [9, -2.7],
          [-15.4, -2.5],
        ],
        -1.4,
        1.6,
        HULL2
      );
      this.prism(
        [
          [-15.6, 2.85],
          [9, 3.05],
          [15.6, 0.3],
          [15.6, -0.3],
          [9, -3.05],
          [-15.6, -2.85],
        ],
        0.2,
        0.8,
        HULL
      );
      this.prism(
        [
          [-16, 3.25],
          [9, 3.4],
          [14.2, 2.1],
          [16.5, 0.45],
          [16.5, -0.7],
          [14, -2.5],
          [4, -3.4],
          [-16, -3.3],
        ],
        1.0,
        1.0,
        HULL
      );
      this.prism(
        [
          [4.5, -3.3],
          [2.0, -4.05],
          [1.75, -5.25],
          [0, -5.3],
          [-9, -5.3],
          [-13.5, -5.1],
          [-15.6, -3.3],
        ],
        1.55,
        0.45,
        HULL
      );
      this.prism(
        [
          [-15.45, 2.55],
          [9, 2.75],
          [15.35, 0.22],
          [15.35, -0.22],
          [9, -2.75],
          [-15.45, -2.55],
        ],
        -0.05,
        0.14,
        0x2a2d31
      );
      this.prism(
        [
          [-16.3, 3.6],
          [-5.5, 3.75],
          [-5.5, 3.45],
          [-2.7, 3.45],
          [-2.7, 3.78],
          [4.1, 3.83],
          [4.1, 3.45],
          [6.9, 3.45],
          [6.9, 3.86],
          [9, 3.9],
          [14.5, 2.6],
          [16.8, 0.9],
          [16.8, -1.2],
          [14, -3.2],
          [6, -3.8],
          [2.0, -4.35],
          [1.75, -5.55],
          [0, -5.62],
          [-9, -5.6],
          [-13.5, -5.4],
          [-16.3, -3.6],
        ],
        2.0,
        0.3,
        DECK
      );
      // the angled deck's lines, the catapults, the foul line
      const a0 = [-15.6, -1.2],
        ad = [0.988, -0.156],
        at = (s, p) => [a0[0] + ad[0] * s - ad[1] * p, a0[1] + ad[1] * s + ad[0] * p];
      for (const p of [-1.35, 1.35]) line(...at(0, p), ...at(17, p), 0.08, MARK);
      for (let s = 0; s < 17; s += 1.4) line(...at(s, 0), ...at(s + 0.8, 0), 0.12, MARK);
      for (const cz of [-1.0, 1.2]) line(3.2, cz, 15.9, cz, 0.1, 0x22252a);
      line(-15.6, 2.45, 13, 2.45, 0.07, 0xd8b030);
      // her number on the bow
      K.ink(MARK, KIND.paint);
      for (const [x, z, w, d] of [
        [13.9, 0.0, 0.12, 1.1],
        [13.4, -0.35, 1.0, 0.12],
        [13.4, 0.35, 1.0, 0.12],
        [12.9, 0.0, 0.12, 1.1],
        [13.9, -1.0, 0.12, 0.6],
        [13.4, -0.75, 1.0, 0.12],
      ])
        K.box(x, Y + 0.007, z, w, 0.01, d);
      // the island
      K.at([1.5, Y, 3.05], () => {
        this.taper(4.4, 1.1, 1.15, HULL, 0, 0.55, 0, 0.97, 0.92);
        K.ink(TRIM, KIND.paint).box(0, 1.12, 0, 4.7, 0.06, 1.35);
        this.taper(3.8, 0.9, 1.05, HULL, -0.15, 1.6, 0, 0.96, 0.9);
        K.ink(0x1a2430, KIND.glass, 0, 0.3).box(-0.15, 1.82, 0, 3.7, 0.14, 1.07);
        K.ink(TRIM, KIND.paint).box(-0.15, 2.07, 0, 4.1, 0.06, 1.25);
        this.taper(2.1, 0.62, 1.2, HULL, 0.85, 2.4, 0, 1.06, 1.1);
        K.ink(0x1a2430, KIND.glass, 0, 0.1).box(0.85, 2.52, 0, 2.2, 0.2, 1.3);
        this.taper(1.4, 0.62, 1.15, HULL, -1.1, 2.4, 0, 1.08, 1.12);
        K.ink(0x1a2430, KIND.glass, 0, 0.1).box(-1.1, 2.52, 0, 1.5, 0.22, 1.25);
        this.taper(2.9, 0.4, 1.0, HULL, -0.1, 2.93, 0, 0.9, 0.85);
        K.ink(TRIM, KIND.paint).box(-0.1, 3.14, 0, 3.1, 0.05, 1.15);
        const mt = [0.1, 6.3, 0];
        for (const p of [
          [-0.5, 3.15, -0.35],
          [-0.5, 3.15, 0.35],
          [0.7, 3.15, 0],
        ])
          this.pole(p, mt, 0.05, 0x50565d);
        this.pole([0.1, 6.2, 0], [0.1, 8, 0], 0.05, 0x50565d);
        K.ink(TRIM, KIND.paint).box(0.1, 4.4, 0, 0.9, 0.05, 0.9).box(0.1, 5.4, 0, 0.7, 0.05, 0.7);
        K.ink(0x50565d, KIND.dark).box(0.1, 5.9, 0, 0.06, 0.06, 2).box(0.1, 6.5, 0, 0.06, 0.06, 1.4);
        K.ink(0x9aa1a8, KIND.paint).box(0.32, 7.35, 0, 0.1, 0.75, 0.75);
        K.ink(0x8d949b, KIND.paint).box(-1.48, 3.82, 0, 0.06, 0.45, 1.3);
        K.ink(0xdcdee0, KIND.paint);
        for (const [x, y, r] of [
          [1.3, 3.35, 0.24],
          [-0.9, 3.35, 0.2],
          [0.6, 4.6, 0.16],
        ])
          K.cyl([x, y - r, 0.35], [x, y + r, 0.35], r, r * 0.4, 8);
      });
      // the air wing on deck, parked along her starboard side and aft (the deck's top is `Y`: its lines, its number
      // and its jets once stood on it as thick again, 3 m in the air)
      for (let i = 0; i < 6; i++) this.jet(-12 + i * 1.5, Y, 2.9, 0.6);
      for (let i = 0; i < 3; i++) this.jet(10 + i * 1.6, Y, 2.2, -0.5);
      this.jet(13.5, Y, -1.0, 0);
    });
    this.foam(330, 32, 14, 23, 0.7);
    const T = Y * S;
    return this.done(
      [
        { p: [16, T + 80, 30.5], c: this.WHITE, s: 2 },
        { p: [23.5, T + 26, 23.5], c: this.RED, s: 1.6 },
        { p: [23.5, T + 26, 37.5], c: this.GREEN, s: 1.6 },
        { p: [-163, 21, 0], c: this.WHITE, s: 1.6 },
        { p: [16, T + 82, 30.5], c: this.RED, s: 1.8, blink: 1.2 },
      ],
      330,
      { escorts: true }
    );
  },
  destroyer() {
    const K = KIT,
      HULL = 0x646c75,
      HULL2 = 0x50575f,
      DECK = 0x474c52,
      TRIM = 0x737b84,
      S = 10;
    K.at([0, 0, 0, 0, 0, 0, S], () => {
      this.prism(
        [
          [-7.4, 0.95],
          [2, 1.1],
          [7.6, 0.02],
          [7.6, -0.02],
          [2, -1.1],
          [-7.4, -0.95],
        ],
        -0.7,
        1.0,
        HULL2
      );
      this.prism(
        [
          [-7.5, 1.12],
          [2.3, 1.28],
          [7.95, 0.05],
          [7.95, -0.05],
          [2.3, -1.28],
          [-7.5, -1.12],
        ],
        0.3,
        0.55,
        HULL
      );
      this.prism(
        [
          [-7.45, 1.1],
          [2.3, 1.26],
          [7.85, 0.05],
          [7.85, -0.05],
          [2.3, -1.26],
          [-7.45, -1.1],
        ],
        0.85,
        0.25,
        HULL
      );
      this.prism(
        [
          [-7.4, 1.06],
          [2.3, 1.22],
          [7.75, 0.05],
          [7.75, -0.05],
          [2.3, -1.22],
          [-7.4, -1.06],
        ],
        1.1,
        0.03,
        DECK
      );
      this.prism(
        [
          [-7.45, 0.97],
          [2, 1.12],
          [7.65, 0.04],
          [7.65, -0.04],
          [2, -1.12],
          [-7.45, -0.97],
        ],
        -0.05,
        0.12,
        0x2a2d31
      );
      this.taper(2.4, 1.0, 2.05, HULL, 1.5, 1.63, 0, 0.9, 0.82);
      this.taper(1.7, 0.72, 1.7, HULL, 1.65, 2.49, 0, 0.92, 0.85);
      K.ink(0x1a2430, KIND.glass, 0, 0.2).box(1.72, 2.62, 0, 1.66, 0.2, 1.66);
      this.taper(1.2, 0.35, 1.3, HULL, 1.5, 3.02, 0, 0.85, 0.8);
      this.taper(4.0, 1.0, 1.8, HULL, -1.4, 1.62, 0, 0.95, 0.84);
      for (const x of [-0.2, -2.3]) {
        this.taper(0.95, 1.0, 1.1, 0x5a6168, x, 2.6, 0, 0.8, 0.8);
        K.ink(0x1d1f22, KIND.dark).box(x - 0.12, 3.1, 0, 0.6, 0.06, 0.75);
      }
      this.taper(1.4, 0.9, 1.6, HULL, -3.6, 2.5, 0, 0.9, 0.85);
      // (the hangar up to the deckhouse: shorter, the block over them stood half on nothing, and a gap showed under it)
      this.taper(2.8, 1.05, 1.9, HULL, -4.8, 1.63, 0, 0.95, 0.9);
      const top = [0.8, 5.1, 0];
      // (the mast's after legs stand on the bridge's lower tier: they began a metre over it, in the air)
      for (const p of [
        [0.45, 2.13, -0.45],
        [0.45, 2.13, 0.45],
        [1.3, 3.2, 0],
      ])
        this.pole(p, top, 0.045, 0x50565d);
      this.pole([0.8, 5.0, 0], [0.8, 6.2, 0], 0.04, 0x50565d);
      K.ink(0x50565d, KIND.dark).box(0.8, 4.6, 0, 0.06, 0.06, 1.6).box(0.8, 5.25, 0, 0.06, 0.06, 1);
      K.ink(0x9aa1a8, KIND.paint).box(0.88, 6.2, 0, 0.08, 0.14, 0.7);
      // the gun forward
      K.ink(HULL, KIND.paint).box(5.2, 1.3, 0, 0.7, 0.35, 0.6, [0.15, 0.1]);
      K.ink(0x50565d, KIND.dark).cyl([5.5, 1.35, 0], [6.6, 1.38, 0], 0.04, 0.035, 5);
    });
    this.foam(160, 12.5, 7, 11, 1);
  },
  /* the carrier with her escorts on either quarter, one model */
  group() {
    const c = this.carrier(),
      K = KIT,
      lamps = [];
    for (const [x, z] of [
      [-420, -380],
      [-260, 420],
    ]) {
      K.open();
      K.at([x, 0, z], () => this.destroyer());
      const m = K.mesh(LAND.kitMat);
      m.castShadow = m.receiveShadow = false;
      c.group.add(m);
      lamps.push(
        { p: [x + 8, 64, z], c: this.WHITE, s: 1.6 },
        { p: [x + 18, 30, z - 12], c: this.RED, s: 1.3 },
        { p: [x + 18, 30, z + 12], c: this.GREEN, s: 1.3 },
        { p: [x - 75, 13, z], c: this.WHITE, s: 1.3 }
      );
    }
    c.lamps.push(...lamps);
    return c;
  },

  /* ---- an oil rig, after the platforms of the user's own Motherbase (its js/platform.js: the jacket, the derrick, the
     flare's boom), written here with the kit. Its frame: y = 0 the sea, the deck's middle over its origin ---- */
  // m: half the deck; the main deck's top; the boom's length; its rise, deg; the helicopter's deck (in the rig's frame)
  RIG: { HALF: 20, Y: 24, BOOM: 46, EL: 34, HELI: [-13, 39.8, 13] },
  /* a square lattice from a to b, w0 wide at a and w1 at b, in n bays */
  lattice(a, b, w0, w1, n, r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      L = Math.hypot(...d),
      ax = d.map(v => v / L),
      up = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      n1 = cr(ax, up).map((v, _, a) => v / Math.hypot(...a)),
      n2 = cr(ax, n1),
      C = [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ],
      at = (t, k) => {
        const w = lerp(w0, w1, t) / 2,
          [u, v] = C[k % 4];
        return [0, 1, 2].map(q => a[q] + d[q] * t + (n1[q] * u + n2[q] * v) * w);
      },
      K = KIT;
    for (let k = 0; k < 4; k++) K.cyl(at(0, k), at(1, k), r, r * 0.8, 5, false);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 4; k++) {
        const t0 = i / n,
          t1 = (i + 1) / n;
        K.cyl(
          (i + k) % 2 ? at(t0, k) : at(t0, k + 1),
          (i + k) % 2 ? at(t1, k + 1) : at(t1, k),
          r * 0.6,
          r * 0.6,
          4,
          false
        );
        K.cyl(at(t1, k), at(t1, k + 1), r * 0.6, r * 0.6, 4, false);
      }
  },
  /* where the flare burns, in the rig's frame (worked out from the boom) */
  get FLARE() {
    const R = this.RIG,
      e = R.EL * DEG,
      q = (Math.cos(e) * R.BOOM) / Math.SQRT2;
    return [R.HALF + q + 1.5, R.Y + Math.sin(e) * R.BOOM + 1, R.HALF + q + 1.5];
  },
  rig() {
    const K = KIT,
      { HALF: H, Y } = this.RIG,
      LEG = 0xd2a021,
      SPLASH = 0x4a4638,
      DECK = 0x7d838a,
      DARK = 0x3b4046,
      STEEL = 0x6c737b,
      RED = 0xb5412d,
      W = 0xd6d9d2,
      corner = [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ],
      r = seeded(613),
      bar = (a, b, w, c) => K.ink(c, KIND.paint).cyl(a, b, w, w, 6, false);
    K.open();
    // the jacket: four legs from the floor, dark with growth where the sea works them, a collar under the deck, braced
    const h = H - 3;
    for (const [sx, sz] of corner) {
      K.ink(LEG, KIND.paint).cyl([sx * h, -30, sz * h], [sx * h, Y, sz * h], 1.7, 1.5, 12, false);
      K.ink(SPLASH, KIND.dark).cyl([sx * h, -30, sz * h], [sx * h, 3, sz * h], 1.8, 1.8, 12, false);
      K.ink(DARK, KIND.dark).cyl([sx * h, Y - 0.85, sz * h], [sx * h, Y - 0.35, sz * h], 1.95, 1.95, 12);
    }
    for (let k = 0; k < 4; k++) {
      const [ax, az] = corner[k],
        [bx, bz] = corner[(k + 1) % 4],
        A = y => [ax * h, y, az * h],
        B = y => [bx * h, y, bz * h];
      for (const y of [6, Y - 3.5]) bar(A(y), B(y), 0.5, LEG);
      bar(A(6), B(Y - 3.5), 0.36, LEG);
      bar(B(6), A(Y - 3.5), 0.36, LEG);
      bar(A(-14), B(6), 0.36, SPLASH);
      bar(B(-14), A(6), 0.36, SPLASH);
    }
    // the decks: the main one, the cellar deck under it at the middle, edge beams and girders
    const slab = (w, d, y, x = 0, z = 0) => {
      K.ink(DECK, KIND.paint).box(x, y - 0.2, z, w, 0.4, d);
      K.ink(DARK, KIND.dark);
      for (const s of [-1, 1])
        K.box(x, y - 0.85, z + (s * d) / 2, w + 0.3, 1.3, 0.5).box(x + (s * w) / 2, y - 0.85, z, 0.5, 1.3, d + 0.3);
      K.ink(STEEL, KIND.dark);
      for (let i = 1; i < 5; i++) K.box(x, y - 0.9, z - d / 2 + (i * d) / 5, w, 1, 0.4);
    };
    slab(2 * H, 2 * H, Y);
    slab(2 * H - 6, 2 * H - 6, Y - 7);
    for (const s of [-1, 1])
      for (const y of [Y + 1.1, Y - 5.9]) {
        K.ink(0xdcae1e, KIND.paint)
          .box(0, y, s * H, 2 * H, 0.08, 0.08)
          .box(s * H, y, 0, 0.08, 0.08, 2 * H);
      }
    // the quarters: a block of four floors of windows, the helicopter's deck over it on its legs
    const qx = -10,
      qz = 9,
      qh = 12.4;
    K.ink(W, KIND.paint).box(qx, Y + qh / 2, qz, 17, qh, 15);
    K.ink(STEEL, KIND.dark).box(qx, Y + qh + 0.17, qz, 17.5, 0.35, 15.5);
    for (let f = 0; f < 4; f++) {
      const wy = Y + f * (qh / 4) + (qh / 4) * 0.58;
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++)
          K.ink(0x14202c, KIND.glass, 0, r()).box(qx - 7 + i * 2.33, wy, qz + s * 7.56, 1.3, 1, 0.12);
        for (let i = 0; i < 6; i++)
          K.ink(0x14202c, KIND.glass, 0, r()).box(qx + s * 8.56, wy, qz - 6 + i * 2.4, 0.12, 1, 1.3);
      }
    }
    // (the deck over the quarters, on its legs: `RIG.HELI`, where a helicopter comes down, js/wonders.js)
    const [hx, hy, hz] = this.RIG.HELI;
    K.ink(0x2c6a52, KIND.paint).cyl([hx, hy - 0.45, hz], [hx, hy, hz], 11, 11, 8);
    K.ink(DARK, KIND.dark).cyl([hx, hy - 0.6, hz], [hx, hy - 0.5, hz], 12.5, 12.5, 8);
    K.ink(0xf0eee4, KIND.paint).torus([hx, hy + 0.04, hz], 'y', 7.2, 0.3, 24, 4);
    for (const z of [-1.7, 1.7]) K.box(hx, hy + 0.06, hz + z, 4.8, 0.06, 0.7);
    K.box(hx, hy + 0.06, hz, 0.7, 0.06, 3.4);
    for (const [x, z] of [
      [-7, -5],
      [7, -5],
      [-7, 5],
      [7, 5],
    ])
      bar([qx + x, Y + qh, qz + z], [hx + x * 0.4, hy - 0.5, hz + z * 0.4], 0.3, STEEL);
    // the derrick, after Motherbase's: its floor on a substructure, the lattice tower, the crown, a cabin, the pipe rack
    const dx = 8,
      dz = -8,
      dw = 9,
      dh = 34;
    K.ink(STEEL, KIND.paint).box(dx, Y + 1.6, dz, dw + 2, 3.2, dw + 2);
    K.ink(DARK, KIND.dark).box(dx, Y + 3.35, dz, dw + 2.6, 0.3, dw + 2.6);
    K.ink(RED, KIND.paint);
    this.lattice([dx, Y + 3.5, dz], [dx, Y + 3.5 + dh, dz], dw, 2.2, 9, 0.2);
    K.ink(DARK, KIND.dark).box(dx, Y + 3.5 + dh, dz, 3.4, 0.3, 3.4);
    K.ink(STEEL, KIND.paint).box(dx, Y + 4.4 + dh, dz, 2, 1.6, 2);
    K.ink(DARK, KIND.dark).box(dx + 0.4, Y + 3.5 + dh * 0.62, dz, 3, 0.25, 3);
    K.ink(0xdcae1e, KIND.paint).box(dx, Y + 3.5 + dh * 0.35, dz, 1.3, 1.5, 1);
    K.ink(0xe2691c, KIND.paint).box(dx, Y + 3.5 + dh * 0.35 - 1.6, dz, 1.1, 1.9, 1.1);
    K.ink(W, KIND.paint).box(dx - (dw / 2 + 2.6), Y + 1.3, dz + 1.5, 4, 2.6, 3);
    for (let i = 0; i < 7; i++)
      K.ink(0x80503a, KIND.paint).cyl(
        [dx + dw / 2 + 2.2, Y + 0.3 + (i % 2) * 0.22, dz - 6 + i * 0.3],
        [dx + dw / 2 + 2.2, Y + 0.3 + (i % 2) * 0.22, dz + 6 + i * 0.3],
        0.11,
        0.11,
        5
      );
    // what stands on the deck between: tanks, a shed, boxes
    for (let i = 0; i < 9; i++) {
      const x = -16 + (i % 3) * 5.2 + r() * 1.5,
        z = -16 + Math.floor(i / 3) * 5.4 + r() * 1.5;
      K.ink([0x4d7f96, 0xb9bdb6, 0xb5552c, 0x6f8a5a][Math.floor(r() * 4)], KIND.paint);
      if (r() < 0.5) K.cyl([x, Y, z], [x, Y + 3.5 + r() * 2.5, z], 1.6, 1.6, 12);
      else K.box(x, Y + 1.6, z, 4.2, 3.2, 4.2);
    }
    // a crane on its pedestal at the corner over the supply boats' side
    {
      const x = 15,
        z = 13,
        e = [x - 24, Y + 17, z + 2];
      K.ink(0xdcae1e, KIND.paint)
        .cyl([x, Y, z], [x, Y + 8, z], 1.4, 1.2, 10)
        .box(x, Y + 9.4, z, 4, 2.8, 3.4);
      this.lattice([x, Y + 10, z], e, 1.6, 0.6, 7, 0.14);
      K.ink(0x23262a, KIND.rope).cyl(e, [e[0], Y + 7, e[2]], 0.08, 0.08, 4, false);
    }
    // the flare's boom: from a plinth at the corner, along the diagonal and up, its gas line, the tip
    const R = this.RIG,
      el = R.EL * DEG,
      c0 = [H - 1, Y, H - 1],
      f = this.FLARE,
      tip = [f[0] - 1.5, f[1] - 1, f[2] - 1.5];
    K.ink(STEEL, KIND.paint).box(c0[0] - 0.9, Y + 0.2, c0[2] - 0.9, 4.2, 3.4, 4.2);
    K.ink(RED, KIND.paint);
    this.lattice(c0, tip, 2.6, 1, Math.round(R.BOOM / 3.6), 0.14);
    bar(
      [c0[0] - 2, Y - 6, c0[2] - 2],
      [lerp(c0[0], tip[0], 0.3), lerp(Y, tip[1], 0.3), lerp(c0[2], tip[2], 0.3)],
      0.3,
      RED
    );
    K.ink(0x9ea4aa, KIND.paint).cyl(c0, [tip[0] + 1, tip[1] + Math.tan(el), tip[2] + 1], 0.2, 0.2, 6, false);
    K.ink(DARK, KIND.dark).cyl([tip[0] + 0.8, tip[1] + 0.5, tip[2] + 0.8], [f[0], f[1] - 0.3, f[2]], 0.34, 0.26, 8);
    const lamps = [
      { p: [dx, Y + 5.7 + dh, dz], c: this.RED, s: 2.4, blink: 2.4 },
      { p: [15, Y + 11, 13], c: this.RED, s: 1.6, blink: 2.4 },
      { p: [qx, Y + qh + 0.6, qz - 7.5], c: this.RED, s: 1.4, blink: 2.4 },
    ];
    for (let k = 1; k < 4; k++) lamps.push({ p: [dx, Y + 3.5 + (k / 4) * dh, dz + 2.6], c: this.WHITE, s: 1.4 });
    for (const [sx, sz] of corner)
      lamps.push(
        { p: [sx * (H - 1), Y + 5, sz * (H - 1)], c: 0xffd9a0, s: 2.2 },
        { p: [sx * (H - 4), Y - 4.5, sz * (H - 4)], c: 0xfff0d0, s: 1.6 }
      );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      lamps.push({ p: [hx + Math.cos(a) * 11.2, hy + 0.3, hz + Math.sin(a) * 11.2], c: 0x6dff9a, s: 1 });
    }
    const m = K.mesh(LAND.kitMat);
    m.castShadow = m.receiveShadow = false;
    return { mesh: m, lamps };
  },
  /* the flame of it: three tongues one in the other, burning of themselves */
  flame() {
    const K = KIT,
      n = 6;
    K.open();
    for (const [c, r, h, x] of [
      [0xff5a10, 2.6, 18, 2.8],
      [0xff9a20, 1.9, 13, 2],
      [0xffe08a, 1.1, 7.5, 1.1],
    ]) {
      K.ink(c, KIND.lamp);
      let p = [0, 0, 0],
        q = 0.45;
      for (let i = 1; i <= n; i++) {
        const t = i / n,
          e = [x * t * t * 2.2, h * t, 0],
          w = r * Math.sin(Math.PI * Math.pow(t * 0.92 + 0.08, 0.75)) + 0.03;
        K.cyl(p, e, q, i === n ? 0.02 : w, 8, false);
        p = e;
        q = w;
      }
    }
    const m = K.mesh(LAND.kitMat);
    m.castShadow = m.receiveShadow = false;
    return m;
  },
};
