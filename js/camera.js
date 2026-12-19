'use strict';
/* ===== The cameras =====
   Two views, the property `camera` (CFG.cam):
   - 'horizon': a perspective camera above and behind its target, the horizon in the upper part of the frame — the
     sky, the sun and the moon, the far shore are in the picture;
   - 'iso': the sibling wallpapers' orthographic view from the south-west (north is the top-left corner), all sea.
   Both look at `CAM.tgt`, which follows the trawler with a lag and a little ahead of her (`follow`). **The horizon view
   swings after her heading** (the user, 2026-12-19: fixed on the south, a marker could only be dropped on the one
   side of her): its bearing `az` is on a critically damped spring towards her heading, slow, so in a turn she shows
   her quarter and then the view comes round behind her. **A switch** (the property `camerafollow`, CFG.camFollow):
   off, the view stays on the south (`SOUTH`), where the sun and the moon cross. Wallpaper Engine only: in a browser the
   view always follows. The
   isometric view never turns. `?az=` holds the bearing.
   **The isometric camera is three's perspective one by its kind, orthographic by its matrix** (Earth Fleet's IsoCamera):
   three keeps everything it draws apart by the camera's kind, and a real OrthographicCamera made every shader anew at
   the first change of view. Never put an OrthographicCamera in the scene pass. */
class IsoCamera extends THREE.PerspectiveCamera {
  constructor(near, far) {
    super(50, 1, near, far);
    Object.assign(this, { left: -1, right: 1, top: 1, bottom: -1 });
    this.updateProjectionMatrix();
  }
  updateProjectionMatrix() {
    if (this.left === undefined) return; // (called by three's own constructor)
    this.projectionMatrix.makeOrthographic(
      this.left,
      this.right,
      this.top,
      this.bottom,
      this.near,
      this.far,
      this.coordinateSystem,
      this.reversedDepth
    );
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}
const CAM = {
  persp: null,
  ortho: null,
  view: null,
  tgt: new V3(),
  /* the horizon view: degrees of lens, metres behind and above the target, the compass bearing it looks along
     (0 north = −Z, 90 east = +X); ?az= turns it. It looks south, where the sun and the moon cross (js/sky.js), at the
     water as far beyond the target as it stands behind it: the horizon is 38 % down the frame, 18° of sky above it. */
  FOV: 50,
  DIST: 78,
  HEIGHT: 18,
  SOUTH: 180, // the bearing the horizon view keeps when it does not follow her
  az: QS.has('az') ? parseFloat(QS.get('az')) || 0 : 180,
  held: QS.has('az'), // ?az=: the bearing stays as given
  azv: 0, // how fast the bearing is turning, rad/s
  SWING: 0.55, // rad/s: how stiff the spring that swings the horizon view after her heading is
  QUARTER: 24, // degrees: the view looks this far across her heading — from off her quarter, not from dead astern
  /* the isometric view: from the south-west, as the siblings' (it looks along bearing 45, so north is the frame's
     top-left corner and east its top-right), their elevation, metres of sea across the frame's height */
  ISO_AZ: 45,
  ISO_EL: 35.264,
  ISO_H: 110,
  ISO_D: 3000,

  init() {
    this.persp = new THREE.PerspectiveCamera(this.FOV, 1, 1, 12000);
    this.ortho = new IsoCamera(10, 9000);
    this.setMode(CFG.cam);
  },
  setMode(m) {
    CFG.cam = m === 'iso' ? 'iso' : 'horizon';
    this.view = CFG.cam === 'iso' ? this.ortho : this.persp;
  },
  resize() {
    const a = innerWidth / Math.max(1, innerHeight);
    this.persp.aspect = a;
    this.persp.updateProjectionMatrix();
    // a frame taller than 3:2 keeps its width instead: a telephone held upright sees as far to the sides
    const H = ((this.ISO_H * 100) / (CFG.zoom * this.near)) * Math.max(1, 1.5 / a),
      // (beside an open panel the middle of the picture is not the window's: the whole of it is moved over)
      [ox, oy] = this.off,
      mx = (-ox / innerWidth) * H * a,
      my = (oy / innerHeight) * H;
    Object.assign(this.ortho, {
      left: (-H * a) / 2 + mx,
      right: (H * a) / 2 + mx,
      top: H / 2 + my,
      bottom: -H / 2 + my,
    });
    if (ox || oy) this.persp.setViewOffset(innerWidth, innerHeight, -ox, -oy, innerWidth, innerHeight);
    else this.persp.clearViewOffset();
    this.ortho.updateProjectionMatrix();
    this.zoomed = CFG.zoom;
  },
  off: [0, 0], // px right and down the middle of the picture is moved by (js/yard.js)
  near: 1, // how much nearer than the zoom says
  EASE: 0.28, // s
  /* towards what an open panel asks for */
  make(dt) {
    const [x, y] = YARD.shift(),
      n = YARD.close(),
      o = this.off;
    if (o[0] === x && o[1] === y && this.near === n) return;
    const k = 1 - Math.exp(-dt / this.EASE),
      there = Math.abs(o[0] - x) + Math.abs(o[1] - y) < 0.5 && Math.abs(this.near - n) < 0.002;
    o[0] = there ? x : lerp(o[0], x, k);
    o[1] = there ? y : lerp(o[1], y, k);
    this.near = there ? n : lerp(this.near, n, k);
    this.resize();
  },
  LAG: 1.4, // s: how far behind the ship the camera's target runs
  LEAD: 14, // m ahead of her at full speed: more of the sea she is sailing into
  ASIDE: 17, // m it stands off her while she lies at a pier
  /* the target goes after the ship; `snap`: it is put there (the start, a test) */
  follow(dt, snap) {
    const k = clamp(SHIP.v / SHIP.VMAX, 0, 1) * this.LEAD,
      // (alongside: from above a little towards the village; from the side along the pier, clear of the dials)
      p = PORT.alongside() ? PORT.p[CFG.cam === 'iso' ? 'Z' : 'X'] : null,
      // (an upright telephone is too narrow for it, and has no dials there)
      off = innerWidth < innerHeight && CFG.cam !== 'iso' ? 0 : (this.ASIDE * 100) / CFG.zoom,
      x = SHIP.x + SHIP.fwd.x * k + (p ? p[0] * off : 0),
      z = SHIP.z + SHIP.fwd.z * k + (p ? p[1] * off : 0),
      a = snap ? 1 : 1 - Math.exp(-dt / this.LAG);
    this.tgt.x += (x - this.tgt.x) * a;
    this.tgt.z += (z - this.tgt.z) * a;
    if (this.held) return;
    // (a view held on the south would stand among the houses of a harbour that lies north of its pier)
    const want =
      this.follows() || PORT.behind() || (YARD.open && !this.held)
        ? SHIP.hdg + YARD.view(PORT.view(this.QUARTER)) * DEG
        : this.SOUTH * DEG;
    if (snap) {
      this.az = want / DEG;
      this.azv = 0;
      return;
    }
    // (in pieces: a stalled frame's quarter second in one step would overshoot)
    const w = this.SWING;
    let az = this.az * DEG;
    for (let left = dt; left > 1e-6; left -= 0.05) {
      const h = Math.min(0.05, left);
      this.azv += (w * w * angleWrap(want - az) - 2 * w * this.azv) * h;
      az += this.azv * h;
    }
    this.az = angleWrap(az) / DEG;
  },
  /* the horizon view swings after her: always in a browser, by the property in Wallpaper Engine */
  follows() {
    return !this.held && (!CFG.we || CFG.camFollow);
  },
  rebase(dx, dz) {
    this.tgt.x -= dx;
    this.tgt.z -= dz;
  },
  update(dt) {
    if (this.zoomed !== CFG.zoom) this.resize();
    this.make(dt);
    const t = this.tgt,
      k = 100 / (CFG.zoom * this.near);
    if (CFG.cam === 'iso') {
      const az = this.ISO_AZ * DEG,
        el = this.ISO_EL * DEG,
        c = Math.cos(el) * this.ISO_D;
      this.ortho.position.set(t.x - Math.sin(az) * c, Math.sin(el) * this.ISO_D, t.z + Math.cos(az) * c);
      this.ortho.lookAt(t.x, 0, t.z);
    } else {
      const az = this.az * DEG,
        d = this.DIST * k,
        h = this.HEIGHT * k;
      this.persp.position.set(t.x - Math.sin(az) * d, h, t.z + Math.cos(az) * d);
      this.persp.lookAt(t.x + Math.sin(az) * d, 0, t.z - Math.cos(az) * d);
    }
    this.view.updateMatrixWorld();
  },
};
