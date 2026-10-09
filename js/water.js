'use strict';
/* The lake surface: one quad from the horizon down to the bottom of the frame.
 *
 * The reflection is real — it samples rtBG (everything drawn in pass A: sky, bodies, far shore)
 * mirrored about the horizon. That is the entire reason the pipeline renders the background to its
 * own target first (see render.js).
 *
 * Ripples are a sum of a few directional sines whose wavelength stretches towards the viewer, so
 * the surface reads as a plane going away rather than a flat wall of stripes. Everything is snapped
 * to the render target's pixel grid: a smoothly sliding reflection is the fastest way to lose the
 * pixel-art look. */

const WATER_FRAG = `
precision mediump float;
uniform sampler2D uBG;
uniform vec2 uTexel;          // 1 / render target size, for snapping
uniform vec3 uWater, uDeep, uGlintCol;
uniform vec2 uGlint;          // the lit body's uv; glitter rides a column under it
uniform float uHorizon, uTime, uSwell, uGlintK, uReflect, uNight, uAspect;
/* splash rings: xy = centre in uv, z = age in seconds (negative = slot unused), w = strength */
uniform vec4 uRings[RING_N];
varying vec2 vUv;

void main() {
  float below = uHorizon - vUv.y;                  // 0 at the horizon, grows towards the viewer
  if (below < 0.0) discard;

  // depth 0..1: near the horizon the surface is seen almost edge-on
  float d = clamp(below / max(uHorizon, 0.001), 0.0, 1.0);
  float near = pow(d, 0.65);

  // wavelength stretches and amplitude grows towards the viewer
  float w = 1.0;
  float a = (0.0016 + 0.0075 * near) * uSwell;
  float ph = uTime * (0.25 + 0.45 * near);
  float wave = sin((vUv.x * (90.0 - 60.0 * near) + ph * 6.0) + near * 3.0) * 0.6
             + sin((vUv.x * (41.0 - 26.0 * near) - ph * 4.1) + near * 1.7) * 0.4
             + sin((vUv.y * 150.0 + ph * 9.0)) * 0.25;

  // mirror about the horizon, compressed so the far shore does not reflect impossibly tall
  vec2 r = vec2(vUv.x + wave * a, uHorizon + below * 0.82);
  r.x += wave * a * 0.5;
  r = floor(r / uTexel + 0.5) * uTexel;            // stay on the pixel grid
  vec3 refl = texture2D(uBG, clamp(r, vec2(0.0), vec2(1.0))).rgb;

  // water body colour: deeper and darker towards the viewer
  vec3 body = mix(uWater, uDeep, near);
  float k = uReflect * (0.70 - 0.40 * near);        // never a full mirror, and fades as the angle opens
  vec3 col = mix(body, refl * 0.80 + body * 0.20, k);

  // crests catch the light
  float crest = smoothstep(0.75, 1.0, wave) * (0.05 + 0.10 * near);
  col += crest * mix(uGlintCol, vec3(1.0), 0.35) * (1.0 - 0.5 * uNight);

  // glitter path under the sun or moon
  float gx = 1.0 - smoothstep(0.0, 0.07 + 0.13 * near, abs(vUv.x - uGlint.x));
  float sparkle = step(0.86, fract(sin((floor(vUv.x / uTexel.x) * 7.3 + floor(vUv.y / uTexel.y) * 3.1
                  + floor(uTime * 7.0)) * 0.37) * 43758.5453));
  col += uGlintCol * gx * sparkle * uGlintK * (0.25 + 0.75 * near);

  // splash rings from musical peaks. Squashed into ellipses, because a circle on a surface seen
  // at this angle would read as a sphere hanging in the air.
  for (int i = 0; i < RING_N; i++) {
    float age = uRings[i].z;
    if (age < 0.0) continue;
    vec2 dv = (vUv - uRings[i].xy) * vec2(uAspect, 2.6);
    float rr = length(dv);
    float rad = 0.02 + age * 0.19;
    float band = exp(-pow((rr - rad) * 26.0, 2.0));
    col += mix(uGlintCol, vec3(1.0), 0.4) * band * exp(-age * 2.1) * uRings[i].w * 0.42;
  }

  float shore = 1.0 - smoothstep(0.0, 0.035, below);
  col = mix(col, mix(col, uGlintCol, 0.25) * 1.12, shore * 0.5);

  gl_FragColor = vec4(col, 1.0);
}`;

/* A fixed pool: rings are overwritten oldest-first, so a dense track cannot grow the uniform
 * array or the per-fragment loop. */
const RING_N = 4;

const WATER = {
  mesh: null, uni: null, _ring: 0,

  init(fgScene, bgTexture) {
    this.uni = {
      uBG: { value: bgTexture },
      uTexel: { value: new THREE.Vector2(1 / 480, 1 / 270) },
      uWater: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() },
      uGlintCol: { value: new THREE.Color() }, uGlint: { value: new THREE.Vector2(0.5, 0.5) },
      uHorizon: { value: HORIZON_UV }, uTime: { value: 0 }, uSwell: { value: 1 },
      uGlintK: { value: 0.5 }, uReflect: { value: 1 }, uNight: { value: 0 },
      uAspect: { value: 16 / 9 },
      uRings: { value: Array.from({ length: RING_N }, () => new THREE.Vector4(0, 0, -1, 0)) },
    };
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: '#define RING_N ' + RING_N + '\n' + WATER_FRAG,
      uniforms: this.uni, depthWrite: false, depthTest: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;      // over the background blit, under the near layers
    fgScene.add(this.mesh);
    return this;
  },

  /* A peak broke the surface somewhere. x/y are in render-target pixels. */
  splash(x, y, strength) {
    const r = this.uni.uRings.value[this._ring];
    this._ring = (this._ring + 1) % RING_N;
    r.set(0.5 + x / RENDER.W, 0.5 + y / RENDER.H, 0, clamp(strength, 0, 1));
  },

  /* swell: never below WORLD.FLOOR.swell, so the lake is alive in silence. */
  update(t, dt, pal, sk, swell) {
    const u = this.uni;
    u.uTime.value = t;
    u.uAspect.value = RENDER.W / RENDER.H;
    for (const r of u.uRings.value) if (r.z >= 0) { r.z += dt; if (r.z > 3.2) r.z = -1; }
    u.uSwell.value = swell;
    u.uTexel.value.set(1 / RENDER.W, 1 / RENDER.H);
    u.uWater.value.copy(pal.water).lerp(pal.skyHor, 0.22);
    u.uDeep.value.copy(pal.water).multiplyScalar(0.62);
    u.uNight.value = sk.night;
    u.uReflect.value = CFG.reflections ? 1 : 0;
    // the glitter follows whichever body is lit, and dies when neither is up
    const lit = sk.sun.vis >= sk.moon.vis ? sk.sun : sk.moon;
    const vis = Math.max(sk.sun.vis, sk.moon.vis);
    u.uGlint.value.set(0.5 + lit.x * 0.46, 0);
    u.uGlintCol.value.copy(sk.sun.vis >= sk.moon.vis ? pal.sun : MOON_COLOR);
    u.uGlintK.value = vis * (0.14 + 0.20 * (1 - Math.min(1, lit.up * 1.6)));
  },
};

const MOON_COLOR = new THREE.Color(MOON_COL);
