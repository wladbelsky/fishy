'use strict';
/* A mountain railway on the far shore: a steam train with passenger cars winds along the slopes every
 * few minutes, in either direction, and its windows are lit after dark.
 *
 * Drawn in code like the village, and for the same reason: at this distance a carriage is a dozen
 * pixels, where a generated sprite would downsample to mush. It lives in pass A at the far shore's
 * depth, so it shares its parallax and haze, and the lake reflects it — lit windows included — for free.
 *
 * The line winds: it climbs and drops along the mountainside, ducks through two spurs in short
 * tunnels and crosses a gully on a stone viaduct. A dead-straight line across the whole range read as a
 * ruler laid over the picture. Each vehicle is its own quad sitting on the curve at its own height, so
 * the train bends round the grades a step at a time like pixel art should; all of them share one
 * material and one atlas. Anything inside a tunnel is discarded in world x, and the portals are drawn
 * over the mouths, so the train comes out of the dark rather than popping in.
 *
 * Steam is a fixed pool of puffs left where they were blown, so they trail behind the engine. */

/* The layer shader plus the tunnels: nothing outside [uX0, uX1] or inside either hidden span. */
const TRAIN_VERT = `
varying vec2 vUv;
varying float vX;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vX = w.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const _clipX = f => f
  .replace('varying vec2 vUv;', 'varying vec2 vUv;\nvarying float vX;\nuniform float uX0, uX1;\nuniform vec4 uHide;')
  .replace('void main() {', 'void main() {\n  if (vX < uX0 || vX > uX1 || (vX > uHide.x && vX < uHide.y) || (vX > uHide.z && vX < uHide.w)) discard;');

const TRAIN_W = 65, TRAIN_H = 7;
const PUFF_N = 14;

/* The line, as (x as a fraction of the frame width, height above the horizon in px). It runs between
 * the end portals at TRACK_ENDS; the points beyond them only shape the curve. Kept above the village's
 * spire (~29 px) wherever it passes over the village. */
const TRACK_PTS = [[-0.42, 47], [-0.36, 46], [-0.26, 40], [-0.17, 35], [-0.07, 31], [0.06, 31],
                   [0.15, 34], [0.23, 40], [0.30, 44], [0.36, 45]];
const TRACK_ENDS = [-0.36, 0.30];
const TUNNELS = [[-0.215, -0.150], [0.165, 0.215]];   // through the spurs
const VIADUCT = [-0.050, 0.045];                       // over the gully

const TRAIN = {
  depth: 0.06,                    // the far shore's depth (LAYER_DEFS), so they move together
  speed: 9,                       // px/s: slow, it is far away
  cars: [], lamps: [], track: null, portals: [], puffs: [],
  uni: null, lUni: null, tUni: null, pUni: null,
  x: 0, dir: 1, running: false, wait: 0, _puffAcc: 0,

  _rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; },

  /* Facing right: three cars, tender, engine, left to right in one atlas. Each vehicle owns the
   * coupler column on its right, so they abut. Returns [sprite, light mask]; fills this.parts. */
  _draw() {
    const r = this._rng(777), W = TRAIN_W, H = TRAIN_H;
    const cv = document.createElement('canvas'), lv = document.createElement('canvas');
    cv.width = lv.width = W; cv.height = lv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    const lg = lv.getContext('2d'), lim = lg.createImageData(W, H), ld = lim.data;
    const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; d.set([c >> 16 & 255, c >> 8 & 255, c & 255, 255], (y * W + x) * 4); };
    // R: darkness needed to light; G above 1 = never goes out (a train runs lit all night)
    const lamp = (x, y, on) => ld.set([Math.round(on * 255), 255, 0, 255], (y * W + x) * 4);
    const IRON = 0x2a2a2e, IRON2 = 0x3c3c42, TRIM = 0x8a3326, WHEEL = 0x1c1c1f, GLASS = 0x4a4c56,
          ROOF = 0x3a3634, CARS = [0x6b3530, 0x2f5a42, 0x6b3530];
    this.parts = [];

    let x = 0;
    for (let c = 0; c < 3; c++) {
      const w = 13, col = CARS[c];
      for (let xx = x + 1; xx < x + w - 1; xx++) put(xx, 1, ROOF);         // roof, rounded ends
      for (let yy = 2; yy <= 4; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, col);
      for (let xx = x + 2; xx < x + w - 2; xx += 2) { put(xx, 3, GLASS); lamp(xx, 3, 0.15 + r() * 0.45); }
      for (let xx = x; xx < x + w; xx++) put(xx, 5, IRON);                 // underframe
      for (const wx of [x + 2, x + 3, x + w - 4, x + w - 3]) put(wx, 6, WHEEL);  // two bogies
      put(x + w, 4, IRON);                                                // coupler
      this.parts.push({ x0: x, w: w + 1 });
      x += w + 1;
    }
    // tender: coal heaped on top
    for (let yy = 2; yy <= 5; yy++) for (let xx = x; xx < x + 7; xx++) put(xx, yy, yy === 5 ? IRON : IRON2);
    for (let xx = x + 1; xx < x + 6; xx++) put(xx, 1, 0x1a1a1c);
    put(x + 1, 6, WHEEL); put(x + 5, 6, WHEEL);
    put(x + 7, 4, IRON);
    this.parts.push({ x0: x, w: 8 });
    x += 8;
    // engine: cab at the back, boiler, chimney and dome, headlamp at the front
    const e = x;
    for (let yy = 0; yy <= 5; yy++) for (let xx = e; xx < e + 5; xx++) put(xx, yy, yy === 0 ? ROOF : IRON2);
    put(e + 2, 2, GLASS); lamp(e + 2, 2, 0.25);                          // the driver's lamp
    for (let yy = 2; yy <= 5; yy++) for (let xx = e + 5; xx < e + 14; xx++) put(xx, yy, IRON);
    for (let xx = e + 5; xx < e + 14; xx++) put(xx, 5, TRIM);            // red running board
    put(e + 8, 1, IRON); put(e + 12, 1, IRON); put(e + 12, 0, IRON);      // dome, chimney
    put(e + 13, 0, IRON);
    put(e + 14, 5, IRON2); put(e + 14, 4, 0xd8cfa0); lamp(e + 14, 4, 0.10);   // headlamp
    for (const wx of [e + 1, e + 4, e + 7, e + 10, e + 13]) put(wx, 6, WHEEL);
    this.parts.push({ x0: e, w: 15 });
    g.putImageData(img, 0, 0);
    lg.putImageData(lim, 0, 0);
    this.chimney = W - (e + 12.5);       // behind the nose
    return [cv, lv];
  },

  build(bgScene) {
    this.bgScene = bgScene;
    const [cv, lv] = this._draw();
    const tex = c => { const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    const lit = () => ({ uTint: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(1, 1, 1) },
                         uHazeK: { value: 0.30 }, uAlpha: { value: 1 }, uSat: { value: 0.75 }, uCut: { value: 0 } });
    const solid = (uni, frag, vert) => new THREE.ShaderMaterial({
      vertexShader: vert || LAYER_VERT, fragmentShader: frag, uniforms: layerUniforms(uni),
      transparent: false, depthWrite: false, depthTest: false,
    });
    const add = (geo, mat, order) => {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = order; bgScene.add(m);
      return m;
    };

    this.uni = Object.assign(lit(), { map: { value: tex(cv) }, uX0: { value: 0 }, uX1: { value: 0 },
                                      uHide: { value: new THREE.Vector4() } });
    this.lUni = { map: { value: tex(lv) }, uNight: { value: 0 }, uLate: { value: 0 }, uK: { value: 0.9 },
                  uX0: this.uni.uX0, uX1: this.uni.uX1, uHide: this.uni.uHide };
    const bodyMat = solid(this.uni, _clipX(LAYER_FRAG), TRAIN_VERT);
    const lampMat = new THREE.ShaderMaterial({
      vertexShader: TRAIN_VERT, fragmentShader: _clipX(VILLAGE_LIGHT_FRAG), uniforms: this.lUni,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    // one quad per vehicle, cut out of the atlas by its uvs
    for (const p of this.parts) {
      const geo = new THREE.PlaneGeometry(p.w, TRAIN_H), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (p.x0 + uv.getX(i) * p.w) / TRAIN_W);
      this.cars.push(add(geo, bodyMat, 7.2));
      this.lamps.push(add(geo, lampMat, 7.3));
    }

    // the track is painted along the curve into one texture at layout()
    this.tUni = Object.assign(lit(), { map: { value: null } });
    this.track = add(new THREE.PlaneGeometry(1, 1), solid(this.tUni, LAYER_FRAG), 7.1);

    // tunnel portals: a stone arch with a dark mouth, drawn over the train where it goes in
    const portal = pixTex(9, 10, (x, y) => {
      const cx = x - 4, inMouth = y >= 3 && Math.abs(cx) <= 2 && !(y === 3 && Math.abs(cx) === 2);
      if (inMouth) return 0x111113;
      if (y >= 1 && Math.abs(cx) <= 4 && !(y === 1 && Math.abs(cx) >= 3)) return (x + y) % 3 ? 0x77726a : 0x5f5b55;
      return null;
    });
    this.pUni = Object.assign(lit(), { map: { value: portal } });
    const pMat = solid(this.pUni, LAYER_FRAG), pGeo = new THREE.PlaneGeometry(9, 10);
    for (let i = 0; i < 2 + TUNNELS.length * 2; i++) this.portals.push(add(pGeo, pMat, 7.4));

    // steam: a fixed pool, transparent so a puff thins out as it rises
    const pg = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < PUFF_N; i++) {
      const m = add(pg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }), 7.5);
      m.visible = false;
      this.puffs.push({ m, x: 0, y: 0, age: 0, life: 1, drift: 0 });
    }

    this.wait = 6 + Math.random() * 30;     // the first one soon, so the line reads as in use
    this.layout();
    return this;
  },

  /* Height of the rail row at x (RT px, before parallax): a monotone-ish cubic through TRACK_PTS. */
  railY(x) {
    const P = this._pts, n = P.length;
    if (x <= P[0][0]) return P[0][1];
    if (x >= P[n - 1][0]) return P[n - 1][1];
    let i = 0;
    while (x > P[i + 1][0]) i++;
    const [x0, y0] = P[i], [x1, y1] = P[i + 1], h = x1 - x0, t = (x - x0) / h;
    const m = j => { const a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m(i + 1);
  },
  _rail(x) { return Math.round(this.railY(Math.floor(x) + 0.5)); },

  /* Lays the line out for the frame and paints the track: rail, ballast, the cut's shadowed edge, and
   * under the viaduct, stone piers with arches. Tunnel spans are left bare — the mountain shows. */
  layout() {
    if (!this.track) return;
    const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;
    this._pts = TRACK_PTS.map(([fx, h]) => [fx * W, horizonY + h]);
    this.xL = Math.round(TRACK_ENDS[0] * W); this.xR = Math.round(TRACK_ENDS[1] * W);
    this.hide = TUNNELS.map(([a, b]) => [Math.round(a * W), Math.round(b * W)]);
    const v0 = Math.round(VIADUCT[0] * W), v1 = Math.round(VIADUCT[1] * W);

    let top = -1e9, low = 1e9;
    for (let x = this.xL; x < this.xR; x++) { const y = this._rail(x); top = Math.max(top, y); low = Math.min(low, y); }
    const DROP = 10;                                   // the gully under the viaduct
    low -= 3 + DROP;
    const cw = this.xR - this.xL, ch = top - low + 1;
    const hidden = x => this.hide.some(([a, b]) => x >= a && x < b);
    const old = this.tUni.map.value;
    this.tUni.map.value = pixTex(cw, ch, (cx, cy) => {
      const x = this.xL + cx, y = top - cy, ry = this._rail(x);
      if (hidden(x)) return null;
      if (y === ry) return 0x34302e;                   // rail
      if (y === ry - 1) return (x % 4) ? 0x5c564d : 0x4a443c;   // ballast, a sleeper now and then
      if (y === ry - 2) return 0x3e3b36;               // the cut's lower edge in shadow
      if (x >= v0 && x < v1) {                         // viaduct: piers and round arches, 7 px a bay
        const t = (x - v0 + 0.5) / (v1 - v0), depth = Math.round(3 + (DROP - 1) * Math.sin(Math.PI * t));
        const below = ry - 3 - y;                      // rows under the deck
        if (below < 0 || below > depth) return null;
        const k = (x - v0) % 7, open = k >= 2 && k <= 5 && below >= ((k === 2 || k === 5) ? 2 : 1);
        if (open) return null;
        return below === depth ? 0x5a564e : ((x + y) % 3 ? 0x8a8478 : 0x75706a);
      }
      return null;
    });
    if (old) old.dispose();                            // relayout must not leak a texture per resize
    this.track.scale.set(cw, ch, 1);
    this._trackC = [this.xL + cw / 2, low + ch / 2];
  },

  /* Is world-free x (before parallax) out in the open? */
  _open(x) { return x > this.xL && x < this.xR && !this.hide.some(([a, b]) => x > a && x < b); },

  update(dt, pal, night) {
    if (!this.track) return;
    const ox = Math.round(-CAM.x * this.depth), oy = Math.round(-CAM.y * this.depth * 0.4);
    this.track.position.set(this._trackC[0] + ox, this._trackC[1] + oy, 0);
    // portals: the two ends, then both mouths of each tunnel; 9 wide, so centred on a half pixel
    const mouths = [this.xL, this.xR];
    for (const [a, b] of this.hide) mouths.push(a, b);
    mouths.forEach((mx, i) => this.portals[i].position.set(mx + 0.5 + ox, this._rail(mx) + 4 + oy, 0));
    this.uni.uX0.value = this.xL + ox; this.uni.uX1.value = this.xR + ox;
    const h = this.hide;
    this.uni.uHide.value.set(h[0][0] + ox, h[0][1] + ox, h[1][0] + ox, h[1][1] + ox);

    // timetable: wait, then run from one end portal to the other, either way
    if (!this.running) {
      this.wait -= dt;
      if (this.wait <= 0 && CFG.train) {
        this.running = true;
        this.dir = Math.random() < 0.5 ? 1 : -1;
        this.x = this.dir > 0 ? this.xL : this.xR;          // the engine's nose, still in the tunnel
      }
    } else {
      this.x += this.dir * this.speed * dt;
      if (this.dir > 0 ? this.x - TRAIN_W > this.xR : this.x + TRAIN_W < this.xL) {
        this.running = false;
        this.wait = 90 + Math.random() * 150;
      }
    }
    const vis = this.running && CFG.train;
    // each vehicle sits on the rail under its own centre; its left edge on a whole pixel
    this.parts.forEach((p, i) => {
      const body = this.cars[i], lamp = this.lamps[i];
      body.visible = lamp.visible = vis;
      if (!vis) return;
      const back = TRAIN_W - (p.x0 + p.w / 2);            // from the nose to this vehicle's centre
      const cx = this.x - this.dir * back;
      const left = Math.round(cx - p.w / 2);
      const y = this._rail(cx) + 1 + TRAIN_H / 2;
      for (const m of [body, lamp]) { m.position.set(left + p.w / 2 + ox, y + oy, 0); m.scale.x = this.dir; }
    });
    // steam from the chimney while it is out in the open
    if (vis) {
      const chx = this.x - this.dir * this.chimney;
      this._puffAcc += dt;
      if (this._puffAcc > 0.4) {
        this._puffAcc = 0;
        if (this._open(chx - 2) && this._open(chx + 2)) {
          const p = this.puffs.find(q => !q.m.visible) || this.puffs.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
          p.x = chx; p.y = this._rail(chx) + TRAIN_H + 2; p.age = 0; p.life = 2.6 + Math.random() * 1.2;
          p.drift = (Math.random() - 0.3) * 1.2; p.m.visible = true;
        }
      }
    }

    // lit like the far shore it runs on
    const tint = this.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
    for (const u of [this.tUni, this.pUni]) { u.uTint.value.copy(tint); u.uHaze.value.copy(pal.fog); }
    this.uni.uHaze.value.copy(pal.fog);
    this.lUni.uNight.value = smoothstep(0.10, 0.85, night);

    for (const p of this.puffs) {
      if (!p.m.visible) continue;
      p.age += dt;
      if (p.age >= p.life || !CFG.train) { p.m.visible = false; continue; }
      const u = p.age / p.life;
      p.y += dt * (3.2 - 1.6 * u);
      p.x += dt * p.drift;
      const s = 1 + Math.floor(u * 3);                       // grows in whole pixels: 1, 2, 3
      p.m.scale.set(s, s, 1);
      // an odd size centres on a half pixel, an even one on a pixel edge
      p.m.position.set(Math.round(p.x) + ox + (s % 2 ? 0.5 : 0), Math.round(p.y) + oy + (s % 2 ? 0.5 : 0), 0);
      p.m.material.color.copy(tint).lerp(pal.fog, 0.35);
      p.m.material.opacity = (1 - u) * 0.85;
    }
  },
};
