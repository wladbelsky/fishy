'use strict';
/* The render pipeline. Everything is drawn at CFG.pixelHeight rows into a render target and
 * blitted to the canvas with NEAREST, so the pixel grid is uniform no matter what is in the
 * scene. See CLAUDE.md "Art direction" — this is the whole reason the wallpaper reads as pixel art.
 *
 *   pass A  bgScene (sky, bodies, far shore, village, birds)  -> rtBG    (alpha 0 = open sky)
 *   clouds  cloudScene at canvas resolution                     -> rtCloud
 *   train   trainScene (the engine and its cars)                 -> rtTrain (before the lake: it reflects it)
 *   pass B  fgScene (water, particles)                          -> rtMain  (transparent above the lake)
 *           boatScene (boat, man, tackle, catch, reflections)   -> rtBoat
 *           nearScene (the near reeds) at canvas resolution      -> rtNear
 *   pass C  all of them stacked on the canvas, with the time-of-day grade
 *
 * The water shader samples rtBG to reflect what is behind it, which is why the background is
 * rendered separately rather than all in one pass.
 *
 * Parallax is smooth, like the clouds. Inside a 270-row target a layer can only move in whole target
 * pixels, so the mouse parallax used to step by a full block at a time. Now each band that moves is
 * stacked only in pass C, at canvas resolution: the background and the boat are still drawn at whole
 * target pixels, and pass C slides each by its leftover fraction (bgShift, boatShift, in target px);
 * the near reeds, which move most, are drawn straight at canvas resolution like the clouds. Every
 * band keeps its own pixel grid — the blocks glide, they never blur.
 *
 * World units are render-target pixels: the ortho camera spans exactly W x H, origin at the
 * centre. So "move this layer 3 pixels" is `x += 3`, and snapping is Math.round. */

const RENDER = {
  W: 480, H: 270, scale: 1,
  renderer: null, camera: null, bgScene: null, fgScene: null,
  rtBG: null, rtMain: null, rtTrain: null, rtBoat: null, rtNear: null,
  bgShift: { x: 0, y: 0 }, trainShift: { x: 0, y: 0 }, boatShift: { x: 0, y: 0 },   // set each step, in target px
  _blitScene: null, _blitCam: null, _grade: null, _passes: null,
};

/* A render target that must never smooth: NEAREST both ways, no mips. `depth` false for the
 * canvas-sized ones: nothing drawn into them depth-tests, and at 4K a depth buffer is ~33 MB. */
function _makeRT(w, h, depth = true) {
  return new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    depthBuffer: depth, stencilBuffer: false, generateMipmaps: false,
  });
}

/* Fullscreen quad in clip space, for the final grade. */
function _fullscreenQuad(material) {
  const g = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

/* Pass C also lays the clouds in. They are rendered at the canvas's resolution (rtCloud), not the
 * scene's, so they drift in screen pixels: inside the 270-row target anything slower than a target
 * pixel per frame moves in visible steps. Their texels are still magnified with NEAREST, so they stay
 * pixel art — the blocks just slide smoothly. They show only where the scene's alpha says "sky"
 * (the sky writes 0, everything else 1), so they stay behind the far shore, cut along its pixel edge. */
// no explicit precision: three.js prefixes highp where the GPU has it. mediump is fp16 on many mobile
// GPUs, too coarse to address a canvas-sized target texel by texel or to hold a sub-pixel band shift
const GRADE_FRAG = `
uniform sampler2D tBG, tCloud, tTrain, tMain, tBoat, tNear;
uniform vec2 uBGShift, uTrainShift, uBoatShift;   // the bands' sub-pixel offsets, in uv
uniform vec3 uLift;      // additive, pushes shadows towards the night/haze colour
uniform vec3 uGain;      // multiplicative, the overall light colour
uniform float uSat;      // 0 = grey, 1 = as rendered
uniform vec2 uRT;        // render-target size, px
uniform float uHorizon, uTime, uSwell, uMirror;
uniform float uBoatWater;   // the boat's waterline as shown, uv y
uniform float uBoatX;       // the boat's centre as shown, uv x
uniform float uFan;         // perspective of the mirror: how much wider its texels get towards the viewer
varying vec2 vUv;

/* everything behind the lake, as it shows at p: background, sky, clouds, train */
vec3 scene(vec2 p) {
  vec4 b = texture2D(tBG, p - uBGShift);
  vec3 c = b.rgb;
  if (b.a < 0.5) {
    // the sky is at infinity: take it unslid, or the stars, sun and moon crept with the far shore and
    // jumped back a whole target pixel each time it stepped
    vec4 s = texture2D(tBG, p);
    if (s.a < 0.5) c = s.rgb;
    vec4 k = texture2D(tCloud, p); c = mix(c, k.rgb, k.a);
  }
  vec4 t = texture2D(tTrain, p - uTrainShift);
  return c * (1.0 - t.a) + t.rgb;
}

void main() {
  vec3 c;
  float below = uHorizon - vUv.y, dx = 0.0;
  if (uMirror > 0.5 && below > 0.0) {
    // the lake's mirror, at screen resolution: the background is still its own pixel art, but each
    // screen row shifts by a fraction of a target pixel, so the reflection wavers like a mirror instead
    // of tearing in whole blocks. The lake (rtMain) lets it through by 1 - alpha.
    float near = pow(clamp(below / max(uHorizon, 0.001), 0.0, 1.0), 0.65);
    float y = vUv.y * uRT.y, ph = uTime * (0.9 + 0.8 * near);
    dx = (sin(y * (2.1 - 1.3 * near) + ph * 2.3) * 0.55 + sin(y * (0.7 - 0.4 * near) - ph * 1.4 + vUv.x * 5.0) * 0.45)
       * (0.25 + 1.6 * near) * uSwell / uRT.x;
    // perspective, after Two Crowns: towards the viewer the mirror is magnified about the middle of the
    // frame and stretched down, so its texels open into trapezoids, wider and taller the nearer they are
    // — the lake reads as a plane going away rather than a picture flipped onto a wall
    float sx = 1.0 + uFan * near, sy = 0.82 - 0.12 * uFan / 0.3 * near;
    c = scene(clamp(vec2(0.5 + (vUv.x - 0.5) / sx + dx, uHorizon + below * sy), 0.0, 1.0));
  } else c = scene(vUv);
  // the rest is premultiplied (drawn over a transparent clear), so "over" is c * (1 - a) + rgb;
  // additive light (fireflies, the legendary glow) leaves alpha 0 and simply adds
  vec4 m = texture2D(tMain, vUv);                 c = c * (1.0 - m.a) + m.rgb;
  // the boat, the man and his rod mirrored about his own waterline (the boat band rides the swell, so
  // the lake's mirror cannot show them), with the same waver, as strongly as the lake reflects there
  // and fading with depth
  float bd = uBoatWater - vUv.y;
  if (uMirror > 0.5 && bd > 0.0 && bd < 40.0 / uRT.y) {
    // the same opening, about the boat's own centre, from square at the waterline
    float bs = 1.0 + uFan * 0.6 * bd * uRT.y / 40.0;
    vec4 r = texture2D(tBoat, vec2(uBoatX + (vUv.x - uBoatX) / bs + dx, uBoatWater + bd) - uBoatShift);
    float f = (1.0 - m.a) * (1.0 - smoothstep(0.0, 40.0 / uRT.y, bd));
    c = c * (1.0 - r.a * f) + r.rgb * f;
  }
  vec4 o = texture2D(tBoat, vUv - uBoatShift);    c = c * (1.0 - o.a) + o.rgb;
  vec4 n = texture2D(tNear, vUv);                 c = c * (1.0 - n.a) + n.rgb;
  vec3 col = c * uGain + uLift;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  // always opaque on the canvas: alpha inside the targets is the sky mark, and passing it out
  // turned the whole sky black — the canvas composites premultiplied even with alpha: false
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const QUAD_VERT = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

RENDER.init = function (canvas) {
  this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  this.renderer.setPixelRatio(1);           // we do our own scaling; devicePixelRatio would blur it
  this.renderer.autoClear = false;

  this.bgScene = new THREE.Scene();
  this.fgScene = new THREE.Scene();
  this.cloudScene = new THREE.Scene();
  this.boatScene = new THREE.Scene();
  this.trainScene = new THREE.Scene();
  this.nearScene = new THREE.Scene();
  this.camera = new THREE.OrthographicCamera(-240, 240, 135, -135, -1000, 1000);

  this.rtBG = _makeRT(2, 2);
  this.rtMain = _makeRT(2, 2);
  this.rtCloud = _makeRT(2, 2, false); // canvas-sized, see GRADE_FRAG
  this.rtBoat = _makeRT(2, 2);
  this.rtTrain = _makeRT(2, 2, false);
  this.rtNear = _makeRT(2, 2, false);  // canvas-sized, like rtCloud
  // pass B's targets, each cleared to transparent; built once, not per frame
  this._passes = [[this.rtCloud, this.cloudScene], [this.rtTrain, this.trainScene], [this.rtMain, this.fgScene],
                  [this.rtBoat, this.boatScene], [this.rtNear, this.nearScene]];

  this._grade = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: GRADE_FRAG,
    uniforms: {
      tBG: { value: this.rtBG.texture }, tCloud: { value: this.rtCloud.texture },
      tTrain: { value: this.rtTrain.texture }, uTrainShift: { value: new THREE.Vector2() },
      tMain: { value: this.rtMain.texture }, tBoat: { value: this.rtBoat.texture }, tNear: { value: this.rtNear.texture },
      uBGShift: { value: new THREE.Vector2() }, uBoatShift: { value: new THREE.Vector2() },
      uLift: { value: new THREE.Vector3(0, 0, 0) },
      uGain: { value: new THREE.Vector3(1, 1, 1) },
      uSat: { value: 1 },
      uRT: { value: new THREE.Vector2(480, 270) }, uHorizon: { value: HORIZON_UV },
      uTime: { value: 0 }, uSwell: { value: 1 }, uMirror: { value: 0 }, uBoatWater: { value: -1 }, uBoatX: { value: 0.5 }, uFan: { value: 0.3 },
    }, depthWrite: false, depthTest: false,
  });
  this._blitScene = new THREE.Scene();
  this._blitScene.add(_fullscreenQuad(this._grade));
  this._blitCam = new THREE.Camera();

  this.resize();
  return this;
};

/* Internal size follows the window's aspect at a fixed height, so ultrawide gets *more scene*
 * rather than a stretched 16:9 one. */
RENDER.resize = function () {
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  // a zero-size window (minimised, a hidden tab, WE mid-switch) would make W = NaN, and every layout
  // downstream would carry the NaN until the next resize. Keep the last good size instead.
  if (!(vw > 0 && vh > 0)) return;
  const H = Math.max(90, Math.round(CFG.pixelHeight));
  const W = Math.max(120, Math.round(H * (vw / vh) / 2) * 2);   // even, so half-pixel offsets stay exact
  this.renderer.setSize(vw, vh, false);
  this.scale = vh / H;
  // before the early return: a window resized at the same aspect keeps W x H but not the canvas size
  for (const rt of [this.rtCloud, this.rtNear]) if (rt.width !== vw || rt.height !== vh) rt.setSize(vw, vh);
  if (W === this.W && H === this.H && this.rtBG.width === W) return;
  this.W = W; this.H = H;
  this.rtBG.setSize(W, H);
  this.rtMain.setSize(W, H);
  this.rtBoat.setSize(W, H);
  this.rtTrain.setSize(W, H);
  const c = this.camera;
  c.left = -W / 2; c.right = W / 2; c.top = H / 2; c.bottom = -H / 2;
  c.updateProjectionMatrix();
};

/* Time-of-day grade for pass C. Kept gentle: the palettes already carry most of the mood. */
RENDER.setGrade = function (pal, nightness) {
  const g = this._grade.uniforms;
  g.uGain.value.setScalar(lerp(1.0, 0.86, nightness));
  g.uLift.value.set(pal.fog.r, pal.fog.g, pal.fog.b).multiplyScalar(0.05 * nightness);
  g.uSat.value = lerp(1.0, 0.78, nightness);   // night reads desaturated, like real low light
};

RENDER.draw = function () {
  const r = this.renderer;
  r.setRenderTarget(this.rtBG);
  r.clear(true, true, false);
  r.render(this.bgScene, this.camera);

  // the rest on transparent targets; the same camera everywhere, so world units are still target
  // pixels even in the canvas-sized ones
  r.setClearColor(0x000000, 0);
  for (const [rt, scene] of this._passes) {
    r.setRenderTarget(rt);
    r.clear(true, true, false);
    r.render(scene, this.camera);
  }
  r.setClearColor(0x000000, 1);
  const g = this._grade.uniforms;
  g.uBGShift.value.set(this.bgShift.x / this.W, this.bgShift.y / this.H);
  g.uTrainShift.value.set(this.trainShift.x / this.W, this.trainShift.y / this.H);
  g.uBoatShift.value.set(this.boatShift.x / this.W, this.boatShift.y / this.H);
  g.uRT.value.set(this.W, this.H);

  r.setRenderTarget(null);
  r.clear(true, true, false);
  r.render(this._blitScene, this._blitCam);
};

/* Render-target pixels -> CSS pixels on the canvas, for hit-testing DOM clicks against the scene. */
RENDER.toScreen = function (x, y, out) {
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  out = out || {};
  out.x = vw / 2 + x * (vw / this.W);
  out.y = vh / 2 - y * (vh / this.H);
  return out;
};

/* The inverse: a click in CSS pixels -> where it landed in the scene. */
RENDER.fromScreen = function (sx, sy, out) {
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  out = out || {};
  out.x = (sx - vw / 2) * (this.W / vw);
  out.y = (vh / 2 - sy) * (this.H / vh);
  return out;
};

/* Layer helper: an unlit textured plane in pixel units, never filtered, never mipmapped. */
RENDER.sprite = function (tex, w, h) {
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.material.userData.shared = false;
  return m;
};
