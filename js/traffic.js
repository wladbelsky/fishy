'use strict';
/* ===== Ships on the horizon =====
   Others at sea: a small container ship, a tanker, a trawler like her in another company's paint. One of each, built
   at the start (hidden — the warm-up compiles them), let in now and then on a straight course that passes her some
   kilometres off (`CPA`: the trawler nearer) through clear water all the way (`WORLD.clear`), let go when they are
   far and going away. They ride the sea a little, and at night show their lights: a white masthead light (two on the
   big ones, the after one higher), red to port, green to starboard, a white one astern, their windows lit.
   The coaster and the tanker are the kit's (js/kit.js) in the land's kit material (js/land.js); the trawler is
   TRAWLER.build in her own paint. Model frame as hers: +X the bow, +Y up, +Z starboard, y = 0 the waterline. */
const TRAFFIC = {
  CPA: { coaster: [900, 2800], tanker: [1400, 3600], trawler: [500, 1600] }, // m she passes clear of them
  SPEED: { coaster: [6, 7.5], tanker: [5.5, 7], trawler: [3.5, 5] }, // m/s
  START: 7500, // m before the closest approach she is let in
  GAP: [45, 150], // s between one let in and the next
  ships: [],
  next: 25,
  _p: new V3(),
  _w: { y: 0, nx: 0, ny: 1, nz: 0 },
  _c: new THREE.Color(),

  init(scene) {
    const add = (key, made) => {
      made.group.visible = false;
      scene.add(made.group);
      this.ships.push({ key, ...made, on: false, x: 0, z: 0, hdg: 0, v: 0 });
    };
    add('coaster', this.coaster());
    add('tanker', this.tanker());
    const t = TRAWLER.build({ hull: 0x2b5876, house: 0xe6e2d6, trim: 0xd7cfb5, band: 0x8b2b22, anti: 0x3c2a26 }, true);
    t.U.lampA.value.set(0, -1e4, 0);
    t.U.lampB.value.set(0, -1e4, 0);
    for (const m of t.group.children) m.castShadow = m.receiveShadow = true;
    add('trawler', { group: t.group, lamps: t.lamps.map(l => ({ p: l.p, c: l.c })), U: t.U, len: TRAWLER.LEN });
  },
  reset() {
    for (const s of this.ships) s.on = s.group.visible = false;
    this.next = rand(5, 20);
  },
  rebase(dx, dz) {
    for (const s of this.ships) {
      s.x -= dx;
      s.z -= dz;
    }
  },
  /* a ship let in: a course through clear water passing the camera's target `cpa` m off */
  launch(s) {
    const tx = ORIGIN.x + CAM.tgt.x,
      tz = ORIGIN.z + CAM.tgt.z;
    for (let tries = 0; tries < 8; tries++) {
      const a = rand(0, TAU),
        dx = Math.sin(a),
        dz = -Math.cos(a),
        side = Math.random() < 0.5 ? -1 : 1,
        c = rand(...this.CPA[s.key]) * side,
        // the closest point, and her start that far back along the course
        cx = tx - dz * c,
        cz = tz + dx * c,
        x0 = cx - dx * this.START,
        z0 = cz - dz * this.START;
      let ok = true;
      for (let d = 0; d <= this.START * 2 && ok; d += 150) ok = WORLD.clear(x0 + dx * d, z0 + dz * d, 25);
      if (!ok) continue;
      Object.assign(s, { on: true, x: x0 - ORIGIN.x, z: z0 - ORIGIN.z, hdg: a, v: rand(...this.SPEED[s.key]) });
      s.group.visible = true;
      return true;
    }
    return false;
  },
  update(dt) {
    const tx = CAM.tgt.x,
      tz = CAM.tgt.z,
      lights = LAND.lights;
    if ((this.next -= dt) <= 0) {
      const idle = this.ships.filter(s => !s.on);
      if (idle.length) this.launch(pick(idle));
      this.next = rand(...this.GAP);
    }
    for (const s of this.ships) {
      if (!s.on) continue;
      const dx = Math.sin(s.hdg),
        dz = -Math.cos(s.hdg);
      s.x += dx * s.v * dt;
      s.z += dz * s.v * dt;
      const rx = s.x - tx,
        rz = s.z - tz;
      if (Math.hypot(rx, rz) > this.START + 1500 && rx * dx + rz * dz > 0) {
        s.on = s.group.visible = false;
        continue;
      }
      // she rides the sea, a long hull less than a short one
      const w = waveAt(s.x, s.z, this._w),
        k = clamp(40 / s.len, 0.15, 1),
        g = s.group;
      g.position.set(s.x, w.y * k - 0.1, s.z);
      // (her trim from the sea's slope along her, her heel from its slope across)
      g.rotation.set((w.nz * dx - w.nx * dz) * k * 0.6, Math.PI / 2 - s.hdg, -(w.nx * dx + w.nz * dz) * k * 0.6, 'YZX');
      g.updateMatrixWorld(true);
      if (s.U) s.U.lights.value = lights;
      if (lights > 0.02)
        for (const l of s.lamps) {
          const c = l.col || (l.col = new THREE.Color(l.c));
          LAND.glow(g.localToWorld(this._p.set(l.p[0], l.p[1], l.p[2])), c, 1.2, lights * 1.4);
        }
    }
  },

  /* ---- the models ---- */
  /* a hull's half-breadth at u (0 the transom … 1 the stem) and y: a full body, a raked bow, a flat transom */
  hull(L, B, D, F, u, y) {
    const b =
        u < 0.12
          ? lerp(0.82, 1, Math.sqrt(u / 0.12))
          : u > 0.7
            ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.7) / 0.3, 2.2)))
            : 1,
      flare = y > 0 ? 1 + 0.05 * (y / F) * smoothstep(0.6, 1, u) : 1,
      under = y < 0 ? Math.pow(1 - Math.pow(-y / D, 2.5), 0.4) : 1;
    return Math.max(0.05, B * b * flare * under);
  },
  /* the kit's hull: both sides and the deck, `L` long, `B` half-broad, `D` under water, `F` freeboard; topsides,
     a boot-topping and the bottom in their paints */
  shell(L, B, D, F, top, bottom) {
    const K = KIT,
      NI = 28,
      ys = [-D, -D * 0.6, -0.4, 0.5, F * 0.5, F],
      X = u => lerp(-L / 2, L / 2, u) + (u > 0.85 ? (u - 0.85) * 6 * (1 - 0) : 0);
    for (const side of [-1, 1]) {
      const g = [];
      for (let i = 0; i <= NI; i++) {
        const u = i / NI,
          row = [];
        for (const y of ys) row.push([X(u) + (u > 0.9 && y > 0 ? y * 0.35 : 0), y, side * this.hull(L, B, D, F, u, y)]);
        g.push(row);
      }
      K.ink(top, KIND.paint);
      K.skin(
        g.map(r => r.slice(2)),
        null,
        [0, 0, side]
      );
      K.ink(bottom, KIND.paint);
      K.skin(
        g.map(r => r.slice(0, 3)),
        null,
        [0, 0, side]
      );
    }
    // the deck
    K.ink(0x5a5d58, KIND.deck);
    for (let i = 0; i < NI; i++) {
      const u0 = i / NI,
        u1 = (i + 1) / NI,
        x0 = X(u0) + (u0 > 0.9 ? F * 0.35 : 0),
        x1 = X(u1) + (u1 > 0.9 ? F * 0.35 : 0),
        b0 = this.hull(L, B, D, F, u0, F),
        b1 = this.hull(L, B, D, F, u1, F);
      K.quad([x0, F, -b0], [x0, F, b0], [x1, F, b1], [x1, F, -b1]);
    }
    // the transom
    K.ink(top, KIND.paint).quad(
      [-L / 2, -0.4, -B * 0.82],
      [-L / 2, F, -B * 0.82],
      [-L / 2, F, B * 0.82],
      [-L / 2, -0.4, B * 0.82]
    );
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
  coaster() {
    const K = KIT,
      L = 92,
      B = 7.2,
      F = 5.4,
      r = seeded(77),
      lamps = [];
    K.open();
    this.shell(L, B, 4.5, F, 0x23415f, 0x7a2a22);
    const top = this.house(-36, F, 12, 9, 3, 0xe9e6dc);
    // the funnel: the company's band
    K.ink(0xe9e6dc, KIND.paint).box(-40, top + 2, 0, 4, 4, 3);
    K.ink(0xd38a1e, KIND.paint).box(-40, top + 3.2, 0, 4.05, 1, 3.05);
    K.ink(0x1e1f21, KIND.dark).box(-40, top + 4.2, 0, 4.1, 0.4, 3.1);
    // containers: bays along her, rows across, tiers up, each box its colour
    const COLS = [0xb03a2e, 0x2e6fa8, 0x3b8a4a, 0xd1a227, 0x8a8f94, 0xe0e0da, 0x7a3e86, 0xc45a1c];
    for (let bay = 0; bay < 6; bay++)
      for (let row = -2; row <= 2; row++) {
        const n = 1 + Math.floor(r() * 3);
        for (let t = 0; t < n; t++)
          K.ink(COLS[Math.floor(r() * COLS.length)], KIND.paint).box(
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
    lamps.push({ p: [38, F + 10.3, 0], c: 0xfff4dc }, { p: [-36, top + 6, 0], c: 0xfff4dc });
    lamps.push({ p: [-36, top - 1.4, -7.6], c: 0xff2a1a }, { p: [-36, top - 1.4, 7.6], c: 0x2aff5a });
    lamps.push({ p: [-46, F + 1.6, 0], c: 0xfff4dc });
    const m = K.mesh(LAND.kitMat);
    m.castShadow = m.receiveShadow = false;
    const group = new THREE.Group();
    group.add(m);
    return { group, lamps, len: L };
  },
  tanker() {
    const K = KIT,
      L = 136,
      B = 10.5,
      F = 4.2,
      lamps = [];
    K.open();
    this.shell(L, B, 6, F, 0x24302b, 0x8e2a24);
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
    lamps.push({ p: [58, F + 12.3, 0], c: 0xfff4dc }, { p: [-54, top + 7, 0], c: 0xfff4dc });
    lamps.push({ p: [-54, top - 1.4, -11.2], c: 0xff2a1a }, { p: [-54, top - 1.4, 11.2], c: 0x2aff5a });
    lamps.push({ p: [-68, F + 1.6, 0], c: 0xfff4dc });
    const m = K.mesh(LAND.kitMat);
    m.castShadow = m.receiveShadow = false;
    const group = new THREE.Group();
    group.add(m);
    return { group, lamps, len: L };
  },
};
