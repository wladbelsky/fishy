'use strict';
/* The boat and (later) the fisherman riding on it.
 *
 * The character is assembled from parts and posed procedurally rather than played back as frames:
 * SD cannot hold one person's design steady across a sprite sheet, but it only has to draw them
 * once if the joints are animated here. The same rig carries a caught fish in the hand later.
 *
 * Everything sits on the water surface, so the bob shares its phase with the water's swell. */

const FISHER = {
  group: null, boat: null, tex: null, ready: false,
  /* where the boat floats: fraction of the way from the horizon to the bottom of the frame */
  dist: 0.42,

  load(onDone) {
    const loader = new THREE.TextureLoader();
    loader.load('assets/sprites/boat.png', tex => {
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.tex = tex;
      onDone && onDone();
    }, undefined, () => onDone && onDone());
    return this;
  },

  build(fgScene) {
    if (!this.tex) return this;
    this.uni = {
      map: { value: this.tex },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uHaze: { value: new THREE.Color(1, 1, 1) },
      uHazeK: { value: 0 }, uAlpha: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: this.uni,
      transparent: false, depthWrite: false, depthTest: false,
    });
    this.group = new THREE.Group();
    this.boat = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.boat.frustumCulled = false;
    this.group.add(this.boat);
    this.group.renderOrder = 40;          // over the water (10), under the near trees (62)
    this.boat.renderOrder = 40;
    fgScene.add(this.group);
    this.ready = true;
    this.layout();
    return this;
  },

  layout() {
    if (!this.ready) return;
    const W = RENDER.W, H = RENDER.H;
    const img = this.tex.image;
    const w = Math.round(W * 0.26), h = Math.round(w * img.height / img.width);
    this.boat.scale.set(w, h, 1);
    const horizonY = (HORIZON_UV - 0.5) * H;
    this.baseY = horizonY - (horizonY + H / 2) * this.dist;
    this.baseX = Math.round(-W * 0.06);
  },

  /* swell drives how hard it rocks; in silence the idle floor still moves it. */
  update(t, pal, swell) {
    if (!this.ready) return;
    const roll = Math.sin(t * 0.62) * 0.9 + Math.sin(t * 1.07 + 1.1) * 0.5;
    this.group.position.set(this.baseX, Math.round(this.baseY + roll * 1.6 * swell), 0);
    this.group.rotation.z = roll * 0.016 * swell;
    this.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
    this.uni.uHaze.value.copy(pal.fog);
    this.uni.uHazeK.value = 0.04;
  },
};
