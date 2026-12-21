'use strict';
/* ===== The helm: who steers =====
   **Orders are clicks; a cursor only moving over the picture steers nothing** (the user, 2026-12-19, after a wheel under
   the mouse had been tried: on a wallpaper it moves for other reasons). In any view the compass (js/hud.js), in the
   isometric one the sea as well:
   - **a click on the sea, in the isometric view** only, drops a marker — a dan buoy with a flag — and she goes to it;
     reached (or another order, or the other view), it is taken up;
   - **a course** from the compass: a bearing she holds, full ahead, for `COURSE_HOLD` s or until anything else is
     ordered; the compass' middle hands her back (`release`);
   - **a shoal**: a click on the little fish on the compass' rim (`goFish`): she makes for that one, after it if it
     drifts, and shoots her trawl over it (js/trawl.js) — then she is the skipper's, who tows through it;
   - **a harbour**: a click on the compass' anchor (js/port.js, `PORT.order`); the skipper goes to one by himself when her
     hold is nearly full. From the sea buoy in and out again the harbour's pilot has her, and an order waits;
   - **the skipper**, when nothing is ordered (or clicks are off, `CFG.steer`): he sails on by himself.
   Each order replaces the one before.
   - **The engine** is an order of its own beside these (`setEngine`, the telegraph's lever, js/bridge.js): so much of it
     whoever steers, for `COURSE_HOLD` s or until it is given back; the gear in the water (`TRAWL.cap`), the pilot's
     caution and the last metres to a marker still hold her below it.
   **The pilot** (`pilot`) has the last word whoever steers: she keeps `SAFE` m of water under her and off the bergs
   (`WORLD.clear`). He looks along the heading wanted as far as she runs in half a minute; if that way is not clear he
   takes the nearest heading that is, on the side he turned to last, and slows for a sharp one; with none clear she
   stops and turns to where there is most room. A marker dropped on land is moved out to the water on the way
   back to her (`seaward`).
   **The skipper's reasons** (stage 3): of a handful of legs he could sail he takes the one with clear water all the
   way that ends on a fishing bank, or with an island in sight, and does not turn her about for nothing. Stage 4: first
   of all he goes to a shoal he knows of (`fishLeg`), and while the gear is out he keeps the tow's course. **The gear**
   (js/trawl.js) holds her back whoever steers, and an order has it hauled.
   `HELM.mode`: 'mark' | 'course' | 'fish' | 'port' | 'skipper'. It writes `SHIP.want` (heading, how much engine) each step. */
const HELM = {
  COURSE_HOLD: 1800, // s: a course from the compass is held this long (a belt of one water is some 13–21 min across)
  REACH: 16, // m: a marker this close is reached
  MARK: 1.5, // the marker is drawn this much larger than life: it has to be found from 80 m off
  SAFE: 7, // m of water she keeps under her: her draught is 3
  LOOK: [80, 240], // m the pilot looks ahead, stopped … at full speed
  BANK: [18, 80], // m: the depths the skipper likes to fish (stage 4 gives him fish)
  QUEST: 1.5, // how much a leg towards the water of species not yet found is worth
  pilotT: 0,
  avoid: null, // the heading the pilot gives instead of the one wanted, while that runs into shallows
  side: 1,
  slow: 1,
  mode: 'skipper',
  mark: null, // the marker's place in the scene (a V3) while one is out
  buoy: null,
  crs: null, // the compass' order: { hdg (a bearing, radians), until (T) }
  eng: null, // the telegraph's order: { k (0 … 1), until (T) }; null: as whoever steers asks
  fish: null, // the id of the shoal she is sent to
  leg: null, // the skipper's: { x, z, thr, until }
  course: 0, // the bearing his legs veer about
  tgt: new V3(), // where she is being sent (for a test or a HUD to read)
  _a: new V3(),
  _b: new V3(),
  _o: { y: 0, nx: 0, ny: 1, nz: 0 },

  init(scene, canvas) {
    // (only the picture's own pointer: one over the compass or the settings is theirs)
    canvas.addEventListener('pointerdown', e => {
      if (e.button === 0) this.click(e.clientX, e.clientY);
    });
    // (the voyage the log left him on)
    const g = LOG.d.bound;
    if (g) this.bound = { x: g[0], z: g[1] };
    this.trip = randi(...this.TRIP);
    this.buoy = this.buildMark();
    this.buoy.visible = false;
    scene.add(this.buoy);
    this.course = SHIP.hdg;
  },
  /* a click at (x, y) of the page (a test calls it as the mouse would) */
  click(x, y) {
    if (!CFG.steer) return;
    // (a marker belongs to the isometric view)
    if (CFG.cam !== 'iso') return;
    const p = this.pick(x, y, this._a);
    if (!p) return;
    if (!p.onSea) {
      // above the horizon: a marker well off on that bearing
      p.set(SHIP.x + p.x * 600, 0, SHIP.z + p.z * 600);
    }
    this.seaward(p);
    (this.mark || (this.mark = new V3())).set(p.x, 0, p.z);
    this.crs = this.fish = null;
    TRAWL.ordered();
    PORT.ordered();
    SOUND.bell(0);
  },
  /* the compass' order: hold this bearing (radians, 0 north), full ahead */
  setCourse(hdg) {
    if (!CFG.steer) return;
    this.crs = { hdg: angleWrap(hdg), until: T + this.COURSE_HOLD };
    this.mark = this.fish = null;
    TRAWL.ordered();
    PORT.ordered();
    SOUND.bell(0);
  },
  /* the telegraph's order: so much engine (null: given back) */
  setEngine(k) {
    const was = this.eng && this.eng.k;
    this.eng = k === null || !CFG.steer ? null : { k, until: T + this.COURSE_HOLD };
    // (the lever held where it is rings nothing)
    if ((this.eng && this.eng.k) !== was) SOUND.bell(2);
  },
  /* the compass' fish: make for this shoal and fish it (one she is fishing already: let her) */
  goFish(s) {
    // (with a full hold there is no room for a haul)
    if (!CFG.steer || TRAWL.hold >= TRAWL.CAP) return;
    const R = TRAWL;
    if (R.shoal && R.shoal.id === s.id && (R.phase === 'shoot' || R.phase === 'tow')) return;
    this.fish = s.id;
    this.crs = this.mark = this.leg = null;
    R.ordered();
    PORT.ordered();
    SOUND.bell(0);
  },
  /* the shoal she is sent to, as it stands now: none once it has gone, or has been fished */
  quarry() {
    const s = this.fish && TRAWL.shoals.find(q => q.id === this.fish);
    return s && s.k > 0.2 && !TRAWL.fished.has(s.id) ? s : null;
  },
  /* the user has ordered where she goes: a course, the marker, a shoal, a harbour (the engine is the telegraph's own) */
  get told() {
    return !!(this.crs || this.mark || this.fish || (PORT.phase && PORT.asked));
  },
  /* nothing is ordered any more: she is the skipper's */
  release() {
    this.crs = this.mark = this.leg = this.fish = null;
    if (PORT.asked) PORT.ordered();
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
    if (!CFG.steer) this.mark = this.crs = this.fish = this.eng = null;
    if (this.eng && T > this.eng.until) this.eng = null;
    if (CFG.cam !== 'iso') this.mark = null;
    // the harbour's pilot: he has her whatever is ordered, and what is ordered keeps
    if (PORT.holds()) {
      this.mode = 'port';
      this.avoid = null;
      if (this.crs) this.crs.until += dt;
      PORT.helm(dt);
      this.ride();
      return;
    }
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
    const q = this.quarry();
    if (!q) this.fish = null;
    if (!this.mark && !this.crs) {
      if (q) {
        this.mode = 'fish';
        // (the gear of the last haul still being worked: she waits for it beside the shoal, not on top of it)
        this.steer(q.x - ORIGIN.x, q.z - ORIGIN.z, TRAWL.phase === 'stowed' || q.dist > q.R + 160 ? 1 : 0.2);
      } else if (PORT.phase) {
        this.mode = 'port';
        PORT.helm(dt);
      } else {
        this.mode = 'skipper';
        this.skipper(dt);
      }
    }
    // the engine as the telegraph has it: faster than the skipper would, too; but never past a marker, nor onto a shoal
    // whose turn has not come
    if (this.eng) {
      const easy = this.mode === 'mark' || (this.mode === 'fish' && S.want.thr < 1);
      S.want.thr = easy ? Math.min(S.want.thr, this.eng.k) : this.eng.k;
    }
    this.pilot(dt);
    // (the gear in the water holds her back)
    S.want.thr = Math.min(S.want.thr, TRAWL.cap());
    this.ride();
  },
  /* the marker rides the sea */
  ride() {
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
  /* a leg to the shoal he would fish next, if he knows one */
  fishLeg() {
    const s = TRAWL.choice();
    if (!s) return null;
    this.course = Math.atan2(s.x - ORIGIN.x - SHIP.x, -(s.z - ORIGIN.z - SHIP.z));
    return { x: s.x - ORIGIN.x, z: s.z - ORIGIN.z, thr: 1, shoal: s.id, until: T + 900 };
  },
  /* wherever he is, if the skipper has not got out of a circle of STUCK m in as many minutes of steaming he thinks of
     something else: other grounds, another way */
  STUCK: [250, 600], // m, s
  stuck: null,
  rut(dt) {
    const S = SHIP,
      x = ORIGIN.x + S.x,
      z = ORIGIN.z + S.z,
      k = this.stuck;
    // (minutes of steaming: stopped by the telegraph they are not counted)
    if (!k || Math.hypot(x - k.x, z - k.z) > this.STUCK[0]) this.stuck = { x, z, t: 0 };
    else if (!(this.eng && this.eng.k === 0) && (k.t += dt) > this.STUCK[1]) {
      this.stuck = null;
      this.leg = this.avoid = null;
      this.bound = this.grounds();
      this.course = angleWrap(S.hdg + Math.PI);
    }
  },
  skipper(dt) {
    const S = SHIP;
    this.rut(dt);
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
      else if (!this.bound && Math.random() < 0.14 && S.v > 2) {
        // hove to for a while: the engine eased, she lies to the sea
        L = this.leg = { x: S.x + S.fwd.x * 200, z: S.z + S.fwd.z * 200, thr: 0, until: T + rand(9, 22), own: true };
      } else L = this.leg = this.nextLeg();
    }
    this.steer(L.x, L.z, L.thr, L.thr === 0);
  },
  /* the skipper's next leg: of a few he could sail, clear water all the way, the best by where it ends */
  /* ---- the skipper's voyages: he does not fish one water for ever. After a few hauls (`TRIP`) he is bound for other
     grounds, some kilometres off: where species live that the atlas has not, or, with all of them found, wherever it has
     been longest since he was. On the way he shoots his trawl only now and then (`PASSING`), and for what lies on it. ---- */
  TRIP: [3, 6], // hauls on one ground
  OFF: [5000, 17000], // m to the next
  THERE: 1500, // m from it he has arrived
  PASSING: 540, // s between two hauls under way
  BOUND: 1.7, // how much a leg towards it is worth
  bound: null, // { x, z } in the world, while he is on his way
  trip: 0, // hauls left on this ground
  lastHaul: -1e9,
  grounds() {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      here = WORLD.temp(x, z),
      quest = LOG.quest(here),
      // (nothing is missing, or it is here: the far side of the waters he is in)
      want = quest === null ? (here > 0 ? rand(-1, 0.1) : rand(-0.1, 1)) : quest;
    let best = null;
    for (let i = 0; i < 28; i++) {
      const a = rand(TAU),
        d = rand(...this.OFF),
        px = x + Math.sin(a) * d,
        pz = z - Math.cos(a) * d;
      if (!WORLD.clear(px, pz, 25)) continue;
      const score = -2.2 * Math.abs(WORLD.temp(px, pz) - want) - d / 30000 + rand(0.25);
      if (!best || score > best.score) best = { score, x: px, z: pz };
    }
    return best && { x: best.x, z: best.z };
  },
  /* a haul has come up (js/trawl.js) */
  hauled() {
    this.lastHaul = T;
    if (this.bound || --this.trip > 0) return;
    this.bound = this.grounds();
    // (and not first to the end of the leg he was on)
    if (this.leg && this.leg.own) this.leg = null;
  },
  /* is he nearly there, and what is his bearing to it? */
  passage() {
    const b = this.bound;
    if (!b) return null;
    const dx = b.x - ORIGIN.x - SHIP.x,
      dz = b.z - ORIGIN.z - SHIP.z,
      dist = Math.hypot(dx, dz);
    if (dist < this.THERE) {
      this.bound = null;
      this.trip = randi(...this.TRIP);
      return null;
    }
    return { dist, brg: Math.atan2(dx, -dz) };
  },
  nextLeg() {
    const S = SHIP,
      x = ORIGIN.x + S.x,
      z = ORIGIN.z + S.z,
      way = this.passage(),
      // the water he would be in: where there are species the atlas has not (js/log.js)
      here = WORLD.temp(x, z),
      want = LOG.quest(here);
    let best = null;
    for (let c = 0; c < (way ? 14 : 10); c++) {
      const crs = angleWrap(
          // (bound for somewhere he looks that way first, and round what lies in it)
          way && c < 8 ? way.brg + rand(-0.9, 0.9) : this.course + (c < 9 ? rand(-1.2, 1.2) : Math.PI)
        ),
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
      if (way) score += this.BOUND * Math.cos(angleWrap(crs - way.brg));
      else if (want !== null)
        score += this.QUEST * clamp((Math.abs(here - want) - Math.abs(WORLD.temp(ex, ez) - want)) / 0.05, -1, 1);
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
