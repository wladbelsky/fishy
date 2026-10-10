'use strict';
/* A small village on the far shore, with windows that light up at night, and three windmills.
 *
 * Drawn in code: at this distance a house is 6-10 pixels, where a generated sprite would downsample to
 * mush. Two textures are built once at start-up — the houses, and a light mask with one texel per
 * window — so the windows are known exactly. Each window carries its own thresholds in the mask: R is
 * how dark it must get before that window lights, G how late before it goes out. So the village
 * lights up a window at a time through the dusk and thins out towards the small hours, instead of
 * switching on at once.
 *
 * It sits in pass A with the far shore, at the far shore's depth, so it shares its parallax and haze
 * and the lake reflects the lit windows for free. The windows add light (additive, alpha untouched,
 * so the sky mask in rtBG is not disturbed).
 *
 * The windmills' towers are part of the village texture (their windows are lamps like any other);
 * only the sails are separate quads, one per mill, stepping through eight pre-drawn frames of a
 * quarter turn — a rotated sprite would smear the pixels. They turn with the wind. */

const VILLAGE_LIGHT_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform float uNight, uLate, uK;
varying vec2 vUv;
void main() {
  vec4 m = texture2D(map, vUv);
  if (m.a < 0.5) discard;
  float on = step(m.r, uNight) * (1.0 - step(m.g, uLate));
  gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * on * uK, 0.0);
}`;

const SAIL = 13;                  // windmill sail quad, px (odd: centred on the hub pixel)
const SAIL_F = 24;                // frames per quarter turn

const VILLAGE = {
  depth: 0.06,                    // the far shore's depth (LAYER_DEFS), so they move together
  mesh: null, lights: null, glow: null, uni: null, lUni: null, mills: [],

  _rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; },

  /* Houses back to front along a gentle slope; returns the two canvases. */
  _draw() {
    const r = this._rng(4242), W = 128, H = 36;
    const cv = document.createElement('canvas'), lv = document.createElement('canvas');
    cv.width = lv.width = W; cv.height = lv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    const lg = lv.getContext('2d'), lim = lg.createImageData(W, H), ld = lim.data;
    const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; d.set([c >> 16 & 255, c >> 8 & 255, c & 255, 255], (y * W + x) * 4); };
    const lamp = (x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      // R: darkness needed to light (0.2-0.75); G: how late it goes out (0.35-1.1, above 1 = never)
      ld.set([Math.round((0.2 + r() * 0.55) * 255), Math.min(255, Math.round((0.35 + r() * 0.75) * 255)), 0, 255], (y * W + x) * 4);
    };
    const walls = [0xb8b0a2, 0xa7a196, 0xc4bcae, 0x9d978c], roofs = [0x5e4a44, 0x4d4f57, 0x6b5546, 0x55463f];
    const OUT = 0x2c2a2e, DOOR = 0x3a302a, GLASS = 0x4a4c56;

    // windmills first, so nothing of theirs covers a house: one on the left, two up the slope on the
    // right. A white tower narrowing at the top, a dark cap; the sails' hub is the cap's middle
    this.mills = [];
    for (const mx of [5, 106, 119]) {
      const base = H - 2 - Math.round((mx / W) * 7) - (mx > 115 ? 3 : 0);
      for (let k = 0; k < 10; k++) {
        const hw = k < 5 ? 2 : 1;
        for (let xx = mx - hw; xx <= mx + hw; xx++) put(xx, base - k, (xx === mx - hw || xx === mx + hw || k === 0) ? OUT : 0xd2cabb);
      }
      for (let xx = mx - 2; xx <= mx + 2; xx++) put(xx, base - 10, xx === mx - 2 || xx === mx + 2 ? OUT : 0x5a4740);
      for (let xx = mx - 1; xx <= mx + 1; xx++) put(xx, base - 11, OUT);
      put(mx, base - 1, DOOR);
      put(mx, base - 6, GLASS); lamp(mx, base - 6);
      this.mills.push({ hx: mx, hy: base - 10 });
    }

    const houses = [];
    let x = 20;
    for (let i = 0; i < 9 && x < W - 37; i++) {          // clear of the right-hand mills
      const church = i === 5;
      const w = church ? 7 : 6 + Math.floor(r() * 4), wh = church ? 9 : 4 + Math.floor(r() * 3);
      const base = H - 2 - Math.round((x / W) * 7 + r() * 2);        // the slope rises to the right
      houses.push({ x, w, wh, base, church, wall: walls[i % 4], roof: roofs[(i * 3) % 4] });
      x += w - 1 - Math.floor(r() * 2);                                 // touching or overlapping
    }
    // back rows first: higher on the slope means further away
    houses.sort((a, b) => a.base - b.base);
    for (const h of houses) {
      const top = h.base - h.wh;
      for (let yy = top; yy <= h.base; yy++) for (let xx = h.x; xx < h.x + h.w; xx++) {
        const edge = xx === h.x || xx === h.x + h.w - 1 || yy === h.base;
        put(xx, yy, edge ? OUT : h.wall);
      }
      // gable roof, one pixel of overhang
      const rh = Math.ceil((h.w + 2) / 2);
      for (let k = 0; k < rh; k++) for (let xx = h.x - 1 + k; xx <= h.x + h.w - k; xx++)
        put(xx, top - k, (xx === h.x - 1 + k || xx === h.x + h.w - k) ? OUT : h.roof);
      if (h.church) {                                                   // a steeple with a spire
        const sx = h.x + 2;
        for (let yy = top - rh - 5; yy < top - rh + 1; yy++) for (let xx = sx; xx < sx + 3; xx++) put(xx, yy, xx === sx + 1 ? h.wall : OUT);
        put(sx + 1, top - rh - 6, OUT); put(sx + 1, top - rh - 7, OUT);
        put(sx + 1, top - rh - 3, GLASS); lamp(sx + 1, top - rh - 3);
      }
      // a door and a window or two; every window is also a lamp
      put(h.x + 1 + Math.floor(r() * (h.w - 3)), h.base - 1, DOOR);
      const nwin = h.w >= 8 ? 2 : 1;
      for (let k = 0; k < nwin; k++) {
        const wx = h.x + 2 + (nwin === 1 ? Math.floor((h.w - 4) / 2) : k * (h.w - 4));
        const wy = h.base - 2 - Math.floor(r() * Math.max(1, h.wh - 3));
        put(wx, wy, GLASS); lamp(wx, wy);
      }
    }
    g.putImageData(img, 0, 0);
    lg.putImageData(lim, 0, 0);
    return [cv, lv];
  },

  build(bgScene) {
    const [cv, lv] = this._draw();
    const tex = c => { const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    this.uni = {
      map: { value: tex(cv) }, uTint: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(1, 1, 1) },
      uHazeK: { value: 0.32 }, uAlpha: { value: 1 }, uSat: { value: 0.7 }, uCut: { value: 0 },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(cv.width, cv.height), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: layerUniforms(this.uni),
      transparent: false, depthWrite: false, depthTest: false,
    }));
    this.lUni = { map: { value: tex(lv) }, uNight: { value: 0 }, uLate: { value: 0 }, uK: { value: 1 } };
    // opaque on purpose, though additive: three.js still applies a custom blend to an opaque material,
    // and only an opaque one keeps its renderOrder against the sails and the train in front of it.
    // Transparent, the lit windows were drawn after the train and shone through it
    this.lights = new THREE.Mesh(new THREE.PlaneGeometry(cv.width, cv.height), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: VILLAGE_LIGHT_FRAG, uniforms: this.lUni,
      transparent: false, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    for (const m of [this.mesh, this.lights]) { m.frustumCulled = false; bgScene.add(m); }
    this.mesh.renderOrder = 8;        // just over the far shore (6)
    this.lights.renderOrder = 9;
    this._buildSails(bgScene);
    this.layout();
    return this;
  },

  /* Sails: SAIL px square, SAIL_F frames of a quarter turn side by side (four arms, so a quarter turn
   * is a full cycle). Each arm is a dark spar with the sail cloth along its trailing side.
   *
   * Painted backwards: every pixel asks whether its centre lies on an arm, so each arm is a clean
   * one-pixel line at any angle. With 8 frames drawn forwards (stepping along each arm and rounding)
   * the sails turned in visible jerks and the arms wobbled between frames; 24 frames are a step of
   * under 4 degrees, a fraction of a pixel at the tips. */
  _buildSails(bgScene) {
    const S = SAIL, F = SAIL_F, c = S >> 1;
    const tex = pixTex(S * F, S, (x, y) => {
      const f = Math.floor(x / S), dx = x - f * S - c, dy = c - y;
      if (dx === 0 && dy === 0) return 0x2c2a2e;                       // the hub
      let cloth = false;
      for (let k = 0; k < 4; k++) {
        const a = f / F * Math.PI / 2 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        const along = dx * ca + dy * sa, across = -dx * sa + dy * ca;
        if (along <= 0.5 || along > c + 0.4) continue;
        if (Math.abs(across) < 0.5) return 0x4a3a30;                    // spar
        if (along > 2.5 && across > -1.6 && across <= -0.5) cloth = true;   // trailing side
      }
      return cloth ? 0xd8d0c0 : null;
    });
    const mat = new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG,
      uniforms: layerUniforms({ map: { value: tex }, uTint: this.uni.uTint, uHaze: this.uni.uHaze, uHazeK: this.uni.uHazeK,
                                uAlpha: { value: 1 }, uSat: this.uni.uSat, uCut: { value: 0 } }),
      transparent: false, depthWrite: false, depthTest: false,
    });
    this.mills.forEach((m, i) => {
      m.geo = new THREE.PlaneGeometry(S, S);
      m.mesh = new THREE.Mesh(m.geo, mat);
      // over the village's lights (9), so a sail hides the lit mill window behind it; under the
      // railway (9.1+)
      m.mesh.frustumCulled = false; m.mesh.renderOrder = 9.05; bgScene.add(m.mesh);
      m.a = i * 0.7; m.k = 0.85 + 0.3 * i / this.mills.length; m.frame = -1;
    });
  },

  /* On the far shore, right of centre — clear of the boat and the mountain's peak — standing just
   * behind the lakeside railway's embankment (train.js: four rows from the lowest dry row). */
  layout() {
    if (!this.mesh) return;
    const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;
    this.bx = Math.round(W * 0.20);
    // the texture's bottom rows are empty below the lowest houses, so this sits them on the rail row.
    // Math.round, like TRAIN.base: the lowest row the water leaves dry (floor missed it at 180 rows)
    this.by = Math.round(horizonY) + 2 + this.mesh.geometry.parameters.height / 2;
  },

  /* hour: for the late-night thinning; night: 0..1. */
  update(dt, pal, night, hour) {
    if (!this.mesh) return;
    const ox = Math.round(-CAM.x * this.depth), oy = Math.round(-CAM.y * this.depth * 0.4);
    for (const m of [this.mesh, this.lights]) m.position.set(this.bx + ox, this.by + oy, 0);
    // sails: centred on the hub pixel (SAIL is odd, so on its centre), turning with the wind
    const p = this.mesh.geometry.parameters;
    for (const m of this.mills) {
      m.a += dt * m.k * (0.5 + 1.4 * WIND.k);
      const f = Math.floor((m.a % (Math.PI / 2)) / (Math.PI / 2) * SAIL_F) % SAIL_F;
      if (f !== m.frame) {
        m.frame = f;
        const uv = m.geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, (f + (i % 2)) / SAIL_F);   // plane uvs: x = 0,1,0,1
        uv.needsUpdate = true;
      }
      m.mesh.position.set(this.bx + ox - p.width / 2 + m.hx + 0.5, this.by + oy + p.height / 2 - m.hy - 0.5, 0);
    }
    // lit like the far shore it stands on
    this.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
    this.uni.uHaze.value.copy(pal.fog);
    // windows: more of them as it gets dark; after ~23:00 some go out, by ~3:00 most have
    const late = hour >= 18 ? smoothstep(22.5, 27, hour) : smoothstep(-1.5, 3, hour);
    this.lUni.uNight.value = smoothstep(0.15, 0.95, night);
    this.lUni.uLate.value = late;
    this.lUni.uK.value = 0.85;
  },
};
