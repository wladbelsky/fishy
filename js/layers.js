'use strict';
/* The parallax rig: the scenery PNGs from assets/, placed in pixel units and offset by depth.
 *
 * Depth is a scalar 0..1 (0 = at the horizon, 1 = in your lap). It drives three things at once:
 * how far the layer slides with the camera, how much haze washes it out, and the draw order.
 *
 * Background layers are offset in whole render-target pixels and pass C slides their band by the
 * rest; the near layers are drawn at canvas resolution and take the exact offset (see render.js).
 * Either way a layer keeps its own pixel grid, which is the whole reason the camera is orthographic.
 *
 * Assets are authored palette-neutral under a flat overcast sky (see CLAUDE.md; the far shore is cut
 * against blue instead), so the day cycle tints them here rather than each hour needing its own art. */

const WHITE = new THREE.Color(1, 1, 1);

const LAYER_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform vec3 uTint, uHaze;
uniform float uHazeK, uAlpha, uSat, uCut;
uniform vec2 uRepeat;            // tiling; ShaderMaterial ignores texture.repeat, so it is applied here
uniform float uSway, uTexW, uTime;   // sway amplitude in texels, texture width, time
varying vec2 vUv;
void main() {
  if (vUv.y < uCut) discard;       // below the waterline: a floating sprite sits *in* the lake
  // other users of this shader (boat, man, chest, catch) never set uRepeat; an unset uniform is 0,
  // which would sample a single column — treat it as no tiling
  // centred, so a layer wider than its texture (coverW at its native height) grows evenly at both
  // edges, and a narrower one crops evenly
  float u = (vUv.x - 0.5) * (uRepeat.x > 0.0 ? uRepeat.x : 1.0) + 0.5;
  if (uSway > 0.0) {
    // wind: each row shifts by whole texels, more towards the top, so the base stays planted and the
    // grid never smears; the phase runs along the columns so stalks move as a wave, not in unison
    float tx = u * uTexW;
    float w = 0.7 * sin(uTime * 1.25 + tx * 0.19) + 0.3 * sin(uTime * 2.7 + tx * 0.43);
    u -= floor(uSway * pow(vUv.y, 1.6) * w + 0.5) / uTexW;
    if (uRepeat.x <= 1.0 && (u < 0.0 || u > 1.0)) discard;   // edge layers: nothing to wrap to
  }
  vec4 c = texture2D(map, vec2(u, vUv.y));
  if (c.a < 0.5) discard;          // hard edges: pixel art has no partial coverage
  vec3 rgb = c.rgb;
  // per-layer saturation: SD hands back assets at wildly different saturations, and one hot layer
  // pops out of a scene the day cycle is otherwise holding together
  float l = dot(rgb, vec3(0.299, 0.587, 0.114));
  rgb = mix(vec3(l), rgb, uSat);
  vec3 col = mix(rgb * uTint, uHaze, uHazeK);
  gl_FragColor = vec4(col, uAlpha);
}`;

/* Every material on LAYER_FRAG must pass *all* its uniforms. They share one GL program, and three.js
 * does not upload a uniform the material leaves out — it keeps whatever the last material set. The
 * boat, man and chest once left out uRepeat and inherited the far shore's mirrored widening on
 * ultrawide: the hull's stern smeared into a black bar. Fills in the neutral values for the rest. */
function layerUniforms(u) {
  if (!u.uRepeat) u.uRepeat = { value: new THREE.Vector2(1, 1) };
  if (!u.uSway) u.uSway = { value: 0 };
  if (!u.uTexW) u.uTexW = { value: 1 };
  if (!u.uTime) u.uTime = { value: 0 };
  return u;
}

const LAYER_VERT = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/* fit: how the layer is sized and anchored.
 *   coverW   width spans the frame (times `over`, to leave room to slide); with `h: 'native'` the
 *            texture keeps its own height at the 270-row scale, so it shows 1:1 at any aspect: a wider
 *            frame gets the texture mirrored at the edges, a narrower one crops it evenly
 *   h        fraction of frame height, width follows the texture's aspect
 * anchor: where its bottom edge sits — 'horizon' or 'bottom'.
 * x: 'center' | 'left' | 'right'. An edge layer is placed so that most of it hangs off the frame
 *    (`inset` = how far its centre sits inside the edge, in its own widths), which is what makes it
 *    read as something we are standing behind rather than an object in the scene.
 * flip: mirror the texture horizontally.
 * haze: how far the day's fog colour washes it out at full distance.
 * sat: per-layer saturation, 1 = as generated.
 * sway: how far the top of the layer moves in the wind, in texture pixels (rows shear, base fixed).
 * dim: per-layer brightness. Foreground foliage is lit by the sky, not by the sun, so at dusk it
 *    should fall towards silhouette while the water stays bright — without this the near layers
 *    read as cut-outs pasted over a darker scene. */
const LAYER_DEFS = [
  // dy is negative on far_shore so its hard bottom crop (and a strip of beach) ends up under the
  // waterline. Native height, not the frame width: scaled to the width alone the peak touched the top
  // at 16:9 and left it on ultrawide, and on 16:10 or 4:3 the pixel pass's exact height (farshore.py)
  // was thinned by a non-integer factor — and the mountains shrank under a village that does not
  { id: 'far_shore',  url: 'assets/layers/far_shore.png',  depth: 0.06, bg: true,
    fit: 'coverW', over: 1.02, h: 'native', focus: 0.31, anchor: 'horizon', dy: -24, x: 'center', haze: 0.40 },
  // framing only: most of it hangs off the edge, so it reads as "we are standing among the trees".
  // Left and right are different plants on purpose — one asset mirrored reads as a mistake.
  // a stand of rushes and cattails composed from several clumps (tools/reedband.py); it replaced a
  // leafy bush the user found out of place on a lake shore. Shown 1:1 at the 270-row scale.
  { id: 'shore_left', url: 'assets/layers/shore_left.png', depth: 0.74, bg: false,
    fit: 'h', h: 'native', anchor: 'bottom', dy: 0, x: 'left', inset: 0.30, haze: 0.04, sat: 0.6, dim: 0.6, sway: 2.5 },
  { id: 'reeds_right', url: 'assets/layers/reeds_right.png', depth: 0.70, bg: false,
    fit: 'h', h: 0.70, anchor: 'bottom', dy: 2, x: 'right', inset: 0.34, haze: 0.04, sat: 0.55, dim: 0.58, sway: 3 },
  // tiled, not stretched: one clump blown up to frame width turns into corn. The strip is several
  // clumps composed by tools/reedband.py, so the repeat is ~400 px instead of ~60
  { id: 'reeds',      url: 'assets/layers/reeds_band.png', depth: 0.88, bg: false,
    fit: 'tile', h: 'native', over: 1.25, anchor: 'bottom', dy: -2, x: 'center', haze: 0.0, sat: 0.6, dim: 0.6, sway: 2 },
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

  build(bgScene, nearScene) {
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
        uRepeat: { value: new THREE.Vector2(1, 1) }, uSway: { value: 0 }, uTexW: { value: 1 }, uTime: { value: 0 },
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: uni,
        transparent: false, depthWrite: false, depthTest: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.frustumCulled = false;
      m.renderOrder = Math.round(def.depth * 100);
      // the near layers go to the canvas-resolution pass, so they can slide by a fraction of a block
      (def.bg ? bgScene : nearScene).add(m);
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
      let w, h, fx = 0;
      if (d.fit === 'coverW') {
        w = W * (d.over || 1); h = d.h === 'native' ? img.height * H / 270 : w / ar;
        // focus: where the subject sits across the texture (0..1). A frame much narrower than the
        // texture (portrait) cropped round the middle and showed a bare slope; slide the texture just
        // far enough that the subject stays in the middle half of the frame
        if (d.focus != null && w < h * ar) {
          const full = h * ar, px = (d.focus - 0.5) * full, keep = 0.25 * w;
          fx = Math.round(clamp(px < -keep ? -keep - px : px > keep ? keep - px : 0, -(full - w) / 2, (full - w) / 2));
          w = full;
        }
        if (w > h * ar && it.tex.wrapS !== THREE.MirroredRepeatWrapping) {
          it.tex.wrapS = THREE.MirroredRepeatWrapping;
          it.tex.needsUpdate = true;
        }
        it.uni.uRepeat.value.set(w / (h * ar), 1);
      }
      else if (d.fit === 'tile') {
        // 'native': the texture's own height at the 270-row scale, so each tile shows 1:1
        h = d.h === 'native' ? img.height * H / 270 : H * d.h; w = W * (d.over || 1);
        it.tex.wrapS = THREE.RepeatWrapping;
        it.tex.needsUpdate = true;
        it.uni.uRepeat.value.set(w / (h * ar), 1);   // keep each tile at the asset's own aspect
      } else { h = d.h === 'native' ? img.height * H / 270 : H * d.h; w = h * ar; }
      const bottom = d.anchor === 'horizon' ? horizonY : -H / 2;
      const y = bottom + h / 2 + (d.dy || 0);
      const inset = d.inset || 0.3;
      const x = d.x === 'left' ? -W / 2 + w * inset
              : d.x === 'right' ? W / 2 - w * inset : fx;
      for (const m of it.meshes) {
        m.scale.set(w * (d.flip ? -1 : 1), h, 1);
        m.userData.baseX = Math.round(x);
        m.userData.baseY = y;
        m.position.set(m.userData.baseX, y, 0);
      }
    }
  },

  /* camX/camY: the camera's drift in pixels. pal: from dayPalette(). */
  update(camX, camY, pal, t) {
    for (const it of this.items) {
      const d = it.def;
      // near layers slide most. Background layers in whole target pixels (pass C slides that band by
      // the rest); the near ones are drawn at canvas resolution and take the exact offset — see render.js
      let ox = -camX * d.depth, oy = -camY * d.depth * 0.4;
      if (d.bg) { ox = Math.round(ox); oy = Math.round(oy); }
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
      it.uni.uSway.value = (d.sway || 0) * WIND.k;
      it.uni.uTexW.value = it.tex.image ? it.tex.image.width : 1;
      it.uni.uTime.value = t || 0;
    }
  },
};
