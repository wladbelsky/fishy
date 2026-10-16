'use strict';
/* Clouds, drawn procedurally at start-up rather than generated.
 *
 * SD would not draw a plain cloud: on a flat backdrop it turned nearly every one into a sheep with a
 * face, and the ones it left alone were keyed down to an outline. A pixel-art cloud is just puffs
 * over a flat base in three tones, so it is built here, pixel by pixel with no antialiasing, into a
 * few canvas textures. The tones are grey on purpose: the day cycle lights them (white at noon, warm
 * at sunset, dim blue at night).
 *
 * They are drawn into their own canvas-resolution target (RENDER.cloudScene -> rtCloud) and laid in
 * at the final pass wherever the sky shows, so they glide in screen pixels instead of stepping a
 * whole 270-row target pixel at a time; positions are deliberately *not* rounded. The far shore still
 * hides them (they only appear where the sky's alpha marks open sky) and the lake still reflects them
 * (the water samples rtCloud too). Textures are made once; drifting clouds are a fixed pool. */

const CLOUD_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform vec3 uLight, uShade, uRim;
uniform float uRimK;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;
  // the texture's grey is a light level: 0 = the shaded underside, 1 = the lit top
  vec3 col = mix(uShade, uLight, c.r);
  // moonlight on the crown: at night a cloud sunk into the sky was a dark plate cut out of the stars
  if (c.r > 0.9) col = mix(col, uRim, uRimK);
  gl_FragColor = vec4(col, 1.0);
}`;

const CLOUDS = {
  MAX: 10, VARIANTS: 6,
  tex: [], items: [], uni: null,

  /* A seeded generator, so the same variants come back every start. */
  _rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; },

  _make(seed) {
    const r = this._rng(seed);
    const h = 14 + Math.floor(r() * 12), w = Math.round(h * (2.6 + r() * 1.4));
    const base = h - 2;                                   // the flat underside
    // a body the puffs sit on, so the cloud is one mass — puffs alone read as a row of beads
    const bodyTop = base - h * 0.36, bx0 = w * 0.08, bx1 = w * 0.92;
    const puffs = [];
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + (r() - 0.5) * 0.5) / n;      // 0..1 along the cloud
      const rad = h * (0.30 + 0.30 * Math.sin(u * Math.PI)) * (0.85 + r() * 0.3);  // biggest mid-cloud
      puffs.push([w * (0.12 + 0.76 * u), bodyTop + rad * 0.15, rad]);
    }
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (y > base) continue;
      let inside = false, top = 1e9;
      // the body: a flat-bottomed slab with rounded ends
      const ex = x < bx0 + 4 ? bx0 + 4 - x : x > bx1 - 4 ? x - (bx1 - 4) : 0;
      if (x >= bx0 && x <= bx1 && y >= bodyTop + ex * 0.6) { inside = true; top = Math.min(top, bodyTop + ex * 0.6); }
      for (const [px, py, pr] of puffs) {
        const dx = x + 0.5 - px, dy = y + 0.5 - py;
        if (dx * dx + dy * dy <= pr * pr) { inside = true; top = Math.min(top, py - Math.sqrt(Math.max(0, pr * pr - dx * dx))); }
      }
      if (!inside) continue;
      // three flat tones: lit crown, body, shaded band along the base
      const fromTop = y - top, fromBase = base - y;
      const tone = fromBase < 2.5 ? 0.0 : fromTop < 2.5 ? 1.0 : 0.62;
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = Math.round(tone * 255); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  },

  build(bgScene) {
    for (let v = 0; v < this.VARIANTS; v++) this.tex.push(this._make(9173 + v * 131));
    this.uni = {
      map: { value: null }, uLight: { value: new THREE.Color() }, uShade: { value: new THREE.Color() },
      uRim: { value: new THREE.Color() }, uRimK: { value: 0 },
    };
    for (let i = 0; i < this.MAX; i++) {
      const uni = { ...this.uni, map: { value: this.tex[i % this.VARIANTS] } };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: CLOUD_FRAG, uniforms: uni,
        // opaque on purpose: three.js draws transparent meshes after all opaque ones regardless of
        // renderOrder, which put translucent clouds in front of the far shore
        transparent: false, depthWrite: false, depthTest: false,
      }));
      m.frustumCulled = false;
      m.renderOrder = -500;
      bgScene.add(m);
      this.items.push({ m, x: 0, y: 0, speed: 0, depth: 0 });
    }
    this.layout(true);
    return this;
  },

  /* Spread across the sky band. `fresh` scatters them over the whole width (start-up, resize);
   * otherwise a cloud that drifted off the right edge is reborn just off the left one. */
  _place(c, fresh) {
    const W = RENDER.W, H = RENDER.H;
    const tex = this.tex[Math.floor(Math.random() * this.VARIANTS)];
    c.m.material.uniforms.map.value = tex;
    c.m.scale.set(tex.image.width, tex.image.height, 1);
    c.depth = Math.random();                              // 0 far .. 1 near: higher, slower, smaller look
    // the top band of the sky. The far shore's mountain fills most of it — its peak nearly reaches
    // the frame's top edge — so anything lower hides behind the ridge and is never seen; up here they
    // show over the shoulders and slip behind the peak
    const top = H / 2 - 6 - tex.image.height / 2, low = H / 2 - H * 0.17;
    c.y = lerp(low, top, (1 - c.depth) * 0.6 + Math.random() * 0.4);
    c.speed = 1.2 + c.depth * 3.2;                        // px/s; near clouds pass faster
    c.x = fresh ? (Math.random() - 0.5) * (W + 120) : -W / 2 - tex.image.width / 2 - Math.random() * 60;
  },

  layout(fresh) { for (const c of this.items) this._place(c, true); },

  update(dt, pal, sk) {
    const n = Math.round(clamp(CFG.clouds, 0, 2) * 5);
    const W = RENDER.W;
    for (let i = 0; i < this.items.length; i++) {
      const c = this.items[i];
      c.m.visible = i < n;
      if (!c.m.visible) continue;
      c.x += c.speed * (0.6 + 0.8 * WIND.k) * dt;          // pushed along by the wind
      if (c.x - c.m.scale.x / 2 > W / 2 + 4) this._place(c, false);
      c.m.position.set(c.x - CAM.x * 0.02, c.y, 0);        // sub-pixel on purpose: see the header
    }
    // lit by whatever light there is: white by day, warm at sunrise and sunset, dim blue at night
    const u = this.uni;
    u.uLight.value.copy(pal.skyHor).lerp(WHITE, 0.55).lerp(pal.sun, 0.35 * (1 - sk.night))
      .lerp(pal.skyTop, 0.45 * sk.night);              // at night they sink into the sky
    u.uShade.value.copy(pal.skyTop).lerp(pal.amb, 0.5).multiplyScalar(0.9);
    u.uRim.value.copy(MOON_COLOR).lerp(pal.skyTop, 0.35);
    u.uRimK.value = 0.6 * sk.moon.vis * sk.night;
  },
};
