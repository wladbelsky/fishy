'use strict';
/* ===== The cameras =====
   Two views, the property `camera` (CFG.cam):
   - 'horizon': a perspective camera above and behind its target, the horizon in the upper part of the frame — the
     sky, the sun and the moon, the far shore are in the picture;
   - 'iso': the sibling wallpapers' orthographic view from the south-west (north is the top-left corner), all sea.
   Both look at `CAM.tgt`, which follows the trawler with a lag and a little ahead of her (`follow`). Neither turns with
   the ship while the player steers it by the cursor: a camera that turned would move the point under a still cursor.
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
  az: QS.has('az') ? parseFloat(QS.get('az')) || 0 : 180,
  /* the isometric view: from the south-west, as the siblings' (it looks along bearing 45, so north is the frame's
     top-left corner and east its top-right), their elevation, metres of sea across the frame's height */
  ISO_AZ: 45,
  ISO_EL: 35.264,
  ISO_H: 150,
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
    const H = ((this.ISO_H * 100) / CFG.zoom) * Math.max(1, 1.5 / a);
    Object.assign(this.ortho, { left: (-H * a) / 2, right: (H * a) / 2, top: H / 2, bottom: -H / 2 });
    this.ortho.updateProjectionMatrix();
    this.zoomed = CFG.zoom;
  },
  LAG: 1.4, // s: how far behind the ship the camera's target runs
  LEAD: 14, // m ahead of her at full speed: more of the sea she is sailing into
  /* the target goes after the ship; `snap`: it is put there (the start, a test) */
  follow(dt, snap) {
    const k = clamp(SHIP.v / SHIP.VMAX, 0, 1) * this.LEAD,
      x = SHIP.x + SHIP.fwd.x * k,
      z = SHIP.z + SHIP.fwd.z * k,
      a = snap ? 1 : 1 - Math.exp(-dt / this.LAG);
    this.tgt.x += (x - this.tgt.x) * a;
    this.tgt.z += (z - this.tgt.z) * a;
  },
  rebase(dx, dz) {
    this.tgt.x -= dx;
    this.tgt.z -= dz;
  },
  update(dt) {
    if (this.zoomed !== CFG.zoom) this.resize();
    const t = this.tgt,
      k = 100 / CFG.zoom;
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
