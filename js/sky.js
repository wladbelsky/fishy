'use strict';
/* ===== The sky =====
   Stage 0: a dome with the palette's gradient and the direction of whichever light is up. The sun's and the moon's
   discs, stars, clouds and what the water mirrors come with stage 1.
   The dome follows the camera; the isometric view never sees it (an orthographic view has no horizon) and takes the
   scene's background colour instead. */
const SKY = {
  R: 9000, // the dome's radius, inside the horizon camera's far plane
  U: null,
  mesh: null,
  light: new V3(0, 1, 0), // towards the light that is up (the sun, else the moon)
  lightK: 1, // its strength, 0..1
  moonlit: 0, // 1 while that light is the moon's

  init(scene) {
    const { uniform, positionLocal, mix, smoothstep: ss } = THREE.TSL;
    this.U = { top: uniform(new THREE.Color()), hor: uniform(new THREE.Color()) };
    const m = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    // below the horizon the dome keeps the horizon's colour: the sea's fog fades into the same
    m.colorNode = mix(this.U.hor, this.U.top, ss(0, 0.55, positionLocal.normalize().y));
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m);
    this.mesh.scale.setScalar(this.R);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);
  },

  /* pal: the hour's palette; b: skyBodies(hour) */
  update(pal, b) {
    this.U.top.value.copy(pal.skyTop);
    this.U.hor.value.copy(pal.skyHor);
    this.mesh.visible = CFG.cam !== 'iso';
    this.mesh.position.copy(CAM.view.position);
    // both bodies rise in the east (+X), cross the southern sky (+Z) and set in the west
    const sun = b.sun.vis > 0.02,
      a = sun ? b.sun : b.moon;
    this.light.set(-a.x, Math.max(0.04, a.up), 0.42).normalize();
    this.lightK = sun ? b.sun.vis : b.moon.vis;
    this.moonlit = sun ? 0 : 1;
  },
};
