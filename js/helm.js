'use strict';
/* ===== The helm: who steers =====
   Three hands, because a cursor is seldom over a wallpaper:
   - **the cursor** on the water: she heads for the point under it, faster the further it is (within `NEAR` m she
     lies stopped). The camera follows her without turning, so a still cursor is a still bearing and distance from
     her — a stick, not a place she ever reaches. In the horizon view a cursor above the horizon is a bearing: full
     ahead that way.
   - **a click** drops a marker — a dan buoy with a flag — and she goes to it whatever the mouse does after; reached
     (or another click), it is taken up.
   - **the skipper**, when the mouse has not moved for `IDLE` s (or steering by the mouse is off, `CFG.steer`): he
     sails on by himself. Stage 2's skipper only wanders — legs of a few hundred metres on a course that veers a
     little each time, now and then hove to for a while; shoals, zones and harbours give him reasons from stage 3.
   `HELM.mode`: 'cursor' | 'mark' | 'skipper'. It writes `SHIP.want` (heading, how much engine) each step. */
const HELM = {
  IDLE: 20,
  NEAR: 14, // m: a point this close asks for no way at all
  FULL: 85, // m: one this far (or further) for all of it
  REACH: 16, // m: a marker this close is reached
  MARK: 1.5, // the marker is drawn this much larger than life: it has to be found from 80 m off
  mode: 'skipper',
  px: 0, // the pointer, in the page's pixels
  py: 0,
  moved: -1e9, // RT() when it last moved
  has: false, // it has been seen at all
  mark: null, // the marker's place in the scene (a V3) while one is out
  buoy: null,
  leg: null, // the skipper's: { x, z, thr, until }
  course: 0.6,
  tgt: new V3(), // where she is being sent (for a test or a HUD to read)
  _a: new V3(),
  _b: new V3(),
  _o: { y: 0, nx: 0, ny: 1, nz: 0 },

  init(scene, canvas) {
    const el = canvas;
    addEventListener('pointermove', e => {
      if (Math.abs(e.clientX - this.px) + Math.abs(e.clientY - this.py) < 3 && this.has) return;
      this.point(e.clientX, e.clientY);
    });
    el.addEventListener('pointerdown', e => {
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
    const p = this.pick(x, y, this._a);
    if (!p) return;
    if (!p.onSea) {
      // above the horizon: a marker well off on that bearing
      p.set(SHIP.x + p.x * 600, 0, SHIP.z + p.z * 600);
    }
    (this.mark || (this.mark = new V3())).set(p.x, 0, p.z);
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
    const S = SHIP,
      W = S.want;
    const live = CFG.steer && this.has && RT() - this.moved < this.IDLE;
    if (this.mark && !CFG.steer) this.mark = null;
    if (this.mark) {
      this.mode = 'mark';
      const d = Math.hypot(this.mark.x - S.x, this.mark.z - S.z);
      if (d < this.REACH) {
        this.mark = null;
        this.leg = null;
      } else this.steer(this.mark.x, this.mark.z, clamp((d - 6) / 45, 0.25, 1));
    }
    if (!this.mark) {
      if (live) {
        this.mode = 'cursor';
        this.leg = null;
        const p = this.pick(this.px, this.py, this._a);
        if (p && p.onSea) {
          const d = Math.hypot(p.x - S.x, p.z - S.z);
          this.steer(p.x, p.z, smoothstep(this.NEAR, this.FULL, d), d < this.NEAR);
        } else if (p) this.steer(S.x + p.x * 1000, S.z + p.z * 1000, 1);
      } else {
        this.mode = 'skipper';
        this.skipper(dt);
      }
    }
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
  skipper(dt) {
    const S = SHIP;
    let L = this.leg;
    if (L && L.until !== undefined && T > L.until) L = this.leg = null;
    if (L && L.until === undefined && Math.hypot(L.x - S.x, L.z - S.z) < 30) L = this.leg = null;
    if (!L) {
      if (Math.random() < 0.14 && S.v > 2) {
        // hove to for a while: the engine eased, she lies to the sea
        L = this.leg = { x: S.x + S.fwd.x * 200, z: S.z + S.fwd.z * 200, thr: 0, until: T + rand(9, 22) };
      } else {
        this.course = angleWrap(this.course + rand(-0.9, 0.9));
        const d = rand(350, 900);
        L = this.leg = {
          x: S.x + Math.sin(this.course) * d,
          z: S.z - Math.cos(this.course) * d,
          thr: rand(0.7, 1),
        };
      }
    }
    this.steer(L.x, L.z, L.thr, L.thr === 0);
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
