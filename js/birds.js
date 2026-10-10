'use strict';
/* Birds: small flocks crossing the sky now and then, by day and at dusk, never at night.
 *
 * At this scale a bird is a 7x4 silhouette, so the three wing frames are drawn here as pixel masks
 * rather than generated. They fly in pass A in front of the far shore, so the lake reflects them, and
 * they are dark: near-black against a sunset, grey at noon.
 *
 * Arrivals run off a time accumulator, never per frame; the pool is fixed and reused. */

const BIRD_FRAMES = [
  ['X.....X',
   '.X...X.',
   '..X.X..',
   '...X...'],
  ['.......',
   'XX...XX',
   '..XXX..',
   '...X...'],
  ['.......',
   '...X...',
   '.XX.XX.',
   'X.....X'],
];
const BIRD_CYCLE = [0, 1, 2, 1];      // up, mid, down, mid

const BIRDS = {
  MAX: 8,
  tex: [], items: [], col: null,
  _wait: 12,                          // seconds until the next flock

  _frame(rows) {
    const h = rows.length, w = rows[0].length;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), img = g.createImageData(w, h);
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === 'X') img.data.set([255, 255, 255, 255], (y * w + x) * 4);
    }));
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  },

  build(bgScene) {
    this.tex = BIRD_FRAMES.map(f => this._frame(f));
    this.col = new THREE.Color();
    for (let i = 0; i < this.MAX; i++) {
      // the material copies a colour it is given, so the tint is set per bird in update()
      const mat = new THREE.MeshBasicMaterial({ map: this.tex[0], alphaTest: 0.5,
                                                transparent: false, depthWrite: false, depthTest: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), mat);
      m.frustumCulled = false;
      m.renderOrder = 20;             // after the far shore (6): they fly in front of the hills
      m.visible = false;
      bgScene.add(m);
      this.items.push({ m, mat, alive: false, x: 0, y: 0, vx: 0, ph: 0, glide: 0 });
    }
    return this;
  },

  /* A flock: a loose V or a ragged line, all crossing the same way at nearly the same speed. */
  _flock(dir) {
    const W = RENDER.W, H = RENDER.H;
    const free = this.items.filter(b => !b.alive);
    const n = Math.min(free.length, 1 + Math.floor(Math.random() * 5));
    const y0 = H / 2 - H * (0.08 + Math.random() * 0.26);
    const v = (14 + Math.random() * 9) * dir;
    const vee = Math.random() < 0.6;
    for (let i = 0; i < n; i++) {
      const b = free[i], rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      b.alive = true;
      b.x = -dir * (W / 2 + 10) - dir * rank * (9 + Math.random() * 4);
      b.y = y0 + (vee ? side * rank * 5 : (Math.random() - 0.5) * 14);
      b.vx = v * (0.95 + Math.random() * 0.1);
      b.ph = Math.random() * 4;
      b.glide = 0;
      b.m.scale.x = dir;             // the frames face right; mirror for flocks flying left
      b.m.visible = true;
    }
  },

  update(dt, pal, sk) {
    if (!this.items.length) return;
    const W = RENDER.W;
    // daylight and dusk only; the sun a little under the horizon still counts as dusk
    const daylight = smoothstep(-0.12, 0.05, sk.sun.up);
    if (CFG.birds && daylight > 0.05) {
      this._wait -= dt * daylight;
      if (this._wait <= 0) {
        this._flock(Math.random() < 0.5 ? 1 : -1);
        this._wait = 25 + Math.random() * 45;
      }
    }
    // a silhouette: dark, and darkest against a bright evening sky
    this.col.copy(pal.amb).multiplyScalar(0.32).lerp(pal.skyTop, 0.15);
    for (const b of this.items) {
      if (!b.alive) continue;
      b.x += b.vx * dt;
      // flap in bursts, then glide a moment — constant flapping reads as insects
      b.glide -= dt;
      if (b.glide <= 0 && Math.random() < dt * 0.35) b.glide = 0.6 + Math.random() * 0.9;
      const gliding = b.glide > 0;
      b.ph += dt * (gliding ? 0 : 7.5);
      const f = gliding ? 1 : BIRD_CYCLE[Math.floor(b.ph) % 4];
      b.mat.map = this.tex[f];
      b.mat.color.copy(this.col);
      const bob = gliding ? 0 : Math.sin(b.ph * Math.PI / 2) * 0.8;
      b.m.position.set(Math.round(b.x), Math.round(b.y + bob), 0);
      if (Math.abs(b.x) > W / 2 + 60 || !CFG.birds) { b.alive = false; b.m.visible = false; }
    }
  },
};
