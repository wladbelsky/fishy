'use strict';
/* ===== What else is met at sea (stage 14) =====
   Two sorts, as js/meet.js has them:
   - **By lot** (`MEET.WONDERS`, one at a time, every `GAP` s): a lost container afloat; a submarine that comes up, runs
     on the surface a while and goes down; a hot-air balloon on a fair day, drifting with the wind; and, in a storm, very
     seldom, the arms of something very large far off (the kraken: a hidden award).
   - **Where things are so** (no lot): seals and walrus hauled out on the floes; sharks' fins astern while the catch is
     about her (`TRAWL.smell`) in mild and warm water; glowing jellyfish round her on some warm nights; a helicopter to an
     oil rig she is near; a shooting star now and then on a clear night (the horizon view only: the other sees no sky).
   Everything exists, hidden, from the start, in the kit's material (the kraken's arms in one of their own, bent in the
   vertex shader); what is in the scene's places has a `rebase`. Met as the ships are (`TRAFFIC.met`): seen, in sight. */
const WONDERS = {
  FIRST: [300, 720], // s from the start to the first lot
  GAP: [420, 900], // s between two lots
  ANY: 0.6, // the chance a lot brings anything
  SEEN: 420, // m: close enough to be met
  cur: null, // what came by lot
  next: 0,
  t: 0,
  seen: false,
  _w: { y: 0, nx: 0, ny: 1, nz: 0 },
  _p: new V3(),
  _q: new THREE.Quaternion(),
  _e: new THREE.Euler(),
  _m: new THREE.Matrix4(),
  _s: new V3(1.3, 1.3, 1.3), // (seals and walrus are drawn larger than life, as the dolphins are)
  _c: new THREE.Color(),

  init(scene) {
    const mat = LAND.kitMat,
      one = (fn, parent = scene) => {
        KIT.open();
        fn();
        const m = KIT.mesh(mat);
        m.visible = false;
        m.frustumCulled = false;
        m.castShadow = m.receiveShadow = false;
        parent.add(m);
        return m;
      };
    this.scene = scene;
    this.container = one(() => this.box());
    this.sub = one(() => this.boat());
    this.balloon = one(() => this.envelope());
    this.heli = one(() => this.helicopter());
    this.rotor = one(() => this.blades(), this.heli);
    this.rotor.visible = true;
    this.fins = Array.from({ length: 3 }, () => one(() => this.fin()));
    this.armMat = this.material();
    this.arms = Array.from({ length: 5 }, () => {
      KIT.open();
      this.arm();
      const m = KIT.mesh(this.armMat);
      m.visible = false;
      m.frustumCulled = false;
      m.userData.wave = new THREE.Vector4();
      scene.add(m);
      return m;
    });
    // the many: seals and walrus on the floes, jellyfish (each in a colour of its own: their glow)
    const many = (fn, n) => {
      KIT.open();
      fn();
      const m = KIT.many(KIT.mesh(mat).geometry, mat, n);
      m.count = 1;
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    this.seals = many(() => this.seal(false), this.SEALS.N);
    this.walrus = many(() => this.seal(true), this.SEALS.N);
    this.jellies = many(() => this.jelly(), this.JELLY.N);
    for (let i = 0; i < this.JELLY.N; i++)
      KIT.tint(this.jellies, i, this._c.setHex(this.JELLY.COLS[i % this.JELLY.COLS.length]));
    this.jel = Array.from({ length: this.JELLY.N }, (_, i) => ({
      x: 0,
      z: 0,
      ph: Math.random() * TAU,
      c: new THREE.Color(this.JELLY.COLS[i % this.JELLY.COLS.length]),
    }));
    this.fish = this.fins.map(m => ({ m, a: 0, r: 0, v: 0, ph: 0 }));
    this.reset();
  },

  /* ---- the models ---- */
  /* a forty-foot box: ribbed sides, doors at one end; 12 m along x, its middle at nought */
  box() {
    const K = KIT,
      c = this.BOXES[Math.floor(Math.random() * this.BOXES.length)];
    K.ink(c, KIND.paint).box(0, 0, 0, 12.2, 2.6, 2.45);
    K.ink(c, KIND.paint);
    for (let x = -5.7; x <= 5.7; x += 0.38) for (const s of [1, -1]) K.box(x, 0, s * 1.24, 0.14, 2.3, 0.05);
    K.ink(0x3a3e43, KIND.dark);
    for (const s of [1, -1]) K.box(s * 6.08, 0, 0, 0.1, 2.6, 2.45).box(0, s * 1.27, 0, 12.2, 0.1, 2.45);
    for (const z of [-0.5, 0.5]) K.box(6.13, 0, z, 0.05, 2.2, 0.08);
  },
  /* a submarine: a long round hull, its sail with planes, a rudder; 92 m along x, the hull's axis at nought */
  boat() {
    const K = KIT,
      L = 92,
      R = 5,
      st = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14,
        x = -L / 2 + t * L,
        r = R * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.42);
      st.push([x, Math.max(0.3, r)]);
    }
    K.ink(0x23272b, KIND.paint);
    K.skin(
      st.map(([x, r]) =>
        Array.from({ length: 17 }, (_, j) => [x, Math.cos((j / 16) * TAU) * r, Math.sin((j / 16) * TAU) * r])
      ),
      null,
      [0, 1, 0]
    );
    // the sail: tall, narrow, rounded at its fore end; its planes
    K.box(14, R + 4, 0, 11, 8, 2.6).cyl([19.5, R, 0], [19.5, R + 8, 0], 1.3, 1.3, 10);
    for (const s of [1, -1]) K.box(15.5, R + 5.5, s * 3.2, 3.2, 0.3, 4);
    K.box(-42, 0, 0, 3.6, 10, 0.4).box(-42, 0, 0, 3.6, 0.4, 10);
    K.ink(0x111315, KIND.dark).box(14, R + 8.1, 0, 10.4, 0.2, 2.2);
  },
  /* a hot-air balloon: an envelope of coloured gores, its basket under it on lines; the basket's floor at nought */
  envelope() {
    const K = KIT,
      gores = 12,
      rows = 12,
      cols = this.GORES[Math.floor(Math.random() * this.GORES.length)],
      at = (i, j) => {
        // (a tear drop: widest a third from its crown, narrowing to the burner's mouth)
        const t = i / rows,
          a = (j / gores) * TAU,
          r = 9.5 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (t > 0.85 ? 1 : 1) + (t > 0.95 ? 1.4 : 0),
          y = 26 - t * 19 - (t > 0.6 ? (t - 0.6) * 4 : 0);
        return [Math.cos(a) * Math.max(r, 1.5), y, Math.sin(a) * Math.max(r, 1.5)];
      };
    for (let g = 0; g < gores; g++) {
      K.ink(cols[g % cols.length], KIND.paint);
      const grid = [];
      for (let i = 0; i <= rows; i++) grid.push([at(i, g), at(i, g + 0.5), at(i, g + 1)]);
      K.skin(grid, null, [Math.cos(((g + 0.5) / gores) * TAU), 0, Math.sin(((g + 0.5) / gores) * TAU)]);
    }
    K.ink(0x6b4a2e, KIND.paint).box(0, 0.55, 0, 1.6, 1.1, 1.6);
    K.ink(0x3a3e43, KIND.dark).cyl([0, 1.8, 0], [0, 2.4, 0], 0.35, 0.35, 8);
    K.ink(0x8b8478, KIND.rope);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI / 4;
      K.tube(
        [
          [Math.cos(a) * 0.8, 1.1, Math.sin(a) * 0.8],
          [Math.cos(a) * 1.6, 6.2, Math.sin(a) * 1.6],
        ],
        0.03,
        3
      );
    }
  },
  /* a helicopter, white and red, 16 m with its tail; nose to +x, its skids at nought (the rotor: `blades`) */
  helicopter() {
    const K = KIT;
    K.ink(0xeeebe2, KIND.paint)
      .cyl([-1.8, 1.9, 0], [3.2, 1.9, 0], 1.25, 1.15, 12)
      .cyl([3.2, 1.9, 0], [4.6, 1.7, 0], 1.15, 0.5, 12);
    K.ink(0xc23a2a, KIND.paint).cyl([-1.8, 1.9, 0], [-9, 2.5, 0], 0.7, 0.28, 8).box(-9.2, 3.2, 0, 1.4, 1.8, 0.2);
    K.box(0.6, 1.2, 0, 4.2, 0.35, 2.36);
    K.ink(0x14202c, KIND.glass, 0, 0.3).box(3.6, 2.25, 0, 1.4, 0.8, 2.0).box(1.2, 2.2, 0, 2.2, 0.8, 2.42);
    K.ink(0x3a3e43, KIND.dark).cyl([0.6, 3.1, 0], [0.6, 3.6, 0], 0.35, 0.3, 8);
    for (const s of [1, -1]) {
      K.cyl([-1.5, 0.05, s * 1.2], [2.8, 0.05, s * 1.2], 0.07, 0.07, 5);
      for (const x of [-0.8, 1.8]) K.cyl([x, 0.05, s * 1.2], [x, 1.0, s * 0.8], 0.05, 0.05, 4);
    }
    K.ink(0x3a3e43, KIND.dark).box(-9.2, 2.6, 0.25, 1.6, 0.12, 0.05);
  },
  /* the main rotor: four blades on a hub, turning about y */
  blades() {
    const K = KIT;
    K.ink(0x2b2d30, KIND.dark).cyl([0, 0, 0], [0, 0.25, 0], 0.3, 0.3, 8);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      K.at([0, 0.15, 0, a], () => K.box(3.9, 0, 0, 7.6, 0.06, 0.42));
    }
  },
  /* a shark's dorsal fin and the tip of its tail, as they cut the water; +x ahead. Each a blade with a body (the user,
     2026-12-21: two flat triangles were "very flat"): its leading edge rounded and bowed forward, its trailing edge
     hooked back, thick at the root and thin at the tip */
  fin() {
    KIT.ink(0x4a5258, KIND.paint);
    this.blade(0.5, 1.05, 1.15, 0.9, 0.09);
    this.blade(-2.58, 0.3, 0.78, 0.42, 0.035);
  },
  FIN: { UP: 9, ROUND: 12 }, // a fin's rings up it, and points round each
  /* a fin from the water up: its root's leading edge at x `at`, `chord` long, `h` high, its tip `sweep` aft of the root's
     leading edge, `th` its half-thickness at the root */
  blade(at, chord, h, sweep, th) {
    const F = this.FIN,
      rings = [];
    for (let i = 0; i <= F.UP; i++) {
      const t = i / F.UP,
        y = -0.2 + h * t,
        le = at - sweep * Math.pow(t, 1.6),
        // (the trailing edge comes up to the tip and hooks back just under it)
        te = lerp(at - chord, at - sweep - 0.03, Math.pow(t, 0.7)) - 0.12 * chord * Math.sin(Math.PI * t),
        c = Math.max(0.03, le - te),
        w = th * Math.pow(1 - t, 0.7) + 0.004;
      rings.push(
        Array.from({ length: F.ROUND + 1 }, (_, j) => {
          const a = (j / F.ROUND) * TAU,
            s = (1 - Math.cos(a)) / 2;
          // (thickest a third of the way back, as a fin's section is)
          return [le - c * s, y, w * Math.sin(a) * (1.15 - 0.45 * s)];
        })
      );
    }
    KIT.skin(rings, null, [0, 1, 0]);
  },
  /* a seal hauled out (or a walrus: larger, browner, tusks); lying along x, its head to +x, its belly at nought */
  seal(walrus) {
    const K = KIT,
      s = walrus ? 1.6 : 1,
      c = walrus ? 0x7a5a48 : 0x5f646a;
    K.ink(c, KIND.paint);
    K.skin(
      [-0.85, -0.6, -0.2, 0.25, 0.6, 0.85].map((x, i) => {
        const r = [0.08, 0.26, 0.36, 0.36, 0.28, 0.2][i] * s;
        return Array.from({ length: 11 }, (_, j) => {
          const a = (j / 10) * TAU;
          return [x * s, r + Math.cos(a) * r, Math.sin(a) * r * 1.1];
        });
      }),
      null,
      [0, 1, 0]
    );
    // the head held up, the flippers
    K.cyl([0.75 * s, 0.45 * s, 0], [1.15 * s, 0.75 * s, 0], 0.2 * s, 0.17 * s, 8);
    K.cyl([1.15 * s, 0.75 * s, 0], [1.4 * s, 0.72 * s, 0], 0.16 * s, 0.1 * s, 8);
    for (const z of [1, -1])
      K.fan([
        [0.35 * s, 0.05, z * 0.3 * s],
        [0.1 * s, 0.0, z * 0.62 * s],
        [0.0, 0.05, z * 0.3 * s],
      ]);
    K.fan([
      [-0.85 * s, 0.1, 0],
      [-1.2 * s, 0.05, 0.3 * s],
      [-1.2 * s, 0.05, -0.3 * s],
    ]);
    if (walrus) {
      K.ink(0xeeeadc, KIND.paint);
      for (const z of [0.07, -0.07])
        K.cyl([1.35 * s, 0.62 * s, z * s], [1.42 * s, 0.25 * s, z * 1.4 * s], 0.035, 0.02, 4);
    }
  },
  /* a jellyfish: its bell at the surface, lit from within (the kit's lamp: it glows by itself) */
  jelly() {
    const K = KIT;
    K.ink(0xffffff, KIND.lamp)
      .cyl([0, -0.1, 0], [0, 0.18, 0], 0.55, 0.28, 10)
      .cyl([0, 0.18, 0], [0, 0.3, 0], 0.28, 0.05, 10);
  },
  /* one of the kraken's arms: a long taper along +y, its suckers on one side; bent by `material` */
  arm() {
    const K = KIT,
      L = this.KRAKEN.L,
      st = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      st.push([t * L, lerp(this.KRAKEN.R, 0.25, Math.pow(t, 1.25))]);
    }
    K.ink(0x5a2a30, KIND.paint);
    K.skin(
      st.map(([y, r]) =>
        Array.from({ length: 13 }, (_, j) => [Math.cos((j / 12) * TAU) * r, y, Math.sin((j / 12) * TAU) * r])
      ),
      null,
      [1, 0, 0]
    );
    K.ink(0xc9a090, KIND.paint);
    for (let i = 1; i < 26; i++) {
      const t = i / 27,
        r = lerp(this.KRAKEN.R, 0.25, Math.pow(t, 1.25));
      K.cyl([r * 0.92, t * L, 0], [r * 1.05, t * L, 0], r * 0.32, r * 0.32, 6);
    }
  },
  /* the arms' material: the kit's, each arm swayed and curled along its length (`wave`: how far, its phase, its
     length, how much of it is out) */
  material() {
    const { uniform, positionLocal, vec3, sin, cos, pow, float, clamp } = THREE.TSL,
      m = KIT.material(LAND.kitU),
      W = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => self.value.copy(object.userData.wave)),
      p = positionLocal,
      t = clamp(p.y.div(W.z), 0, 1),
      k = pow(t, float(1.4)).mul(W.x),
      a = p.y.mul(0.11).add(W.y);
    m.positionNode = vec3(p.x.add(sin(a).mul(k)), p.y, p.z.add(cos(a.mul(0.7)).mul(k).mul(0.6)));
    m.roughnessNode = float(0.35);
    return m;
  },

  /* ---- what is where, as numbers ---- */
  BOXES: [0xc8582a, 0x2a5a8a, 0x8a2a2a, 0x3f7a4a, 0x6a6e72, 0xd0a030],
  GORES: [
    [0xd8352c, 0xf2efe6, 0xe8b830, 0x2a6ab0],
    [0x2f7a5a, 0xe8b830, 0xd06a2a, 0xf2efe6],
    [0x6a3a8a, 0xe85a9a, 0xf2efe6, 0x2a9ab0],
  ],
  // m ahead, under the isometric view, aside; s; nearer than `OFF` m she shoves it off, at `PUSH` m/s at least
  BOX: { AHEAD: [80, 170], ISO: [45, 80], SIDE: [16, 40], LIFE: 720, OFF: 14, PUSH: 2 },
  SUB: { ABEAM: [320, 620], ISO: [70, 95], V: 4, UP: 14, RUN: 70, DOWN: 16, AXIS: -2.6 }, // m; m/s; s; m: her axis
  BALLOON: { FAR: [800, 1500], HIGH: [70, 160], DRIFT: 2.6, LIFE: 360, SEEN: 2600 }, // m; m/s at a full wind; s; m
  KRAKEN: { L: 46, R: 3.6, FAR: [480, 820], ISO: [60, 85], UP: 12, WRITHE: 36, DOWN: 12, SEEN: 1400 }, // m; s
  SEALS: { N: 24, SHARE: 0.22, BIG: 6, SEEN: 160 }, // at most; of the floes that are big enough (m); m
  // (the catch's smell they come to; the share of hauls they come to — one in four, half what it was: the user,
  // 2026-12-21; m behind her stern)
  SHARK: { SMELL: 0.55, CHANCE: 0.25, ASTERN: 24, WARM: -0.35 },
  JELLY: {
    N: 30,
    SHARE: 0.5, // of warm nights that have them
    WARM: -0.2,
    NEAR: [22, 110], // m round her (the horizon view) …
    ISO: [8, 45], // … the isometric view
    COLS: [0x8fd8ff, 0xc8a0ff, 0x9fffd0, 0xffb0e0],
  },
  HELI: { NEAR: 3200, GAP: [300, 780], FROM: 3600, HIGH: 240, V: 55, WAIT: 45, SEEN: 2200 }, // m; s; m; m/s; s
  STAR: { GAP: [35, 140], FAR: 2600, V: 1100, LIFE: [0.5, 0.9], TRAIL: 28 }, // s; m; m/s; s; glows in its trail

  /* ---- coming and going ---- */
  reset() {
    this.hide();
    this.next = rand(...this.FIRST);
    this.heliNext = rand(...this.HELI.GAP);
    this.starNext = rand(...this.STAR.GAP);
    this.copter = null;
    this.star = null;
    this.shark = { on: false, rolled: false, t: 0, n: 0, k: 0 };
    this.jel.on = false;
  },
  hide() {
    this.cur = null;
    for (const m of [this.container, this.sub, this.balloon, ...this.arms]) m.visible = false;
  },
  rebase(dx, dz) {
    for (const m of [this.container, this.sub, this.balloon, this.heli, ...this.arms]) {
      m.position.x -= dx;
      m.position.z -= dz;
    }
    for (const o of [this.o, this.copter, this.star]) {
      if (!o) continue;
      o.x -= dx;
      o.z -= dz;
    }
    if (this.o && this.o.arms) for (const a of this.o.arms) ((a.x -= dx), (a.z -= dz));
    if (this.copter) ((this.copter.deck.x -= dx), (this.copter.deck.z -= dz));
    for (const j of this.jel) ((j.x -= dx), (j.z -= dz));
  },
  /* a place round her: so far ahead and so far to her right (scene coordinates) */
  round(ahead, right) {
    const f = SHIP.fwd;
    return [SHIP.x + f.x * ahead - f.z * right, SHIP.z + f.z * ahead + f.x * right];
  },
  far: (x, z) => Math.hypot(x - SHIP.x, z - SHIP.z),
  /* the first time it is seen, with somebody to see it; once a coming (`gone`: it may be met again) */
  met(id, ok = true) {
    if (!ok || AWAY.on || this.got[id]) return;
    this.got[id] = true;
    TRAFFIC.met(id);
  },
  gone(id) {
    this.got[id] = false;
  },
  got: {},
  update(dt) {
    this.lot(dt);
    this.floes();
    this.sharks(dt);
    this.glowing(dt);
    this.flight(dt);
    this.falling(dt);
  },
  lot(dt) {
    if (!this.cur) {
      if (PORT.holds() || (this.next -= dt) > 0) return;
      this.next = rand(...this.GAP);
      if (Math.random() > this.ANY) return;
      const iso = CFG.cam === 'iso',
        r = MEET.choose(
          MEET.WONDERS,
          TRAFFIC.moment(),
          Math.random,
          q =>
            // (the balloon is high up and the arms far off: the isometric view sees neither; a submarine wants depth)
            (iso && q.id === 'balloon') || (q.id === 'submarine' && !BEASTS.deep(60))
        );
      if (r) this.begin(r.id);
      return;
    }
    this.t += dt;
    this[this.RUN[this.cur]](dt);
  },
  RUN: { container: 'drift', submarine: 'dive', balloon: 'float', kraken: 'rise' }, // who does what, by lot
  begin(id) {
    this.hide();
    this.cur = id;
    this.t = 0;
    this.gone(id);
    const iso = CFG.cam === 'iso',
      side = Math.random() < 0.5 ? -1 : 1;
    if (id === 'container') {
      const B = this.BOX,
        [x, z] = this.round(rand(...(iso ? B.ISO : B.AHEAD)), side * rand(...(iso ? [12, 22] : B.SIDE)));
      this.o = { x, z, rot: rand(TAU), list: rand(-0.18, 0.18) };
    } else if (id === 'submarine') {
      const S = this.SUB,
        [x, z] = this.round(rand(-60, 160), side * rand(...(iso ? S.ISO : S.ABEAM)));
      this.o = { x, z, hdg: SHIP.hdg + rand(-0.3, 0.3) };
    } else if (id === 'balloon') {
      const B = this.BALLOON,
        a = SHIP.hdg + rand(-0.9, 0.9),
        d = rand(...B.FAR);
      this.o = { x: SHIP.x + Math.sin(a) * d, z: SHIP.z - Math.cos(a) * d, y: rand(...B.HIGH), burn: 0 };
    } else if (id === 'kraken') {
      const K = this.KRAKEN,
        a = SHIP.hdg + rand(-1, 1),
        d = rand(...(iso ? K.ISO : K.FAR)),
        x = SHIP.x + Math.sin(a) * d,
        z = SHIP.z - Math.cos(a) * d,
        n = randi(3, 5);
      this.o = {
        x,
        z,
        arms: Array.from({ length: n }, (_, i) => {
          const b = (i / n) * TAU + rand(-0.4, 0.4),
            r = rand(6, 15);
          return {
            x: x + Math.cos(b) * r,
            z: z + Math.sin(b) * r,
            ph: rand(TAU),
            amp: rand(7, 12),
            out: rand(0.55, 0.85),
            lean: b,
          };
        }),
      };
    }
    // (nothing comes up on land — by the islands the skipper likes, a hull or the arms rose through a beach: the lot is
    // let go, and drawn again another time)
    if (!this.wet(id, this.o)) this.end();
  },
  WET: 12, // m of water under what comes up
  wet(id, o) {
    const ok = (x, z) => WORLD.clear(ORIGIN.x + x, ORIGIN.z + z, this.WET);
    if (id === 'kraken') return ok(o.x, o.z) && o.arms.every(a => ok(a.x, a.z));
    if (id !== 'submarine') return true;
    const S = this.SUB,
      run = S.V * (S.UP + S.RUN + S.DOWN);
    for (let d = 0; d <= run; d += 50) if (!ok(o.x + Math.sin(o.hdg) * d, o.z - Math.cos(o.hdg) * d)) return false;
    return true;
  },
  end() {
    this.hide();
    this.o = null;
  },

  /* ---- a lost container, low in the water, drifting ---- */
  drift(dt) {
    const o = this.o,
      m = this.container,
      w = waveAt(o.x, o.z, this._w);
    o.x += Math.cos(WIND.dir) * WIND.k * 0.25 * dt;
    o.z += Math.sin(WIND.dir) * WIND.k * 0.25 * dt;
    // (she shoves it aside as she does a floe: a test once had her turn onto it, and it went under her)
    const ox = o.x - SHIP.x,
      oz = o.z - SHIP.z,
      od = Math.hypot(ox, oz) || 1;
    if (od < this.BOX.OFF) {
      const push = Math.max(this.BOX.PUSH, Math.abs(SHIP.v) + 1) * dt;
      o.x += (ox / od) * push;
      o.z += (oz / od) * push;
    }
    m.position.set(o.x, w.y - 0.7, o.z);
    m.rotation.set(w.nz * 0.6 + o.list, o.rot, -w.nx * 0.6, 'YXZ');
    m.visible = true;
    const d = this.far(o.x, o.z);
    this.met('container', d < this.SEEN);
    if (d > 900 || this.t > this.BOX.LIFE) this.end();
  },
  /* ---- a submarine: up, along the surface a while, down ---- */
  dive(dt) {
    const S = this.SUB,
      o = this.o,
      m = this.sub,
      t = this.t,
      up = smoothstep(0, S.UP, t) * (1 - smoothstep(S.UP + S.RUN, S.UP + S.RUN + S.DOWN, t)),
      fx = Math.sin(o.hdg),
      fz = -Math.cos(o.hdg);
    o.x += fx * S.V * dt;
    o.z += fz * S.V * dt;
    const sea = waveH(o.x, o.z);
    m.position.set(o.x, sea + lerp(-16, S.AXIS, up), o.z);
    // (nose up as she rises, down as she goes)
    const pitch = t < S.UP ? 0.05 : t > S.UP + S.RUN ? -0.06 : 0;
    m.rotation.set(0, Math.PI / 2 - o.hdg, pitch * (1 - Math.abs(up - 0.5) * 0), 'YZX');
    m.visible = up > 0.02;
    // white water along her as she breaks the surface and as she leaves it
    if ((t < S.UP + 2 && t > S.UP * 0.4) || (t > S.UP + S.RUN && t < S.UP + S.RUN + S.DOWN * 0.7))
      if (Math.random() < dt * 14) {
        const k = rand(-40, 40);
        BEASTS.splash(o.x + fx * k, o.z + fz * k, 3, 2.4, 1.8, 3.2, 1.4);
      }
    this.met('submarine', up > 0.5 && this.far(o.x, o.z) < 1200);
    if (t > S.UP + S.RUN + S.DOWN) this.end();
  },
  /* ---- a hot-air balloon drifting with the wind, its burner now and then ---- */
  float(dt) {
    const B = this.BALLOON,
      o = this.o,
      m = this.balloon;
    o.x += Math.cos(WIND.dir) * WIND.k * B.DRIFT * dt;
    o.z += Math.sin(WIND.dir) * WIND.k * B.DRIFT * dt;
    o.y += Math.sin(this.t * 0.05) * 0.6 * dt;
    m.position.set(o.x, o.y, o.z);
    m.rotation.y = this.t * 0.02;
    m.visible = true;
    if ((o.burn -= dt) < -rand(6, 14)) o.burn = rand(1, 2.2);
    if (o.burn > 0)
      FX.glow.add(this._p.set(o.x, o.y + 2.6, o.z), this._c.setRGB(1, 0.6, 0.2), 2.2, 0.8 + 0.2 * Math.random());
    this.met('balloon', this.far(o.x, o.z) < B.SEEN);
    if (this.t > B.LIFE) this.end();
  },
  /* ---- the kraken: arms out of a stormy sea, far off, writhing; then gone ---- */
  rise(dt) {
    const K = this.KRAKEN,
      o = this.o,
      t = this.t,
      out = smoothstep(0, K.UP, t) * (1 - smoothstep(K.UP + K.WRITHE, K.UP + K.WRITHE + K.DOWN, t));
    for (let i = 0; i < this.arms.length; i++) {
      const m = this.arms[i],
        a = o.arms[i];
      if (!a) {
        m.visible = false;
        continue;
      }
      const sea = waveH(a.x, a.z);
      m.position.set(a.x, sea - K.L + K.L * a.out * out, a.z);
      // (leaning out from where the rest of it is, a little)
      m.rotation.set(Math.sin(a.lean) * 0.25, a.lean, -Math.cos(a.lean) * 0.25, 'YXZ');
      m.userData.wave.set(a.amp * (0.6 + 0.4 * Math.sin(t * 0.3 + a.ph)), a.ph + t * 0.9, K.L, 0);
      m.visible = out > 0.01;
      if (out > 0.05 && out < 0.95 && Math.random() < dt * 6) BEASTS.splash(a.x, a.z, 3, 3, 2, 3.5, 1.6);
    }
    this.met('kraken', out > 0.5 && this.far(o.x, o.z) < K.SEEN);
    if (t > K.UP + K.WRITHE + K.DOWN) this.end();
  },

  /* ---- seals and walrus on the floes near her (js/land.js gives the floes it has placed: `decks`) ---- */
  floes() {
    const S = this.SEALS,
      ds = LAND.decks,
      h = (id, k) => (((Math.sin(id * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;
    let ns = 0,
      nw = 0,
      near = [Infinity, Infinity];
    for (let i = 0; i < ds.n; i++) {
      const f = ds[i];
      if (f.s < S.BIG || h(f.id, 1) > S.SHARE) continue;
      const walrus = f.t < -0.75 && h(f.id, 2) < 0.5,
        mesh = walrus ? this.walrus : this.seals,
        many = 1 + Math.floor(h(f.id, 3) * (walrus ? 4 : 3));
      for (let k = 0; k < many; k++) {
        if ((walrus ? nw : ns) >= S.N) break;
        const a = h(f.id, 10 + k) * TAU,
          r = f.s * 0.28 * h(f.id, 20 + k);
        this._p.set(Math.cos(a) * r, f.top, Math.sin(a) * r).applyQuaternion(f.q);
        this._q.setFromAxisAngle(_wUp, h(f.id, 30 + k) * TAU).premultiply(f.q);
        this._m.compose(this._p.add(_wF.set(f.x, f.y, f.z)), this._q, this._s);
        mesh.setMatrixAt(walrus ? nw++ : ns++, this._m);
      }
      const d = this.far(f.x, f.z);
      near[walrus ? 1 : 0] = Math.min(near[walrus ? 1 : 0], d);
    }
    for (const [mesh, n] of [
      [this.seals, ns],
      [this.walrus, nw],
    ]) {
      mesh.count = Math.max(1, n);
      mesh.visible = n > 0;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    }
    for (const [id, d] of [
      ['seals', near[0]],
      ['walrus', near[1]],
    ])
      if (d < S.SEEN) this.met(id);
      else if (d > S.SEEN * 3) this.gone(id);
  },
  /* ---- sharks: fins astern while the catch is about her, in mild and warm water ---- */
  sharks(dt) {
    const S = this.SHARK,
      sh = this.shark,
      smell = TRAWL.smell,
      warm = WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z) > S.WARM;
    if (!sh.on && !sh.rolled && smell > S.SMELL && warm) {
      sh.rolled = true;
      if (Math.random() < S.CHANCE) {
        sh.on = true;
        sh.t = 0;
        sh.n = randi(1, 3);
        for (const f of this.fish)
          Object.assign(f, {
            a: rand(TAU),
            r: rand(5, 12),
            v: rand(0.25, 0.45) * (Math.random() < 0.5 ? -1 : 1),
            ph: rand(TAU),
          });
      }
    }
    if (smell < 0.12) sh.rolled = false;
    // (they come in over some seconds, and go down when the smell has gone)
    sh.k = clamp(sh.k + dt * (sh.on && smell > 0.25 ? 0.25 : -0.3), 0, 1);
    if (sh.on && sh.k === 0 && smell <= 0.25) sh.on = false;
    const f0 = SHIP.fwd,
      iso = CFG.cam === 'iso',
      back = iso ? S.ASTERN * 0.7 : S.ASTERN;
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i],
        m = f.m;
      if (!sh.on || i >= sh.n) {
        m.visible = false;
        continue;
      }
      f.a += f.v * dt;
      const cx = SHIP.x - f0.x * (back + 12),
        cz = SHIP.z - f0.z * (back + 12),
        // (an ellipse long along her way, wobbling)
        u = Math.cos(f.a) * f.r * 1.5,
        s = Math.sin(f.a) * f.r + Math.sin(this.t * 0.4 + f.ph) * 2,
        x = cx + f0.x * u - f0.z * s,
        z = cz + f0.z * u + f0.x * s,
        // its way: the ellipse's tangent
        tu = -Math.sin(f.a) * f.r * 1.5 * Math.sign(f.v),
        ts = Math.cos(f.a) * f.r * Math.sign(f.v),
        hx = f0.x * tu - f0.z * ts,
        hz = f0.z * tu + f0.x * ts;
      m.position.set(x, waveH(x, z) - 0.9 * (1 - sh.k), z);
      m.rotation.set(0, Math.atan2(-hz, hx), 0);
      m.scale.setScalar(iso ? 1 : 1.3);
      m.visible = sh.k > 0.02;
    }
    if (sh.on && sh.k > 0.6) this.met('sharks');
    if (!sh.on) this.gone('sharks');
  },
  /* ---- jellyfish glowing round her, some warm nights ---- */
  glowing(dt) {
    const J = this.JELLY,
      night = SKYB.night,
      day = Math.floor((Date.now() - 12 * 3600e3) / 86400e3),
      warm = WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z) > J.WARM,
      want = night > 0.55 && warm && (((Math.sin(day * 91.7) * 43758.5) % 1) + 1) % 1 < J.SHARE && !PORT.holds(),
      [r0, r1] = CFG.cam === 'iso' ? J.ISO : J.NEAR;
    if (want && !this.jel.on)
      for (const j of this.jel) {
        const a = rand(TAU),
          d = rand(r0, r1);
        j.x = SHIP.x + Math.sin(a) * d;
        j.z = SHIP.z - Math.cos(a) * d;
      }
    this.jel.on = want;
    const m = this.jellies;
    m.visible = want;
    if (!want) return this.gone('jellies');
    for (let i = 0; i < this.jel.length; i++) {
      const j = this.jel[i];
      // (left behind: one comes up ahead of her instead)
      if (this.far(j.x, j.z) > r1 * 1.25) [j.x, j.z] = this.round(rand(r0, r1), rand(-r1, r1) * 0.7);
      const y = waveH(j.x, j.z) - 0.12 + 0.06 * Math.sin(T * 0.7 + j.ph),
        pulse = 1 + 0.14 * Math.sin(T * 1.4 + j.ph);
      this._m.makeScale(pulse, 1 / pulse, pulse).setPosition(j.x, y, j.z);
      m.setMatrixAt(i, this._m);
      FX.glow.add(this._p.set(j.x, y + 0.1, j.z), j.c, 1.6, night * (0.3 + 0.12 * Math.sin(T * 1.4 + j.ph)));
    }
    m.count = this.jel.length;
    m.instanceMatrix.needsUpdate = true;
    this.met('jellies');
  },
  /* ---- a helicopter to the rig she is near: in, down on its deck, a while, up and away ---- */
  flight(dt) {
    const H = this.HELI,
      m = this.heli;
    let c = this.copter;
    if (!c) {
      m.visible = false;
      if ((this.heliNext -= dt) > 0) return;
      this.heliNext = rand(...H.GAP);
      let rig = null,
        best = H.NEAR;
      for (const it of LAND.items.values())
        if (it.kind === 'rig' && it.mesh && this.far(it.mesh.position.x, it.mesh.position.z) < best) {
          rig = it;
          best = this.far(it.mesh.position.x, it.mesh.position.z);
        }
      if (!rig) return;
      // (its matrix as it stands now: after a rebase not yet drawn, the old one put the deck a step out to sea)
      rig.mesh.updateMatrixWorld();
      const a = rand(TAU),
        deck = rig.mesh.localToWorld(new V3(...SHIPS.RIG.HELI));
      c = this.copter = {
        rig,
        deck,
        x: deck.x + Math.sin(a) * H.FROM,
        z: deck.z - Math.cos(a) * H.FROM,
        y: H.HIGH,
        hdg: a + Math.PI,
        phase: 'in',
        t: 0,
        spin: 0,
      };
    }
    c.t += dt;
    const dx = c.deck.x - c.x,
      dz = c.deck.z - c.z,
      d = Math.hypot(dx, dz);
    if (c.phase === 'in') {
      const v = Math.min(H.V, 4 + d * 0.25);
      c.hdg = Math.atan2(dx, -dz);
      if (d > 1) {
        c.x += (dx / d) * Math.min(d, v * dt);
        c.z += (dz / d) * Math.min(d, v * dt);
      }
      c.y = lerp(c.deck.y, H.HIGH, smoothstep(40, 900, d));
      if (d < 1.5) ((c.phase = 'down'), (c.t = 0));
    } else if (c.phase === 'down') {
      c.y = c.deck.y;
      if (c.t > H.WAIT) ((c.phase = 'out'), (c.t = 0), (c.hdg += rand(-2, 2)));
    } else {
      const v = Math.min(H.V, 3 + c.t * 4);
      c.x += Math.sin(c.hdg) * v * dt;
      c.z -= Math.cos(c.hdg) * v * dt;
      c.y = c.deck.y + Math.min(H.HIGH - c.deck.y, c.t * 6);
      if (this.far(c.x, c.z) > H.FROM + 1500 || c.t > 160) {
        this.copter = null;
        this.gone('helicopter');
        m.visible = false;
        return;
      }
    }
    c.spin += dt * (c.phase === 'down' ? 9 : 32);
    m.position.set(c.x, c.y, c.z);
    m.rotation.set(0, Math.PI / 2 - c.hdg, c.phase === 'in' && d > 200 ? -0.12 : 0, 'YZX');
    this.rotor.position.set(0.6, 3.65, 0);
    this.rotor.rotation.y = c.spin;
    m.visible = true;
    // its lights by night: a red one that blinks
    if (LAND.lights > 0.05 && T % 1.2 < 0.25)
      FX.glow.add(m.localToWorld(this._p.set(-1.5, 3.4, 0)), this._c.setRGB(1, 0.15, 0.1), 1.4, LAND.lights);
    this.met('helicopter', this.far(c.x, c.z) < H.SEEN);
  },
  /* ---- a shooting star on a clear night, in the horizon view ---- */
  falling(dt) {
    const S = this.STAR,
      night = SKYB.night;
    let s = this.star;
    if (!s) {
      if (CFG.cam === 'iso' || night < 0.75 || WEATHER.now.cover > 0.45) return;
      if ((this.starNext -= dt) > 0) return;
      this.starNext = rand(...S.GAP);
      const cam = CAM.persp.position,
        az = (CAM.az + rand(-35, 35)) * DEG,
        el = rand(7, 16) * DEG, // (the horizon view sees some 19° over the horizon)
        x = cam.x + Math.sin(az) * Math.cos(el) * S.FAR,
        z = cam.z - Math.cos(az) * Math.cos(el) * S.FAR,
        side = Math.random() < 0.5 ? -1 : 1;
      s = this.star = {
        x,
        y: cam.y + Math.sin(el) * S.FAR,
        z,
        vx: Math.cos(az) * side * S.V,
        vy: -S.V * rand(0.3, 0.6),
        vz: Math.sin(az) * side * S.V,
        t: 0,
        life: rand(...S.LIFE),
      };
      this.met('meteor');
    }
    s.t += dt;
    if (s.t > s.life) {
      this.star = null;
      this.gone('meteor');
      return;
    }
    const k = Math.sin((Math.PI * s.t) / s.life) * night;
    for (let i = 0; i < this.STAR.TRAIL; i++) {
      const b = i * 0.005;
      LAND.glow(
        this._p.set(s.x + s.vx * (s.t - b), s.y + s.vy * (s.t - b), s.z + s.vz * (s.t - b)),
        this._c.setRGB(0.85, 0.9, 1),
        i ? 1.3 : 2.6,
        k * (1 - i / this.STAR.TRAIL),
        0.0035
      );
    }
  },
};
const _wUp = new V3(0, 1, 0),
  _wF = new V3();
