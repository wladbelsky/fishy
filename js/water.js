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
uniform sampler2D uBG, uCloud, uTrain;
uniform vec2 uTexel;          // 1 / render target size, for snapping
uniform vec3 uWater, uDeep, uGlintCol;
uniform vec2 uGlint;          // the lit body's uv; glitter rides a column under it
uniform float uHorizon, uTime, uSwell, uGlintK, uReflect, uNight, uAspect;
uniform float uMirror;        // 1: pass C draws the reflection at screen resolution (render.js)
/* splash rings: xy = centre in uv, z = age in seconds (negative = slot unused), w = strength */
uniform vec4 uRings[RING_N];
/* fish under the surface: xy = centre in uv, z = heading on the lake plane, w = half-length in uv-y
 * units (0 = none) */
uniform vec4 uFish[FISH_N];
uniform float uFishK;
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
  vec2 rc = clamp(r, vec2(0.0), vec2(1.0));
  vec4 bg = texture2D(uBG, rc);
  vec3 refl = bg.rgb;
  // clouds live in their own target now; reflect them where the reflected point is open sky
  if (bg.a < 0.5) { vec4 k = texture2D(uCloud, rc); refl = mix(refl, k.rgb, k.a); }
  // the train has its own band (render.js), premultiplied; it stands in front of the far shore
  vec4 tr = texture2D(uTrain, rc); refl = refl * (1.0 - tr.a) + tr.rgb;

  // water body colour: deeper and darker towards the viewer
  vec3 body = mix(uWater, uDeep, near);
  // never a full mirror, and fades as the angle opens. The screen-resolution mirror holds more of
  // it: a clear reflection is what makes it read as still water, and it no longer tears into blocks
  float k = uReflect * (uMirror > 0.5 ? 0.90 - 0.32 * near : 0.70 - 0.40 * near);
  // mirror: the reflection is not mixed in here but left to pass C, which samples the background at
  // screen resolution. Its share goes out as 1 - alpha, and everything below that scales or mixes the
  // colour scales the share too, so pass C's "c * (1 - a) + rgb" puts it back exactly
  float rs = uMirror * 0.85 * k;
  vec3 col = uMirror > 0.5 ? body * (1.0 - rs) : mix(body, refl * 0.80 + body * 0.20, k);

  // fish under the surface. Each one swims on the lake plane: its shape is laid out there and squashed
  // by LAKE_SQ on the way to the screen, like the splash rings, so broadside it is long and thin and
  // nose-on short and round. A flat ellipse turned in screen space read as a shape spinning on a wall.
  // The body is fuller at the head, ends in a forked tail, and its back half bends with the stroke.
  // Two flat steps (body, darker core), tested on the pixel grid so they move in whole pixels.
  vec2 pu = (floor(vUv / uTexel) + 0.5) * uTexel;
  for (int i = 0; i < FISH_N; i++) {
    float len = uFish[i].w;
    if (len <= 0.0) continue;
    vec2 dv = (pu - uFish[i].xy) * vec2(uAspect, 1.0);
    dv.y /= LAKE_SQ;                                   // back onto the lake plane
    float c = cos(uFish[i].z), s = sin(uFish[i].z);
    vec2 q = vec2(c * dv.x + s * dv.y, -s * dv.x + c * dv.y) / len;   // body units: nose +1, tail -1
    float back = max(-q.x, 0.0);
    q.y -= 0.16 * back * back * sin(uTime * 7.0 + float(i) * 1.7);
    float wdt = 0.42 * (1.0 + 0.2 * q.x);            // 0.30 left a broadside fish two pixels thick: a stick
    float e = q.x * q.x + (q.y * q.y) / (wdt * wdt);
    float fin = step(0.85, back) * step(back, 1.3) * step(abs(q.y), (back - 0.8) * 1.2);
    if (e < 1.0 || fin > 0.5) { float f = 1.0 - uFishK * (e < 0.3 ? 0.46 : 0.26); col *= f; rs *= f; }
  }

  // crests catch the light: short level dashes in two flat steps. A smoothstep of the swell drew
  // soft round ovals in rows, which read as stamped blobs rather than wavelets.
  vec2 gp = floor(vUv / uTexel);
  float cw = sin(vUv.y * (420.0 - 250.0 * near) + ph * 5.0 + sin(vUv.x * 23.0 - ph * 1.3) * 1.6);
  float cm = sin(vUv.x * (160.0 - 90.0 * near) + vUv.y * 60.0 + ph * 2.0 + sin(vUv.x * 9.0 + ph) * 2.0);
  float crest = step(0.96, cw) * step(0.72, cm) * (0.6 + 0.4 * step(0.9, cm)) * (0.05 + 0.10 * near) * (0.6 + 0.4 * uSwell);
  col += crest * mix(uGlintCol, vec3(1.0), 0.35) * (1.0 - 0.5 * uNight);

  // glitter path under the sun or moon: short level streaks, each twinkling on its own phase, densest
  // straight under the body and wavering with the swell. Single pixels flipping all at once at 7 Hz
  // over a wide band read as TV static, not light on water.
  float sl = floor(2.0 + 3.0 * near);                      // streak length in px, longer up close
  float row = fract(sin(gp.y * 0.1197) * 4375.85);
  float cell = floor((gp.x + floor(row * sl)) / sl);       // rows staggered, so streaks never stack
  float h1 = fract(sin(dot(vec2(cell, gp.y), vec2(0.0713, 0.1197))) * 43758.5453);
  float h2 = fract(h1 * 17.31 + row * 3.7);
  float gd = abs(vUv.x + wave * a * 2.0 - uGlint.x) / (0.03 + 0.08 * near);
  float dens = gd < 0.35 ? 0.55 : gd < 1.0 ? 0.22 : 0.0;   // two flat steps, no soft edge
  float on = step(fract(uTime * (0.35 + 0.6 * h2) + h2 * 7.0), 0.4);
  float gap = step(mod(gp.x + floor(row * sl), sl), sl - 1.5);   // one dark pixel closes each streak
  float glit = step(h1, dens) * on * gap;
  col += uGlintCol * glit * uGlintK * (0.6 + 1.4 * near) * (h1 < dens * 0.3 ? 1.5 : 1.0);

  // splash rings: crisp one-pixel ellipses on the pixel grid, not a blurred glow — a soft gaussian
  // band read as a smudge in a pixel-art scene. A second ring trails inside the first. Brightness
  // falls to zero over the ring's life in a few flat steps, so it fades out rather than vanishing.
  // Squashed vertically, because a circle on a surface seen at this angle would read as a sphere.
  vec2 px = vec2(1.0 / uTexel.x, 1.0 / uTexel.y);
  for (int i = 0; i < RING_N; i++) {
    float age = uRings[i].z;
    if (age < 0.0) continue;
    vec2 dv = (pu - uRings[i].xy) * px;
    float rr = max(length(vec2(dv.x, dv.y / LAKE_SQ)), 0.001);
    // distance to the ellipse in real pixels (|rr - rad| over the gradient of rr), so the line is one
    // pixel thick all round — measured in squashed units it broke into dashes at the top and bottom
    float g = length(vec2(dv.x, dv.y / (LAKE_SQ * LAKE_SQ))) / rr;
    float rad = 2.0 + age * RING_SPEED;
    float fade = 1.0 - smoothstep(0.0, RING_LIFE, age);
    float ring = step(abs(rr - rad) / g, 0.6) + 0.6 * step(abs(rr - rad * 0.62) / g, 0.5) * step(0.25, age);
    float k = floor(min(ring, 1.0) * fade * uRings[i].w * 3.0 + 0.5) / 3.0;   // three flat steps
    col = mix(col, mix(uGlintCol, vec3(1.0), 0.45), k * 0.55); rs *= 1.0 - k * 0.55;
  }

  float shore = 1.0 - smoothstep(0.0, 0.035, below);
  // = col * (1 - 0.08 shore) + 0.14 shore * glint, written so the reflection's share follows
  col = col * (1.0 - 0.08 * shore) + uGlintCol * 0.14 * shore; rs *= 1.0 - 0.08 * shore;

  gl_FragColor = vec4(col, 1.0 - rs);
}`;

/* A fixed pool, so a dense track cannot grow the uniform array or the per-fragment loop. A new ring
 * takes a free slot, else the oldest one. With four slots and round-robin reuse a busy track cut
 * rings off mid-life while they were still bright, which read as rings vanishing abruptly. */
const RING_N = 8;
const RING_LIFE = 2.2;          // seconds until a ring has faded out completely
const RING_SPEED = 13.0;        // px/s the ring widens
const FISH_N = 4;
const LAKE_SQ = 0.36;           // how flat the lake plane looks from here: rings and fish alike

const WATER = {
  mesh: null, uni: null,

  init(fgScene, bgTexture) {
    this.uni = {
      uBG: { value: bgTexture }, uCloud: { value: RENDER.rtCloud.texture }, uTrain: { value: RENDER.rtTrain.texture },
      uTexel: { value: new THREE.Vector2(1 / 480, 1 / 270) },
      uWater: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() },
      uGlintCol: { value: new THREE.Color() }, uGlint: { value: new THREE.Vector2(0.5, 0.5) },
      uHorizon: { value: HORIZON_UV }, uTime: { value: 0 }, uSwell: { value: 1 },
      uGlintK: { value: 0.5 }, uReflect: { value: 1 }, uNight: { value: 0 }, uMirror: { value: 1 },
      uAspect: { value: 16 / 9 },
      uRings: { value: Array.from({ length: RING_N }, () => new THREE.Vector4(0, 0, -1, 0)) },
      uFish: { value: Array.from({ length: FISH_N }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uFishK: { value: 1 },
    };
    // fish swim in render-target pixels; the shader gets them as uv. Fish 0 is the one that takes
    // the bait: it drifts to the float as a bite builds, thrashes under it while hooked, and is gone
    // (it is in the chest) until it respawns.
    this.fish = Array.from({ length: FISH_N }, (_, i) => ({ x: 0, y: 0, h: Math.random() * 6.28, turn: 0,
                                                             away: 0, born: false }));
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: '#define RING_N ' + RING_N + '\n#define FISH_N ' + FISH_N + '\n#define LAKE_SQ ' + LAKE_SQ.toFixed(2) +
        '\n#define RING_LIFE ' + RING_LIFE.toFixed(2) + '\n#define RING_SPEED ' + RING_SPEED.toFixed(2) + '\n' + WATER_FRAG,
      uniforms: this.uni, depthWrite: false, depthTest: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;      // under the particles; the background is stacked under it in pass C
    fgScene.add(this.mesh);
    return this;
  },

  /* A peak broke the surface somewhere. x/y are in render-target pixels. */
  splash(x, y, strength) {
    const rings = this.uni.uRings.value;
    let r = rings.find(v => v.z < 0);
    if (!r) r = rings.reduce((a, b) => (b.z > a.z ? b : a));
    r.set(0.5 + x / RENDER.W, 0.5 + y / RENDER.H, 0, clamp(strength, 0, 1));
  },

  /* Fish under the surface wander on their own; the mids make them livelier (CLAUDE.md: mid ->
   * fish movement). They keep to the open water and turn back from its edges. */
  _swim(dt, rodLife, night) {
    const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;
    const x0 = -W / 2 + 12, x1 = W / 2 - 12, y0 = -H / 2 + 10, y1 = horizonY - 10;
    const fp = FISHER.floatPos, st = CATCH.state;
    this.fish.forEach((f, i) => {
      if (!f.born) {
        f.x = rand(x0, x1); f.y = rand(y0, y1 - 20); f.born = true;
      }
      if (f.away > 0) { f.away -= dt; if (f.away <= 0) { f.x = Math.random() < 0.5 ? x0 : x1; f.y = rand(y0, y1 - 20); } return; }
      let speed = (4 + 5 * rodLife) * (i === 0 ? 1 : 0.8 + 0.1 * i);
      let tx = null, ty = null;
      if (i === 0 && fp && (st === 'nibble' || st === 'hooked' || (st === 'idle' && CATCH.charge > 8))) {
        tx = fp.x - 4; ty = fp.y - 5;                      // drawn to the bait, just under the float
        speed *= 1.8;
        if (st === 'hooked') { speed = 22; tx += Math.sin(T * 13) * 5; ty += Math.cos(T * 9) * 2; }
      }
      // steer: towards the bait if there is one, away from the edges, otherwise a slow random walk
      let want = f.h;
      // headings are directions on the lake, so screen offsets go back through the squash first
      if (tx !== null) want = Math.atan2((ty - f.y) / LAKE_SQ, tx - f.x);
      else {
        f.turn += (Math.random() - 0.5) * dt * 2.2;
        f.turn = clamp(f.turn, -0.8, 0.8);
        want = f.h + f.turn * dt * 4;
        if (f.x < x0 + 8) want = 0; else if (f.x > x1 - 8) want = Math.PI;
        if (f.y < y0 + 6) want = Math.PI / 2; else if (f.y > y1 - 6) want = -Math.PI / 2;
      }
      let dh = ((want - f.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      f.h += clamp(dh, -2.5 * dt, 2.5 * dt);
      const near = tx !== null && Math.hypot(tx - f.x, ty - f.y) < 3;
      if (!near || st === 'hooked') { f.x += Math.cos(f.h) * speed * dt; f.y += Math.sin(f.h) * speed * dt * LAKE_SQ; }
      f.x = clamp(f.x, x0, x1); f.y = clamp(f.y, y0, y1);
    });
    if (st === 'show' && this.fish[0].away <= 0) this.fish[0].away = 20 + Math.random() * 20;   // landed
    const u = this.uni.uFish.value;
    this.fish.forEach((f, i) => {
      // a fish deeper towards the horizon is smaller; at night they are barely there
      const depth = clamp((horizonY - f.y) / (horizonY + H / 2), 0, 1);
      const len = f.away > 0 ? 0 : (8 + 10 * depth) / H;
      u[i].set(0.5 + Math.round(f.x) / W, 0.5 + Math.round(f.y) / H, f.h, len);
    });
    this.uni.uFishK.value = 1 - 0.75 * night;
  },

  /* swell: never below WORLD.FLOOR.swell, so the lake is alive in silence. */
  update(t, dt, pal, sk, swell) {
    const u = this.uni;
    u.uTime.value = t;
    u.uAspect.value = RENDER.W / RENDER.H;
    for (const r of u.uRings.value) if (r.z >= 0) { r.z += dt; if (r.z > RING_LIFE) r.z = -1; }
    u.uSwell.value = swell;
    u.uTexel.value.set(1 / RENDER.W, 1 / RENDER.H);
    u.uWater.value.copy(pal.water).lerp(pal.skyHor, 0.22);
    u.uDeep.value.copy(pal.water).multiplyScalar(0.62);
    u.uNight.value = sk.night;
    u.uReflect.value = CFG.reflections ? 1 : 0;
    u.uMirror.value = CFG.mirror ? 1 : 0;
    const g = RENDER._grade.uniforms;                  // pass C draws the mirror with the same swell
    g.uTime.value = t; g.uSwell.value = swell; g.uMirror.value = CFG.mirror && CFG.reflections ? 1 : 0;
    this._swim(dt, WORLD.rodLife, sk.night);
    // the glitter follows whichever body is lit, and dies when neither is up
    const lit = sk.sun.vis >= sk.moon.vis ? sk.sun : sk.moon;
    const vis = Math.max(sk.sun.vis, sk.moon.vis);
    u.uGlint.value.set(0.5 + lit.x * 0.46, 0);
    u.uGlintCol.value.copy(sk.sun.vis >= sk.moon.vis ? pal.sun : MOON_COLOR);
    u.uGlintK.value = vis * (0.14 + 0.20 * (1 - Math.min(1, lit.up * 1.6)));
  },
};

const MOON_COLOR = new THREE.Color(MOON_COL);
