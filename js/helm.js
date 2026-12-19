'use strict';
/* ===== The helm: who steers =====
   **Each view has a hand of its own** (the user, 2026-12-19), the compass works in both:
   - **a click on the sea, in the isometric view** only, drops a marker — a dan buoy with a flag — and she goes to it
     whatever the mouse does after; reached (or another click, or the other view), it is taken up. The cursor does not
     steer there.
   - **a course** from the compass (js/hud.js): a bearing she holds, full ahead, for `COURSE_HOLD` s or until anything
     else is ordered; the compass' middle hands her back (`release`).
   - **the mouse, in the view from astern** only (there is no marker there). Under the view that swings after her it is
     a wheel: how far the cursor is to the left or the right of the frame's middle is how hard she turns that way, and
     within `WHEEL[0]` of the middle she keeps the heading she has (`wheel`) — the place under a still cursor wanders
     over the water as the view turns, and steering for it she would circle. Held still on the south (the property
     `camerafollow` off) the view does not turn and she heads for the point of the sea under the cursor, faster the
     further it is (within `NEAR` m she lies stopped); above the horizon it is a bearing, full ahead.
   - **the skipper**, when nothing is ordered and the mouse has been still for `IDLE` s (or steering by it is off,
     `CFG.steer`): he sails on by himself.
   An order (a marker, a course) outranks the cursor; each replaces the other.
   **The pilot** (`pilot`) has the last word whoever steers: she keeps `SAFE` m of water under her and off the bergs
   (`WORLD.clear`). He looks along the heading wanted as far as she runs in half a minute; if that way is not clear he
   takes the nearest heading that is, on the side he turned to last, and slows for a sharp one; with none clear she
   stops and turns to where there is most room. A marker dropped on land, or the cursor over it, is moved out to the
   water on the way back to her (`seaward`).
   **The skipper's reasons** (stage 3): of a handful of legs he could sail he takes the one with clear water all the
   way that ends on a fishing bank, or with an island in sight, and does not turn her about for nothing. Stage 4: first
   of all he goes to a shoal he knows of (`fishLeg`), and while the gear is out he keeps the tow's course. **The gear**
   (js/trawl.js) holds her back whoever steers, and an order has it hauled.
   `HELM.mode`: 'cursor' | 'mark' | 'course' | 'skipper'. It writes `SHIP.want` (heading, how much engine) each step. */
const HELM = {
  IDLE: 20,
  COURSE_HOLD: 600, // s: a course from the compass is held this long, then the skipper has her again
  NEAR: 14, // m: a point this close asks for no way at all
  FULL: 85, // m: one this far (or further) for all of it
  REACH: 16, // m: a marker this close is reached
  MARK: 1.5, // the marker is drawn this much larger than life: it has to be found from 80 m off
  WHEEL: [0.1, 0.85], // of half the frame: the mouse this far off its middle begins to turn her … has the rudder over
  SWEEP: 0.95, // rad: how far off her heading she is asked to go then
  keep: null, // the heading she keeps while the mouse is in the middle
  SAFE: 7, // m of water she keeps under her: her draught is 3
  LOOK: [80, 240], // m the pilot looks ahead, stopped … at full speed
  BANK: [18, 80], // m: the depths the skipper likes to fish (stage 4 gives him fish)
  pilotT: 0,
  avoid: null, // the heading the pilot gives instead of the one wanted, while that runs into shallows
  side: 1,
  slow: 1,
  mode: 'skipper',
  px: 0, // the pointer, in the page's pixels
  py: 0,
  moved: -1e9, // RT() when it last moved
  has: false, // it has been seen at all
  mark: null, // the marker's place in the scene (a V3) while one is out
  buoy: null,
  crs: null, // the compass' order: { hdg (a bearing, radians), until (T) }
  leg: null, // the skipper's: { x, z, thr, until }
  course: 0, // the bearing his legs veer about
  tgt: new V3(), // where she is being sent (for a test or a HUD to read)
  _a: new V3(),
  _b: new V3(),
  _o: { y: 0, nx: 0, ny: 1, nz: 0 },

  init(scene, canvas) {
    // (only the picture's own pointer: one over the compass or the settings is theirs)
    canvas.addEventListener('pointermove', e => {
      if (Math.abs(e.clientX - this.px) + Math.abs(e.clientY - this.py) < 3 && this.has) return;
      this.point(e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerdown', e => {
      if (e.button === 0) this.click(e.clientX, e.clientY);
    });
    this.buoy = this.buildMark();
    this.buoy.visible = false;
    scene.add(this.buoy);
    this.course = SHIP.hdg;
  },
  /* the pointer is at (x, y) of the page (a test calls these two as the mouse would) */
  point(x, y) {
    this.px = x;
    this.py = y;
    this.has = true;
    this.moved = RT();
  },
  click(x, y) {
    if (!CFG.steer) return;
    this.point(x, y);
    // (a marker belongs to the isometric view; the other is steered by the mouse itself)
    if (CFG.cam !== 'iso') return;
    const p = this.pick(x, y, this._a);
    if (!p) return;
    if (!p.onSea) {
      // above the horizon: a marker well off on that bearing
      p.set(SHIP.x + p.x * 600, 0, SHIP.z + p.z * 600);
    }
    this.seaward(p);
    (this.mark || (this.mark = new V3())).set(p.x, 0, p.z);
    this.crs = null;
    TRAWL.ordered();
  },
  /* the compass' order: hold this bearing (radians, 0 north), full ahead */
  setCourse(hdg) {
    if (!CFG.steer) return;
    this.crs = { hdg: angleWrap(hdg), until: T + this.COURSE_HOLD };
    this.mark = null;
    TRAWL.ordered();
  },
  /* nothing is ordered any more: the cursor's again if it moves, else the skipper's */
  release() {
    this.crs = this.mark = this.leg = null;
    this.moved = -1e9;
  },
  /* the point of the sea under (x, y) of the page → out (y = 0, out.onSea true); or, where the ray never comes down
     (above the horizon), the level direction it points in (out.onSea false). Works for both cameras: a ray through
     the frame from the camera's own matrices. */
  pick(x, y, out) {
    const c = CAM.view,
      nx = (x / Math.max(1, innerWidth)) * 2 - 1,
      ny = 1 - (y / Math.max(1, innerHeight)) * 2,
      // (from the near plane, whose depth is −1 on WebGL and 0 on WebGPU: the isometric camera stands 3 km off and
      // a point part of the way into its depth is already under the sea)
      a = this._b.set(nx, ny, c.coordinateSystem === THREE.WebGPUCoordinateSystem ? 0 : -1).unproject(c),
      b = out.set(nx, ny, 0.9).unproject(c),
      dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    if (dy < -1e-6) {
      const t = -a.y / dy,
        px = a.x + dx * t,
        pz = a.z + dz * t;
      // (a ray that only just dips meets the sea kilometres off: that is a bearing, not a place)
      if (t > 0 && Math.hypot(px - SHIP.x, pz - SHIP.z) < 2500) {
        out.set(px, 0, pz);
        out.onSea = true;
        return out;
      }
    }
    const l = Math.hypot(dx, dz);
    if (l < 1e-9) return null;
    out.set(dx / l, 0, dz / l);
    out.onSea = false;
    return out;
  },
  update(dt) {
    const S = SHIP;
    if (!CFG.steer) this.mark = this.crs = null;
    if (CFG.cam !== 'iso') this.mark = null;
    if (this.crs && T > this.crs.until) this.crs = null;
    if (this.mark) {
      this.mode = 'mark';
      const d = Math.hypot(this.mark.x - S.x, this.mark.z - S.z);
      if (d < this.REACH) {
        this.mark = null;
        this.leg = null;
      } else this.steer(this.mark.x, this.mark.z, clamp((d - 6) / 45, 0.25, 1));
    } else if (this.crs) {
      this.mode = 'course';
      this.leg = null;
      this.steer(S.x + Math.sin(this.crs.hdg) * 1000, S.z - Math.cos(this.crs.hdg) * 1000, 1);
    }
    if (!this.mark && !this.crs) {
      const live = CFG.steer && CFG.cam !== 'iso' && this.has && RT() - this.moved < this.IDLE,
        p = live && !CAM.turns() && this.pick(this.px, this.py, this._a);
      if (live && CAM.turns()) {
        this.mode = 'cursor';
        this.leg = null;
        this.wheel();
      } else if (p) {
        this.mode = 'cursor';
        this.leg = null;
        if (p.onSea) {
          this.seaward(p);
          const d = Math.hypot(p.x - S.x, p.z - S.z);
          this.steer(p.x, p.z, smoothstep(this.NEAR, this.FULL, d), d < this.NEAR);
        } else this.steer(S.x + p.x * 1000, S.z + p.z * 1000, 1);
      } else {
        this.mode = 'skipper';
        this.skipper(dt);
      }
    }
    if (this.mode !== 'cursor') this.keep = null;
    this.pilot(dt);
    // (the gear in the water holds her back)
    S.want.thr = Math.min(S.want.thr, TRAWL.cap());
    // the marker rides the sea
    const b = this.buoy;
    b.visible = !!this.mark;
    if (this.mark) {
      const w = waveAt(this.mark.x, this.mark.z, this._o);
      b.position.set(this.mark.x, w.y, this.mark.z);
      b.rotation.set(w.nz * 0.6 + Math.sin(T * 1.3) * 0.05, 0, -w.nx * 0.6 + Math.sin(T * 1.7) * 0.05);
    }
  },
  /* head for (x, z) with so much engine; `hold`: so close that she keeps the heading she has */
  steer(x, z, thr, hold) {
    const S = SHIP;
    this.tgt.set(x, 0, z);
    if (!hold) S.want.hdg = Math.atan2(x - S.x, -(z - S.z));
    S.want.thr = thr;
  },
  /* the mouse as a wheel: off the middle of the frame she turns that way, the harder the further; in it she keeps the
     heading she had as it came back */
  wheel() {
    const S = SHIP,
      x = (this.px / Math.max(1, innerWidth)) * 2 - 1,
      k = smoothstep(this.WHEEL[0], this.WHEEL[1], Math.abs(x));
    if (k > 0) this.keep = null;
    else if (this.keep === null) this.keep = angleWrap(S.hdg + S.r * 2.5);
    const h = k > 0 ? S.hdg + Math.sign(x) * k * this.SWEEP : this.keep;
    this.steer(S.x + Math.sin(h) * 1000, S.z - Math.cos(h) * 1000, 1);
  },
  /* a leg to the shoal he would fish next, if he knows one */
  fishLeg() {
    const s = TRAWL.choice();
    if (!s) return null;
    this.course = Math.atan2(s.x - ORIGIN.x - SHIP.x, -(s.z - ORIGIN.z - SHIP.z));
    return { x: s.x - ORIGIN.x, z: s.z - ORIGIN.z, thr: 1, shoal: s.id, until: T + 900 };
  },
  skipper(dt) {
    const S = SHIP;
    // the gear is out: he keeps the tow's course, whatever he had in mind
    if (TRAWL.out() || TRAWL.phase === 'tow') {
      this.leg = null;
      this.course = TRAWL.crs;
      this.steer(S.x + Math.sin(TRAWL.crs) * 1000, S.z - Math.cos(TRAWL.crs) * 1000, 1);
      return;
    }
    let L = this.leg;
    // (a shoal he has come to know of is a better reason than the leg he was on — if the leg was his own)
    if (L && L.own && !L.shoal) {
      const f = this.fishLeg();
      if (f) L = this.leg = f;
    }
    if (L && L.until !== undefined && T > L.until) L = this.leg = null;
    if (L && (L.until === undefined || L.shoal) && Math.hypot(L.x - S.x, L.z - S.z) < 30) L = this.leg = null;
    // (a leg he can no longer sail — the pilot has had her round a headland for long — is given up)
    if (L && (L.until === undefined || L.shoal) && this.avoid !== null && (L.held = (L.held || 0) + dt) > 40)
      L = this.leg = null;
    if (!L) {
      const f = this.fishLeg();
      if (f) L = this.leg = f;
      else if (Math.random() < 0.14 && S.v > 2) {
        // hove to for a while: the engine eased, she lies to the sea
        L = this.leg = { x: S.x + S.fwd.x * 200, z: S.z + S.fwd.z * 200, thr: 0, until: T + rand(9, 22), own: true };
      } else L = this.leg = this.nextLeg();
    }
    this.steer(L.x, L.z, L.thr, L.thr === 0);
  },
  /* the skipper's next leg: of a few he could sail, clear water all the way, the best by where it ends */
  nextLeg() {
    const S = SHIP,
      x = ORIGIN.x + S.x,
      z = ORIGIN.z + S.z;
    let best = null;
    for (let c = 0; c < 10; c++) {
      const crs = angleWrap(this.course + (c < 9 ? rand(-1.2, 1.2) : Math.PI)),
        d = rand(400, 1100),
        dx = Math.sin(crs),
        dz = -Math.cos(crs);
      let ok = true;
      for (let s = 40; s <= d && ok; s += 40) ok = WORLD.clear(x + dx * s, z + dz * s, this.SAFE + 3);
      if (!ok) continue;
      const ex = x + dx * d,
        ez = z + dz * d,
        dep = WORLD.depth(ex, ez),
        isle = WORLD.near(ex, ez, 2400, 'sights').filter(f => f.kind !== 'skerries' || Math.random() < 0.5);
      let score = Math.random() * 0.5 - 0.35 * Math.abs(angleWrap(crs - this.course));
      if (dep > this.BANK[0] && dep < this.BANK[1]) score += 1.2;
      for (const f of isle) {
        const k = Math.hypot(f.x - ex, f.z - ez) - (f.R || 200);
        if (k > 350 && k < 1800) score += f.light ? 0.9 : 0.6;
      }
      if (!best || score > best.score) best = { score, crs, x: S.x + dx * d, z: S.z + dz * d };
    }
    if (!best) {
      // nowhere clear: back the way she came
      this.course = angleWrap(S.hdg + Math.PI);
      return { x: S.x + Math.sin(this.course) * 300, z: S.z - Math.cos(this.course) * 300, thr: 0.5 };
    }
    this.course = best.crs;
    return { x: best.x, z: best.z, thr: rand(0.7, 1), own: true };
  },
  /* a place of the scene on land or in shallows is moved out to the water, back towards her */
  seaward(p) {
    const S = SHIP;
    for (let i = 0; i < 400 && !WORLD.clear(ORIGIN.x + p.x, ORIGIN.z + p.z, this.SAFE + 2); i++) {
      const dx = S.x - p.x,
        dz = S.z - p.z,
        l = Math.hypot(dx, dz);
      if (l < 12) break;
      p.x += (dx / l) * 10;
      p.z += (dz / l) * 10;
    }
    return p;
  },
  /* the pilot: whoever steers, she keeps off the ground and the ice */
  pilot(dt) {
    const W = SHIP.want;
    if ((this.pilotT -= dt) <= 0) {
      this.pilotT = 0.4;
      this.plan();
    }
    if (this.avoid !== null) {
      W.hdg = this.avoid;
      W.thr = Math.min(W.thr, this.slow);
    }
  },
  plan() {
    const S = SHIP,
      W = S.want,
      x = ORIGIN.x + S.x,
      z = ORIGIN.z + S.z,
      look = lerp(this.LOOK[0], this.LOOK[1], clamp(S.v / S.VMAX, 0, 1)),
      goal = Math.hypot(this.tgt.x - S.x, this.tgt.z - S.z),
      free = (h, far) => {
        const dx = Math.sin(h),
          dz = -Math.cos(h);
        for (let d = 14; d <= far; d += 14) if (!WORLD.clear(x + dx * d, z + dz * d, this.SAFE)) return d;
        return Infinity;
      };
    // (she is in shallows already — put there, or pushed: out towards the deepest water near)
    if (!WORLD.clear(x, z, this.SAFE)) {
      let bd = -1;
      for (let k = 0; k < 16; k++) {
        const h = (k / 16) * TAU,
          d = WORLD.depth(x + Math.sin(h) * 60, z - Math.cos(h) * 60);
        if (d > bd) {
          bd = d;
          this.avoid = h;
        }
      }
      this.slow = 0.4;
      return;
    }
    if (W.thr <= 0.01 || free(W.hdg, Math.min(look, goal + 20)) === Infinity) {
      this.avoid = null;
      return;
    }
    let most = -1,
      mostH = W.hdg;
    for (let k = 1; k <= 18; k++)
      for (const sd of [this.side, -this.side]) {
        const h = angleWrap(W.hdg + sd * k * 10 * DEG),
          f = free(h, look);
        if (f === Infinity) {
          this.avoid = h;
          this.side = sd;
          this.slow = lerp(1, 0.45, k / 18);
          return;
        }
        if (f > most) {
          most = f;
          mostH = h;
        }
      }
    this.avoid = mostH;
    this.slow = most < 40 ? 0 : 0.2;
  },
  rebase(dx, dz) {
    if (this.mark) {
      this.mark.x -= dx;
      this.mark.z -= dz;
    }
    if (this.leg) {
      this.leg.x -= dx;
      this.leg.z -= dz;
    }
  },
  /* the marker: a dan buoy — a float, a weighted pole through it, a flag at its top */
  buildMark() {
    const K = KIT;
    K.open();
    K.ink(0xe8622a, KIND.paint).cyl([0, -0.25, 0], [0, 0.35, 0], 0.42, 0.42, 12);
    K.cyl([0, 0.35, 0], [0, 0.6, 0], 0.42, 0.12, 12);
    K.ink(0x23262a, KIND.dark).cyl([0, -1.6, 0], [0, 3.6, 0], 0.035, 0.03, 6);
    K.ink(0xe8622a, KIND.paint).quad([0, 3.55, 0], [0.95, 3.4, 0], [0.95, 2.9, 0], [0, 2.9, 0]);
    K.ink(0xf1f0ea, KIND.paint).cyl([0, 0.62, 0], [0, 0.74, 0], 0.13, 0.13, 8);
    const m = K.mesh(SHIP.model.mat);
    m.scale.setScalar(this.MARK);
    return m;
  },
};
