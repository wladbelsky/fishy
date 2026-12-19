'use strict';
/* ===== The echo sounder =====
   A fishing boat's own window under the sea, beside the compass: the paper runs to the left, one column of it every
   `EVERY` s, the newest at the right edge. On it the bottom (`WORLD.depth`: hard and red, its echo dying away below),
   the shoals she passes over (an arch: it comes nearer, then goes off again; as deep as they swim), the clutter of the
   surface, and, while she tows, the two dots of the net's mouth over the bottom. The scale changes by itself
   (`SCALES`), with the paper drawn anew. Under it: what the gear is doing. Property `sounder` (CFG.sounder) hides it.
   The paper is a small canvas written pixel by pixel from the columns kept (`log`, a ring), three times a second. */
const SOUNDER = {
  W: 232, // columns: over a minute of them
  H: 112,
  EVERY: 0.3,
  SCALES: [30, 60, 120, 250, 500, 800],
  el: null,
  g: null,
  img: null,
  log: [],
  t: 0,
  scale: 120,
  was: {},
  /* an echo's strength 0 … 1 → its colour: nothing, blue, green, yellow, red */
  RAMP: (() => {
    const K = [
        [0, 5, 16, 34],
        [0.18, 12, 46, 92],
        [0.36, 22, 104, 138],
        [0.52, 60, 168, 108],
        [0.7, 232, 206, 84],
        [0.86, 226, 112, 48],
        [1, 178, 44, 36],
      ],
      o = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      let k = 0;
      while (k < K.length - 2 && v > K[k + 1][0]) k++;
      const t = (v - K[k][0]) / (K[k + 1][0] - K[k][0]);
      for (let c = 0; c < 3; c++) o[i * 3 + c] = lerp(K[k][c + 1], K[k + 1][c + 1], t);
    }
    return o;
  })(),

  init() {
    const box = (this.el = document.createElement('div')),
      mk = (cls, parent) => {
        const e = document.createElement('div');
        e.className = cls;
        parent.appendChild(e);
        return e;
      };
    box.id = 'sounder';
    const glass = mk('glass', box),
      cv = Object.assign(document.createElement('canvas'), { width: this.W, height: this.H });
    glass.appendChild(cv);
    this.g = cv.getContext('2d');
    this.img = this.g.createImageData(this.W, this.H);
    this.top = mk('top', glass);
    this.foot = mk('foot', glass);
    this.deep = mk('deep', glass);
    this.l1 = mk('hd', box);
    this.l2 = mk('md', box);
    document.body.appendChild(box);
    this.update(0);
  },
  reset() {
    this.log.length = 0;
    this.t = 0;
  },
  /* what the beam under her meets now */
  ping() {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      c = { d: WORLD.depth(x, z), fish: 0, at: 0, net: 0, n: (Math.random() * 65536) | 0 };
    for (const s of TRAWL.shoals) {
      // (a beam is a cone: a shoal shows a while before she is over it, and deeper then — the arch)
      const q = s.dist / (s.R * 1.15);
      if (q >= 1) break;
      const k = s.k * Math.sqrt(1 - q * q);
      if (k > c.fish) {
        c.fish = k;
        c.at = s.d + s.d * 0.16 * q * q + 2 * Math.sin(T * 0.9);
        c.tall = (s.kind.top ? 5 : 0.1 * c.d + 3) * (0.4 + k);
      }
    }
    if (TRAWL.warp > 0.15) c.net = TRAWL.warp * Math.min(c.d - 4, TRAWL.shoal ? TRAWL.shoal.d + 3 : c.d * 0.8);
    return c;
  },
  draw() {
    const { W, H, log, RAMP } = this,
      D = this.img.data,
      n = log.length;
    // the scale that holds the bottom of all that is on the paper with a little to spare
    let max = 10;
    for (const c of log) max = Math.max(max, c.d);
    this.scale = this.SCALES.find(s => s > max * 1.08) || this.SCALES[this.SCALES.length - 1];
    const px = H / this.scale;
    for (let i = 0; i < W; i++) {
      const c = log[n - W + i],
        bed = c ? c.d * px : 1e9,
        fy = c ? c.at * px : 0,
        fh = c && c.fish ? Math.max(2.2, c.tall * px) : 0,
        ny = c && c.net ? c.net * px : -9;
      let h = c ? c.n * 2654435761 : 0;
      for (let y = 0; y < H; y++) {
        h = (Math.imul(h ^ (h >>> 15), 1103515245) + 12345) | 0;
        const r = ((h >>> 8) & 255) / 255;
        let v = 0.02;
        if (c) {
          v = 0.06 + 0.1 * r * r * r;
          // the surface's clutter
          if (y < 4) v = 0.75 - y * 0.14 + 0.2 * r;
          if (fh) {
            const q = Math.abs(y - fy) / fh;
            if (q < 1) v = Math.max(v, (0.35 + 0.6 * c.fish * (1 - q * q)) * (0.62 + 0.5 * r));
          }
          // the bottom: a hard edge, then its echo dying away
          const b = y - bed;
          if (b >= 0) v = b < 2 ? 1 : Math.max(0.1, 0.96 - (b - 2) * 0.028 - 0.22 * r);
          if (Math.abs(y - ny) < 1.1) v = -1;
        }
        const o = (y * W + i) * 4;
        if (v < 0) {
          D[o] = D[o + 1] = D[o + 2] = 245;
        } else {
          const k = (clamp(v, 0, 1) * 255) | 0;
          D[o] = RAMP[k * 3];
          D[o + 1] = RAMP[k * 3 + 1];
          D[o + 2] = RAMP[k * 3 + 2];
        }
        D[o + 3] = 255;
      }
    }
    this.g.putImageData(this.img, 0, 0);
  },
  /* what the gear is doing, in words: [the work, about it] */
  words() {
    const R = TRAWL,
      mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    switch (R.phase) {
      case 'shoot':
        return ['SHOOTING THE NET', R.net < 1 ? 'NET OFF THE DRUM' : 'PAYING OUT THE WARPS'];
      case 'tow':
        return [
          `TOWING · ${mmss(R.t)}`,
          R.got > 0 ? `IN THE NET · ${Math.round(R.got * 100)} %` : 'LOOKING FOR THE MARK',
        ];
      case 'haul':
        return ['HAULING', R.warp > 0 ? 'WARPS COMING IN' : 'NET ON THE DRUM'];
      case 'lift':
        return ['COD END ALONGSIDE', ''];
      case 'spill':
      case 'sort':
        return ['SORTING THE CATCH', R.last ? `${Math.round(R.last.kg)} kg` : ''];
    }
    if (HELM.mode === 'fish' || (HELM.leg && HELM.leg.shoal)) return ['MAKING FOR A SHOAL', this.hold()];
    return ['GEAR ABOARD', this.hold()];
  },
  hold() {
    return TRAWL.hauls ? `${TRAWL.hauls} ${TRAWL.hauls === 1 ? 'HAUL' : 'HAULS'} · ${kilos(TRAWL.hold)}` : '';
  },
  text(el, key, s) {
    if (this.was[key] === s) return;
    this.was[key] = s;
    el.textContent = s;
  },
  update(dt) {
    if (!this.el) return;
    const show = !!CFG.sounder;
    if (this.was.show !== show) {
      this.was.show = show;
      this.el.style.display = show ? '' : 'none';
    }
    if (!show) return;
    if ((this.t -= dt) > 0) return;
    this.t = this.EVERY;
    this.log.push(this.ping());
    if (this.log.length > this.W) this.log.shift();
    this.draw();
    const d = this.log[this.log.length - 1].d,
      [a, b] = this.words();
    this.text(this.top, 'top', '0');
    this.text(this.foot, 'foot', String(this.scale));
    this.text(this.deep, 'deep', `${d < 100 ? d.toFixed(1) : Math.round(d)} m`);
    this.text(this.l1, 'l1', a);
    this.text(this.l2, 'l2', b);
  },
};
/* a weight in words: 840 kg, 1.24 t */
function kilos(k) {
  return k < 1000 ? `${Math.round(k)} kg` : `${(k / 1000).toFixed(2)} t`;
}
