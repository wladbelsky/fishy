'use strict';
/* ===== Whales, orcas, dolphins =====
   Now and then, where js/meet.js says they may be met, one sort of them at a time:
   - **A humpback** comes up some way ahead: a few breaths — the blow, the long back rolling over — then she goes down,
     her flukes in the air; a minute later again, elsewhere; and sometimes all of her is out of the water at once.
   - **Orcas**, a bull, cows and a calf, pass along her side, each in its own time.
   - **Dolphins** come to her bow from one side and ride before it, leaping, as long as she makes way; one leaps higher on
     a beat (the music picks the moment of a leap that was coming anyway).
   The bodies are written with the kit and bent in the vertex shader (`material`: how much they arch, how far the tail is
   lifted: a uniform of each mesh's own); all of them exist, hidden, from the start. The sea covers what is under it.
   Everything is in the scene's places: `rebase`. */
const BEASTS = {
  FIRST: [150, 420], // s from the start to the first
  GAP: [480, 1080], // s between two
  NEW: 2.5, // a sort not met yet is so much the likelier
  DEEP: { whale: 45, orcas: 25, dolphins: 14 }, // m of water they want
  STEM: 17.5, // m before her middle: her stem is 14 m
  CLEAR: 5.2, // m to the side of her middle line: her half-breadth is 3.5
  BIG: 1.6, // dolphins are drawn this much larger than life, as the gulls are
  next: 0,
  sort: null, // what is here
  t: 0,
  seen: false,
  side: 1,
  h: 0, // the way the school swims: hers, a little late
  come: 0, // 0 far off … 1 with her
  _w: { y: 0, nx: 0, ny: 1, nz: 0 },
  _p: new V3(),

  init(scene) {
    this.mat = this.material();
    const add = (n, make) =>
      Array.from({ length: n }, (_, i) => {
        KIT.open();
        const size = make(i) || 1,
          m = KIT.mesh(this.mat);
        m.castShadow = m.receiveShadow = false;
        m.visible = false;
        m.frustumCulled = false;
        m.scale.setScalar(size);
        m.userData.bend = new V3();
        scene.add(m);
        return { m, i, x: 0, z: 0, y: -9, was: -9, t: 0, hdg: 0 };
      });
    this.whale = add(1, () => this.humpback())[0];
    this.orcas = add(5, i => this.orca(i === 0) || [1, 0.86, 0.82, 0.8, 0.5][i]);
    this.dolphins = add(7, i => this.dolphin() || this.BIG * [1, 0.94, 1.04, 0.9, 0.98, 1, 0.72][i]);
    this.next = rand(...this.FIRST);
  },
  /* the kit's material, the body arched along its length: bend (y grows with x²: 1/m), tail (m the flukes are lifted),
     the body's length */
  material() {
    const { uniform, positionLocal, vec3, max, float } = THREE.TSL,
      m = KIT.material(LAND.kitU),
      B = uniform(new V3()).onObjectUpdate(({ object }, self) => self.value.copy(object.userData.bend)),
      p = positionLocal,
      back = max(p.x.negate().mul(B.z).sub(0.12), 0);
    m.positionNode = vec3(p.x, p.y.add(p.x.mul(p.x).mul(B.x).mul(0.5)).add(back.mul(back).mul(B.y)), p.z);
    // (wet skin)
    m.roughnessNode = float(0.3);
    return m;
  },

  /* ---- the bodies: +X the head, y = 0 the middle line ---- */
  /* a spindle through stations [x, half its height, half its breadth, how far its middle is up]: the back in one
     colour, from the angle `cut` (0 the back, π the belly) down in another; `flank` [colour, the angle it begins at]: a
     band between the two */
  spindle(st, back, belly, cut = 1.9, n = 16, flank = null) {
    const ring = (s, a) => [s[0], s[3] + Math.cos(a) * s[1], Math.sin(a) * s[2]],
      part = (a0, a1, c) => {
        const g = st.map(s => {
          const row = [];
          for (let j = 0; j <= n; j++) row.push(ring(s, lerp(a0, a1, j / n)));
          return row;
        });
        KIT.ink(c, KIND.paint);
        const m = (a0 + a1) / 2;
        KIT.skin(g, null, [0, Math.cos(m), Math.sin(m)]);
      };
    const top = flank ? flank[1] : cut;
    part(-top, top, back);
    if (flank) {
      part(top, cut, flank[0]);
      part(-cut, -top, flank[0]);
    }
    part(cut, TAU - cut, belly);
    this.at = (x, a, off = 0.01) => {
      let i = 0;
      while (i < st.length - 2 && x > st[i + 1][0]) i++;
      const t = (x - st[i][0]) / (st[i + 1][0] - st[i][0]),
        s = [0, 1, 2, 3].map(q => lerp(st[i][q], st[i + 1][q], t)),
        p = ring([x, s[1] + off, s[2] + off, s[3]], a);
      return p;
    };
  },
  /* a patch of colour on the spindle's skin: an oval round (x, angle), so long and so broad (m, radians) */
  patch(c, x, a, rx, ra, off) {
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const q = (i / 14) * TAU;
      pts.push(this.at(x + Math.cos(q) * rx, a + Math.sin(q) * ra, off));
    }
    KIT.ink(c, KIND.paint).fan([this.at(x, a, off * 1.6), ...pts, pts[0]]);
  },
  /* flukes: two lobes and the notch between them, a little thickness, light underneath */
  flukes(x, span, chord, top, under) {
    const K = KIT;
    for (const [c, y] of [
      [top, 0.012 * span],
      [under, -0.012 * span],
    ])
      for (const s of [-1, 1]) {
        K.ink(c, KIND.paint).fan([
          [x + chord * 0.75, y, 0],
          [x + chord * 0.3, y, s * span * 0.2],
          [x - chord * 0.28, y, s * span * 0.42],
          [x - chord * 0.62, y * 0.4, s * span * 0.5],
          [x - chord * 0.42, y, s * span * 0.3],
          [x - chord * 0.3, y, s * span * 0.12],
          [x - chord * 0.08, y, 0],
        ]);
      }
  },
  /* a fin: a flat blade from its root (two points) to its tip, hooked back */
  fin(c, a, b, tip, hook = 0.3) {
    const m = [0, 1, 2].map(q => lerp(a[q], tip[q], 0.55)),
      n = [0, 1, 2].map(q => lerp(b[q], tip[q], 0.5));
    m[0] += hook * 0.4;
    n[0] += hook;
    KIT.ink(c, KIND.paint).fan([a, m, tip, n, b]);
  },
  humpback() {
    const D = 0x2c3338,
      W = 0xdfe3df;
    this.spindle(
      [
        [-6.6, 0.24, 0.12, 0.05],
        [-5.4, 0.46, 0.3, 0.02],
        [-3.8, 0.92, 0.75, 0],
        [-1.8, 1.45, 1.4, 0],
        [0.4, 1.72, 1.75, 0],
        [2.4, 1.6, 1.75, 0],
        [4.2, 1.18, 1.45, 0.04],
        [5.8, 0.72, 0.95, 0.05],
        [6.8, 0.32, 0.45, 0.0],
        [7.05, 0.05, 0.08, -0.04],
      ],
      D,
      0x8d979a,
      2.15
    );
    // the hump with its little fin, the ridge over the blowholes, the knobs along the jaw
    this.fin(D, [-1.4, 1.35, 0], [-2.9, 1.1, 0], [-2.75, 1.85, 0], 0.25);
    KIT.ink(D, KIND.paint).box(4.0, 1.22, 0, 1.2, 0.18, 0.5, [0.3, 0.12]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const p = this.at(4.6 + i * 0.42, s * 1.15, 0.03);
        KIT.ink(0x3d464b, KIND.paint).box(p[0], p[1], p[2], 0.16, 0.14, 0.14);
      }
      // the long flippers, white on their undersides
      const r = this.at(2.5, s * 2.2, -0.1);
      this.fin(W, [r[0] + 0.6, r[1], r[2]], [r[0] - 0.6, r[1], r[2]], [r[0] - 2.6, r[1] - 1.5, r[2] + s * 3.4], 0.1);
    }
    this.flukes(-6.7, 5, 1.7, D, W);
  },
  orca(bull) {
    const B = 0x14171a,
      W = 0xf2f3ef;
    this.spindle(
      [
        [-3.2, 0.12, 0.07, 0.02],
        [-2.5, 0.28, 0.2, 0],
        [-1.5, 0.55, 0.5, 0],
        [-0.2, 0.78, 0.78, 0],
        [1.0, 0.8, 0.82, 0],
        [2.1, 0.64, 0.68, 0.02],
        [2.9, 0.4, 0.46, 0.02],
        [3.3, 0.2, 0.26, -0.02],
        [3.45, 0.03, 0.05, -0.04],
      ],
      B,
      W,
      2.2
    );
    for (const s of [-1, 1]) {
      this.patch(W, 2.35, s * 1.02, 0.42, 0.2, 0.015);
      this.patch(0x767e82, -0.75, s * 0.42, 0.55, 0.3, 0.015);
      // (the white that runs up her flank abaft the middle)
      this.patch(W, -1.35, s * 1.95, 0.8, 0.34, 0.015);
      const r = this.at(1.6, s * 2.1, -0.05);
      this.fin(B, [r[0] + 0.4, r[1], r[2]], [r[0] - 0.5, r[1], r[2]], [r[0] - 0.8, r[1] - 0.7, r[2] + s * 1.2], 0.1);
    }
    if (bull) this.fin(B, [0.75, 0.75, 0], [-0.55, 0.72, 0], [-0.3, 2.45, 0], 0.1);
    else this.fin(B, [0.6, 0.75, 0], [-0.5, 0.72, 0], [-0.75, 1.6, 0], 0.22);
    this.flukes(-3.25, 2.1, 0.75, B, W);
  },
  dolphin() {
    const D = 0x6b7d88,
      L = 0xe6eaea;
    this.spindle(
      [
        [-1.15, 0.05, 0.03, 0.01],
        [-0.85, 0.1, 0.07, 0],
        [-0.45, 0.19, 0.17, 0],
        [0.05, 0.245, 0.23, 0],
        [0.5, 0.23, 0.22, 0],
        [0.8, 0.165, 0.165, 0.01],
        [0.94, 0.1, 0.1, 0.0],
        [0.99, 0.05, 0.055, -0.03],
        [1.2, 0.032, 0.036, -0.045],
        [1.25, 0.008, 0.01, -0.05],
      ],
      D,
      L,
      1.85,
      10,
      // (a paler flank)
      [0xa9b6bc, 1.3]
    );
    for (const s of [-1, 1]) {
      this.patch(0x20262a, 0.86, s * 1.35, 0.028, 0.16, 0.006);
      const r = this.at(0.48, s * 2.1, -0.02);
      this.fin(
        D,
        [r[0] + 0.12, r[1], r[2]],
        [r[0] - 0.12, r[1], r[2]],
        [r[0] - 0.28, r[1] - 0.14, r[2] + s * 0.3],
        0.03
      );
    }
    this.fin(D, [0.14, 0.23, 0], [-0.2, 0.2, 0], [-0.24, 0.48, 0], 0.07);
    this.flukes(-1.16, 0.62, 0.22, D, 0x75828a);
  },

  /* ---- coming and going ---- */
  reset() {
    this.hide();
    this.next = rand(...this.FIRST);
  },
  hide() {
    this.sort = null;
    for (const a of [this.whale, ...this.orcas, ...this.dolphins]) a.m.visible = false;
  },
  rebase(dx, dz) {
    for (const a of [this.whale, ...this.orcas, ...this.dolphins]) {
      a.x -= dx;
      a.z -= dz;
    }
  },
  deep: d => WORLD.clear(ORIGIN.x + SHIP.x + SHIP.fwd.x * 120, ORIGIN.z + SHIP.z + SHIP.fwd.z * 120, d),
  /* one sort of them comes (none named: as js/meet.js has it); false: nothing does */
  begin(sort) {
    if (!sort) {
      const n = TRAFFIC.moment(),
        rows = MEET.BEASTS.map(r => (LOG.d.met[r.id] ? r : { ...r, w: r.w * this.NEW })),
        r = MEET.choose(
          rows,
          n,
          Math.random,
          q => !this.deep(this.DEEP[q.id]) || (q.id === 'dolphins' && SHIP.v < 2.5)
        );
      if (!r) return false;
      sort = r.id;
    }
    this.hide();
    this.sort = sort;
    this.t = 0;
    this.seen = false;
    this.come = 0;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.h = SHIP.hdg;
    if (sort === 'whale') {
      this.left = randi(2, 4);
      this.surface();
    } else {
      this.long = sort === 'orcas' ? 170 : rand(110, 200);
      const iso = CFG.cam === 'iso';
      // (she steams through them, or they overtake her: whoever is faster)
      this.from = SHIP.v > 3.2 ? [iso ? 85 : 190, iso ? -80 : -50] : [iso ? -80 : -50, iso ? 85 : 190];
      for (const a of this[sort]) {
        a.t = rand(6);
        a.leap = 0;
        a.x = a.z = NaN;
        a.q = [rand(-1, 1), rand(-1, 1), rand(TAU)];
      }
    }
    return true;
  },
  end() {
    this.hide();
    this.next = rand(...this.GAP);
  },
  noted() {
    if (this.seen || AWAY.on) return;
    this.seen = true;
    TRAFFIC.met(this.sort);
  },
  update(dt) {
    if (!this.sort) {
      if (PORT.holds() || (this.next -= dt) > 0) return;
      if (!this.begin()) this.next = 45;
      return;
    }
    this.t += dt;
    this.h = angleWrap(this.h + angleWrap(SHIP.hdg - this.h) * (1 - Math.exp(-dt / 2.4)));
    if (this.sort === 'whale') this.breathe(dt);
    else this.school(dt, this.sort === 'orcas');
  },

  /* ---- how one lies in the water: its place (y from the sea's own height there), pitch, roll, arch, tail ---- */
  put(a, y, pitch, roll, bend, tail, len) {
    const m = a.m,
      sea = waveH(a.x, a.z);
    a.was = a.y;
    a.y = y;
    m.position.set(a.x, sea + y, a.z);
    m.rotation.set(roll, Math.PI / 2 - a.hdg, pitch, 'YZX');
    m.userData.bend.set(bend, tail, 1 / len);
    m.visible = true;
  },
  splash(x, z, n, up, out, size, life = 1) {
    const y = waveH(x, z);
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        v = rand(0.2, 1) * out;
      FX.spray.spawn(
        x + Math.cos(a) * size * 0.4,
        y + 0.1,
        z + Math.sin(a) * size * 0.4,
        Math.cos(a) * v,
        rand(0.4, 1) * up,
        Math.sin(a) * v,
        rand(0.6, 1.1) * life,
        size * 0.35,
        size,
        rand(0.35, 0.65)
      );
    }
  },

  /* ---- the whale ---- */
  /* she comes up: where, and what she does */
  NEAR: { horizon: [40, 85], iso: [22, 40], SIDE: [22, 45] }, // m ahead of her, m to the side of her way
  surface() {
    const a = this.whale,
      iso = CFG.cam === 'iso',
      jump = this.left === 1 && Math.random() < 0.65,
      [f0, f1] = this.NEAR[iso ? 'iso' : 'horizon'],
      // (the view looks from off her starboard quarter: what is to starboard is in the middle of it)
      side = iso || Math.random() < 0.35 ? -this.side : 1,
      f = rand(f0, f1) + (jump ? 30 : 0) + SHIP.v * 6,
      s = side * rand(...this.NEAR.SIDE) * (iso ? 0.8 : 1),
      sx = Math.sin(this.h),
      sz = -Math.cos(this.h);
    this.side = side;
    a.x = SHIP.x + sx * f - sz * s;
    a.z = SHIP.z + sz * f + sx * s;
    // (her way, a little across it)
    a.hdg = angleWrap(this.h + rand(-0.35, 0.35));
    a.t = 0;
    this.act = jump ? 'breach' : 'breath';
    this.breaths = randi(3, 4);
  },
  PACE: 0.85, // of her speed the whale swims at, by her
  BREATH: 9, // s from one to the next
  UP: 6.2, // … of which she is at the surface
  breathe(dt) {
    const a = this.whale,
      L = 13.6;
    a.t += dt;
    // (she keeps company with her: as fast as she goes, nearly, and the same way)
    const v = this.act === 'down' ? 0 : this.act === 'breach' ? 2.4 : Math.max(1.7, SHIP.v * this.PACE);
    a.x += Math.sin(a.hdg) * v * dt;
    a.z -= Math.cos(a.hdg) * v * dt;
    if (this.act === 'breath') {
      const u = a.t / this.UP;
      if (u < 1) {
        // up at a slant, the blow as the head is out, the back rolling over after it
        const s = Math.sin(Math.PI * u),
          y = lerp(-4.6, -0.1, Math.pow(s, 0.7)),
          p = 0.34 * Math.cos(Math.PI * Math.pow(u, 0.85));
        this.put(a, y, p, 0.05 * Math.sin(T), -0.022 * s, -0.5 * smoothstep(0.5, 1, u), L);
        if (u > 0.3 && a.blown !== this.breaths) {
          a.blown = this.breaths;
          this.blow(a);
          if (Math.hypot(a.x - SHIP.x, a.z - SHIP.z) < 420) this.noted();
        }
      } else a.m.visible = false;
      if (a.t > this.BREATH) {
        a.t = 0;
        if (--this.breaths <= 0) this.act = 'sound';
      }
    } else if (this.act === 'sound') {
      // the last: she arches, the head goes down, the flukes come up, stand, and slide under
      const u = a.t / 9.5,
        s = smoothstep(0.1, 0.55, u),
        y = lerp(-1.8, -0.5, smoothstep(0, 0.12, u)) - 3.5 * s - 12 * Math.pow(smoothstep(0.6, 1, u), 1.4);
      this.put(a, y, lerp(0.16, -1.22, s), 0, -0.05 * Math.sin(Math.PI * clamp(u * 1.5, 0, 1)), 0.6 * s, L);
      // (the water running off them)
      if (u > 0.36 && u < 0.72 && Math.random() < dt * 22) {
        const h = waveH(a.x, a.z) + y,
          p = this._p.set(-6.4, 0, rand(-2.2, 2.2)).applyMatrix4(a.m.matrixWorld);
        if (p.y > h) FX.spray.spawn(p.x, p.y, p.z, rand(-0.3, 0.3), 0, rand(-0.3, 0.3), 0.9, 0.2, 0.5, 0.5);
      }
      if (u >= 1) {
        this.splash(a.x, a.z, 10, 1.6, 2, 1.6);
        this.down(rand(26, 48));
      }
    } else if (this.act === 'breach') {
      // all of her: up out of it at a steep slant, turning on her side, and down in a sheet of white
      const u = a.t - 1,
        g = 9.8,
        v0 = 12.2,
        y = -8 + v0 * Math.max(0, u) - g * 0.5 * Math.max(0, u) ** 2 * 0.92,
        fall = clamp(u / 2.5, 0, 1);
      if (u > 0) this.put(a, y, lerp(1.15, 0.12, smoothstep(0.35, 1, fall)), 2.3 * fall * fall, 0.012, 0.8 * fall, L);
      if (a.was < -5.2 && a.y >= -5.2) {
        this.splash(a.x, a.z, 26, 7, 3, 2.2, 1.3);
        this.noted();
      }
      if (u > 1.6 && y < 0.4 && !a.fell) {
        a.fell = true;
        for (let i = -1; i <= 1; i++)
          this.splash(a.x + Math.sin(a.hdg) * 4 * i, a.z - Math.cos(a.hdg) * 4 * i, 24, 8.5, 7, 3.2, 1.5);
      }
      if (u > 2.6 && y < -7) {
        a.fell = false;
        this.down(rand(8, 16));
      }
    } else if (a.t > this.wait) {
      if (--this.left <= 0 || !this.deep(this.DEEP.whale)) this.end();
      else this.surface();
    }
  },
  down(s) {
    this.act = 'down';
    this.wait = s;
    this.whale.t = 0;
    this.whale.m.visible = false;
  },
  /* her breath: a column that goes up and drifts off */
  blow(a) {
    const x = a.x + Math.sin(a.hdg) * 4,
      z = a.z - Math.cos(a.hdg) * 4,
      y = waveH(x, z) + 0.6;
    for (let i = 0; i < 28; i++)
      FX.spray.spawn(
        x + rand(-0.2, 0.2),
        y + i * 0.09,
        z + rand(-0.2, 0.2),
        rand(-0.8, 0.8),
        rand(5.5, 10),
        rand(-0.8, 0.8),
        rand(1.6, 2.6),
        1,
        rand(3.4, 5.4),
        rand(0.55, 0.75)
      );
  },

  /* ---- a school: places about her that go with her, and each coming up in its own time ---- */
  school(dt, big) {
    const A = big ? this.orcas : this.dolphins,
      iso = CFG.cam === 'iso',
      u = this.t / this.long,
      // (dolphins leave a ship that lies still)
      stay = u < 1 && !(PORT.holds() || (!big && SHIP.v < 1.8)),
      sx = Math.sin(this.h),
      sz = -Math.cos(this.h);
    this.come = clamp(this.come + (stay ? dt : -dt) / (big ? 12 : 16), 0, 1);
    if (!stay && this.come <= 0) {
      this.end();
      return;
    }
    if (this.come > 0.95 && (!big || (u > 0.15 && u < 0.85))) this.noted();
    const c = smoothstep(0, 1, this.come);
    // the beat's leap: whoever comes up next
    const high = !big && MOOD.now.some(b => b.strength > 0.35);
    for (const a of A) {
      let f, s;
      if (big) {
        // the school's middle goes from ahead of her to abaft the beam (or the other way); the bull a little apart
        const k = iso ? 0.55 : 1;
        f = lerp(...this.from, u) + [0, -9, 7, -17, -12][a.i] * k + a.q[0] * 3;
        s = this.side * (iso ? 30 : 52) + this.side * [12, 0, -6, 5, 2][a.i] * k + 1.5 * Math.sin(T * 0.13 + a.q[2]);
        s += this.side * (1 - c) * 70;
      } else {
        // before her stem, to both sides of it, changing places
        const e = a.i % 2 ? 1 : -1;
        f = 19 + a.q[0] * 5 + [0, 3, -3, 5, -5, 8, 2][a.i] + 2.5 * Math.sin(T * 0.21 + a.q[2]);
        s = e * (4.4 + 1.5 * Math.floor(a.i / 2) + 1.4 * Math.sin(T * 0.17 + a.q[2] * 2));
        f = lerp(f + 50, f, c);
        s = lerp(this.side * (iso ? 95 : 130) + s * 1.6, s, c);
      }
      // (never under her stem: before it, or clear of her sides)
      if (!big && Math.abs(s) < this.CLEAR) f = Math.max(f, this.STEM);
      const x = SHIP.x + sx * f - sz * s,
        z = SHIP.z + sz * f + sx * s,
        vx = (x - a.x) / Math.max(dt, 1e-3),
        vz = (z - a.z) / Math.max(dt, 1e-3),
        // (the first step of a school has no place before it: no speed, else its pitch was not a number for a frame)
        v = Number.isNaN(a.x) ? 0 : Math.hypot(vx, vz);
      if (Number.isNaN(a.x) || !(v < 40)) a.hdg = this.h;
      else if (v > 0.6 && dt > 0) {
        const h = Math.atan2(vx, -vz);
        a.hdg = angleWrap(a.hdg + angleWrap(h - a.hdg) * (1 - Math.exp(-dt * 2.5)));
      }
      a.x = x;
      a.z = z;
      a.t += dt;
      // one time round: out in an arc, under for the rest of it
      // (more of the time out than a real one is: a wallpaper is looked at now and then)
      const round = big ? 4.3 + a.i * 0.35 : 2.1 + (a.i % 3) * 0.25,
        air = big ? 2.5 : a.leap ? 1.5 : 1.25,
        top = big ? 0.45 : a.leap ? 2.5 : 1.35,
        low = big ? -2 : -0.9,
        q = a.t / air,
        sp = Math.max(2.5, Math.min(v, 12));
      if (q >= 1) {
        a.m.visible = false;
        a.y = low;
        if (a.t > round) {
          a.t = 0;
          a.leap = high || (!big && Math.random() < 0.12) ? 1 : 0;
        }
        continue;
      }
      const y = lerp(low, top, Math.pow(Math.sin(Math.PI * q), 0.8)),
        dy = ((top - low) * 2.6 * Math.cos(Math.PI * q)) / air,
        p = clamp(Math.atan2(dy, sp), big ? -0.36 : -0.8, big ? 0.36 : 0.8),
        arch = Math.sin(Math.PI * q);
      this.put(
        a,
        y,
        p,
        big ? 0 : 0.12 * Math.sin(a.q[2] + a.t),
        (big ? -0.03 : -0.16) * arch,
        (big ? 0.5 : 0.12) * Math.sin(a.t * 7),
        big ? 6.6 : 2.4
      );
      // the water it breaks, coming out and going in; a small blow from the big ones
      const line = big ? -0.75 : -0.2;
      if (a.was < line && a.y >= line) {
        if (big) {
          for (let i = 0; i < 7; i++)
            FX.spray.spawn(
              x + Math.sin(a.hdg) * 2,
              waveH(x, z) + 0.8,
              z - Math.cos(a.hdg) * 2,
              rand(-0.5, 0.5),
              rand(3, 5),
              rand(-0.5, 0.5),
              rand(0.9, 1.4),
              0.3,
              1.5,
              0.35
            );
        } else this.splash(x, z, 3, 2, 1.2, 0.6);
      }
      if (a.was >= line && a.y < line)
        this.splash(x, z, big ? 6 : a.leap ? 9 : 4, big ? 2.2 : 2.8, 1.6, big ? 1.4 : 0.8);
    }
  },
};
