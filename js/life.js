'use strict';
/* ===== What lives round her: gulls, and the shoals as they are seen =====
   - **Gulls**: one flock in two parts. Her own follows her — two or three gliding over the stern while she steams, a
     cloud of them round the net when it comes up (`TRAWL.smell`); the shoal's wheels over the nearest shoal that
     schools at the surface: whoever sees gulls over the sea knows where the fish are. A gull flies after a place that
     goes round the middle of its circle: it flaps when it climbs or lags, glides when it does not, banks into its
     turns; now and then one stoops at the net or at the water and climbs away. By night most of them are asleep
     somewhere.
   - **Shoals** (`FISH.near`, kept by js/trawl.js): a dark, ruffled patch of water (js/water.js, `U.shoals`), and fish
     leaping over it — a few by themselves, some on the beat: they leap anyway, the music only picks the moment.
   Both are instanced, drawn in the scene: `rebase` moves them. The wings are meshes of their own (an inner and an outer
   half each), so one program draws every bird. */
const LIFE = {
  N: CFG.low ? 14 : 26,
  SPAN: 1.5, // birds are drawn this much larger than life: at 80 m they have to be seen
  OFF: 420, // m: a gull this far from its middle that is not wanted is let go
  LENS: 26, // m round the horizon view's camera a gull keeps out of: one in the lens fills the frame
  SHOAL_R: 900, // m: the shoal's gulls are over one this near
  LEAPS: 26,
  LEAP_R: 320, // m: fish leap over shoals this near
  birds: [],
  leaps: [],
  body: null,
  inner: null,
  outer: null,
  fish: null,
  shoal: null, // the one gulls are over
  acc: 0,
  _m: new THREE.Matrix4(),
  _b: new THREE.Matrix4(),
  _l: new THREE.Matrix4(),
  _q: new THREE.Quaternion(),
  _e: new THREE.Euler(0, 0, 0, 'YZX'),
  _p: new V3(),
  _s: new V3(),
  _c: new THREE.Color(),

  init(scene) {
    const K = KIT,
      mat = LAND.kitMat,
      WHITE = 0xf2f1ec,
      GREY = 0xaab1b8,
      BLACK = 0x26282b,
      inst = (mesh, n) => {
        const m = new THREE.InstancedMesh(mesh.geometry, mat, n);
        m.frustumCulled = false;
        m.count = 0;
        scene.add(m);
        return m;
      };
    // the body: a spindle 0.5 m long, its head and its bill forward (+X), its tail a fan
    K.open();
    const pr = [
      [0.3, 0.015],
      [0.24, 0.05],
      [0.16, 0.055],
      [0.04, 0.085],
      [-0.12, 0.07],
      [-0.22, 0.03],
    ];
    K.ink(WHITE, KIND.paint);
    for (let i = 0; i < pr.length - 1; i++)
      K.cyl([pr[i][0], 0, 0], [pr[i + 1][0], 0, 0], pr[i][1], pr[i + 1][1], 7, false);
    K.tri([-0.18, 0.01, 0], [-0.36, 0.0, 0.085], [-0.36, 0.0, -0.085]);
    K.ink(0xe8b23a, KIND.paint).cyl([0.29, -0.005, 0], [0.37, -0.02, 0], 0.016, 0.004, 5);
    this.body = inst(K.mesh(mat), this.N);
    // a wing along +Z from the shoulder: the inner half, and the outer with its black tip
    K.open();
    K.ink(GREY, KIND.paint).quad([0.1, 0, 0], [0.13, 0, 0.32], [-0.04, 0, 0.32], [-0.1, 0, 0]);
    this.inner = inst(K.mesh(mat), this.N * 2);
    K.open();
    K.ink(GREY, KIND.paint).quad([0.13, 0, 0], [0.06, 0, 0.26], [-0.05, 0, 0.26], [-0.04, 0, 0]);
    K.ink(BLACK, KIND.paint).tri([0.06, 0, 0.26], [-0.07, 0, 0.42], [-0.05, 0, 0.26]);
    this.outer = inst(K.mesh(mat), this.N * 2);
    this.fish = new THREE.InstancedMesh(CATCH.meshes.tuna.geometry, mat, this.LEAPS);
    for (let i = 0; i < this.LEAPS; i++) this.fish.setColorAt(i, this._c.setRGB(0.8, 0.85, 0.9));
    this.fish.frustumCulled = false;
    this.fish.count = 0;
    scene.add(this.fish);
    for (let i = 0; i < this.N; i++)
      this.birds.push({
        on: false,
        own: i >= 7, // (the first seven are the shoal's)
        p: new V3(),
        v: new V3(),
        a: 0,
        w: 1,
        r: 10,
        h: 8,
        flap: Math.random() * TAU,
        beat: 0,
        bank: 0,
        stoop: -1,
        next: rand(4, 20),
      });
    for (let i = 0; i < this.LEAPS; i++)
      this.leaps.push({ on: false, p: new V3(), v: new V3(), s: 1, yaw: 0, roll: 0 });
  },
  reset() {
    for (const b of this.birds) b.on = false;
    for (const l of this.leaps) l.on = false;
    this.shoal = null;
  },
  rebase(dx, dz) {
    for (const b of this.birds) {
      b.p.x -= dx;
      b.p.z -= dz;
    }
    for (const l of this.leaps) {
      l.p.x -= dx;
      l.p.z -= dz;
    }
  },
  /* a gull comes in from far off, or is let out at once (the start) */
  enter(b, cx, cz, far) {
    const a = rand(TAU);
    b.on = true;
    b.r = b.own ? rand(5, 24) : rand(8, 40);
    b.h = b.own ? rand(5, 17) : rand(4, 18);
    b.w = (Math.random() < 0.5 ? -1 : 1) * rand(0.8, 1.2);
    b.a = a;
    b.stoop = -1;
    b.p.set(cx + Math.cos(a) * far, b.h + far * 0.08, cz + Math.sin(a) * far);
    b.v.set(-Math.cos(a) * 9, 0, -Math.sin(a) * 9);
  },
  gulls(dt) {
    const S = SHIP,
      R = TRAWL,
      gear = (MOOD.gear - MOOD.FLOOR.gear) / (1 - MOOD.FLOOR.gear),
      day = lerp(0.3, 1, 1 - SKYB.night),
      own = this.N - 7,
      want = Math.round(clamp((0.16 + 0.84 * R.smell) * (0.85 + 0.3 * gear), 0, 1) * own * day);
    // where her own gather: over the stern; over the bag while it is in the water
    const bag = GEAR.cod.visible && (R.phase === 'haul' || R.phase === 'lift'),
      c = S.local(bag ? GEAR.cod.position : _lStern, _lC);
    const s = this.shoal;
    let mine = 0,
      theirs = 0,
      k = 0;
    for (const b of this.birds) {
      const cx = b.own ? c.x : s ? s.x - ORIGIN.x : c.x,
        cz = b.own ? c.z : s ? s.z - ORIGIN.z : c.z,
        need = b.own ? mine++ < want : s && theirs++ < 7 * day * s.k;
      if (!b.on) {
        // (they come one by one, not all at once)
        if (need && Math.random() < dt * 0.5) this.enter(b, cx, cz, rand(90, 220));
        else continue;
      }
      // the place it flies after: round the middle, higher and lower by turns
      const sp = 9.5 / Math.max(6, b.r);
      b.a += b.w * sp * dt * (0.75 + 0.35 * gear);
      let tx = cx + Math.cos(b.a) * b.r,
        ty = b.h + 2.2 * Math.sin(T * 0.37 + b.flap * 0.01 + b.r),
        tz = cz + Math.sin(b.a) * b.r;
      if (!need) {
        // it goes off, the way it happens to fly
        tx = b.p.x + b.v.x * 5;
        tz = b.p.z + b.v.z * 5;
        ty = 30;
        if (Math.hypot(b.p.x - cx, b.p.z - cz) > this.OFF) {
          b.on = false;
          continue;
        }
      } else if (b.stoop < 0 && (b.next -= dt * (0.4 + 1.6 * (b.own ? R.smell : 0.8))) < 0) {
        b.stoop = 0;
        b.next = rand(5, 22);
      }
      if (b.stoop >= 0) {
        // down at the net, at the fish, and up again
        b.stoop += dt;
        tx = cx + Math.cos(b.a) * 2.5;
        tz = cz + Math.sin(b.a) * 2.5;
        ty = b.own && !bag ? 5 : 0.7;
        if (b.stoop > 2.6 || b.p.y < ty + 0.4) b.stoop = -1;
      }
      // it steers after that place: as fast as it can fly, as tight as it can turn
      const dx = tx - b.p.x,
        dy = ty - b.p.y,
        dz = tz - b.p.z,
        d = Math.hypot(dx, dy, dz) || 1,
        top = b.stoop >= 0 ? 15 : clamp(7 + d * 0.28, 7, 14),
        g = 1 - Math.exp(-dt * 1.9),
        vx = b.v.x,
        vz = b.v.z;
      b.v.x += ((dx / d) * top - b.v.x) * g;
      b.v.y += (clamp((dy / d) * top, -8, 4.5) - b.v.y) * g;
      b.v.z += ((dz / d) * top - b.v.z) * g;
      if (CFG.cam !== 'iso') {
        const e = _lEye.copy(b.p).sub(CAM.persp.position),
          q = e.length() || 1;
        if (q < this.LENS) b.p.addScaledVector(e, ((this.LENS - q) / q) * Math.min(1, dt * 3));
      }
      b.p.addScaledVector(b.v, dt);
      // never into the sea, nor through her mast
      const sea = waveH(b.p.x, b.p.z) + 0.5;
      if (b.p.y < sea) {
        b.p.y = sea;
        b.v.y = Math.max(b.v.y, 2);
      }
      const hv = Math.hypot(b.v.x, b.v.z) || 1,
        turn = dt > 0 ? (vx * b.v.z - vz * b.v.x) / (hv * hv * dt) : 0;
      b.bank += (clamp(turn * 0.9, -1.1, 1.1) - b.bank) * (1 - Math.exp(-dt * 3));
      // it beats its wings to climb or to catch up, else it glides on them
      const work =
        clamp(0.15 + b.v.y * 0.35 + (top - hv) * 0.12 + 0.15 * gear, 0, 1) * (b.stoop >= 0 && b.v.y < 0 ? 0 : 1);
      b.beat += (work - b.beat) * (1 - Math.exp(-dt * 2.5));
      b.flap += dt * (9 + 7 * b.beat);
      const lift = Math.sin(b.flap) * 0.75 * b.beat + 0.13,
        fold = Math.sin(b.flap - 0.9) * 0.7 * b.beat - 0.24 - (b.stoop >= 0 && b.v.y < -2 ? 0.5 : 0);
      this._e.set(b.bank, Math.atan2(-b.v.z, b.v.x), clamp(Math.atan2(b.v.y, hv), -0.9, 0.5));
      this._b.compose(this._p.copy(b.p), this._q.setFromEuler(this._e), this._s.setScalar(this.SPAN));
      this.body.setMatrixAt(k, this._b);
      for (let i = 0; i < 2; i++) {
        // (the port wing is the starboard one mirrored)
        const sd = i ? -1 : 1;
        this._l.makeRotationX(-lift).setPosition(0.02, 0.03, 0.04);
        this._m.makeScale(1, 1, sd).multiply(this._l);
        this._l.copy(this._b).multiply(this._m);
        this.inner.setMatrixAt(k * 2 + i, this._l);
        this._m.makeRotationX(-fold).setPosition(0, 0, 0.32);
        this._l.multiply(this._m);
        this.outer.setMatrixAt(k * 2 + i, this._l);
      }
      k++;
    }
    this.flying = k;
    this.body.count = k;
    this.inner.count = this.outer.count = k * 2;
    for (const m of [this.body, this.inner, this.outer]) {
      m.visible = k > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  },
  /* one fish out of the water at (x, z) of the scene, of that kind */
  leap(x, z, kind) {
    const i = this.leaps.findIndex(l => !l.on);
    if (i < 0) return;
    const l = this.leaps[i],
      a = rand(TAU),
      v = rand(1.5, 3.4),
      big = kind ? clamp(0.75 * Math.pow(kind.kg[0], 0.16), 0.55, 1.7) : 0.8;
    l.on = true;
    l.s = big * rand(0.85, 1.15);
    l.yaw = Math.atan2(-Math.sin(a), Math.cos(a));
    l.roll = rand(-0.5, 0.5);
    l.p.set(x, waveH(x, z) - 0.2, z);
    l.v.set(Math.cos(a) * v, rand(3.2, 5) * Math.sqrt(big), Math.sin(a) * v);
    if (kind) this.fish.setColorAt(i, this._c.setHex(kind.belly).lerp(_lBack.setHex(kind.back), 0.45));
    this.fish.instanceColor.needsUpdate = true;
    this.splash(x, z, 3);
  },
  splash(x, z, n) {
    const y = waveH(x, z);
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        v = rand(0.3, 1.1);
      FX.spray.spawn(x, y + 0.1, z, Math.cos(a) * v, rand(1, 2.4), Math.sin(a) * v, rand(0.5, 0.8), 0.25, 0.8, 0.5);
    }
  },
  shoals(dt) {
    const R = TRAWL,
      ox = ORIGIN.x,
      oz = ORIGIN.z,
      near = R.shoals.filter(s => s.kind.top);
    this.shoal = near[0] && near[0].dist < this.SHOAL_R && near[0].k > 0.2 ? near[0] : null;
    // the three nearest to the water's shader; one that swims deep shows next to nothing
    for (let i = 0; i < 3; i++) {
      const s = R.shoals[i],
        u = WATER.U.shoals[i].value;
      if (!s) {
        u.w = 0;
        continue;
      }
      u.set(s.x - ox, s.z - oz, s.R, s.k * (s.kind.top ? 0.9 : 0.35));
    }
    // leaping: so many a second by themselves, and a few together on the beat
    const beats = MOOD.takeBeats(),
      s = near[0] && near[0].dist < this.LEAP_R ? near[0] : null,
      place = (r, n) => {
        const a = rand(TAU),
          q = Math.sqrt(Math.random()) * r;
        for (let i = 0; i < n; i++)
          this.leap(s.x - ox + Math.cos(a) * q + rand(-4, 4), s.z - oz + Math.sin(a) * q + rand(-4, 4), s.kind);
      };
    if (s) {
      this.acc += dt * s.k * 0.55 * (0.6 + MOOD.gear);
      while (this.acc >= 1) {
        this.acc--;
        place(s.R * 0.8, randi(1, 2));
      }
      for (const b of beats) if (b.strength > 0.3 && Math.random() < 0.6) place(s.R * 0.8, randi(1, 3));
    }
    const M = this.fish;
    let last = 0;
    for (let i = 0; i < this.LEAPS; i++) {
      const l = this.leaps[i];
      if (l.on) {
        l.v.y -= 9.8 * dt;
        l.p.addScaledVector(l.v, dt);
        if (l.v.y < 0 && l.p.y < waveH(l.p.x, l.p.z) - 0.15) {
          l.on = false;
          this.splash(l.p.x, l.p.z, 4);
        }
      }
      if (l.on) last = i + 1;
      this._e.set(l.roll, l.yaw, Math.atan2(l.v.y, Math.hypot(l.v.x, l.v.z)));
      M.setMatrixAt(i, this._m.compose(l.p, this._q.setFromEuler(this._e), this._s.setScalar(l.on ? l.s : 0)));
    }
    M.count = last;
    M.visible = last > 0;
    M.instanceMatrix.needsUpdate = true;
  },
  update(dt) {
    this.shoals(dt);
    this.gulls(dt);
  },
};
const _lStern = new V3(-12, 4, 0),
  _lC = new V3(),
  _lEye = new V3(),
  _lBack = new THREE.Color();
