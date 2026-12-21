'use strict';
/* ===== Harbours as they are seen =====
   js/world.js says where one is (`WORLD.port`: the pier, the way in, the village's houses); this builds it, in the
   kit's material, as a part of its island (js/land.js: built with it, let go with it).
   - **The pier**: a concrete head on piles, along which she lies, the arm to the shore, lamps, fenders, bollards, a
     shed, two lights at its ends (red and green), rubble moles on either side with the boats of the place behind them.
   - **The village**: timber houses in the north, plastered ones under tiles in the south, a church, boathouses on the
     shore. Their windows are the kit's glass: each has its own hour of being lit; street lamps are glows.
   - **What works** is there once, at the harbour she makes for (`stage`): the crane and its tub, the boxes it fills on
     the pier, the mooring lines. js/port.js moves them. All of it exists, hidden, from the start.
   - **The lee**: behind a pier the sea is quiet. `WAVE.lee` is a round place of calmer water, asked by what floats and
     by the sea's shader alike: that of the nearest harbour.
   The frame of a harbour (js/world.js): X along the shore, Z to the land, the origin in the middle of the pier's head. */
const HARBOUR = {
  DECK: 2.1, // m: the pier over the water
  HALF: 5, // half the head's breadth
  ARM: 3.4, // half the arm's
  LEE: { r0: 130, r1: 330, k: 0.74, FAR: 1600 }, // calm within r0, the open sea's beyond r1; how calm; asked within FAR m
  CRANE: { x: -5, z: -1.4, y: 6.2, reach: 8.4 }, // in the harbour's frame (x along her heading)
  BOXES: 48,
  SKIFFS: [
    [-41, 17, 0.2],
    [-30, 25, 1.7],
    [24, 15, -0.3],
    [38, 24, 1.3],
    [50, 18, 0.1],
  ],
  WALLS: {
    north: [0xb5382c, 0xd3a640, 0xefebdf, 0x40708c, 0xb5382c, 0x7d8d5c, 0xe6dfcb, 0x9b4a2e],
    south: [0xf4ebd7, 0xf1cda6, 0xe7b9a4, 0xcfe2dd, 0xf5e7ba, 0xffffff],
  },
  ROOFS: { north: [0x3a3e43, 0x5d4034, 0x4a5056], south: [0xb5593b, 0xa5623c, 0x955c40] },
  AWNINGS: [0x2f7a9a, 0xc23a2a, 0x3f8a5a, 0xe0a526, 0x2a5a9a, 0xd06a2a, 0x8a3a6a],
  CLOTHES: [0xf2efe6, 0x3a6a9a, 0xc23a2a, 0xe8c830, 0x6aa040, 0xe89aa0, 0x2b2d30],
  LIFT: 0.12, // m a street lies over the ground as it is drawn
  PAVE: 3, // m between a street's cross-sections
  SUNK: 1.8, // m at most a house stands into the slope it is on (the rest is its plinth)
  BLINK: 2, // s: a mast's light, on and off
  SPIN: 0.6, // rad/s: a windmill's sails
  FOLK: { N: 16, NEAR: 900, STOP: 0.04 }, // people about a village: how many, within what of her (m), how often one stops
  // smoke: within what of her (m), the share of chimneys lit in the warm … the cold, more at night, puffs a second a
  // chimney, the wind's speed it drifts at (m/s at a full wind)
  SMOKE: { NEAR: 1400, SHARE: [0.12, 0.6], NIGHT: 0.15, RATE: 1.2, DRIFT: 2.6 },
  COATS: [0x2f5a8a, 0xc23a2a, 0xe0a526, 0x3f7a4a, 0x6a4a8a, 0x2b2d30, 0xd8d2c2, 0x8a5a3a],
  geo: {},
  crane: null, // { group, jib, rope, tub, fish }
  lines: [],
  boxes: null,
  near: null, // the item (js/land.js) whose harbour the lee is
  _p: new V3(),
  _m: new THREE.Matrix4(),
  _c: new THREE.Color(),
  _w: { y: 0, nx: 0, ny: 1, nz: 0 },

  init(scene) {
    const K = KIT,
      mat = LAND.kitMat;
    this.geo.skiff = this.buildSkiff().geometry;
    this.geo.sails = this.buildSails().geometry;
    // ---- the crane: a pillar with its cabin, and all that turns on it
    const group = new THREE.Group();
    K.open();
    K.ink(0x3c4146, KIND.dark).cyl([0, 0, 0], [0, 0.5, 0], 1.25, 1.15, 14);
    K.ink(0xe0a526, KIND.paint).cyl([0, 0.5, 0], [0, 4.1, 0], 0.62, 0.52, 14);
    group.add(K.mesh(mat));
    K.open();
    K.ink(0xe0a526, KIND.paint).box(0.15, 4.75, 0, 1.9, 1.3, 1.5);
    K.ink(0x0c1418, KIND.glass, 0, 0.6)
      .box(1.12, 4.85, 0, 0.05, 0.75, 1.15)
      .box(0.35, 4.9, 0.76, 0.9, 0.65, 0.05)
      .box(0.35, 4.9, -0.76, 0.9, 0.65, 0.05);
    K.ink(0x3c4146, KIND.dark).box(-1.25, 4.6, 0, 1.1, 0.9, 1.3);
    const R = this.CRANE.reach,
      top = this.CRANE.y + 2.4;
    K.ink(0xe0a526, KIND.paint);
    for (const z of [0.34, -0.34]) K.cyl([0.4, 5.3, z], [R, top, z * 0.4], 0.11, 0.07, 6);
    for (let i = 1; i < 7; i++) {
      const t = i / 7,
        x = lerp(0.4, R, t),
        y = lerp(5.3, top, t);
      K.cyl([x, y, lerp(0.34, 0.14, t)], [x, y, -lerp(0.34, 0.14, t)], 0.05, 0.05, 4);
    }
    K.ink(0x555a5e, KIND.rope).tube(
      [
        [-1.0, 5.3, 0],
        [-0.4, top + 0.6, 0],
        [R, top, 0],
      ],
      0.035,
      4
    );
    const jib = K.mesh(mat);
    group.add(jib);
    K.open();
    K.ink(0x555a5e, KIND.rope).cyl([0, 0, 0], [0, 1, 0], 0.035, 0.035, 4, false);
    const rope = K.mesh(mat);
    K.open();
    // the tub: four sides and a floor, hung by two bails
    K.ink(0x2a6fb0, KIND.paint).box(0, -0.95, 0, 1.5, 0.08, 1.1);
    for (const s of [1, -1]) K.box(0, -0.6, s * 0.55, 1.5, 0.7, 0.07).box(s * 0.75, -0.6, 0, 0.07, 0.7, 1.1);
    K.ink(0x3c4146, KIND.dark);
    for (const s of [1, -1]) K.cyl([s * 0.7, -0.3, 0], [0, 0.35, 0], 0.03, 0.03, 4, false);
    const tub = K.mesh(mat);
    K.open();
    const rnd = seeded(0x70b);
    for (let i = 0; i < 34; i++)
      K.ink([0xb9c4c8, 0x9fb0b8, 0xd8dcd8, 0x8e9a92][i % 4], KIND.paint).at(
        [(rnd() - 0.5) * 1.1, -0.36 + rnd() * 0.16, (rnd() - 0.5) * 0.75, rnd() * TAU, (rnd() - 0.5) * 0.5],
        () => K.box(0, 0, 0, 0.46, 0.09, 0.13, [0.1, 0.03])
      );
    const fish = K.mesh(mat);
    tub.add(fish);
    group.add(rope, tub);
    this.crane = { group, jib, rope, tub, fish };
    // ---- the people about a village: a coat (a colour each) and the rest of them, two instances a person
    K.open();
    K.ink(0xffffff, KIND.paint).cyl([0, 0.82, 0], [0, 1.45, 0], 0.21, 0.17, 8);
    K.box(0, 1.12, 0.24, 0.1, 0.52, 0.1).box(0, 1.12, -0.24, 0.1, 0.52, 0.1);
    const coat = K.mesh(mat).geometry;
    K.open();
    K.ink(0x2b2d30, KIND.paint).box(0, 0.42, 0.09, 0.13, 0.84, 0.13).box(0, 0.42, -0.09, 0.13, 0.84, 0.13);
    K.ink(0xe0b894, KIND.paint).cyl([0, 1.45, 0], [0, 1.72, 0], 0.11, 0.1, 8);
    K.ink(0x3a3230, KIND.paint).cyl([0, 1.69, 0], [0, 1.8, 0], 0.12, 0.07, 8);
    const rest = K.mesh(mat).geometry,
      N = this.FOLK.N;
    this.folk = { coat: K.many(coat, mat, N), rest: K.many(rest, mat, N), who: [], at: null };
    for (const m of [this.folk.coat, this.folk.rest]) {
      m.count = 1;
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }
    for (let i = 0; i < N; i++) K.tint(this.folk.coat, i, this._c.setHex(this.COATS[i % this.COATS.length]));
    // ---- the boxes on the pier, each heaped with fish and ice
    K.open();
    K.ink(0xffffff, KIND.paint).box(0, 0.16, 0, 0.84, 0.32, 0.56, [-0.03, -0.03]);
    K.ink(0x9fb0b8, KIND.paint).box(0, 0.33, 0, 0.72, 0.08, 0.44, [0.14, 0.1]);
    const bx = (this.boxes = K.many(K.mesh(mat).geometry, mat, this.BOXES));
    for (let i = 0; i < this.BOXES; i++)
      K.tint(bx, i, this._c.setHex([0x5f9fd8, 0xf0cf68, 0xf2efe6][(i * 7 + (i >> 2)) % 3]));
    bx.count = 0;
    bx.frustumCulled = false;
    // ---- two lines, bow and stern
    for (let i = 0; i < 2; i++) {
      K.open();
      K.ink(0xc9b88e, KIND.rope).cyl([0, 0, 0], [0, 1, 0], 0.05, 0.05, 5, false);
      const m = K.mesh(mat);
      m.frustumCulled = false;
      m.visible = false;
      this.lines.push(m);
      scene.add(m);
    }
    for (const o of [group, bx]) {
      o.visible = false;
      scene.add(o);
    }
  },
  /* a windmill's four sails on their stock, turning about z */
  buildSails() {
    const K = KIT;
    K.open();
    K.ink(0x6b4a2e, KIND.paint).cyl([0, 0, 0], [0, 0, -0.8], 0.25, 0.25, 8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      K.ink(0x6b4a2e, KIND.paint).box(c * 4, s * 4, -0.8, Math.abs(c) * 8 + 0.15, Math.abs(s) * 8 + 0.15, 0.1);
      K.ink(0xece6d6, KIND.paint).quad(
        [c * 1.4 - s * 0.15, s * 1.4 + c * 0.15, -0.85],
        [c * 7.6 - s * 0.15, s * 7.6 + c * 0.15, -0.85],
        [c * 7.6 - s * 1.4, s * 7.6 + c * 1.4, -0.85],
        [c * 1.4 - s * 1.4, s * 1.4 + c * 1.4, -0.85]
      );
    }
    return K.mesh(LAND.kitMat);
  },
  /* an open boat, 5 m, y = 0 its waterline */
  buildSkiff() {
    const K = KIT,
      L = 5,
      half = t => 0.95 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.001, 1), 0.62)), 0.55) * (t < 0.04 ? 0.75 : 1);
    K.open();
    for (const s of [1, -1]) {
      const g = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12,
          x = -L / 2 + t * L,
          w = half(t),
          sheer = 0.5 + 0.35 * t * t;
        g.push([
          [x, -0.25, 0],
          [x, -0.2, s * w * 0.55],
          [x, 0.1, s * w * 0.9],
          [x, sheer, s * w],
        ]);
      }
      K.ink(0xf0ece0, KIND.paint).skin(g, null, [0, 0, s]);
      K.ink(0x2f6b8a, KIND.paint).tube(
        g.map(r => r[3]),
        0.045,
        5
      );
    }
    K.ink(0x8f6e48, KIND.paint);
    for (const x of [-1.3, 0, 1.2]) K.box(x, 0.3, 0, 0.28, 0.05, 1.5);
    K.box(0, -0.02, 0, 3.6, 0.04, 0.9);
    K.ink(0x23262a, KIND.dark).box(-2.6, 0.45, 0, 0.35, 0.75, 0.3);
    return K.mesh(LAND.kitMat);
  },

  /* ---- a house: walls, a gabled roof (or, in the south, a flat one behind a parapet), windows with white frames, a
     door, a chimney; its ridge along x, its door to -z, where its street is. And what it may have: a second storey, a
     wing behind, a porch, dormers, arches, an awning; a tavern's sign, a shop's window ---- */
  house(h, warm, rnd) {
    const K = KIT,
      { w, d } = h,
      H = h.h,
      flat = h.flat,
      up = flat ? 0 : d * (warm ? 0.24 : 0.46),
      walls = this.WALLS[warm ? 'south' : 'north'],
      roofs = this.ROOFS[warm ? 'south' : 'north'],
      wall = walls[Math.floor(h.tone * walls.length)],
      roof = roofs[Math.floor(rnd() * roofs.length)],
      trim = warm ? 0xf4f1e8 : 0xf1eee4,
      X = w / 2,
      Z = d / 2,
      e = 0.38;
    const drop = h.drop || 2;
    K.ink(0x8a867d, KIND.paint).box(0, 0.3 - drop / 2, 0, w + 0.15, drop, d + 0.15);
    K.ink(wall, KIND.paint).box(0, H / 2 + 0.25, 0, w, H, d);
    const y = H + 0.25;
    if (flat) {
      // a flat roof, a parapet round it, a stair's hut on it
      K.ink(trim, KIND.paint);
      for (const s of [1, -1])
        K.box(0, y + 0.3, s * (Z - 0.1), w, 0.6, 0.2).box(s * (X - 0.1), y + 0.3, 0, 0.2, 0.6, d);
      K.ink(wall, KIND.paint).box(X * 0.5, y + 0.9, Z * 0.3, 2.2, 1.8, 2);
    } else {
      for (const s of [1, -1]) K.tri([s * X, y, -Z], [s * X, y + up, 0], [s * X, y, Z]);
      K.ink(roof, KIND.paint);
      for (const s of [1, -1]) {
        const o = e * (up / Z);
        K.quad(
          [-X - e, y - o + 0.06, s * (Z + e)],
          [X + e, y - o + 0.06, s * (Z + e)],
          [X + e, y + up + 0.08, 0],
          [-X - e, y + up + 0.08, 0]
        );
      }
    }
    if (!warm) {
      // the white boards at the corners
      K.ink(trim, KIND.paint);
      for (const s of [1, -1]) for (const q of [1, -1]) K.box(s * X, H / 2 + 0.25, q * Z, 0.2, H, 0.2);
    }
    if (h.floors > 1) K.ink(trim, KIND.paint).box(0, H / 2 + 0.3, 0, w + 0.06, 0.16, d + 0.06);
    K.ink(0x8a5a48, KIND.paint).box(X * 0.45, y + up * 0.9 + (flat ? 0.6 : 0), Z * 0.2, 0.7, 1.5, 0.7);
    // ---- windows, a storey or two of them; the door to the street
    const n = Math.max(2, Math.round(w / 2.6)),
      rows = h.floors > 1 ? [H * 0.27 + 0.25, H * 0.75 + 0.25] : [H * 0.58 + 0.25],
      door = n >> 1,
      shop = h.kind === 'shop';
    for (const s of [1, -1])
      for (const [r, wy] of rows.entries())
        for (let i = 0; i < n; i++) {
          const x = lerp(-X + 1.2, X - 1.2, n > 1 ? i / (n - 1) : 0.5),
            front = s < 0 && r === 0;
          if (front && i === door) {
            K.ink(trim, KIND.paint).box(x, 1.3, s * (Z + 0.03), 1.2, 2.15, 0.06);
            K.ink(h.kind === 'tavern' ? 0x2f5a3a : 0x4a3326, KIND.paint).box(x, 1.25, s * (Z + 0.06), 0.95, 2.0, 0.06);
            continue;
          }
          // (a shop: one broad window beside its door; arches in the south: the ground floor's openings arched)
          if (front && shop) {
            if (Math.abs(i - door) !== 1) continue;
            K.ink(trim, KIND.paint).box(x, 1.45, s * (Z + 0.03), 2.4, 1.9, 0.06);
            K.ink(0x0c1418, KIND.glass, 0, 1.2).box(x, 1.45, s * (Z + 0.06), 2.15, 1.65, 0.06);
            continue;
          }
          if (front && h.arch) {
            K.ink(0x2b2622, KIND.dark).box(x, 1.25, s * (Z + 0.02), 1.5, 2.1, 0.06);
            K.fan([
              [x - 0.75, 2.3, s * (Z + 0.02)],
              [x, 2.75, s * (Z + 0.02)],
              [x + 0.75, 2.3, s * (Z + 0.02)],
            ]);
            continue;
          }
          K.ink(trim, KIND.paint).box(x, wy, s * (Z + 0.03), 1.15, 1.25, 0.06);
          K.ink(0x0c1418, KIND.glass, 0, lerp(0.1, 1.5, rnd())).box(x, wy, s * (Z + 0.06), 0.9, 1.0, 0.06);
          if (warm && rnd() < 0.5)
            // shutters
            K.ink([0x3f7a5a, 0x3a6a9a, 0x9a5a3a][Math.floor(h.tone * 3)], KIND.paint)
              .box(x - 0.78, wy, s * (Z + 0.05), 0.4, 1.2, 0.05)
              .box(x + 0.78, wy, s * (Z + 0.05), 0.4, 1.2, 0.05);
        }
    if (!flat)
      for (const s of [1, -1])
        K.ink(0x0c1418, KIND.glass, 0, lerp(0.2, 1.6, rnd())).box(s * (X + 0.05), y + up * 0.3, 0, 0.06, 0.8, 0.8);
    // ---- a wing behind, at one end, its ridge across
    if (h.wing) {
      const ww = w * 0.42,
        wd = d * 0.75,
        wh = H * (h.floors > 1 ? 0.55 : 0.85),
        cx = h.wing * (X - ww / 2),
        cz = Z + wd / 2 - 0.2,
        wu = ww * 0.42;
      K.ink(0x8a867d, KIND.paint).box(cx, 0.3 - drop / 2, cz, ww + 0.15, drop, wd);
      K.ink(wall, KIND.paint).box(cx, wh / 2 + 0.25, cz, ww, wh, wd);
      const wy = wh + 0.25;
      for (const s of [1, -1])
        K.tri(
          [cx - ww / 2, wy, cz + s * (wd / 2)],
          [cx, wy + wu, cz + s * (wd / 2)],
          [cx + ww / 2, wy, cz + s * (wd / 2)]
        );
      K.ink(roof, KIND.paint);
      for (const s of [1, -1])
        K.quad(
          [cx + s * (ww / 2 + 0.3), wy - 0.12, cz - wd / 2],
          [cx + s * (ww / 2 + 0.3), wy - 0.12, cz + wd / 2 + 0.3],
          [cx, wy + wu + 0.06, cz + wd / 2 + 0.3],
          [cx, wy + wu + 0.06, cz - wd / 2]
        );
      K.ink(0x0c1418, KIND.glass, 0, lerp(0.1, 1.5, rnd())).box(
        cx,
        wh * 0.55 + 0.25,
        cz + wd / 2 + 0.03,
        0.9,
        1.0,
        0.06
      );
    }
    // ---- a porch at the door (the north): a step, two posts, a little roof
    if (h.porch) {
      const x = lerp(-X + 1.2, X - 1.2, n > 1 ? door / (n - 1) : 0.5);
      K.ink(0x7d6a52, KIND.paint).box(x, 0.12, -Z - 0.8, 2.2, 0.24, 1.6);
      K.ink(trim, KIND.paint);
      for (const s of [1, -1]) K.box(x + s * 1.0, 1.3, -Z - 1.5, 0.12, 2.3, 0.12);
      K.ink(roof, KIND.paint).quad(
        [x - 1.25, 2.5, -Z - 1.75],
        [x + 1.25, 2.5, -Z - 1.75],
        [x + 1.25, 2.9, -Z],
        [x - 1.25, 2.9, -Z]
      );
    }
    // ---- dormers on the street's side of the roof
    for (let i = 0; i < (h.dormers || 0); i++) {
      const x = h.dormers > 1 ? (i ? 1 : -1) * X * 0.45 : 0,
        z0 = -Z * 0.45,
        yy = y + up * 0.45;
      K.ink(wall, KIND.paint).box(x, yy + 0.5, z0, 1.4, 1.0, 1.2);
      for (const s of [1, -1])
        K.tri([x - 0.75, yy + 1.0, z0 - 0.6], [x, yy + 1.5, z0 - 0.6], [x + 0.75, yy + 1.0, z0 - 0.6]).tri(
          [x - 0.75, yy + 1.0, z0 + 0.6],
          [x + 0.75, yy + 1.0, z0 + 0.6],
          [x, yy + 1.5, z0 + 0.6]
        );
      K.ink(roof, KIND.paint)
        .quad(
          [x - 0.85, yy + 0.95, z0 - 0.7],
          [x, yy + 1.58, z0 - 0.7],
          [x, yy + 1.58, z0 + 0.7],
          [x - 0.85, yy + 0.95, z0 + 0.7]
        )
        .quad(
          [x + 0.85, yy + 0.95, z0 + 0.7],
          [x, yy + 1.58, z0 + 0.7],
          [x, yy + 1.58, z0 - 0.7],
          [x + 0.85, yy + 0.95, z0 - 0.7]
        );
      K.ink(0x0c1418, KIND.glass, 0, lerp(0.1, 1.5, rnd())).box(x, yy + 0.55, z0 - 0.62, 0.7, 0.6, 0.05);
    }
    // ---- an awning over the door (the south, and every shop): stripes of a colour and white
    if (h.awning >= 0 || shop) {
      const x = lerp(-X + 1.2, X - 1.2, n > 1 ? door / (n - 1) : 0.5),
        c = this.AWNINGS[Math.floor(((h.awning >= 0 ? h.awning : h.tone) * 7) % this.AWNINGS.length)],
        half = shop ? Math.min(X - 0.3, 3.4) : 1.3;
      for (let k = 0, m = Math.round(half * 2.5); k < m; k++) {
        const a = x - half + (k / m) * 2 * half,
          b = x - half + ((k + 1) / m) * 2 * half;
        K.ink(k % 2 ? 0xf2efe6 : c, KIND.paint).quad(
          [a, 2.45, -Z - 1.3],
          [b, 2.45, -Z - 1.3],
          [b, 2.95, -Z],
          [a, 2.95, -Z]
        );
      }
    }
    // ---- a tavern: its sign on a bracket by the door, a lamp over it, barrels
    if (h.kind === 'tavern') {
      const x = lerp(-X + 1.2, X - 1.2, n > 1 ? door / (n - 1) : 0.5) + 1.4;
      K.ink(0x23262a, KIND.dark).box(x, 3.0, -Z - 0.5, 0.06, 0.06, 1.0);
      K.ink(0x2f5a3a, KIND.paint).box(x, 2.45, -Z - 0.9, 0.08, 0.9, 1.1);
      K.ink(0xd9b566, KIND.paint).box(x, 2.45, -Z - 0.9, 0.1, 0.7, 0.9);
      K.ink(0x6b4a2e, KIND.paint);
      for (const s of [-1, 1])
        K.cyl([x + s * 0.4 - 3.2, 0, -Z - 0.7], [x + s * 0.4 - 3.2, 0.9, -Z - 0.7], 0.33, 0.33, 8);
    }
  },
  church(h, warm) {
    const K = KIT;
    const drop = h.drop || 2;
    K.ink(0x8a867d, KIND.paint).box(0, 0.3 - drop / 2, 0, 13.3, drop, 7.3);
    K.ink(0xf4f1e8, KIND.paint).box(0, 2.7, 0, 13, 5, 7);
    for (const s of [1, -1]) K.tri([s * 6.5, 5.2, -3.5], [s * 6.5, 9, 0], [s * 6.5, 5.2, 3.5]);
    K.ink(warm ? 0xb5593b : 0x3a3e43, KIND.paint);
    for (const s of [1, -1]) K.quad([-6.8, 5, s * 3.8], [6.8, 5, s * 3.8], [6.8, 9.1, 0], [-6.8, 9.1, 0]);
    // the tower at the end towards the sea, its spire, a cross
    K.ink(0xf4f1e8, KIND.paint).box(-7.6, 5.2, 0, 3.4, 11, 3.4);
    K.ink(warm ? 0xb5593b : 0x3a3e43, KIND.paint);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4,
        b = a + TAU / 4,
        r = 2.6;
      K.tri(
        [-7.6 + Math.cos(a) * r, 10.7, Math.sin(a) * r],
        [-7.6 + Math.cos(b) * r, 10.7, Math.sin(b) * r],
        [-7.6, warm ? 13.5 : 17.5, 0]
      );
    }
    const t = warm ? 13.4 : 17.4;
    K.ink(0xd9b566, KIND.paint)
      .box(-7.6, t + 0.7, 0, 0.1, 1.5, 0.1)
      .box(-7.6, t + 0.95, 0, 0.1, 0.1, 0.8);
    for (const s of [1, -1])
      for (const x of [-3.5, 0, 3.5]) K.ink(0x0c1418, KIND.glass, 0, 0.5).box(x, 3.1, s * 3.53, 0.9, 2.4, 0.06);
    K.ink(0x0c1418, KIND.glass, 0, 0.4).box(-9.33, 7.6, 0, 0.06, 1.3, 0.9);
    K.ink(0x4a3326, KIND.paint).box(-9.33, 1.4, 0, 0.08, 2.4, 1.4);
  },

  /* ---- what is round the houses, in a thing's own frame (x along it, z away from its street) ---- */
  thing(t, warm, cold, rnd, lamp) {
    const K = KIT;
    switch (t.kind) {
      case 'garden': {
        const X = t.w / 2,
          Z = t.d / 2;
        K.ink(0x5a4430, KIND.paint).box(0, 0.05, 0, t.w - 0.4, 0.2, t.d - 0.4);
        for (let i = 0, n = Math.max(2, Math.round(t.d / 1.1)); i < n; i++) {
          const z = lerp(-Z + 0.7, Z - 0.7, n > 1 ? i / (n - 1) : 0.5);
          K.ink(i % 3 === 2 ? [0xd8352c, 0xe8b830, 0xe85a9a][i % 3] : 0x4f8a3c, KIND.paint).box(
            0,
            0.32,
            z,
            t.w - 1.2,
            0.35,
            0.45
          );
        }
        if (t.fence) {
          K.ink(warm ? 0xe9e4d6 : 0xf1eee4, KIND.paint);
          for (const [a, b] of [
            [
              [-X, -Z],
              [X, -Z],
            ],
            [
              [X, -Z],
              [X, Z],
            ],
            [
              [X, Z],
              [-X, Z],
            ],
            [
              [-X, Z],
              [-X, -Z],
            ],
          ]) {
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            for (let k = 0, m = Math.ceil(len / 1.6); k <= m; k++)
              K.box(lerp(a[0], b[0], k / m), 0.5, lerp(a[1], b[1], k / m), 0.1, 1.0, 0.1);
            for (const yy of [0.4, 0.85])
              K.box(
                (a[0] + b[0]) / 2,
                yy,
                (a[1] + b[1]) / 2,
                Math.abs(b[0] - a[0]) + 0.08,
                0.07,
                Math.abs(b[1] - a[1]) + 0.08
              );
          }
        }
        break;
      }
      case 'shed':
        K.ink(0x8a867d, KIND.paint).box(0, -0.6, 0, 2.7, 1.4, 2.3);
        K.ink(warm ? 0xe7d9b9 : [0x9b4a2e, 0x7d6a52, 0x5f6e74][Math.floor(rnd() * 3)], KIND.paint).box(
          0,
          1.05,
          0,
          2.6,
          2.1,
          2.2
        );
        K.ink(0x4b4e52, KIND.paint).quad([-1.5, 2.0, 1.35], [1.5, 2.0, 1.35], [1.5, 2.4, -1.35], [-1.5, 2.4, -1.35]);
        K.ink(0x3a2e26, KIND.dark).box(0, 0.95, -1.12, 1.0, 1.8, 0.05);
        break;
      case 'wood':
        K.ink(0x7a5636, KIND.paint).box(0, 0.6, 0, 2.6, 1.2, 0.8, [0.2, 0.2]);
        K.ink(0xc09a6a, KIND.paint).box(0, 0.6, -0.41, 2.5, 1.1, 0.04);
        K.ink(0x4b4e52, KIND.paint).quad(
          [-1.45, 1.35, 0.55],
          [1.45, 1.35, 0.55],
          [1.45, 1.55, -0.55],
          [-1.45, 1.55, -0.55]
        );
        break;
      case 'wash': {
        K.ink(0x8b8478, KIND.paint);
        for (const s of [-1, 1]) K.box(s * 2.6, 1.0, 0, 0.1, 2.0, 0.1).box(s * 2.6, 1.95, 0, 0.1, 0.1, 0.8);
        K.ink(0xdedad0, KIND.rope).tube(
          [
            [-2.6, 1.95, 0],
            [0, 1.8, 0],
            [2.6, 1.95, 0],
          ],
          0.012,
          3
        );
        for (let i = 0; i < t.n; i++) {
          const x = lerp(-2.1, 2.1, t.n > 1 ? i / (t.n - 1) : 0.5),
            w2 = 0.3 + rnd() * 0.35,
            h2 = 0.5 + rnd() * 0.5,
            top = 1.85 - 0.15 * (1 - (x / 2.6) ** 2);
          K.ink(this.CLOTHES[Math.floor(rnd() * this.CLOTHES.length)], KIND.paint).quad(
            [x - w2, top, 0],
            [x + w2, top, 0],
            [x + w2, top - h2, 0.02],
            [x - w2, top - h2, 0.02]
          );
        }
        break;
      }
      case 'tree': {
        const s = t.s;
        if (warm) {
          // a palm: a leaning trunk and its fronds
          K.ink(0x8a6a48, KIND.paint).tube(
            [
              [0, 0, 0],
              [0.4 * s, 3 * s, 0],
              [1.0 * s, 6 * s, 0],
            ],
            0.18 * s,
            6
          );
          K.ink(0x3f7a36, KIND.paint);
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2,
              c = [1.0 * s, 6 * s, 0];
            K.fan([
              c,
              [c[0] + Math.cos(a + 0.2) * 1.2 * s, c[1] + 0.2 * s, c[2] + Math.sin(a + 0.2) * 1.2 * s],
              [c[0] + Math.cos(a) * 2.6 * s, c[1] - 0.9 * s, c[2] + Math.sin(a) * 2.6 * s],
              [c[0] + Math.cos(a - 0.2) * 1.2 * s, c[1] + 0.2 * s, c[2] + Math.sin(a - 0.2) * 1.2 * s],
            ]);
          }
        } else if (cold) {
          K.ink(0x5a4030, KIND.paint).cyl([0, 0, 0], [0, 1.2 * s, 0], 0.18 * s, 0.14 * s, 6);
          K.ink(0x2f5a3a, KIND.paint);
          for (const [y0, y1, r] of [
            [0.8, 3.4, 1.5],
            [2.2, 4.8, 1.1],
            [3.6, 6.0, 0.7],
          ])
            K.cyl([0, y0 * s, 0], [0, y1 * s, 0], r * s, 0.05, 8);
        } else {
          K.ink(0x5a4030, KIND.paint).cyl([0, 0, 0], [0, 2.4 * s, 0], 0.2 * s, 0.15 * s, 6);
          K.ink([0x4f7f3a, 0x5d8a40, 0x45733a][Math.floor(rnd() * 3)], KIND.paint)
            .cyl([0, 1.8 * s, 0], [0, 3.6 * s, 0], 0.4 * s, 2.0 * s, 9)
            .cyl([0, 3.6 * s, 0], [0, 5.2 * s, 0], 2.0 * s, 0.3 * s, 9);
        }
        break;
      }
      case 'lamp':
        K.ink(0x3c4146, KIND.dark).cyl([0, 0, 0], [0, 4.2, 0], 0.08, 0.06, 6, false);
        K.cyl([0, 4.2, 0], [0.6, 4.35, 0], 0.05, 0.05, 5);
        lamp([0.65, 4.25, 0], 0xffd9a0, 1.8);
        break;
      case 'loft': {
        // a net loft: tall, narrow, black or red tar, its gable and doors to the sea, nets drying on its side
        K.ink(0x8a867d, KIND.paint).box(0, -0.6, 0, 5.4, 1.6, 8.2);
        K.ink(cold ? 0x2b2d30 : 0x8a3a2c, KIND.paint).box(0, 2.6, 0, 5.2, 5.2, 8);
        for (const s of [1, -1]) K.tri([-2.6, 5.2, s * 4], [0, 7.4, s * 4], [2.6, 5.2, s * 4]);
        K.ink(0x3a3e43, KIND.paint);
        for (const s of [1, -1]) K.quad([s * 2.95, 4.95, -4.2], [s * 2.95, 4.95, 4.2], [0, 7.5, 4.2], [0, 7.5, -4.2]);
        K.ink(0xe9e4d6, KIND.paint).box(0, 1.5, -4.03, 2.6, 3.0, 0.06).box(0, 5.6, -4.03, 1.2, 1.0, 0.06);
        K.ink(0x2f4a3a, KIND.rope);
        for (let i = 0; i < 4; i++)
          K.quad(
            [2.65, 4.4, -3 + i * 1.6],
            [2.65, 4.4, -1.8 + i * 1.6],
            [2.65, 0.6, -2 + i * 1.6],
            [2.65, 0.8, -3.2 + i * 1.6]
          );
        break;
      }
      case 'rack': {
        // a rack of fish drying, as on the northern shores: poles, rails, the fish hung in rows
        K.ink(0x6b5a46, KIND.paint);
        for (const x of [-2.5, 0, 2.5])
          for (const s of [1, -1]) K.cyl([x, 0, s * 0.9], [x, 3.2, s * 0.2], 0.07, 0.06, 5);
        for (const yy of [2.0, 2.9]) K.box(0, yy, 0, 5.4, 0.08, 0.08);
        K.ink(0x9a9080, KIND.paint);
        for (const yy of [2.0, 2.9]) for (let x = -2.4; x <= 2.4; x += 0.3) K.box(x, yy - 0.42, 0, 0.12, 0.75, 0.05);
        break;
      }
      case 'stall': {
        const c = this.AWNINGS[Math.floor(t.tone * this.AWNINGS.length)];
        K.ink(0x6b5a46, KIND.paint);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.box(sx * 1.6, 1.1, sz * 1.1, 0.08, 2.2, 0.08);
        K.box(0, 0.8, 0, 3.0, 0.08, 1.8);
        for (let k = 0; k < 6; k++)
          K.ink(k % 2 ? 0xf2efe6 : c, KIND.paint).quad(
            [-1.8 + k * 0.6, 2.25, -1.4],
            [-1.2 + k * 0.6, 2.25, -1.4],
            [-1.2 + k * 0.6, 2.55, 1.4],
            [-1.8 + k * 0.6, 2.55, 1.4]
          );
        for (let k = 0; k < 8; k++)
          K.ink([0xe8731c, 0xd8352c, 0xe8c830, 0x6aa040, 0x9fb0b8][k % 5], KIND.paint).box(
            -1.2 + (k % 4) * 0.8,
            0.95,
            -0.4 + (k >> 2) * 0.8,
            0.6,
            0.22,
            0.5
          );
        break;
      }
    }
  },
  /* ---- the one thing a harbour has of its own ---- */
  mark(m, warm, lamp, out) {
    const K = KIT;
    if (m.kind === 'windmill') {
      K.ink(0x8a867d, KIND.paint).box(0, -0.8, 0, 6.5, 2, 6.5);
      K.ink(warm ? 0xf4f1e8 : 0xd8d2c2, KIND.paint).cyl([0, 0, 0], [0, 10, 0], 3.0, 2.1, 12);
      K.ink(warm ? 0x6b4a2e : 0x3a3e43, KIND.paint).cyl([0, 10, 0], [0, 12.6, 0], 2.4, 0.2, 12);
      K.ink(0x3a2e26, KIND.dark).box(0, 1.2, -2.95, 1.1, 2.2, 0.1);
      K.ink(0x0c1418, KIND.glass, 0, 0.6).box(0, 6, -2.5, 0.7, 0.9, 0.1);
      // (the sails turn: a mesh of their own, `geo.sails`, put there by `raise`)
      out.sails = [0, 10.4, -2.4];
    } else if (m.kind === 'chimney') {
      // a cannery: a long shed under a saw-toothed roof, its chimney
      K.ink(0x8a867d, KIND.paint).box(0, -0.8, 0, 22.4, 2, 12.4);
      K.ink(warm ? 0xe7d9b9 : 0x9b5a3e, KIND.paint).box(0, 2.5, 0, 22, 5, 12);
      K.ink(0x5b6268, KIND.paint);
      for (let i = 0; i < 4; i++) {
        const x = -11 + i * 5.5;
        K.quad([x, 5, -6], [x, 5, 6], [x + 5.5, 7.2, 6], [x + 5.5, 7.2, -6]);
        K.ink(0x0c1418, KIND.glass, 0, 0.5).quad(
          [x + 5.5, 5, 6],
          [x + 5.5, 5, -6],
          [x + 5.5, 7.2, -6],
          [x + 5.5, 7.2, 6]
        );
        K.ink(0x5b6268, KIND.paint);
      }
      K.ink(0x9b4a36, KIND.paint).cyl([13, -1, 0], [13, 24, 0], 1.3, 0.8, 12);
      K.ink(0x3a3230, KIND.dark).cyl([13, 24, 0], [13, 24.8, 0], 0.95, 0.95, 12);
      out.stack = [13, 25.2, 0];
      K.ink(0xe9e4d6, KIND.paint).box(-4, 1.8, -6.03, 4, 3.6, 0.06);
      lamp([-4, 4.1, -6.4], 0xffd9a0, 2);
    } else if (m.kind === 'mast') {
      // a wireless mast: a lattice, guyed, a red light on top that blinks
      const H = 34;
      K.ink(0x8a867d, KIND.paint).box(0, -0.5, 0, 3, 1.4, 3);
      K.ink(0xc23a2a, KIND.paint);
      for (const [a, b] of [
        [0, H * 0.5],
        [H * 0.5, H],
      ])
        for (let i = 0; i < 3; i++) {
          const q = (i / 3) * Math.PI * 2,
            r0 = lerp(0.9, 0.35, a / H),
            r1 = lerp(0.9, 0.35, b / H);
          K.cyl([Math.cos(q) * r0, a, Math.sin(q) * r0], [Math.cos(q) * r1, b, Math.sin(q) * r1], 0.07, 0.06, 4);
        }
      K.ink(0xf2efe6, KIND.paint);
      for (let y = 2; y < H; y += 2.5)
        for (let i = 0; i < 3; i++) {
          const q = (i / 3) * Math.PI * 2,
            q2 = ((i + 1) / 3) * Math.PI * 2,
            rr = lerp(0.9, 0.35, y / H),
            r2 = lerp(0.9, 0.35, (y + 2.5) / H);
          K.cyl(
            [Math.cos(q) * rr, y, Math.sin(q) * rr],
            [Math.cos(q2) * r2, y + 2.5, Math.sin(q2) * r2],
            0.03,
            0.03,
            3,
            false
          );
        }
      K.ink(0x8b8478, KIND.rope);
      for (let i = 0; i < 3; i++) {
        const q = (i / 3) * Math.PI * 2 + 0.5;
        K.tube(
          [
            [0, H * 0.7, 0],
            [Math.cos(q) * 16, 0, Math.sin(q) * 16],
          ],
          0.02,
          3
        );
      }
      K.ink(0x2b2d30, KIND.dark).box(4, 1.3, 0, 3.4, 2.6, 2.6);
      lamp([0, H + 0.3, 0], 0xff2a1a, 2.4, true);
    } else if (m.kind === 'yard') {
      // a boatyard: a slip into the water, a boat on it in her cradle, a shed, a derrick
      K.ink(0x6d675e, KIND.paint).box(0, -0.3, 0, 5, 0.6, 26);
      K.ink(0x4b3d30, KIND.dark);
      for (let z = -12; z <= 12; z += 2) K.box(0, 0.05, z, 4.6, 0.12, 0.25);
      K.ink(0x4b3d30, KIND.dark);
      for (const z of [-3, 1, 5]) K.box(0, 0.6, z, 3, 1.0, 0.5);
      K.ink(0x2f6b8a, KIND.paint).cyl([0, 1.9, -5], [0, 1.9, 7], 0.6, 1.4, 10);
      K.ink(0xc8a058, KIND.paint).box(0, 1.6, 1, 2.6, 0.8, 10);
      K.ink(warm ? 0xe7d9b9 : 0x7d6a52, KIND.paint).box(7, 2.5, 6, 6, 5, 9);
      for (const s of [1, -1]) K.tri([4, 5, 6 + s * 4.5], [7, 7.2, 6 + s * 4.5], [10, 5, 6 + s * 4.5]);
      K.ink(0x3a3e43, KIND.paint);
      for (const s of [1, -1]) K.quad([7 + s * 3.3, 4.8, 1.3], [7 + s * 3.3, 4.8, 10.7], [7, 7.3, 10.7], [7, 7.3, 1.3]);
      K.ink(0x6b5a46, KIND.paint)
        .cyl([-3.2, 0, 4], [-1.2, 8, 2], 0.12, 0.1, 5)
        .cyl([-3.2, 0, 0], [-1.2, 8, 2], 0.12, 0.1, 5);
    }
  },
  /* a whole harbour: one mesh (written a piece at a time: a generator); its lamps: [{ p (its frame), c, s, blink }];
     `grid`: its island's, what the ground is drawn as → { mesh, lamps, landed (boats drawn up), sails, smoke } */
  *build(p, grid) {
    const K = KIT,
      Y = this.DECK,
      W = WORLD.PORT.HEAD / 2,
      warm = p.temp > WORLD.VILLAGE.WARM,
      cold = p.temp < WORLD.VILLAGE.COLD,
      rnd = WORLD.stream(p.f.id, 54, 3),
      lamps = [],
      out = { landed: [], sails: null, smoke: [] },
      ground = (u, v) => {
        const [x, z] = WORLD.inPort(p, u, v);
        return LAND.height(grid, x, z);
      },
      lamp = (q, c, s, blink) => {
        K.ink(c, KIND.lamp).box(q[0], q[1], q[2], 0.3, 0.2, 0.3);
        lamps.push({ p: new V3(...q), c: new THREE.Color(c), s, blink: !!blink });
      },
      post = (u, v, y) => {
        K.ink(0x3c4146, KIND.dark).cyl([u, y, v], [u, y + 5, v], 0.09, 0.06, 6, false);
        K.cyl([u, y + 5, v], [u + 0.7, y + 5.15, v], 0.05, 0.05, 5);
        lamp([u + 0.75, y + 5.05, v], 0xffd9a0, 2.2);
      },
      // (a quad laid flat, its face up whatever order it is given in)
      flat = (a, b, c, d) => {
        const ux = b[0] - a[0],
          uz = b[2] - a[2],
          vx = c[0] - a[0],
          vz = c[2] - a[2];
        if (uz * vx - ux * vz < 0) K.quad(a, d, c, b);
        else K.quad(a, b, c, d);
      },
      // (a thing's frame on the ground: how low and how high the ground is under its corners)
      under = (u, v, turn, w, d) => {
        const c = Math.cos(turn),
          s = Math.sin(turn);
        let lo = ground(u, v),
          hi = lo;
        for (const [x, z] of [
          [w / 2, d / 2],
          [-w / 2, d / 2],
          [w / 2, -d / 2],
          [-w / 2, -d / 2],
        ]) {
          const g = ground(u + x * c + z * s, v - x * s + z * c);
          lo = Math.min(lo, g);
          hi = Math.max(hi, g);
        }
        return [lo, hi];
      };
    K.open();
    // ---- the head and its piles
    K.ink(0xa39d92, KIND.paint).box(0, Y - 0.35, 0, 2 * W, 0.7, 2 * this.HALF);
    K.ink(0x6d675e, KIND.paint).box(0, Y - 0.5, -this.HALF - 0.1, 2 * W, 0.55, 0.3);
    K.ink(0x4b3d30, KIND.dark);
    for (let u = -W + 2; u <= W - 2; u += 7.5)
      for (const v of [-4.2, 4.2]) K.cyl([u, ground(u, v) - 1, v], [u, Y - 0.6, v], 0.3, 0.3, 7, false);
    for (let u = -W + 4; u <= W - 4; u += 6) {
      K.ink(0x15161a, KIND.dark).torus([u, 0.95, -this.HALF - 0.32], 'z', 0.5, 0.2, 12, 6);
      if (u % 12 < 6) {
        K.ink(0x2a2d30, KIND.dark).cyl([u, Y, -4.3], [u, Y + 0.45, -4.3], 0.17, 0.2, 8);
        K.cyl([u, Y + 0.45, -4.3], [u, Y + 0.6, -4.3], 0.3, 0.26, 8);
      }
    }
    // ---- the arm to the shore, as far in as the ground comes up to it, where the road begins
    let end = p.D;
    while (end < p.D + 60 && ground(0, end) < Y - 0.1) end += 3;
    end += 4;
    K.ink(0x99938a, KIND.paint).box(0, Y - 0.3, (this.HALF + end) / 2, 2 * this.ARM, 0.6, end - this.HALF);
    K.ink(0x4b3d30, KIND.dark);
    for (let v = 12; v < p.D; v += 9)
      for (const u of [-2.8, 2.8]) K.cyl([u, ground(u, v) - 1, v], [u, Y - 0.5, v], 0.26, 0.26, 7, false);
    // a rail on the arm, lamps along it and on the head
    K.ink(0xd8d4c8, KIND.paint);
    for (const s of [1, -1]) {
      K.tube(
        [
          [s * 3.2, Y + 1, this.HALF + 2],
          [s * 3.2, Y + 1, end - 8],
        ],
        0.04,
        4
      );
      for (let v = this.HALF + 2; v < end - 7; v += 4)
        K.cyl([s * 3.2, Y, v], [s * 3.2, Y + 1, v], 0.035, 0.035, 4, false);
    }
    for (let v = 16; v < end - 6; v += 26) post(-2.9, v, Y);
    for (const u of [-26, 8, 27]) post(u, 4.2, Y);
    // the lights at its ends: red and green, on white pillars
    for (const s of [1, -1]) {
      K.ink(s > 0 ? 0x2f8a55 : 0xb73a2e, KIND.paint).cyl(
        [s * (W - 1), Y, 3.6],
        [s * (W - 1), Y + 3.2, 3.6],
        0.42,
        0.34,
        10
      );
      lamp([s * (W - 1), Y + 3.4, 3.6], s > 0 ? 0x28ff70 : 0xff3020, 2.4);
    }
    // ---- the shed on the head: boards, a tin roof, big doors, a lamp over them
    K.at([20, Y, 1.9], () => {
      K.ink(warm ? 0xcfe2dd : 0x9b4a2e, KIND.paint).box(0, 1.8, 0, 15, 3.6, 5.6);
      for (const s of [1, -1]) K.tri([s * 7.5, 3.6, -2.8], [s * 7.5, 5.1, 0], [s * 7.5, 3.6, 2.8]);
      K.ink(0x5b6268, KIND.paint);
      for (const s of [1, -1]) K.quad([-7.8, 3.45, s * 3.1], [7.8, 3.45, s * 3.1], [7.8, 5.18, 0], [-7.8, 5.18, 0]);
      K.ink(0xefebdf, KIND.paint).box(-3.4, 1.45, -2.82, 3, 2.9, 0.08).box(2.6, 1.45, -2.82, 3, 2.9, 0.08);
      K.ink(0x0c1418, KIND.glass, 0, 0.2).box(6.2, 2.1, -2.83, 1, 1, 0.06).box(-7.53, 2.1, 0, 0.06, 1, 1.4);
      lamp([-0.4, 3.35, -3.1], 0xffd9a0, 2);
    });
    // boxes stacked beside it, empty
    for (let i = 0; i < 16; i++)
      K.ink([0x2a6fb0, 0xd9b23a, 0xdedad0][i % 3], KIND.paint).box(
        29.5 + (i >> 3) * 0.95,
        Y + 0.16 + (i % 8) * 0.31,
        0.4 + ((i * 5) % 2) * 0.05,
        0.82,
        0.28,
        0.54
      );
    yield;
    // ---- the moles: rubble from the shore out towards the head's ends, and so a basin between
    for (const s of [1, -1]) {
      yield;
      for (let i = 0; i < 46; i++) {
        const t = i / 45,
          u = s * (W + 46 - 38 * t * t) + (rnd() - 0.5) * 4,
          v = lerp(p.D + 8, 2, t) + (rnd() - 0.5) * 3,
          g = Math.max(ground(u, v), -7),
          big = 1.9 + rnd() * 1.6;
        for (let y = Math.min(g, 0.2); y < 1.5; y += 1.9)
          K.ink([0x7f7b72, 0x6f6c65, 0x8d887d][Math.floor(rnd() * 3)], KIND.paint).at(
            [u + (rnd() - 0.5) * 2.5, y, v + (rnd() - 0.5) * 2, rnd() * TAU, rnd() * 0.7, rnd() * 0.7],
            () => K.box(0, 0, 0, big * 1.5, big, big * 1.2, [0.3, 0.3])
          );
      }
    }
    // ---- boathouses on the shore
    for (const u of [-58, -47, 33, 46]) {
      let v = p.D - 6;
      while (v < p.D + 40 && ground(u, v) < 0.9) v += 2;
      if (ground(u, v + 5) > 5) continue;
      K.at([u, Math.max(0.9, ground(u, v)), v + 3], () => {
        K.ink(0x4b3d30, KIND.dark).box(0, -0.8, -5, 3.4, 0.2, 8);
        K.ink(rnd() < 0.6 ? 0x9b3327 : 0x7d6a52, KIND.paint).box(0, 1.2, 0, 5, 3, 7);
        for (const s of [1, -1]) K.tri([-2.5, 2.7, s * 3.5], [0, 4.5, s * 3.5], [2.5, 2.7, s * 3.5]);
        K.ink(0x3a3e43, KIND.paint);
        for (const s of [1, -1]) K.quad([s * 2.9, 2.45, -3.9], [s * 2.9, 2.45, 3.9], [0, 4.6, 3.9], [0, 4.6, -3.9]);
        K.ink(0x2a2522, KIND.dark).box(0, 1.0, -3.52, 3.4, 2.5, 0.08);
      });
    }
    yield;
    // ---- the streets, laid on the ground as it is drawn, and the square
    const pave = warm ? [0xd6caac, 0xc9bb9a] : cold ? [0x8a8377, 0x7f786d] : [0x968e80, 0x8b8476],
      LIFT = this.LIFT;
    for (const s of p.streets || []) {
      const pts = [];
      for (let i = 0; i < s.pts.length - 1; i++) {
        const [a, b] = [s.pts[i], s.pts[i + 1]],
          n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / this.PAVE));
        for (let k = 0; k < n; k++) pts.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
      }
      pts.push(s.pts[s.pts.length - 1]);
      let prev = null;
      K.ink(s.kind === 'lane' ? pave[1] : pave[0], KIND.paint);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          nu = -(b[1] - a[1]) / l,
          nv = (b[0] - a[0]) / l,
          cross = [-1, 0, 1].map(k => {
            const u = pts[i][0] + nu * k * (s.w / 2),
              v = pts[i][1] + nv * k * (s.w / 2);
            return [u, ground(u, v) + LIFT, v];
          });
        if (prev) for (let k = 0; k < 2; k++) flat(prev[k], prev[k + 1], cross[k + 1], cross[k]);
        prev = cross;
      }
    }
    if (p.square) {
      const q = p.square,
        n = 6;
      K.ink(pave[1], KIND.paint);
      const at = (i, j) => {
        const u = lerp(-q.a, q.a, i / n),
          v = q.v + lerp(-q.b, q.b, j / n);
        return [u, ground(u, v) + LIFT + 0.02, v];
      };
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) flat(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      // its well (the north) or fountain (the south)
      const y = ground(0, q.v);
      K.ink(0xb0a898, KIND.paint).cyl([0, y - 0.5, q.v], [0, y + 0.7, q.v], 1.5, 1.5, 14);
      K.ink(0x2a4a5a, KIND.glass, 0, 0).cyl([0, y + 0.55, q.v], [0, y + 0.72, q.v], 1.3, 1.3, 14);
      K.ink(0xb0a898, KIND.paint).cyl([0, y + 0.7, q.v], [0, y + (warm ? 2.0 : 1.6), q.v], 0.22, warm ? 0.4 : 0.22, 8);
      if (!warm) K.box(0, y + 2.4, q.v, 2.2, 0.12, 0.2).box(0, y + 2.0, q.v, 0.1, 0.8, 0.1);
    }
    yield;
    // ---- the village: its houses, on plinths as high as the ground falls away under them
    let n = 0;
    for (const h of p.houses) {
      const [lo, hi] = under(h.u, h.v, h.turn, h.w, h.d),
        y = lo + Math.min(hi - lo, this.SUNK) + 0.05;
      h.drop = y - lo + 1;
      K.at([h.u, y, h.v, h.turn], () => (h.kind === 'church' ? this.church(h, warm) : this.house(h, warm, rnd)));
      if (h.kind !== 'church') {
        // (its chimney's top, as `house` puts it)
        const up = h.flat ? 0 : h.d * (warm ? 0.24 : 0.46),
          cx = h.w * 0.225,
          cz = h.d * 0.1,
          c = Math.cos(h.turn),
          s = Math.sin(h.turn);
        out.smoke.push([
          h.u + cx * c + cz * s,
          y + h.h + 0.25 + up * 0.9 + (h.flat ? 0.6 : 0) + 0.8,
          h.v - cx * s + cz * c,
          0,
        ]);
      }
      if (++n % 6 === 0) yield;
    }
    for (const [i, t] of (p.things || []).entries()) {
      if (i % 24 === 23) yield;
      if (t.kind === 'boat') {
        out.landed.push(t);
        continue;
      }
      const y = t.kind === 'lamp' ? ground(t.u, t.v) : Math.min(...under(t.u, t.v, t.turn, 2, 2));
      K.at([t.u, y, t.v, t.turn], () => this.thing(t, warm, cold, rnd, lamp));
    }
    yield;
    if (p.mark) {
      const m = p.mark,
        y = m.kind === 'yard' ? m.y : Math.min(...under(m.u, m.v, m.turn, 6, 6));
      K.at([m.u, y, m.v, m.turn], () => this.mark(m, warm, lamp, out));
      out.mark = { m, y };
      if (out.stack) {
        const [ax, ay, az] = out.stack,
          c = Math.cos(m.turn),
          s = Math.sin(m.turn);
        out.smoke.push([m.u + ax * c + az * s, y + ay, m.v - ax * s + az * c, 1]);
      }
    }
    const mesh = K.mesh(LAND.kitMat);
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.geometry.computeBoundingSphere();
    this.put(mesh, p, 0, 0, 0);
    mesh.userData.own = true;
    return { mesh, lamps, ...out };
  },
  /* an object in a harbour's frame at (u, y, v), turned by `a` about its own height */
  put(o, p, u, y, v, a = 0) {
    const [x, z] = WORLD.inPort(p, u, v);
    o.position.set(x - ORIGIN.x, y, z - ORIGIN.z);
    o.rotation.y = Math.atan2(-p.X[1], p.X[0]) + a;
  },
  /* with its island: what js/land.js adds to the item; a generator, as the ground is. `grid`: the island's heights */
  *raise(it, grid) {
    const p = yield* WORLD.portJob(it.f);
    if (!p) return;
    yield;
    const b = yield* this.build(p, grid);
    it.port = p;
    it.grid = grid;
    it.smoke = b.smoke;
    it.lamps = b.lamps;
    it.harbour = b.mesh;
    it.extra.push(b.mesh);
    it.boats = [];
    for (const [u, v, a] of this.SKIFFS) {
      if (v > p.D - 12) continue;
      const m = LAND.kitMesh(this.geo.skiff);
      this.put(m, p, u, 0, v, a);
      it.boats.push(m);
      it.extra.push(m);
    }
    // boats drawn up on the beach, some of them keel up
    for (const t of b.landed) {
      const m = LAND.kitMesh(this.geo.skiff),
        [x, z] = WORLD.inPort(p, t.u, t.v);
      this.put(m, p, t.u, LAND.height(grid, x, z) + (t.up ? 0.85 : 0.3), t.v, t.turn);
      m.rotation.order = 'YXZ';
      if (t.up) m.rotation.x = Math.PI;
      it.extra.push(m);
    }
    it.sails = null;
    if (b.sails) {
      const { m, y } = b.mark,
        [ax, ay, az] = b.sails,
        c = Math.cos(m.turn),
        s = Math.sin(m.turn),
        sm = LAND.kitMesh(this.geo.sails);
      this.put(sm, p, m.u + ax * c + az * s, y + ay, m.v - ax * s + az * c, m.turn);
      it.sails = sm;
      it.extra.push(sm);
    }
  },
  /* ---- every step: the boats on the water, the lamps, where the sea is quiet ---- */
  update(dt = 0) {
    const on = LAND.lights,
      x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z;
    let best = null,
      bd = this.LEE.FAR;
    for (const it of LAND.items.values()) {
      if (!it.port || !it.mesh) continue;
      const d = Math.hypot(it.port.x - x, it.port.z - z);
      if (d < bd) {
        bd = d;
        best = it;
      }
      if (d > 3500) continue;
      if (on > 0.02) {
        it.harbour.updateMatrixWorld();
        // (from far off a village is a few lights; near, every lamp)
        const step = d > 1500 ? 3 : 1;
        for (let i = 0; i < it.lamps.length; i += step) {
          const l = it.lamps[i];
          // (a mast's warning light: a second on, a second off)
          if (l.blink && T % this.BLINK > this.BLINK / 2) continue;
          LAND.glow(it.harbour.localToWorld(this._p.copy(l.p)), l.c, l.s, on * 0.85, 0.0045);
        }
      }
      if (it.sails) it.sails.rotation.z = -T * this.SPIN;
      if (d < 700)
        for (const m of it.boats) {
          const w = waveAt(m.position.x, m.position.z, this._w);
          m.position.y = w.y;
          m.rotation.x = w.nz * 0.8;
          m.rotation.z = -w.nx * 0.8;
        }
    }
    this.near = best;
    this.life(dt, best, bd);
    const L = WAVE.lee;
    if (best) {
      const [lx, lz] = WORLD.inPort(best.port, 0, 25);
      L.x = lx - ORIGIN.x;
      L.z = lz - ORIGIN.z;
      L.r0 = this.LEE.r0;
      L.r1 = this.LEE.r1;
      L.k = this.LEE.k;
      // (two of the pier's lamps light what is round them)
      this.put(_hO, best.port, -18, this.DECK + 7, 3);
      LAND.kitU.lampA.value.copy(_hO.position);
      this.put(_hO, best.port, 16, this.DECK + 7, 0);
      LAND.kitU.lampB.value.copy(_hO.position);
    } else L.k = 0;
  },
  /* ---- some life about the harbour she is near: people walking its streets, smoke from its chimneys ---- */
  life(dt, it, d) {
    const F = this.folk,
      here = it && d < this.FOLK.NEAR && it.port.streets ? it : null;
    if (F.at !== here) {
      F.at = here;
      F.who = [];
      if (here) {
        const r = WORLD.stream(here.port.f.id, 55, 3),
          ss = here.port.streets;
        for (const s of ss) {
          s.cum = [0];
          for (let i = 1; i < s.pts.length; i++)
            s.cum.push(s.cum[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
        }
        for (let i = 0; i < this.FOLK.N; i++) {
          const s = ss[Math.floor(r() * ss.length)],
            len = s.cum[s.cum.length - 1];
          F.who.push({
            s,
            len,
            t: r() * len,
            dir: r() < 0.5 ? 1 : -1,
            v: lerp(0.8, 1.4, r()),
            side: (r() - 0.5) * (s.w - 1.4),
            rest: 0,
            ph: r() * 9,
          });
        }
      }
    }
    // (by night most are indoors)
    const n = here ? Math.round(F.who.length * lerp(1, 0.25, SKYB.night)) : 0;
    F.coat.visible = F.rest.visible = n > 0;
    if (n) {
      const p = here.port,
        m = this._m;
      for (let i = 0; i < n; i++) {
        const w = F.who[i],
          s = w.s;
        if (w.rest > 0) w.rest -= dt;
        else {
          w.t += w.dir * w.v * dt;
          if (w.t < 0 || w.t > w.len) {
            w.dir = -w.dir;
            w.t = clamp(w.t, 0, w.len);
          }
          // (now and then somebody stops for a word)
          if (Math.random() < dt * this.FOLK.STOP) w.rest = 2 + Math.random() * 6;
        }
        let k = 1;
        while (k < s.cum.length - 1 && s.cum[k] < w.t) k++;
        const a = s.pts[k - 1],
          b = s.pts[k],
          L = s.cum[k] - s.cum[k - 1] || 1,
          q = (w.t - s.cum[k - 1]) / L,
          du = (b[0] - a[0]) / L,
          dv = (b[1] - a[1]) / L,
          u = lerp(a[0], b[0], q) - dv * w.side,
          v = lerp(a[1], b[1], q) + du * w.side,
          [x, z] = WORLD.inPort(p, u, v),
          y =
            LAND.height(here.grid, x, z) + this.LIFT + (w.rest > 0 ? 0 : 0.04 * Math.abs(Math.sin(T * w.v * 4 + w.ph))),
          hx = (p.X[0] * du + p.Z[0] * dv) * w.dir,
          hz = (p.X[1] * du + p.Z[1] * dv) * w.dir;
        m.makeRotationY(Math.atan2(-hz, hx)).setPosition(x - ORIGIN.x, y, z - ORIGIN.z);
        F.coat.setMatrixAt(i, m);
        F.rest.setMatrixAt(i, m);
      }
      F.coat.count = F.rest.count = n;
      F.coat.instanceMatrix.needsUpdate = F.rest.instanceMatrix.needsUpdate = true;
    }
    // ---- smoke from the chimneys that are lit today (more of them the colder, and at night), and a cannery's stack
    const S = this.SMOKE;
    if (!it || d > S.NEAR || !it.smoke || !it.smoke.length) return;
    const p = it.port,
      share = lerp(S.SHARE[0], S.SHARE[1], smoothstep(0.4, -0.8, p.temp)) + S.NIGHT * SKYB.night,
      lit = (c, i) => c[3] === 1 || (((Math.sin(i * 12.9898 + p.x * 0.01) * 43758.5453) % 1) + 1) % 1 < share,
      many = it.smoke.reduce((a, c, i) => a + (lit(c, i) ? 1 : 0), 0),
      wx = Math.cos(WIND.dir) * WIND.k * S.DRIFT,
      wz = Math.sin(WIND.dir) * WIND.k * S.DRIFT;
    this.puff += dt * S.RATE * many;
    for (let g = 0; this.puff >= 1 && g < 8; g++) {
      this.puff -= 1;
      for (let k = 0; k < it.smoke.length; k++) {
        this.chim = (this.chim + 1) % it.smoke.length;
        const c = it.smoke[this.chim];
        if (!lit(c, this.chim)) continue;
        const big = c[3] === 1,
          [x, z] = WORLD.inPort(p, c[0], c[2]);
        FX.smoke.spawn(
          x - ORIGIN.x,
          c[1],
          z - ORIGIN.z,
          wx + (Math.random() - 0.5) * 0.3,
          big ? 1.3 : 0.6,
          wz + (Math.random() - 0.5) * 0.3,
          big ? 16 : 9,
          big ? 1.6 : 0.5,
          big ? 10 : 4.2,
          big ? 0.42 : 0.28
        );
        break;
      }
    }
    this.puff = Math.min(this.puff, 1);
  },
  puff: 0,
  chim: 0,
  rebase(dx, dz) {
    WAVE.lee.x -= dx;
    WAVE.lee.z -= dz;
    for (const o of [this.crane.group, this.boxes]) {
      o.position.x -= dx;
      o.position.z -= dz;
    }
  },
  /* ---- what works at a harbour: put there when she comes, taken away when she has gone ---- */
  stage(p) {
    const C = this.crane.group,
      on = !!p;
    C.visible = on;
    this.boxes.visible = on;
    this.boxes.count = 0;
    if (!on) return;
    this.put(C, p, this.CRANE.x * p.s, this.DECK, this.CRANE.z);
    this.put(this.boxes, p, 0, this.DECK, 0);
    const m = this._m;
    // (the boxes' places: rows behind the crane, three high, the first to be filled first)
    for (let i = 0; i < this.BOXES; i++) {
      const k = i % 16,
        u = this.CRANE.x * p.s - p.s * (6.6 + (k % 8) * 1.02),
        v = 1.2 + (k >> 3) * 0.8;
      m.makeRotationY(((i * 37) % 10) * 0.012 - 0.05).setPosition(u, (i >> 4) * 0.42, v);
      this.boxes.setMatrixAt(i, m);
    }
    this.boxes.instanceMatrix.needsUpdate = true;
    this.swing(p, 0, 0.2, false);
  },
  /* the crane: `turn` 0 over her hold … 1 over the boxes, the tub `down` 0 at the jib … 1 on the planks under it */
  swing(p, turn, down, full) {
    const { jib, rope, tub, fish } = this.crane,
      R = this.CRANE.reach,
      top = this.CRANE.y + 2.4,
      // over her hold: straight out to sea; over the boxes: back along the pier
      a = lerp(Math.PI / 2, Math.PI / 2 + p.s * 1.78, turn),
      // (above the pier's planks: down through her hatch, which lies lower, or on to them)
      low = turn < 0.5 ? -0.1 : 1.1,
      y = lerp(top - 1.4, low, down);
    jib.rotation.y = a;
    tub.position.set(Math.cos(a) * R, y, -Math.sin(a) * R);
    tub.rotation.y = a * 0.6;
    fish.visible = full;
    rope.position.set(tub.position.x, y + 0.35, tub.position.z);
    rope.scale.set(1, top - y - 0.35, 1);
  },
  /* her lines ashore: from her bow and her stern to the bollards; `k` 0: none … 1: made fast */
  moor(p, k) {
    const [b, s] = this.lines;
    b.visible = s.visible = k > 0.02;
    if (!b.visible) return;
    for (const [m, at, u] of [
      [b, [10.6, 4.0, 1.6], 20],
      [s, [-12.4, 2.6, 2.9], -22],
    ]) {
      const a = SHIP.local(_hA.set(...at), _hB),
        [x, z] = WORLD.inPort(p, u * p.s, -4.3),
        // (paid out as she comes, slack in the middle)
        e = [lerp(a.x, x - ORIGIN.x, k), lerp(a.y, this.DECK + 0.45, k), lerp(a.z, z - ORIGIN.z, k)];
      TRAWLER.between([a.x, a.y, a.z], e, this._m).decompose(m.position, m.quaternion, m.scale);
    }
  },
};
const _hA = new V3(),
  _hB = new V3(),
  _hO = new THREE.Object3D();
