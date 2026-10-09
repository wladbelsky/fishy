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
uniform float uHazeK, uAlpha, uSat, uCut;
varying vec2 vUv;
void main() {
  if (vUv.y < uCut) discard;       // below the waterline: a floating sprite sits *in* the lake
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;          // hard edges: pixel art has no partial coverage
  vec3 rgb = c.rgb;
  // per-layer saturation: SD hands back assets at wildly different saturations, and one hot layer
  // pops out of a scene the day cycle is otherwise holding together
  float l = dot(rgb, vec3(0.299, 0.587, 0.114));
  rgb = mix(vec3(l), rgb, uSat);
  vec3 col = mix(rgb * uTint, uHaze, uHazeK);
  gl_FragColor = vec4(col, uAlpha);
}`;

const LAYER_VERT = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/* fit: how the layer is sized and anchored.
 *   coverW   width spans the frame (times `over`, to leave room to slide)
 *   h        fraction of frame height, width follows the texture's aspect
 * anchor: where its bottom edge sits — 'horizon' or 'bottom'.
 * x: 'center' | 'left' | 'right'. An edge layer is placed so that most of it hangs off the frame
 *    (`inset` = how far its centre sits inside the edge, in its own widths), which is what makes it
 *    read as something we are standing behind rather than an object in the scene.
 * flip: mirror the texture horizontally.
 * haze: how far the day's fog colour washes it out at full distance.
 * sat: per-layer saturation, 1 = as generated.
 * dim: per-layer brightness. Foreground foliage is lit by the sky, not by the sun, so at dusk it
 *    should fall towards silhouette while the water stays bright — without this the near layers
 *    read as cut-outs pasted over a darker scene. */
const LAYER_DEFS = [
  // dy is negative on far_shore so its hard bottom crop ends up under the waterline
  { id: 'far_shore',  url: 'assets/layers/far_shore.png',  depth: 0.06, bg: true,
    fit: 'coverW', over: 1.10, anchor: 'horizon', dy: -16, x: 'center', haze: 0.40 },
  // framing only: most of it hangs off the edge, so it reads as "we are standing among the trees".
  // Left and right are different plants on purpose — one asset mirrored reads as a mistake.
  { id: 'bush_left',  url: 'assets/layers/bush_left.png',  depth: 0.74, bg: false,
    fit: 'h', h: 0.40, anchor: 'bottom', dy: 2, x: 'left', inset: 0.34, haze: 0.06, sat: 0.55, dim: 0.55 },
  { id: 'reeds_right', url: 'assets/layers/reeds_right.png', depth: 0.70, bg: false,
    fit: 'h', h: 0.70, anchor: 'bottom', dy: 2, x: 'right', inset: 0.34, haze: 0.04, sat: 0.55, dim: 0.58 },
  // tiled, not stretched: one clump blown up to frame width turns into corn
  { id: 'reeds',      url: 'assets/layers/reeds.png',      depth: 0.88, bg: false,
    fit: 'tile', h: 0.17, over: 1.25, anchor: 'bottom', dy: -4, x: 'center', haze: 0.0, sat: 0.6, dim: 0.6 },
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
        uSat: { value: def.sat === undefined ? 1 : def.sat }, uCut: { value: 0 },
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: uni,
        transparent: false, depthWrite: false, depthTest: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.frustumCulled = false;
      m.renderOrder = Math.round(def.depth * 100);
      (def.bg ? bgScene : fgScene).add(m);
      this.items.push({ def, meshes: [m], uni, tex });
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
      const inset = d.inset || 0.3;
      const x = d.x === 'left' ? -W / 2 + w * inset
              : d.x === 'right' ? W / 2 - w * inset : 0;
      for (const m of it.meshes) {
        m.scale.set(w * (d.flip ? -1 : 1), h, 1);
        m.userData.baseX = Math.round(x);
        m.userData.baseY = y;
        m.position.set(m.userData.baseX, y, 0);
      }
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
      it.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30)
        .multiplyScalar(1.35 * (d.dim === undefined ? 1 : d.dim));
      it.uni.uHaze.value.copy(pal.fog);
      it.uni.uHazeK.value = d.haze;
      it.uni.uSat.value = d.sat === undefined ? 1 : d.sat;
    }
  },
};
