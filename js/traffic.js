'use strict';
/* ===== Others at sea =====
   Ships (js/ships.js has the models; a trawler like her in another company's paint is TRAWLER.build's), one of each and
   three small boats, built at the start (hidden — the warm-up compiles them), let in now and then: which, js/meet.js
   says by the water, the hour and the weather. Each sails a straight course through clear water all the way
   (`WORLD.clear`) that passes her at the distance its row has (`cpa`). The big ones begin on the horizon, anywhere; the
   small ones (`NEAR`) nearer, and their course is laid to cross ahead of the view, where she will be by then — or they
   would never be seen. They are let go when they are far and going away. One that would run her down turns, one that she
   would run down makes way (`keep`).
   They ride the sea, the small ones more, those under sail heeled; at night they show their lights.
   `met`: what has been close enough to be seen, with somebody to see it, is noted in the log (the awards ask).
   **The ghost ship** (`GHOST`) is none of them: no row, no lights but a lantern, no wake, and the sea does not move her. */
const TRAFFIC = {
  GAP: [45, 150], // s between one let in and the next
  MOST: 4, // so many at once (those of a storm not counted)
  NEAR: 4000, // m: one let in nearer than this is laid across the view
  // rad to either side of where the horizon view looks that one let in passes: one let in near, one from the horizon
  // (anywhere round her, a carrier group passed astern of the view and was noted unseen: the user, 2026-12-21)
  ACROSS: [0.5, 1.1],
  LEAD: 0.8, // of the way she will have made as it comes by that is reckoned with
  REST: 1500, // s before the same one comes again
  GONE: 1500, // m further off than it was let in, it is let go
  // the small boats: by an island this near; they look `AHEAD` m and turn off the land at `TURN` rad/s
  BOATS: { SEE: 4200, DEPTH: [9, 38], OFF: [230, 2400], GONE: 5000, AHEAD: 25, TURN: 0.6 },
  PUSH: 2.6, // m/s at least one too near her is moved off
  SEEN: [650, 9], // met: within so many m, or lengths of the ship — and in the horizon view's frame (`sight`)
  FRAME: 0.85, // of the frame's half-width and half-height it is in
  ships: [],
  next: 25,
  _p: new V3(),
  _f: new V3(),
  _w: { y: 0, nx: 0, ny: 1, nz: 0 },
  _c: new THREE.Color(),

  init(scene) {
    const add = (key, made) => {
      made.group.visible = false;
      scene.add(made.group);
      const row = MEET.SHIPS.find(r => r.id === key);
      this.ships.push({ key, row, ...made, on: false, x: 0, z: 0, hdg: 0, v: 0, rest: 0, seen: false });
    };
    add('coaster', SHIPS.coaster());
    add('tanker', SHIPS.tanker());
    const t = TRAWLER.build({ hull: 0x2b5876, house: 0xe6e2d6, trim: 0xd7cfb5, band: 0x8b2b22, anti: 0x3c2a26 }, true);
    t.U.lampA.value.set(0, -1e4, 0);
    t.U.lampB.value.set(0, -1e4, 0);
    for (const m of t.group.children) m.castShadow = m.receiveShadow = true;
    add('trawler', { group: t.group, lamps: t.lamps.map(l => ({ p: l.p, c: l.c })), U: t.U, len: TRAWLER.LEN });
    for (const k of ['box', 'ferry', 'tug', 'icebreaker', 'yacht', 'tall', 'lifeboat']) add(k, SHIPS[k]());
    add('carrier', SHIPS.group());
    for (let i = 0; i < 3; i++) add('boats', SHIPS.boat(i));
    GHOST.init(scene);
  },
  reset() {
    for (const s of this.ships) {
      s.on = s.group.visible = false;
      s.rest = 0;
    }
    this.next = rand(5, 20);
    GHOST.reset();
  },
  rebase(dx, dz) {
    for (const s of this.ships) {
      s.x -= dx;
      s.z -= dz;
    }
    GHOST.rebase(dx, dz);
  },
  /* what js/meet.js asks of the moment */
  moment() {
    const w = WEATHER.now;
    return {
      temp: WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z),
      night: SKYB.night,
      storm: w.storm,
      fog: w.fog,
    };
  },
  /* one was seen: noted, and the awards asked */
  met(id) {
    const m = LOG.d.met;
    m[id] = (m[id] || 0) + 1;
    if (m[id] === 1) YARD.check();
  },
  /* is it in the picture: in the horizon view in its frame; the isometric one, a hundred metres of sea, holds none of
     the big ones, and there it is enough to be near */
  sight(x, z) {
    if (CFG.cam === 'iso') return true;
    const c = CAM.view,
      f = c.getWorldDirection(this._f);
    // (behind the eye a projection comes out in the frame again, turned over)
    if ((x - c.position.x) * f.x + (z - c.position.z) * f.z <= 0) return false;
    const p = this._p.set(x, 4, z).project(c);
    return Math.abs(p.x) < this.FRAME && Math.abs(p.y) < this.FRAME;
  },
  /* a ship let in: a course through clear water passing her — or where she will be — so far off */
  launch(s) {
    if (s.key === 'boats') return this.fishers(s);
    const r = s.row,
      iso = CFG.cam === 'iso',
      near = r.from < this.NEAR,
      v = rand(...r.v),
      /* (where she will be as it comes by — the way she is on she is not on for long: most of it is reckoned with; a
         big one from the horizon was laid where she had been, a quarter of an hour astern of the view, unseen) */
      lead = SHIP.v * (r.from / v) * this.LEAD,
      tx = ORIGIN.x + CAM.tgt.x + SHIP.fwd.x * lead,
      tz = ORIGIN.z + CAM.tgt.z + SHIP.fwd.z * lead,
      need = s.len < 30 ? 9 : 25;
    for (let tries = 0; tries < 12; tries++) {
      // the bearing she is passed on, and the course square to it
      const w = this.ACROSS[near ? 0 : 1],
        b = iso ? rand(TAU) : CAM.az * DEG + rand(-w, w),
        c = rand(...((iso && r.iso) || r.cpa)),
        a = b + (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2),
        dx = Math.sin(a),
        dz = -Math.cos(a),
        x0 = tx + Math.sin(b) * c - dx * r.from,
        z0 = tz - Math.cos(b) * c - dz * r.from,
        d1 = near ? 60 : 150;
      let ok = true;
      for (let d = 0; d <= r.from * 2 && ok; d += d1) ok = WORLD.clear(x0 + dx * d, z0 + dz * d, need);
      if (!ok) continue;
      Object.assign(s, { on: true, x: x0 - ORIGIN.x, z: z0 - ORIGIN.z, hdg: a, v, seen: false });
      s.group.visible = true;
      return true;
    }
    return false;
  },
  /* the small boats: all of them together, at work in the shallows off an island that is near */
  fishers(s) {
    const B = this.BOATS,
      x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      isles = WORLD.near(x, z, B.SEE, 'land').filter(f => f.kind === 'island' && f.R > 150);
    for (let tries = 0; tries < 14 && isles.length; tries++) {
      const f = pick(isles),
        a = Math.atan2(x - f.x, -(z - f.z)) + rand(-1.1, 1.1);
      let d = f.R * 0.8;
      while (d < f.R * 4 && WORLD.depth(f.x + Math.sin(a) * d, f.z - Math.cos(a) * d) < B.DEPTH[0]) d += 15;
      d += rand(20, 90);
      const px = f.x + Math.sin(a) * d,
        pz = f.z - Math.cos(a) * d,
        off = Math.hypot(px - x, pz - z);
      if (WORLD.depth(px, pz) > B.DEPTH[1] || off < B.OFF[0] || off > B.OFF[1]) continue;
      let n = 0;
      for (const q of this.ships) {
        if (q.key !== s.key) continue;
        const e = n * 2.2 + rand(1),
          w = n ? rand(38, 95) : 0,
          qx = px + Math.sin(e) * w,
          qz = pz - Math.cos(e) * w;
        n++;
        if (!WORLD.clear(qx, qz, 6)) continue;
        Object.assign(q, {
          on: true,
          x: qx - ORIGIN.x,
          z: qz - ORIGIN.z,
          hdg: rand(TAU),
          v: rand(...s.row.v),
          seen: false,
        });
        q.group.visible = true;
      }
      return s.on;
    }
    return false;
  },
  go(s) {
    s.on = s.group.visible = false;
    s.rest = T + this.REST;
  },
  /* who comes next */
  admit() {
    const on = new Set(this.ships.filter(s => s.on && !s.row.storm).map(s => s.key)),
      full = on.size >= this.MOST,
      busy = r => this.ships.some(s => s.key === r.id && (s.on || T < s.rest)),
      r = MEET.choose(MEET.SHIPS, this.moment(), Math.random, q => busy(q) || (full && !q.storm));
    return !!r && this.launch(this.ships.find(s => s.key === r.id));
  },
  /* nobody is run down: a ship whose way leads too near her turns; what lies in her way moves out of it */
  keep(s, dt) {
    const rx = s.x - SHIP.x,
      rz = s.z - SHIP.z,
      d = Math.hypot(rx, rz) || 1,
      safe = s.len / 2 + 30;
    if (d > 900) return;
    if (d < safe) {
      // (at least as fast as she comes: slower, one dead ahead of her went through her hull)
      const push = Math.max(this.PUSH, Math.abs(SHIP.v) + 1);
      s.x += (rx / d) * push * dt;
      s.z += (rz / d) * push * dt;
    }
    const vx = Math.sin(s.hdg) * s.v - SHIP.fwd.x * SHIP.v,
      vz = -Math.cos(s.hdg) * s.v - SHIP.fwd.z * SHIP.v,
      vv = vx * vx + vz * vz,
      t = vv > 0.01 ? -(rx * vx + rz * vz) / vv : -1;
    if (t < 0 || t > 120) return;
    // (where she would be off at the nearest, and to which side of her own way that is)
    const cx = rx + vx * t,
      cz = rz + vz * t;
    if (Math.hypot(cx, cz) > safe) return;
    const side = Math.sign(cx * Math.cos(s.hdg) + cz * Math.sin(s.hdg)) || 1;
    s.hdg = angleWrap(s.hdg + side * Math.min(0.03, (0.35 * s.v) / s.len) * dt);
  },
  update(dt) {
    const tx = CAM.tgt.x,
      tz = CAM.tgt.z,
      lights = LAND.lights;
    // (nobody is let in while nobody looks: one would pass unseen, and not come again for `REST` s)
    if (!AWAY.on && (this.next -= dt) <= 0) {
      this.admit();
      this.next = rand(...this.GAP);
    }
    for (const s of this.ships) {
      if (!s.on) continue;
      this.keep(s, dt);
      // (the small boats keep off their island: put down by it on a heading of chance, half of them ran up the beach)
      const B = this.BOATS;
      if (
        s.key === 'boats' &&
        !WORLD.clear(ORIGIN.x + s.x + Math.sin(s.hdg) * B.AHEAD, ORIGIN.z + s.z - Math.cos(s.hdg) * B.AHEAD, 4)
      )
        s.hdg = angleWrap(s.hdg + B.TURN * dt);
      const dx = Math.sin(s.hdg),
        dz = -Math.cos(s.hdg);
      s.x += dx * s.v * dt;
      s.z += dz * s.v * dt;
      const rx = s.x - tx,
        rz = s.z - tz,
        d = Math.hypot(rx, rz);
      if (s.key === 'boats' ? d > this.BOATS.GONE : d > s.row.from + this.GONE && rx * dx + rz * dz > 0) {
        this.go(s);
        continue;
      }
      if (!s.seen && !AWAY.on && d < Math.max(this.SEEN[0], s.len * this.SEEN[1]) && this.sight(s.x, s.z)) {
        s.seen = true;
        this.met(s.key);
      }
      // she rides the sea, a long hull less than a short one
      const w = waveAt(s.x, s.z, this._w),
        k = clamp(40 / s.len, 0.15, 1),
        g = s.group,
        heel = s.heel ? s.heel * (0.85 + 0.5 * WIND.k + 0.14 * Math.sin(T * 0.8)) : 0;
      g.position.set(s.x, w.y * k - 0.1, s.z);
      // (her trim from the sea's slope along her, her heel from its slope across)
      g.rotation.set(
        (w.nz * dx - w.nx * dz) * k * 0.6 + heel,
        Math.PI / 2 - s.hdg,
        -(w.nx * dx + w.nz * dz) * k * 0.6,
        'YZX'
      );
      g.updateMatrixWorld(true);
      if (s.U) {
        s.U.lights.value = lights;
        // (a ship of the kit's own paint — the trawler that passes — mirrors the hour's sky in her glass, not noon's)
        s.U.skyUp.value.copy(PAL.skyTop);
        s.U.skyLow.value.copy(PAL.skyHor);
      }
      this.lit(s.lamps, g, lights * 1.4);
    }
    GHOST.update(dt);
  },
  /* somebody's lamps, so bright (js/land.js' rig asks it too) */
  lit(lamps, g, k) {
    if (k <= 0.03) return;
    for (const l of lamps) {
      if (l.blink && (T / l.blink) % 1 > 0.3) continue;
      const c = l.col || (l.col = new THREE.Color(l.c));
      LAND.glow(g.localToWorld(this._p.set(l.p[0], l.p[1], l.p[2])), c, l.s || 1.2, k);
    }
  },
};

/* ===== The ship that is not there =====
   A full-rigged ship in rags (SHIPS.rigged), seen now and then deep in the night or in a thick fog: she comes out of
   nothing some way off, keeps pace with whoever looks at her, level on a sea that does not move her, and is gone — at once
   if she is come near. A material of its own: pale, lit a little from within, thinning by a noise as she goes. */
const GHOST = {
  OFF: { night: [300, 460], fog: [120, 175], iso: [52, 68] }, // m off she shows herself
  SHY: { horizon: 95, iso: 38 }, // … and nearer than which she does not stay
  IN: 14, // s she takes to come, to go
  OUT: 7,
  STAY: [130, 220], // s
  REST: 3600, // s at least between two
  on: false,
  k: 0, // how much of her there is, 0 … 1
  t: 0,
  rest: 0,
  seen: 0,
  x: 0,
  z: 0,
  hdg: 0,
  lamp: new THREE.Color(0x62ffb0),
  /* the green light she stands in: a haze of it about her hull and up her masts, in her frame (x, y, z, its size in m,
     how strong) — glows, so it is round her, not on her */
  AURA: [
    [-28, 6, 0, 30, 0.2],
    [-12, 5, 0, 34, 0.22],
    [4, 5, 0, 34, 0.22],
    [20, 6, 0, 30, 0.2],
    [36, 8, 0, 22, 0.16],
    [17, 22, 0, 26, 0.14],
    [0, 24, 0, 28, 0.14],
    [-17, 20, 0, 24, 0.14],
  ],
  /* where her corpse-lights burn, in her frame: the mastheads, the yards' ends, her bow and her stern */
  FIRES: [
    [17, 38.5, 0, 3.4],
    [0, 42.5, 0, 3.8],
    [-17, 34.5, 0, 3.2],
    [16.5, 30, 9, 2.2],
    [16.5, 30, -9, 2.2],
    [-0.5, 33, 9.5, 2.2],
    [-0.5, 33, -9.5, 2.2],
    [44, 13, 0, 2.6],
    [-31.5, 12.4, 0, 3],
  ],

  init(scene) {
    KIT.open();
    SHIPS.rigged(seeded(1847));
    this.mat = this.material();
    this.mesh = KIT.mesh(this.mat);
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  },
  material() {
    const { uniform, attribute, varying, positionLocal, normalWorld, positionWorld, cameraPosition, texture } =
        THREE.TSL,
      { vec2, float, mix, max, abs, dot, normalize, smoothstep: ss } = THREE.TSL,
      U = (this.U = {
        k: uniform(0),
        t: uniform(0),
        pale: uniform(new THREE.Color(0x9fd8c0)),
        glow: uniform(new THREE.Color(0x6dffb0)),
        dim: uniform(0.3),
        edge: uniform(0.4), // how much her edges shine green
      }),
      m = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.02 }),
      L = varying(positionLocal, 'vGhost'),
      c = varying(attribute('color', 'vec3'), 'vGhostC'),
      // (two drifts of one noise: holes that wander over her)
      a = texture(TEX.noise, vec2(L.x.mul(0.013).add(U.t.mul(0.006)), L.y.mul(0.02).sub(U.t.mul(0.009)))).r,
      b = texture(TEX.noise, vec2(L.x.mul(0.05).sub(U.t.mul(0.011)), L.y.mul(0.045).add(L.z.mul(0.03)))).g,
      n = a.mul(0.62).add(b.mul(0.38)),
      V = normalize(cameraPosition.sub(positionWorld)),
      rim = float(1)
        .sub(abs(dot(normalWorld, V)))
        .pow(2),
      lit = max(normalWorld.y, 0).mul(0.35).add(0.5).add(rim.mul(0.6));
    // (pale wood and rags; only her edges catch the green light she stands in, and it breathes)
    const breath = THREE.TSL.sin(U.t.mul(0.9).add(L.y.mul(0.08)))
      .mul(0.2)
      .add(0.8);
    m.colorNode = mix(c, U.pale, 0.55).mul(lit).mul(U.dim).add(U.glow.mul(rim).mul(U.edge).mul(breath));
    // (she never has a foot in the water: the last metres over it are mist)
    m.opacityNode = ss(float(1).sub(U.k), float(1.35).sub(U.k), n.add(0.3))
      .mul(ss(0.2, 3.4, L.y))
      .mul(0.86);
    return m;
  },
  reset() {
    this.on = this.mesh.visible = false;
    this.k = 0;
  },
  rebase(dx, dz) {
    this.x -= dx;
    this.z -= dz;
  },
  /* here, now: where the view looks, if there is water enough */
  appear() {
    const iso = CFG.cam === 'iso',
      off = this.OFF[iso ? 'iso' : WEATHER.now.fog > 0.5 ? 'fog' : 'night'];
    for (let i = 0; i < 10; i++) {
      const b = iso ? SHIP.hdg + (Math.random() < 0.5 ? 1 : -1) * rand(0.9, 1.5) : CAM.az * DEG + rand(-0.28, 0.28),
        d = rand(...off),
        x = SHIP.x + Math.sin(b) * d,
        z = SHIP.z - Math.cos(b) * d;
      if (!WORLD.clear(ORIGIN.x + x, ORIGIN.z + z, 12)) continue;
      Object.assign(this, { on: true, x, z, t: 0, seen: 0, stay: rand(...this.STAY), hdg: SHIP.hdg + rand(-0.5, 0.5) });
      // (broadside on rather than end on)
      this.hdg = angleWrap(b + (angleWrap(this.hdg - b) < 0 ? -1 : 1) * rand(1.0, 1.4));
      return true;
    }
    return false;
  },
  update(dt) {
    if (!this.on) {
      if (AWAY.on || T < this.rest || PORT.phase) return;
      if (Math.random() < dt * MEET.GHOST * MEET.haunted(TRAFFIC.moment())) this.appear();
      return;
    }
    this.t += dt;
    const d = Math.hypot(this.x - SHIP.x, this.z - SHIP.z);
    if (d < this.SHY[CFG.cam === 'iso' ? 'iso' : 'horizon']) this.stay = Math.min(this.stay, this.t);
    const here = this.t < this.stay;
    this.k = clamp(this.k + (here ? dt / this.IN : -dt / this.OUT), 0, 1);
    if (!here && this.k <= 0) {
      this.reset();
      this.rest = T + this.REST;
      return;
    }
    // (she keeps pace, a little less than all of it, and goes ahead of herself besides)
    this.x += (SHIP.fwd.x * SHIP.v * 0.82 + Math.sin(this.hdg) * 1.1) * dt;
    this.z += (SHIP.fwd.z * SHIP.v * 0.82 - Math.cos(this.hdg) * 1.1) * dt;
    if (this.k > 0.6 && !AWAY.on && (this.seen += dt) > 5 && this.seen - dt <= 5) TRAFFIC.met('ghost');
    const m = this.mesh,
      U = this.U,
      night = SKYB.night;
    m.visible = this.k > 0.01;
    m.position.set(this.x, 0.4 + 0.35 * Math.sin(T * 0.3), this.z);
    m.rotation.set(0.05 * Math.sin(T * 0.23), Math.PI / 2 - this.hdg, 0.02 * Math.sin(T * 0.31), 'YZX');
    m.updateMatrixWorld(true);
    U.k.value = smoothstep(0, 1, this.k);
    U.t.value = T;
    U.dim.value = lerp(0.8, 0.34, night);
    U.edge.value = lerp(0.3, 0.55, night);
    // the haze about her, slowly swelling and ebbing, part by part
    for (let i = 0; i < this.AURA.length; i++) {
      const [x, y, z, s, k] = this.AURA[i];
      LAND.glow(
        m.localToWorld(_gh.set(x, y, z)),
        this.lamp,
        s * (0.9 + 0.12 * Math.sin(T * 0.5 + i)),
        this.k * k * lerp(0.6, 1.2, night) * (0.8 + 0.2 * Math.sin(T * 0.7 + i * 1.7))
      );
    }
    // the green fires on her spars, each flickering in its own time; by day they are pale
    for (let i = 0; i < this.FIRES.length; i++) {
      const [x, y, z, s] = this.FIRES[i];
      LAND.glow(
        m.localToWorld(_gh.set(x, y, z)),
        this.lamp,
        s * 0.6,
        this.k * lerp(0.55, 1.1, night) * (0.65 + 0.25 * Math.sin(T * (1.1 + i * 0.37) + i * 2.1))
      );
    }
  },
};
const _gh = new V3();
