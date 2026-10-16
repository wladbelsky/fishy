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
const VIL_W = 140, VIL_H = 40;    // the village texture, px

const VILLAGE = {
  depth: 0.06,                    // the far shore's depth (LAYER_DEFS), so they move together
  mesh: null, lights: null, glow: null, uni: null, lUni: null, mills: [],

  _rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; },

  /* An alpine lake village on a meadow above the railway: houses in three rows up the slope, firs and
   * round trees between them, a church with an onion dome, and the windmills at either end. Returns
   * the two canvases (picture, light mask).
   *
   * The first version was a row of identical white boxes with dark outlines, touching, on bare forest:
   * it read as a toy fence. So: no outlines — the shade side of a wall and the roof's eave carry the
   * form, as pixel art at this distance does; walls and roofs from a few muted materials; gaps,
   * trees and three depths; and a meadow under it all, so it stands on ground instead of floating on
   * the forest. */
  _draw() {
    const r = this._rng(4242), W = VIL_W, H = VIL_H;
    const cv = document.createElement('canvas'), lv = document.createElement('canvas');
    cv.width = lv.width = W; cv.height = lv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    const lg = lv.getContext('2d'), lim = lg.createImageData(W, H), ld = lim.data;
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    // anything painted over a window also puts its lamp out, or a back row's windows shone through
    // the houses in front of them at night
    const put = (x, y, c) => { if (!inside(x, y)) return; d.set([c >> 16 & 255, c >> 8 & 255, c & 255, 255], (y * W + x) * 4); ld[(y * W + x) * 4 + 3] = 0; };
    const lamp = (x, y) => {
      if (!inside(x, y)) return;
      // R: darkness needed to light (0.2-0.75); G: how late it goes out (0.35-1.1, above 1 = never)
      ld.set([Math.round((0.2 + r() * 0.55) * 255), Math.min(255, Math.round((0.35 + r() * 0.75) * 255)), 0, 255], (y * W + x) * 4);
    };
    const pick = a => a[Math.floor(r() * a.length)];
    const GLASS = 0x34363e, DOOR = 0x3e3028;
    // [lit, shade] pairs
    const WALLS = [[0xcbc2ad, 0xa69d89], [0xc2b59a, 0x9e927a], [0x86664a, 0x6b5039], [0xb9ab92, 0x968a74]];
    const ROOFS = [[0x95513b, 0x76402f], [0x55535a, 0x423f46], [0x6f5040, 0x584032], [0x8a4a38, 0x6c3a2c]];

    // the meadow: a low mound across the strip, its top edge broken by a pixel here and there. It
    // starts M0 in, and the west mill stands back from its end: at the strip's edge that mill sat
    // right under the tip of the fisherman's rod, and the line ran through its sails
    const M0 = 14;
    const meadowTop = x => Math.round(H - 4 - 9 * Math.sin(Math.PI * clamp((x - M0 + 6) / (W - M0 + 12), 0, 1)) - 4 * ((x - M0) / (W - M0)) + (r() < 0.25 ? 1 : 0));
    const MEADOW = [0x627044, 0x5a6840, 0x697647];      // a shade under the forest's light greens
    for (let x = 0; x < W; x++) {
      const top = meadowTop(x);                   // (rolled for every column, so the rng stays in step)
      if (x < M0) continue;
      for (let y = top; y < H; y++) put(x, y, y === top ? 0x6f7b4b : MEADOW[(x * 7 + y * 3) % 5 === 0 ? 1 + (x + y) % 2 : 0]);
    }
    const ground = x => meadowTop(Math.max(M0, Math.min(W - 1, x)));   // (re-rolls the jitter: fine)

    const fir = (x, base, h) => {
      for (let k = 0; k < h; k++) {
        const hw = Math.floor((k + 1) * 0.42);
        for (let xx = x - hw; xx <= x + hw; xx++) put(xx, base - h + 1 + k, xx === x - hw && k > 1 ? 0x46664a : (xx > x ? 0x26402f : 0x31503a));
      }
      put(x, base + 1, 0x3a2c22);
    };
    const roundTree = (x, base) => {
      const rows = [[-1, 1], [-2, 2], [-2, 2], [-1, 1]];
      rows.forEach(([a, b], k) => { for (let xx = x + a; xx <= x + b; xx++) put(xx, base - 5 + k, xx > x ? 0x3d5a3a : (k === 0 ? 0x5d7a4e : 0x4c6b46)); });
      put(x, base - 1, 0x4a3a2c); put(x, base, 0x4a3a2c);
    };

    // side-on: a wide low alpine roof with a deep eave; gable-on: narrow and tall, a steep triangle
    const house = (x, base, w, wh, gableOn) => {
      const [wl, ws] = pick(WALLS), [rl, rs] = pick(ROOFS);
      const top = base - wh + 1;
      for (let y = top; y <= base; y++) for (let xx = x; xx < x + w; xx++) put(xx, y, xx >= x + w - 1 ? ws : wl);
      for (let xx = x; xx < x + w; xx++) put(xx, top, ws);                      // shadow under the eave
      const step = gableOn ? 1 : 2, rh = gableOn ? Math.ceil((w + 2) / 2) : Math.max(2, Math.ceil((w + 2) / 4));
      for (let k = 0; k < rh; k++) {
        const x0 = x - 1 + k * step, x1 = x + w - k * step;
        if (x1 < x0) break;
        for (let xx = x0; xx <= x1; xx++) put(xx, top - 1 - k, xx > (x0 + x1) / 2 ? rs : rl);
      }
      if (r() < 0.6) { const cx = x + 1 + Math.floor(r() * (w - 2)); put(cx, top - 1 - Math.min(rh - 1, 1) - 1, 0x3a3434); }
      // windows: every other pixel along each floor; a door on the ground floor
      const floors = wh >= 6 ? [base - 1, base - 3] : [base - 1];
      for (const fy of floors) for (let xx = x + 1; xx < x + w - 1; xx += 2) if (r() < 0.8) { put(xx, fy, GLASS); lamp(xx, fy); }
      if (r() < 0.7) put(x + 1 + Math.floor(r() * (w - 2)), base, DOOR);
    };

    // the church, in the middle row: a nave, a bell tower and an onion dome in green copper
    const church = (x, base) => {
      house(x, base, 10, 5, false);
      const tx = x - 2, top = base - 11;
      for (let y = top; y <= base; y++) for (let xx = tx; xx < tx + 3; xx++) put(xx, y, xx === tx + 2 ? 0xa69d89 : 0xcbc2ad);
      put(tx + 1, top + 2, GLASS); lamp(tx + 1, top + 2);                       // the belfry
      put(tx + 1, top + 6, GLASS); lamp(tx + 1, top + 6);
      for (const [dy, a, b] of [[-1, 0, 2], [-2, -1, 3], [-3, -1, 3], [-4, 0, 2]])
        for (let xx = tx + a; xx <= tx + b; xx++) put(xx, top + dy, xx > tx + 1 ? 0x46604f : 0x5d7a68);
      put(tx + 1, top - 5, 0x46604f); put(tx + 1, top - 6, 0x2c2a2e); put(tx + 1, top - 7, 0x2c2a2e);
    };

    // windmills at the ends of the meadow: a whitewashed tower narrowing at the top, a dark cap; the
    // sails' hub is the cap's middle (the sails are their own quads, see _buildSails)
    this.mills = [];
    for (const mx of [M0 + 8, 118, 133]) {
      const base = ground(mx) + 1;
      for (let k = 0; k < 10; k++) {
        const hw = k < 4 ? 2 : 1;
        for (let xx = mx - hw; xx <= mx + hw; xx++) put(xx, base - k, xx === mx + hw ? 0x9e9684 : 0xc4bca8);
      }
      for (let xx = mx - 2; xx <= mx + 2; xx++) put(xx, base - 10, xx > mx ? 0x3e3434 : 0x4f4240);
      for (let xx = mx - 1; xx <= mx + 1; xx++) put(xx, base - 11, 0x3e3434);
      put(mx, base, DOOR);
      put(mx - 1, base - 5, GLASS); lamp(mx - 1, base - 5);
      this.mills.push({ hx: mx, hy: base - 10 });
    }

    // three rows, back to front: higher up the slope is further away, so smaller and drawn first
    // t: where the row stands between the meadow's top edge (0) and its foot above the railway (1)
    const rows = [{ t: 0.0, w: [5, 7], wh: [3, 4], gap: [3, 7] },
                  { t: 0.5, w: [6, 9], wh: [4, 5], gap: [3, 6] },
                  { t: 1.0, w: [7, 10], wh: [4, 6], gap: [4, 8] }];
    rows.forEach((row, ri) => {
      let x = M0 + 16 + Math.floor(r() * 6) + ri * 3;
      while (x < W - 38) {                                  // clear of the right-hand mills
        const base = Math.round(lerp(Math.min(H - 3, ground(x + 3) + 3), H - 3, row.t));
        if (ri === 1 && x > 54 && !this._church) { this._church = true; church(x + 2, base); x += 15; continue; }
        const roll = r();
        if (roll < 0.22) { fir(x + 1, base, 6 + Math.floor(r() * 4)); x += 4 + Math.floor(r() * 3); continue; }
        if (roll < 0.30) { roundTree(x + 2, base); x += 6; continue; }
        const gableOn = r() < 0.35;
        const w = gableOn ? 5 + Math.floor(r() * 2) : row.w[0] + Math.floor(r() * (row.w[1] - row.w[0] + 1));
        const wh = row.wh[0] + Math.floor(r() * (row.wh[1] - row.wh[0] + 1)) + (gableOn ? 1 : 0);
        house(x, base, w, wh, gableOn);
        x += w + row.gap[0] + Math.floor(r() * (row.gap[1] - row.gap[0] + 1));
      }
    });
    this._church = false;
    // a few firs on the meadow's shoulders, so its edges fade into the forest instead of ending flat
    for (const fx of [11, 18, 108, 126]) fir(fx, ground(fx) + 2, 7 + Math.floor(r() * 4));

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
        if (along > 2.5 && across > -1.6 && across <= -0.5) cloth = true;   // trailing side, weathered canvas
      }
      return cloth ? 0xbdb4a2 : null;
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
