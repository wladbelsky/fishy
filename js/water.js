'use strict';
/* ===== The sea =====
   Stage 0: a flat sheet in the palette's colour that fades into the horizon by the scene's fog. Waves (one table for
   JS and TSL, so what floats rides the same sea the shader draws), reflections, foam and depth tint come with stage 1.
   The sheet follows the camera in whole steps, so it has no edge to sail up to. */
const WATER = {
  SIZE: 40000,
  STEP: 64,
  U: null,
  mesh: null,

  init(scene) {
    const { uniform } = THREE.TSL;
    this.U = { col: uniform(new THREE.Color()) };
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = this.U.col;
    const g = new THREE.PlaneGeometry(this.SIZE, this.SIZE, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  },

  update(dt, pal) {
    this.U.col.value.copy(pal.water);
    const t = CAM.tgt;
    this.mesh.position.set(Math.round(t.x / this.STEP) * this.STEP, 0, Math.round(t.z / this.STEP) * this.STEP);
  },
};
