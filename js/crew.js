'use strict';
/* ===== The crew =====
   Four hands on the working deck (the skipper is in the wheelhouse). Each has a place for every part of the work
   (`WORK`, by TRAWL.phase) and walks there along the side of the deck his place is on (`LANES`: round the winch, the
   hatch and the drum, never through them); one who has nothing to do goes below through the casing's door and is not
   drawn. At his place he does what is done there (`pose`): hauls, throws fish, mends, leans on the rail.
   A figure is a coat, a head, two arms and two legs: four instanced meshes in her frame, their matrices worked out from
   the pose — so they roll with her, and one program draws them all. The coats' colours are the instances'. */
const CREW = {
  N: 4,
  TALL: 1.08,
  PACE: 1.35, // m/s
  COATS: [0xf07a1e, 0xe9c02c, 0xf07a1e, 0x3f7f5a],
  /* the way along each side, from the casing's door aft: [x, z] */
  LANES: {
    s: [
      [-0.8, 1.24],
      [-0.72, 2.75],
      [-3.1, 2.9],
      [-6.2, 3.02],
      [-7.9, 3.0],
      [-8.6, 2.45],
      [-9.6, 2.42],
      [-11.4, 2.5],
      [-12.4, 2.55],
    ],
    p: [
      [-0.8, 1.24],
      [-0.85, -1.1],
      [-0.72, -2.75],
      [-3.1, -3.08],
      [-6.2, -3.02],
      [-7.9, -3.0],
      [-8.6, -2.45],
      [-9.6, -2.42],
      [-11.4, -2.5],
      [-12.4, -2.55],
    ],
  },
  /* the places: the lane, the point of it they are reached from, where, the way he faces [x, z], what he does there */
  SPOTS: {
    below: { l: 's', n: 0, at: [-0.7, 1.24], to: [1, 0], pose: 'stand' },
    winch: { l: 's', n: 2, at: [-3.1, 1.9], to: [1, -0.4], pose: 'lever' },
    rail: { l: 'p', n: 4, at: [-6.2, -3.12], to: [0, -1], pose: 'lean' },
    mend: { l: 'p', n: 5, at: [-7.0, -2.75], to: [0, 1], pose: 'mend' },
    hatch: { l: 's', n: 2, at: [-3.7, 1.0], to: [-1, -0.3], pose: 'stand' },
    hatchA: { l: 'p', n: 4, at: [-5.6, -1.7], to: [0.2, 1], pose: 'haul' },
    bow: { l: 's', n: 3, at: [-5.2, 3.1], to: [0, 1], pose: 'haul' },
    drumS: { l: 's', n: 6, at: [-9.7, 2.3], to: [-0.3, -1], pose: 'guide' },
    drumP: { l: 'p', n: 7, at: [-9.7, -2.3], to: [-0.3, 1], pose: 'guide' },
    sternS: { l: 's', n: 8, at: [-12.3, 2.6], to: [-1, -0.3], pose: 'haul' },
    sternP: { l: 'p', n: 9, at: [-12.3, -2.6], to: [-1, 0.3], pose: 'haul' },
    poundS: { l: 's', n: 7, at: [-11.1, 2.2], to: [0, -1], pose: 'toss' },
    poundP: { l: 'p', n: 8, at: [-11.4, -2.2], to: [0, 1], pose: 'toss' },
    poundF: { l: 's', n: 6, at: [-9.62, 1.2], to: [-1, -0.4], pose: 'toss' },
  },
  WORK: {
    stowed: ['below', 'rail', 'mend', 'below'],
    shoot: ['winch', 'drumS', 'drumP', 'sternS'],
    tow: ['winch', 'rail', 'mend', 'below'],
    haul: ['winch', 'sternS', 'sternP', 'drumS'],
    lift: ['winch', 'drumS', 'drumP', 'hatch'],
    spill: ['winch', 'drumS', 'drumP', 'hatch'],
    sort: ['poundF', 'poundS', 'poundP', 'hatch'],
    stow: ['winch', 'drumS', 'drumP', 'hatch'],
    // in harbour: at her lines, and at the hatch while the crane works
    moor: ['bow', 'sternS', 'hatch', 'below'],
    land: ['hatch', 'hatchA', 'rail', 'below'],
  },
  duty() {
    if (!PORT.holds()) return this.WORK[TRAWL.phase];
    if (PORT.phase === 'land' || PORT.phase === 'rest') return this.WORK.land;
    return PORT.phase === 'out' ? this.WORK.stowed : this.WORK.moor;
  },
  men: [],
  coat: null,
  head: null,
  arm: null,
  leg: null,
  _m: new THREE.Matrix4(),
  _b: new THREE.Matrix4(),
  _t: new THREE.Matrix4(),
  _r: new THREE.Matrix4(),

  init() {
    const K = KIT,
      mat = SHIP.model.mat,
      g = SHIP.model.group,
      inst = (n, tinted) => {
        const geo = K.mesh(mat).geometry,
          m = tinted ? K.many(geo, mat, n) : new THREE.InstancedMesh(geo, mat, n);
        m.frustumCulled = false;
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        return m;
      };
    // the coat: from the hip up, its hem wider; a stripe that shines round it
    K.open();
    K.ink(0xffffff, KIND.paint).box(0, 1.1, 0, 0.3, 0.6, 0.46, [0.04, 0.04]);
    K.box(0, 1.46, 0, 0.2, 0.12, 0.26, [0.03, 0.05]);
    K.ink(0xdfe6e4, KIND.paint).box(0, 1.06, 0, 0.3, 0.05, 0.465);
    this.coat = inst(this.N, true);
    // the head: a face, a beanie
    K.open();
    K.ink(0xd9a383, KIND.paint).cyl([0.01, 1.5, 0], [0.02, 1.72, 0], 0.085, 0.1, 8);
    K.ink(0x23364a, KIND.dark).cyl([0.005, 1.68, 0], [-0.01, 1.83, 0], 0.115, 0.06, 8);
    this.head = inst(this.N);
    // an arm from the shoulder down, a glove at its end
    K.open();
    K.ink(0xffffff, KIND.paint).cyl([0, 0.03, 0], [0.02, -0.52, 0], 0.075, 0.058, 6);
    K.ink(0x2b2d30, KIND.dark).box(0.03, -0.59, 0, 0.1, 0.15, 0.09);
    this.arm = inst(this.N * 2, true);
    // a leg from the hip down, in a boot
    K.open();
    K.ink(0x2f3a46, KIND.paint).cyl([0, 0.06, 0], [0, -0.5, 0], 0.1, 0.085, 7);
    K.ink(0x16181a, KIND.dark).cyl([0, -0.48, 0], [0, -0.82, 0], 0.092, 0.085, 7);
    K.box(0.05, -0.84, 0, 0.27, 0.08, 0.13);
    this.leg = inst(this.N * 2);
    const c = new THREE.Color();
    for (let i = 0; i < this.N; i++) {
      c.setHex(this.COATS[i]);
      K.tint(this.coat, i, c);
      K.tint(this.arm, i * 2, c);
      K.tint(this.arm, i * 2 + 1, c);
      this.men.push({
        i,
        spot: 'below',
        lane: 's',
        n: 0,
        x: 0,
        z: 0,
        yaw: 0,
        way: [],
        step: 0,
        go: 0,
        ph: i * 1.7,
        hand: -1,
      });
    }
    this.reset();
  },
  /* everyone at his place at once (the start; she was put elsewhere) */
  reset() {
    const w = this.duty();
    for (const m of this.men) {
      const s = this.SPOTS[(m.spot = w[m.i])];
      Object.assign(m, { lane: s.l, n: s.n, x: s.at[0], z: s.at[1], yaw: Math.atan2(-s.to[1], s.to[0]), way: [] });
    }
  },
  /* he is sent to a place: back along his lane to where the two part, if it is on the other side, then along its own */
  send(m, spot) {
    const s = this.SPOTS[spot],
      way = [],
      L = this.LANES,
      walk = (lane, a, b) => {
        for (let i = a; i !== b; i += Math.sign(b - a)) way.push(L[lane][i]);
        way.push(L[lane][b]);
      };
    if (m.lane === s.l) walk(s.l, m.n, s.n);
    else {
      walk(m.lane, m.n, 0);
      walk(s.l, 0, s.n);
    }
    way.push(s.at);
    Object.assign(m, { spot, lane: s.l, n: s.n, way });
  },
  update(dt) {
    const work = this.duty();
    for (const m of this.men) {
      if (m.spot !== work[m.i]) {
        // (each turns to in his own time)
        if ((m.slow = (m.slow ?? 0.2 + m.i * 0.45) - dt) < 0) {
          m.slow = undefined;
          this.send(m, work[m.i]);
        }
      }
      const s = this.SPOTS[m.spot];
      let face = Math.atan2(-s.to[1], s.to[0]),
        go = 0;
      if (m.way.length) {
        let left =
          this.PACE * (0.94 + 0.2 * MOOD.energy) * (TRAWL.phase === 'tow' || TRAWL.phase === 'stowed' ? 0.75 : 1) * dt;
        while (left > 0 && m.way.length) {
          const p = m.way[0],
            dx = p[0] - m.x,
            dz = p[1] - m.z,
            l = Math.hypot(dx, dz);
          if (l > 0.05) face = Math.atan2(-dz, dx);
          if (l <= left) {
            m.x = p[0];
            m.z = p[1];
            m.way.shift();
            left -= l;
          } else {
            m.x += (dx / l) * left;
            m.z += (dz / l) * left;
            left = 0;
          }
        }
        go = 1;
      }
      m.go += (go - m.go) * (1 - Math.exp(-dt * 8));
      m.step += dt * 7.2 * m.go;
      m.yaw += angleWrap(face - m.yaw) * (1 - Math.exp(-dt * 7));
      m.ph += dt;
      this.put(m, s, dt);
    }
    for (const q of [this.coat, this.head, this.arm, this.leg]) q.instanceMatrix.needsUpdate = true;
  },
  /* his limbs: how far he bends forward (b), each arm raised forward (a0, a1) and out (o), each leg's swing */
  put(m, s, dt) {
    const i = m.i,
      w = Math.sin(m.step),
      still = 1 - m.go;
    let b = 0.05,
      a0 = 0,
      a1 = 0,
      o = 0.1,
      dip = 0;
    const t = m.ph;
    if (s.pose === 'lever') {
      a0 = 1.15 + 0.22 * Math.sin(t * 1.3);
      a1 = 1.0 + 0.22 * Math.sin(t * 1.3 + 1.6);
      b = 0.14;
    } else if (s.pose === 'guide' || s.pose === 'haul') {
      // hand over hand, the faster the more there is to do
      const q = t * (TRAWL.phase === 'tow' ? 1 : 3.1);
      a0 = 1.2 + 0.5 * Math.sin(q);
      a1 = 1.2 + 0.5 * Math.sin(q + Math.PI);
      b = 0.3 + 0.1 * Math.sin(q * 2);
    } else if (s.pose === 'lean') {
      a0 = a1 = 1.05;
      b = 0.42;
      o = 0.25;
    } else if (s.pose === 'mend') {
      a0 = 0.95 + 0.14 * Math.sin(t * 2.3);
      a1 = 0.95 + 0.26 * Math.sin(t * 2.9 + 1);
      b = 0.36;
      dip = 0.06;
    } else if (s.pose === 'toss') {
      // down to the heap, up, and over the shoulder to the hold
      const q = (t * 0.62 + i * 0.33) % 1,
        down = smoothstep(0, 0.35, q) * (1 - smoothstep(0.45, 0.72, q)),
        up = smoothstep(0.5, 0.74, q) * (1 - smoothstep(0.82, 1, q));
      b = 0.15 + 0.95 * down - 0.1 * up;
      a0 = a1 = 0.45 + 0.75 * down + 1.75 * up;
      dip = 0.16 * down;
      // (a fish leaves his hands at the top of each throw)
      if (still > 0.8 && q > 0.74 && m.hand <= 0.74 && TRAWL.phase === 'sort')
        for (let k = 0; k < this.armful(); k++)
          CATCH.toss([m.x + rand(-0.2, 0.2), TRAWLER.DECK + rand(1.5, 1.8), m.z * 0.9 + rand(-0.2, 0.2)]);
      m.hand = q;
    } else {
      a0 = 0.12 + 0.05 * Math.sin(t * 0.9);
      a1 = 0.16 + 0.05 * Math.sin(t * 0.7);
    }
    b *= still;
    dip *= still;
    a0 = a0 * still + w * 0.55 * m.go;
    a1 = a1 * still - w * 0.55 * m.go;
    const h = TRAWLER.DECK + 0.05 + 0.88 * this.TALL - dip + Math.abs(w) * 0.03 * m.go,
      M = this._m,
      base = this._b,
      hid = m.spot === 'below' && !m.way.length,
      k = hid ? 0 : this.TALL;
    // (upright in a rolling ship: he gives against her heel a little)
    base.makeRotationY(m.yaw).scale(_cS.setScalar(k)).setPosition(m.x, h, m.z);
    for (let q = 0; q < 2; q++) {
      const sd = q ? -1 : 1;
      M.makeRotationZ((q ? -1 : 1) * w * 0.55 * m.go + (dip ? 0.25 * sd * still : 0));
      M.setPosition(0, 0, sd * 0.11);
      this.leg.setMatrixAt(i * 2 + q, this._r.multiplyMatrices(base, M));
    }
    // (the coat and the head are modelled from the planks: the hip is their joint)
    this._t.makeRotationZ(-b);
    const body = base.multiply(this._t);
    M.makeTranslation(0, -0.86, 0);
    this._r.multiplyMatrices(body, M);
    this.coat.setMatrixAt(i, this._r);
    this.head.setMatrixAt(i, this._r);
    for (let q = 0; q < 2; q++) {
      const sd = q ? -1 : 1;
      M.makeRotationZ((q ? a1 : a0) + b * 0.6);
      this._t.makeRotationX(-sd * o);
      M.premultiply(this._t).setPosition(0.01, 0.5, sd * 0.25);
      this.arm.setMatrixAt(i * 2 + q, this._r.multiplyMatrices(body, M));
    }
  },
  /* fish a throw: so many that the heap is gone in the time there is, whoever is at it */
  armful() {
    const throws = (0.62 * 3 * (TRAWL.TIME.sort - 8)) | 0;
    return Math.max(1, Math.ceil(CATCH.n / throws));
  },
};
const _cS = new V3();
