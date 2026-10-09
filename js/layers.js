'use strict';
/* The parallax rig: the scenery PNGs from assets/, placed in pixel units and offset by depth.
 *
 * Depth is a scalar 0..1 (0 = at the horizon, 1 = in your lap). It drives three things at once:
 * how far the layer slides with the camera, how much haze washes it out, and the draw order.
 *
 * Offsets are rounded to whole render-target pixels. Sub-pixel sliding is what makes a pixel-art
 * scene shimmer, and it is the whole reason the camera is orthographic (see render.js).
 *
 * Assets are authored palette-neutral under a flat overcast sky (see CLAUDE.md), so the day cycle
 * tints them here rather than each hour needing its own art. */

const WHITE = new THREE.Color(1, 1, 1);

const LAYER_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform vec3 uTint, uHaze;
uniform float uHazeK, uAlpha;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;          // hard edges: pixel art has no partial coverage
  vec3 col = mix(c.rgb * uTint, uHaze, uHazeK);
  gl_FragColor = vec4(col, uAlpha);
}`;

const LAYER_VERT = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/* fit: how the layer is sized and anchored.
 *   coverW   width spans the frame (times `over`, to leave room to slide)
 *   h        fraction of frame height, width follows the texture's aspect
 * anchor: where its bottom edge sits — 'horizon' or 'bottom'.
 * x: 'center' | 'edges' (two mirrored copies hugging the left and right edges)
 * haze: how far the day's fog colour washes it out at full distance. */
const LAYER_DEFS = [
  // dy is negative on far_shore so its hard bottom crop ends up under the waterline
  { id: 'far_shore',  url: 'assets/layers/far_shore.png',  depth: 0.06, bg: true,
    fit: 'coverW', over: 1.10, anchor: 'horizon', dy: -16, x: 'center', haze: 0.40 },
  // framing only: most of each trunk hangs off the edge, so they read as "we are in the trees"
  { id: 'trees_near', url: 'assets/layers/trees_near.png', depth: 0.62, bg: false,
    fit: 'h', h: 0.88, anchor: 'bottom', dy: 0, x: 'edges', inset: 0.16, haze: 0.04 },
  // tiled, not stretched: one clump blown up to frame width turns into corn
  { id: 'reeds',      url: 'assets/layers/reeds.png',      depth: 0.88, bg: false,
    fit: 'tile', h: 0.17, over: 1.25, anchor: 'bottom', dy: -4, x: 'center', haze: 0.0 },
];

const LAYERS = {
  items: [],          // { def, meshes: [...], uni, tex }
  loaded: 0, total: 0,

  load(onProgress, onDone) {
    const mgr = new THREE.LoadingManager();
    this.total = LAYER_DEFS.length;
    mgr.onProgress = (_u, n, t) => { this.loaded = n; onProgress && onProgress(n / t); };
    mgr.onLoad = () => onDone && onDone();
    mgr.onError = u => console.warn('layer failed to load:', u);
    const loader = new THREE.TextureLoader(mgr);
    this.pending = LAYER_DEFS.map(def => ({ def, tex: loader.load(asset(def.url)) }));
    return this;
  },

  build(bgScene, fgScene) {
    for (const { def, tex } of this.pending) {
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      const uni = {
        map: { value: tex },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uHaze: { value: new THREE.Color(1, 1, 1) },
        uHazeK: { value: 0 }, uAlpha: { value: 1 },
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: uni,
        transparent: false, depthWrite: false, depthTest: false,
      });
      const n = def.x === 'edges' ? 2 : 1;
      const meshes = [];
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        m.frustumCulled = false;
        m.renderOrder = Math.round(def.depth * 100) + i;
        if (i === 1) m.scale.x = -1;                 // the second copy is mirrored
        (def.bg ? bgScene : fgScene).add(m);
        meshes.push(m);
      }
      this.items.push({ def, meshes, uni, tex });
    }
    this.pending = null;
    this.layout();
    return this;
  },

  /* Sizes and anchors every layer for the current render-target size. Called on resize. */
  layout() {
    const W = RENDER.W, H = RENDER.H;
    const horizonY = (HORIZON_UV - 0.5) * H;
    for (const it of this.items) {
      const d = it.def, img = it.tex.image;
      if (!img || !img.width) continue;              // not decoded yet; laid out again on load
      const ar = img.width / img.height;
      let w, h;
      if (d.fit === 'coverW') { w = W * (d.over || 1); h = w / ar; }
      else if (d.fit === 'tile') {
        h = H * d.h; w = W * (d.over || 1);
        it.tex.wrapS = THREE.RepeatWrapping;
        it.tex.repeat.x = w / (h * ar);          // keep each tile at the asset's own aspect
        it.tex.needsUpdate = true;
      } else { h = H * d.h; w = h * ar; }
      const bottom = d.anchor === 'horizon' ? horizonY : -H / 2;
      const y = bottom + h / 2 + (d.dy || 0);
      it.meshes.forEach((m, i) => {
        // the mirrored copy is slightly smaller and lower: an exact mirror reads as a mistake
        const k = i === 1 ? 0.86 : 1;
        const mw = w * k, mh = h * k;
        const my = bottom + mh / 2 + (d.dy || 0) - (i === 1 ? h * 0.04 : 0);
        m.scale.set(mw * (i === 1 ? -1 : 1), mh, 1);
        m.userData.baseY = my;
        m.userData.baseX = d.x === 'edges'
          ? (i === 0 ? -1 : 1) * (W / 2 - mw * (d.inset || 0.3))
          : 0;
        m.position.set(m.userData.baseX, my, 0);
      });
    }
  },

  /* camX/camY: the camera's drift in pixels. pal: from dayPalette(). */
  update(camX, camY, pal) {
    for (const it of this.items) {
      const d = it.def;
      // near layers slide most; round so texels stay on the pixel grid
      const ox = Math.round(-camX * d.depth), oy = Math.round(-camY * d.depth * 0.4);
      for (const m of it.meshes) {
        m.position.x = m.userData.baseX + ox;
        m.position.y = m.userData.baseY + oy;
      }
      // sunlight warms what it lights: ambient alone left every hour reading flat grey
      it.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
      it.uni.uHaze.value.copy(pal.fog);
      it.uni.uHazeK.value = d.haze;
    }
  },
};
