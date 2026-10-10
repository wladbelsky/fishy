'use strict';
/* A small village on the far shore, with windows that light up at night.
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
 * so the sky mask in rtBG is not disturbed). */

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

const VILLAGE = {
  depth: 0.06,                    // the far shore's depth (LAYER_DEFS), so they move together
  mesh: null, lights: null, glow: null, uni: null, lUni: null,

  _rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; },

  /* Houses back to front along a gentle slope; returns the two canvases. */
  _draw() {
    const r = this._rng(4242), W = 84, H = 30;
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

    const houses = [];
    let x = 3;
    for (let i = 0; i < 9 && x < W - 8; i++) {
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
    this.lights = new THREE.Mesh(new THREE.PlaneGeometry(cv.width, cv.height), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: VILLAGE_LIGHT_FRAG, uniforms: this.lUni,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    for (const m of [this.mesh, this.lights]) { m.frustumCulled = false; bgScene.add(m); }
    this.mesh.renderOrder = 8;        // just over the far shore (6)
    this.lights.renderOrder = 9;
    this.layout();
    return this;
  },

  /* On the far shore's waterline, right of centre — clear of the boat and the mountain's peak. */
  layout() {
    if (!this.mesh) return;
    const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;
    this.bx = Math.round(W * 0.20);
    this.by = Math.round(horizonY + this.mesh.geometry.parameters.height / 2 - 1);
  },

  /* hour: for the late-night thinning; night: 0..1. */
  update(pal, night, hour) {
    if (!this.mesh) return;
    const ox = Math.round(-CAM.x * this.depth), oy = Math.round(-CAM.y * this.depth * 0.4);
    for (const m of [this.mesh, this.lights]) m.position.set(this.bx + ox, this.by + oy, 0);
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
