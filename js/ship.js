'use strict';
/* ===== The ship in the world =====
   `ORIGIN`: the scene is a window on the world. The ship sails for days, and a float cannot hold a place 100 km from
   zero to the centimetre — so everything in the scene is kept near zero and, when she has gone `ORIGIN.R` m from it,
   the whole scene is moved back under her (`rebase`, js/main.js): a place in the world is `ORIGIN` + its place in the
   scene, the first of them kept as a double.
   `SHIP`: the trawler as a thing that moves.
   - **The helm** (js/helm.js) says where she should head and how much way she should have (`SHIP.want`); she does
     the rest as a ship does — the rudder comes over at its own pace, she swings into the turn and out of it, she
     gathers way over many seconds and carries it when the engine eases. No sideways motion, no stopping dead.
   - **She floats on the sea the shader draws**: `waveH` under her bow, her stern, each beam and her middle gives the
     height, the trim and the heel she is pushed towards, and three springs with her mass take her there — late, and
     past it. She heels out of a turn. A bow that comes down hard into a sea throws spray (`FX.spray`) and flares the
     wash round her (`WAKE.slam`).
   - **Her lamps**: on from dusk (`lights`), each a glow (`FX.glow`); the two floodlights light her own deck in her
     material and the water round her in the sea's. */
const ORIGIN = {
  x: 0,
  z: 0,
  R: 1536, // how far she sails from the scene's zero before the scene is moved back under her
  STEP: 96, // … by whole steps of this (a multiple of the sea's finest square in both presets)
};
const SHIP = {
  VMAX: 5.2, // m/s: ten knots, steaming
  RMAX: 0.13, // rad/s: her turn at full rudder and full speed (a circle some 80 m across)
  RUD: 0.45, // the rudder goes hard over in ~2 s
  SPRING: { heave: [3.2, 0.7], pitch: [3.4, 0.7], roll: [2.3, 0.45] }, // [how stiff rad/s, how damped]
  HEEL: 0.115, // how much she leans out of a turn, rad per (rad/s · m/s)
  SINK: 0.24, // she swims this deep by her model's waterline: laden, and so that a sea seldom bares her bottom
  model: null,
  x: 0,
  z: 0,
  // her heading as a compass bearing, radians: 0 north (−Z), π/2 east (+X). She starts east of south, so that the
  // view from off her quarter looks south: the sun or the moon and its path are in the first picture
  hdg: 2.72,
  v: 0,
  r: 0,
  rud: 0,
  thr: 0,
  heave: 0,
  pitch: 0,
  roll: 0,
  vh: 0,
  vp: 0,
  vr: 0,
  lights: 0,
  dip: 0, // how deep the bow is in the sea, and how fast it is going in
  slamT: 0,
  sprayAcc: 0,
  want: { hdg: 2.72, thr: 0 },
  fwd: new V3(0, 0, -1),

  init(scene) {
    this.model = TRAWLER.build();
    scene.add(this.model.group);
    this.fwd.set(Math.sin(this.hdg), 0, -Math.cos(this.hdg));
    this.settle();
  },
  /* put her on the sea as it is now, at rest (the start, a test) */
  settle() {
    const b = this.afloat();
    this.heave = b.h;
    this.pitch = b.p;
    this.roll = b.r;
    this.vh = this.vp = this.vr = 0;
    this.pose();
  },
  /* the sea under her: the height, the trim and the heel it would give her — the plane that fits the sea best at
     eight places round her waterline (they are laid out evenly, so each of the three is a plain sum) */
  FLOAT: [
    [11, 0],
    [-11, 0],
    [6, 3],
    [6, -3],
    [-6, 3],
    [-6, -3],
    [0, 3.4],
    [0, -3.4],
  ],
  // the corners of the working deck, where the sea comes nearest it: [x, z] in her frame
  EDGE: [
    [-12.6, 3.1],
    [-12.6, -3.1],
    [-5, 3.5],
    [-5, -3.5],
  ],
  DRY: 0.3, // m: the deck's edge is never nearer the sea than this — she is lifted (her reserve of buoyancy)
  afloat() {
    const f = this.fwd,
      at = (a, b) => waveH(this.x + f.x * a - f.z * b, this.z + f.z * a + f.x * b);
    let h = 0,
      hx = 0,
      hz = 0,
      xx = 0,
      zz = 0;
    for (const [a, b] of this.FLOAT) {
      const y = at(a, b);
      h += y;
      hx += y * a;
      hz += y * b;
      xx += a * a;
      zz += b * b;
    }
    _float.h = h / this.FLOAT.length;
    _float.p = Math.atan(hx / xx);
    // (the sea higher to port heels her to starboard)
    _float.r = -Math.atan(hz / zz) * 0.85;
    _float.bow = at(11.5, 0);
    return _float;
  },
  /* how much the sea asks her up so that her deck's edge stays dry, as she lies now */
  awash() {
    let need = 0;
    for (const [a, b] of this.EDGE) {
      const p = this.local(_lp.set(a, TRAWLER.DECK, b), _lq);
      need = Math.max(need, this.DRY - (p.y - waveH(p.x, p.z)));
    }
    return need;
  },
  pose() {
    const g = this.model.group;
    g.position.set(this.x, this.heave - this.SINK, this.z);
    // (her model looks along +X: turned so that it looks along her heading; then her trim, then her heel)
    g.rotation.set(this.roll, Math.PI / 2 - this.hdg, this.pitch, 'YZX');
    g.updateMatrixWorld(true);
  },
  /* a point of her model in the scene */
  local(p, out) {
    return out.copy(p).applyMatrix4(this.model.group.matrixWorld);
  },
  /* the helm: rudder → turn, engine → way */
  sail(dt) {
    const S = this,
      W = S.want;
    const err = angleWrap(W.hdg - S.hdg),
      cmd = clamp(err * 1.7 - S.r * 4.5, -1, 1);
    S.rud += clamp(cmd - S.rud, -S.RUD * dt, S.RUD * dt);
    const sf = clamp(S.v / S.VMAX, 0, 1),
      // (a rudder bites by the water past it: her way, and the screw's race when the engine is ahead)
      bite = Math.pow(sf, 0.6) * 0.55 + 0.45 * Math.sqrt(S.thr),
      rt = S.rud * S.RMAX * bite;
    S.r += (rt - S.r) * (1 - Math.exp(-dt / 1.6));
    S.hdg = angleWrap(S.hdg + S.r * dt);
    S.thr += clamp(W.thr - S.thr, -dt / 2.5, dt / 2.5);
    const vt = S.thr * S.VMAX * (1 - 0.22 * Math.abs(S.rud));
    S.v += (vt - S.v) * (1 - Math.exp(-dt / (vt > S.v ? 7 : 11)));
    S.fwd.set(Math.sin(S.hdg), 0, -Math.cos(S.hdg));
    S.x += S.fwd.x * S.v * dt;
    S.z += S.fwd.z * S.v * dt;
    return sf;
  },
  update(dt) {
    const S = this,
      sf = S.sail(dt);
    // ---- afloat: three springs towards what the sea under her asks
    const b = S.afloat(),
      spring = (x, v, to, [w, z]) => v + (w * w * (to - x) - 2 * z * w * v) * dt;
    S.vh = spring(S.heave, S.vh, b.h, S.SPRING.heave);
    S.vp = spring(S.pitch, S.vp, b.p + 0.012 * sf, S.SPRING.pitch);
    S.vr = spring(S.roll, S.vr, b.r - S.HEEL * S.r * S.v, S.SPRING.roll);
    S.heave += S.vh * dt;
    S.pitch += S.vp * dt;
    S.roll += S.vr * dt;
    S.pose();
    const up = S.awash();
    if (up > 0) {
      S.heave += up;
      S.vh = Math.max(S.vh, 0);
      S.pose();
    }
    // ---- the bow in the sea: how deep, and how fast it is going in
    const bowY = S.heave + Math.sin(S.pitch) * 11.5,
      dip = b.bow - bowY,
      rate = dt > 0 ? (dip - S.dip) / dt : 0;
    S.dip = dip;
    S.slamT -= dt;
    const lively = 0.7 + 0.6 * ((MOOD.sparkle - MOOD.FLOOR.sparkle) / (1 - MOOD.FLOOR.sparkle));
    if (rate > S.SLAM && dip > -0.25 && sf > 0.25 && S.slamT <= 0) {
      const k = clamp((rate - S.SLAM) / 1.2, 0.25, 1) * sf;
      S.slamT = 1.4;
      WAKE.slam = Math.max(WAKE.slam, k);
      S.burst(Math.round(26 * k * lively), 2.2 + 3.4 * k);
      SOUND.bow(k);
    }
    // … and on a heavy beat she comes down on the next one harder: only if she is coming down on one
    else if (S.slamT <= 0 && sf > 0.3 && S.vp < -0.004 && dip > -1.4 && MOOD.hit(0.45, 'bass')) {
      S.slamT = 1.2;
      WAKE.slam = Math.max(WAKE.slam, 0.55 * sf);
      S.burst(Math.round(15 * sf * lively), 2.6);
      SOUND.bow(0.55 * sf);
    }
    // a steady feather at the stem while she has way on
    S.sprayAcc += dt * sf * sf * 9 * lively;
    while (S.sprayAcc >= 1) {
      S.sprayAcc -= 1;
      S.burst(1, 1.3);
    }
    S.model.tick(dt);
    // ---- lamps: on from dusk
    const on = Math.max(smoothstep(0.35, 0.65, SKYB.night), smoothstep(0.5, 0.75, WEATHER.now.gloom));
    S.lights += (on - S.lights) * (1 - Math.exp(-dt / 0.8));
    const U = S.model.U;
    U.lights.value = S.lights;
    S.local(S.model.floodA, U.lampA.value);
    S.local(S.model.floodB, U.lampB.value);
    U.skyUp.value.copy(PAL.skyTop);
    U.skyLow.value.copy(PAL.skyHor);
    for (const l of S.model.lamps) {
      const c = l.col || (l.col = new THREE.Color(l.c)),
        p = S.local(_lp.set(l.p[0], l.p[1], l.p[2]), l.w || (l.w = new V3()));
      FX.glow.add(p, c, l.s * 2.6, S.lights * (l.k === 'flood' || l.k === 'work' ? 0.9 : 1.2));
    }
  },
  SLAM: 1.1, // m/s: a bow going into the sea faster than this throws it up
  /* n clouds of spray from the stem, each side, thrown up and out and carried on with her */
  burst(n, up) {
    const S = this,
      f = S.fwd;
    for (let i = 0; i < n; i++) {
      const sd = Math.random() < 0.5 ? -1 : 1,
        a = 9.5 + Math.random() * 2.2,
        o = sd * (0.5 + Math.random() * 0.9),
        out = sd * (1.2 + Math.random() * 2.6),
        vf = S.v * (0.35 + Math.random() * 0.5);
      FX.spray.spawn(
        S.x + f.x * a - f.z * o,
        S.heave + Math.sin(S.pitch) * a + 0.2 + Math.random() * 0.5,
        S.z + f.z * a + f.x * o,
        f.x * vf - f.z * out,
        up * (0.45 + Math.random() * 0.75),
        f.z * vf + f.x * out,
        0.7 + Math.random() * 0.9,
        0.5 + Math.random() * 0.5,
        1.6 + Math.random() * 1.8 + up * 0.25,
        0.35 + Math.random() * 0.4
      );
    }
  },
  rebase(dx, dz) {
    this.x -= dx;
    this.z -= dz;
    this.pose();
  },
};
const _float = { h: 0, p: 0, r: 0, bow: 0 },
  _lp = new V3(),
  _lq = new V3();
