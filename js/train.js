'use strict';
/* A lakeside railway on the far shore: a steam train with passenger cars runs along the water's edge
 * every few minutes, in either direction, and its windows are lit after dark.
 *
 * Drawn in code like the village, and for the same reason: at this distance a carriage is a dozen
 * pixels, where a generated sprite would downsample to mush. It lives in pass A at the far shore's
 * depth, so it shares its parallax and haze, and the lake reflects it — lit windows included — for free.
 *
 * The line runs on a stone embankment right at the waterline, in front of the village, and leaves the
 * frame at both edges, so the train simply rolls in and out. It used to wind along the mountainside
 * between tunnels and over a viaduct; up there it never sat in the picture.
 *
 * Steam is a fixed pool of puffs left where they were blown, so they trail behind the engine. */

const TRAIN_W = 65, TRAIN_H = 7;
const PUFF_N = 14;

const TRAIN = {
  depth: 0.06,                    // the far shore's depth (LAYER_DEFS), so they move together
  speed: 10,                      // px/s: slow, it is far away
  body: null, lights: null, track: null, puffs: [],
  uni: null, lUni: null, tUni: null,
  x: 0, dir: 1, running: false, wait: 0, _puffAcc: 0,

  _rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; },

  /* Facing right: three cars, tender, engine. Returns [sprite, light mask]. */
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

    // three cars from the back, a one-pixel coupler between everything
    let x = 0;
    for (let c = 0; c < 3; c++) {
      const w = 13, col = CARS[c];
      for (let xx = x + 1; xx < x + w - 1; xx++) put(xx, 1, ROOF);         // roof, rounded ends
      for (let yy = 2; yy <= 4; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, col);
      for (let xx = x + 2; xx < x + w - 2; xx += 2) { put(xx, 3, GLASS); lamp(xx, 3, 0.15 + r() * 0.45); }
      for (let xx = x; xx < x + w; xx++) put(xx, 5, IRON);                 // underframe
      for (const wx of [x + 2, x + 3, x + w - 4, x + w - 3]) put(wx, 6, WHEEL);  // two bogies
      put(x + w, 4, IRON);                                                // coupler
      x += w + 1;
    }
    // tender: coal heaped on top
    for (let yy = 2; yy <= 5; yy++) for (let xx = x; xx < x + 7; xx++) put(xx, yy, yy === 5 ? IRON : IRON2);
    for (let xx = x + 1; xx < x + 6; xx++) put(xx, 1, 0x1a1a1c);
    put(x + 1, 6, WHEEL); put(x + 5, 6, WHEEL);
    put(x + 7, 4, IRON);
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
    g.putImageData(img, 0, 0);
    lg.putImageData(lim, 0, 0);
    this.chimney = W - (e + 12.5);       // behind the nose
    return [cv, lv];
  },

  build(bgScene, trainScene) {
    const [cv, lv] = this._draw();
    const tex = c => { const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    const lit = () => ({ uTint: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(1, 1, 1) },
                         uHazeK: { value: 0.30 }, uAlpha: { value: 1 }, uSat: { value: 0.75 }, uCut: { value: 0 } });
    const solid = uni => new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: layerUniforms(uni),
      transparent: false, depthWrite: false, depthTest: false,
    });
    const add = (geo, mat, order, scene = bgScene) => {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = order; scene.add(m);
      return m;
    };
    // the engine and cars have a band of their own (render.js), stacked over the background in pass C:
    // drawn at a whole pixel and slid by the rest there, so the train glides instead of stepping a
    // block at a time — at 10 px/s it used to jerk ten times a second. The track and the steam stay in
    // the background, which the train covers anyway: the line runs in front of the village
    this.uni = Object.assign(lit(), { map: { value: tex(cv) } });
    this.body = add(new THREE.PlaneGeometry(TRAIN_W, TRAIN_H), solid(this.uni), 1, trainScene);
    this.lUni = { map: { value: tex(lv) }, uNight: { value: 0 }, uLate: { value: 0 }, uK: { value: 0.9 } };
    this.lights = add(new THREE.PlaneGeometry(TRAIN_W, TRAIN_H), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: VILLAGE_LIGHT_FRAG, uniforms: this.lUni,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }), 2, trainScene);

    // the embankment, tiled: rail, ballast with a sleeper now and then, two courses of stone wall
    // down to the water. Low contrast — at full width a busy pattern reads as a ruler
    // and a 40 px tile of unevenly shaded stones, so the repeat does not show
    const STONES = [0x5e5a52, 0x56524b, 0x666157, 0x4f4c46], MORTAR = 0x403d39;
    const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
    this.tUni = Object.assign(lit(), { map: { value: pixTex(40, 4, (x, y) => {
      if (y === 0) return 0x34302e;
      if (y === 1) return x % 4 ? 0x554f47 : 0x46413a;
      const sx = x + (y === 3 ? 3 : 0), block = Math.floor(sx / 6);
      return sx % 6 === 0 ? MORTAR : STONES[hash(block, y) % STONES.length];
    }) } });
    this.tUni.map.value.wrapS = THREE.RepeatWrapping;
    this.track = add(new THREE.PlaneGeometry(1, 4), solid(this.tUni), 9.1);

    // steam: a fixed pool, transparent so a puff thins out as it rises
    const pg = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < PUFF_N; i++) {
      const m = add(pg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }), 9.5);
      m.visible = false;
      this.puffs.push({ m, x: 0, y: 0, age: 0, life: 1, drift: 0 });
    }

    this.wait = 6 + Math.random() * 30;     // the first one soon, so the line reads as in use
    this.layout();
    return this;
  },

  /* The rail row and the frame it crosses. The first row above the water is the lowest course of
   * the wall, so the embankment stands in the lake and the lake reflects it. */
  layout() {
    if (!this.track) return;
    const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;
    // lowest row the water does not cover: the lake shader tests pixel centres, so a row is dry once
    // its centre is above the horizon — round, not floor (floor sank a course of wall at 180 rows)
    this.base = Math.round(horizonY);
    this.railY = this.base + 3;
    this.span = Math.round(W / 2) + 24;               // past the frame edges, parallax included
    this.track.scale.set(this.span * 2, 1, 1);
    this.tUni.uRepeat.value.set(this.span * 2 / 40, 1);
  },

  update(dt, pal, night) {
    if (!this.track) return;
    const ox = Math.round(-CAM.x * this.depth), oy = Math.round(-CAM.y * this.depth * 0.4);
    this.track.position.set(ox, this.base + 2 + oy, 0);

    // timetable: wait, then cross the frame from edge to edge, either way
    if (!this.running) {
      this.wait -= dt;
      if (this.wait <= 0 && CFG.train) {
        this.running = true;
        this.dir = Math.random() < 0.5 ? 1 : -1;
        this.x = -this.dir * this.span;               // the engine's nose, just out of frame
      }
    } else {
      this.x += this.dir * this.speed * dt;
      if (this.dir * (this.x - this.dir * TRAIN_W) > this.span) {
        this.running = false;
        this.wait = 90 + Math.random() * 150;
      }
    }
    const vis = this.running && CFG.train;
    this.body.visible = this.lights.visible = vis;
    if (vis) {
      // left edge on a whole pixel, the fraction (with the parallax's) to pass C; the sprite is
      // mirrored when it runs left
      const ex = this.x - (this.dir > 0 ? TRAIN_W : 0) - CAM.x * this.depth, ey = -CAM.y * this.depth * 0.4;
      const left = Math.round(ex), dy = Math.round(ey);
      RENDER.trainShift.x = ex - left; RENDER.trainShift.y = ey - dy;
      for (const m of [this.body, this.lights]) {
        m.position.set(left + TRAIN_W / 2, this.railY + 1 + TRAIN_H / 2 + dy, 0);
        m.scale.x = this.dir;
      }
      // steam from the chimney while it is in frame
      const chx = this.x - this.dir * this.chimney;
      this._puffAcc += dt;
      if (this._puffAcc > 0.4) {
        this._puffAcc = 0;
        if (Math.abs(chx) < this.span) {
          const p = this.puffs.find(q => !q.m.visible) || this.puffs.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
          p.x = chx; p.y = this.railY + TRAIN_H + 2; p.age = 0; p.life = 2.6 + Math.random() * 1.2;
          p.drift = (Math.random() - 0.3) * 1.2; p.m.visible = true;
        }
      }
    }

    // lit like the far shore it runs on
    const tint = this.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
    this.tUni.uTint.value.copy(tint);
    this.tUni.uHaze.value.copy(pal.fog);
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
