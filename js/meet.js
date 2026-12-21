'use strict';
/* ===== What may be met at sea =====
   **Pure**: no THREE, no DOM, no clock, no Math.random (a stream is given to it). Rows of what comes by chance, and how
   likely each is in the water, the hour and the weather she is in (`odds`); js/traffic.js and js/beasts.js ask
   (`choose`) and do the rest.
   A row: `w` how common among its like; `temp` the waters it is met in (`WORLD.temp`: −1 the ice … +1 the tropics);
   `night`, `rough`, `fog`: what is left of that by night, in a storm, in a fog (1 where nothing is said, but a storm
   halves it); `storm: 1`: in a storm and at no other time. Of a ship besides: `v` her speed (m/s), `cpa` how far off
   she passes (m), `iso` the same under the isometric view, which sees no further than a hundred metres, `from` how far
   off she is let in.
   `KINDS`: every id there is, the rig's and the ghost's too — they are in people's logs (`LOG.d.met`): never changed. */
const MEET = {
  SHIPS: [
    { id: 'coaster', w: 1, v: [6, 7.5], cpa: [900, 2800], from: 7500 },
    { id: 'tanker', w: 0.7, v: [5.5, 7], cpa: [1400, 3600], from: 7500 },
    { id: 'trawler', w: 1, v: [3.5, 5], cpa: [400, 1400], from: 6000 },
    { id: 'box', w: 0.9, temp: [-0.7, 1], v: [8, 10], cpa: [1100, 3000], from: 8000 },
    { id: 'ferry', w: 1, temp: [-0.75, 1], rough: 0, v: [8, 9.5], cpa: [600, 1800], from: 7000 },
    { id: 'tug', w: 0.8, rough: 0.2, v: [3, 4], cpa: [300, 900], from: 3600 },
    { id: 'icebreaker', w: 2.2, temp: [-1, -0.5], v: [4.5, 6], cpa: [350, 1300], from: 5000 },
    {
      id: 'yacht',
      w: 1.4,
      temp: [-0.35, 1],
      night: 0.4,
      rough: 0,
      v: [3, 4.2],
      cpa: [110, 480],
      iso: [48, 74],
      from: 1900,
    },
    { id: 'tall', w: 0.22, temp: [-0.55, 1], rough: 0.2, v: [4, 5.5], cpa: [220, 620], from: 3800 },
    { id: 'lifeboat', w: 12, storm: 1, v: [10, 12], cpa: [80, 220], iso: [48, 74], from: 1900 },
    // (a nod to the user's own Carrier Strike Group wallpaper)
    { id: 'carrier', w: 0.14, temp: [-0.6, 1], rough: 0.3, v: [9, 12], cpa: [1300, 3200], from: 9000 },
    { id: 'boats', w: 1.6, night: 0.15, rough: 0, fog: 0.3, v: [0.3, 0.8], cpa: [150, 500], from: 900 },
  ],
  BEASTS: [
    { id: 'whale', w: 1, temp: [-1, 0.5], night: 0.25, rough: 0.15, fog: 0.3 },
    { id: 'orcas', w: 1, temp: [-1, -0.2], night: 0.25, rough: 0.3, fog: 0.3 },
    { id: 'dolphins', w: 1.3, temp: [-0.2, 1], night: 0.35, rough: 0.2, fog: 0.5 },
  ],
  /* what comes by lot, one at a time (js/wonders.js; stage 14): `fair` — only on a fair day */
  WONDERS: [
    { id: 'container', w: 0.7, rough: 0.6 },
    { id: 'submarine', w: 0.45, temp: [-1, 0.7], night: 0.5, rough: 0.1, fog: 0.5 },
    { id: 'balloon', w: 0.9, temp: [-0.6, 1], night: 0, rough: 0, fog: 0, fair: 1 },
    { id: 'kraken', w: 0.25, storm: 1 },
  ],
  /* what is met where things are so, by no lot: the rig and the ghost (js/traffic.js), and js/wonders.js's */
  OTHERS: ['rig', 'ghost', 'seals', 'walrus', 'sharks', 'jellies', 'helicopter', 'meteor'],
  EDGE: 0.12, // of warmth: how softly a row's waters end
  GHOST: 1 / (4.5 * 3600), // a second of the right kind, that she shows herself: once in some hours of night
  LEAST: 0.02, // odds under this in all: nothing is met

  get KINDS() {
    return [...this.SHIPS, ...this.BEASTS, ...this.WONDERS].map(r => r.id).concat(this.OTHERS);
  },
  step: (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  /* how likely a row is now; `n`: { temp, night, storm, fog } (the last three 0 … 1) */
  odds(r, n) {
    const left = (k, x) => 1 + (k - 1) * x,
      [a, b] = r.temp || [-2, 2],
      e = this.EDGE;
    let w = r.w * this.step(a - e, a, n.temp) * (1 - this.step(b, b + e, n.temp));
    w *= r.storm ? this.step(0.3, 0.6, n.storm) : left(r.rough ?? 0.5, n.storm);
    // (a fair day: neither a storm nor much of the way to one)
    if (r.fair) w *= 1 - this.step(0.08, 0.3, n.storm);
    return w * left(r.night ?? 1, n.night) * left(r.fog ?? 1, n.fog);
  },
  /* one of the rows by their odds (null: nothing comes), but for those `not` says yes to */
  choose(rows, n, rnd, not) {
    const l = rows.filter(r => !(not && not(r))).map(r => [r, this.odds(r, n)]),
      sum = l.reduce((a, q) => a + q[1], 0);
    if (sum < this.LEAST) return null;
    let x = rnd() * sum;
    for (const [r, w] of l) if ((x -= w) < 0) return r;
    return null;
  },
  /* is this a time for the ghost ship? (0 … 1): deep in the night, or in a thick fog; never in a storm */
  haunted(n) {
    return Math.max(this.step(0.75, 1, n.night), this.step(0.5, 0.85, n.fog)) * (1 - this.step(0.05, 0.3, n.storm));
  },
};
