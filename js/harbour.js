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
    // ---- the boxes on the pier, each heaped with fish and ice
    K.open();
    K.ink(0xffffff, KIND.paint).box(0, 0.16, 0, 0.84, 0.32, 0.56, [-0.03, -0.03]);
    K.ink(0x9fb0b8, KIND.paint).box(0, 0.33, 0, 0.72, 0.08, 0.44, [0.14, 0.1]);
    const bx = (this.boxes = new THREE.InstancedMesh(K.mesh(mat).geometry, mat, this.BOXES));
    for (let i = 0; i < this.BOXES; i++)
      bx.setColorAt(i, this._c.setHex([0x5f9fd8, 0xf0cf68, 0xf2efe6][(i * 7 + (i >> 2)) % 3]));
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

  /* ---- a house: walls, a gabled roof, windows with white frames, a door, a chimney; its ridge along x ---- */
  house(h, warm, rnd) {
    const K = KIT,
      { w, d } = h,
      H = h.h,
      up = d * (warm ? 0.24 : 0.46),
      walls = this.WALLS[warm ? 'south' : 'north'],
      roofs = this.ROOFS[warm ? 'south' : 'north'],
      wall = walls[Math.floor(h.tone * walls.length)],
      roof = roofs[Math.floor(rnd() * roofs.length)],
      X = w / 2,
      Z = d / 2,
      e = 0.38;
    K.ink(0x8a867d, KIND.paint).box(0, -0.7, 0, w + 0.15, 2, d + 0.15);
    K.ink(wall, KIND.paint).box(0, H / 2 + 0.25, 0, w, H, d);
    const y = H + 0.25;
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
    if (!warm) {
      // the white boards at the corners and along the gables
      K.ink(0xf1eee4, KIND.paint);
      for (const s of [1, -1]) for (const q of [1, -1]) K.box(s * X, H / 2 + 0.25, q * Z, 0.2, H, 0.2);
    }
    K.ink(0x8a5a48, KIND.paint).box(X * 0.45, y + up * 0.9, Z * 0.2, 0.7, 1.5, 0.7);
    const n = Math.max(2, Math.round(w / 2.6));
    for (const s of [1, -1])
      for (let i = 0; i < n; i++) {
        const x = lerp(-X + 1.2, X - 1.2, n > 1 ? i / (n - 1) : 0.5);
        // (one of them on the sea's side is the door)
        if (s < 0 && i === n >> 1) {
          K.ink(0xf1eee4, KIND.paint).box(x, 1.3, s * (Z + 0.03), 1.2, 2.15, 0.06);
          K.ink(0x4a3326, KIND.paint).box(x, 1.25, s * (Z + 0.06), 0.95, 2.0, 0.06);
          continue;
        }
        K.ink(0xf1eee4, KIND.paint).box(x, H * 0.58 + 0.25, s * (Z + 0.03), 1.15, 1.25, 0.06);
        K.ink(0x0c1418, KIND.glass, 0, lerp(0.1, 1.5, rnd())).box(x, H * 0.58 + 0.25, s * (Z + 0.06), 0.9, 1.0, 0.06);
      }
    for (const s of [1, -1])
      K.ink(0x0c1418, KIND.glass, 0, lerp(0.2, 1.6, rnd())).box(s * (X + 0.05), y + up * 0.3, 0, 0.06, 0.8, 0.8);
  },
  church(h, warm) {
    const K = KIT;
    K.ink(0x8a867d, KIND.paint).box(0, -0.7, 0, 13.3, 2, 7.3);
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

  /* a whole harbour: one mesh; its lamps: [{ p (its frame), c, s }] → { mesh, lamps } */
  build(p) {
    const K = KIT,
      Y = this.DECK,
      W = WORLD.PORT.HEAD / 2,
      warm = p.temp > 0.3,
      rnd = WORLD.stream(p.f.id, 54, 3),
      lamps = [],
      ground = (u, v) => {
        const [x, z] = WORLD.inPort(p, u, v);
        return WORLD.ground(x, z);
      },
      lamp = (q, c, s) => {
        K.ink(c, KIND.lamp).box(q[0], q[1], q[2], 0.3, 0.2, 0.3);
        lamps.push({ p: new V3(...q), c: new THREE.Color(c), s });
      },
      post = (u, v, y) => {
        K.ink(0x3c4146, KIND.dark).cyl([u, y, v], [u, y + 5, v], 0.09, 0.06, 6, false);
        K.cyl([u, y + 5, v], [u + 0.7, y + 5.15, v], 0.05, 0.05, 5);
        lamp([u + 0.75, y + 5.05, v], 0xffd9a0, 2.2);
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
    // ---- the arm to the shore, as far in as the ground comes up to it
    let end = p.D;
    while (end < p.D + 60 && ground(0, end) < Y - 0.1) end += 3;
    end += 5;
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
          [s * 3.2, Y + 1, end - 4],
        ],
        0.04,
        4
      );
      for (let v = this.HALF + 2; v < end - 3; v += 4)
        K.cyl([s * 3.2, Y, v], [s * 3.2, Y + 1, v], 0.035, 0.035, 4, false);
    }
    for (let v = 16; v < end; v += 26) post(-2.9, v, Y);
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
    // ---- the moles: rubble from the shore out towards the head's ends, and so a basin between
    for (const s of [1, -1])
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
    // ---- the village
    for (const h of p.houses) {
      K.at([h.u, h.y, h.v, h.turn], () => (h.kind === 'church' ? this.church(h, warm) : this.house(h, warm, rnd)));
      if (rnd() < 0.4) post(h.u + 5.5, h.v - 6, ground(h.u + 5.5, h.v - 6));
    }
    const mesh = K.mesh(LAND.kitMat);
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.geometry.computeBoundingSphere();
    this.put(mesh, p, 0, 0, 0);
    mesh.userData.own = true;
    return { mesh, lamps };
  },
  /* an object in a harbour's frame at (u, y, v), turned by `a` about its own height */
  put(o, p, u, y, v, a = 0) {
    const [x, z] = WORLD.inPort(p, u, v);
    o.position.set(x - ORIGIN.x, y, z - ORIGIN.z);
    o.rotation.y = Math.atan2(-p.X[1], p.X[0]) + a;
  },
  /* with its island: what js/land.js adds to the item; a generator, as the ground is */
  *raise(it) {
    const p = yield* WORLD.portJob(it.f);
    if (!p) return;
    yield;
    const { mesh, lamps } = this.build(p);
    it.port = p;
    it.lamps = lamps;
    it.harbour = mesh;
    it.extra.push(mesh);
    it.boats = [];
    for (const [u, v, a] of this.SKIFFS) {
      if (v > p.D - 12) continue;
      const m = LAND.kitMesh(this.geo.skiff);
      this.put(m, p, u, 0, v, a);
      it.boats.push(m);
      it.extra.push(m);
    }
  },
  /* ---- every step: the boats on the water, the lamps, where the sea is quiet ---- */
  update() {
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
          LAND.glow(it.harbour.localToWorld(this._p.copy(l.p)), l.c, l.s, on * 0.85, 0.0045);
        }
      }
      if (d < 700)
        for (const m of it.boats) {
          const w = waveAt(m.position.x, m.position.z, this._w);
          m.position.y = w.y;
          m.rotation.x = w.nz * 0.8;
          m.rotation.z = -w.nx * 0.8;
        }
    }
    this.near = best;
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
