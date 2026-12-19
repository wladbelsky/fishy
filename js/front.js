'use strict';
/* ===== What the weather is =====
   **Pure**: no THREE, no DOM, no clock, no Math.random: the weather is a function of the time (s) and of the world's
   seed, so it goes on where it was after a restart and is the same on every monitor.
   - **There are no kinds that are switched.** One slow number, `b` (0 fine … 1 a storm), wanders by a noise of two
     octaves, and all that the weather does is read off a row of `KEYS` between two of them: to get from a fine day to
     a storm it has to cloud over, blow up and rain first. How much of the time each takes is in the keys' places: a
     sixth of it clear, a storm of some nine minutes every three hours or so.
   - Fog is a number of its own (`f`), that comes in quiet weather, sooner in the morning and in the cold; it stills the
     wind and the sea.
   - `at(t, temp, hour)` → what the rest of the wallpaper asks (js/weather.js eases it and puts it to work). */
const FRONT = {
  SLOW: [17 * 60, 9.5 * 60], // s a step of either octave takes
  WEIGHT: [0.78, 0.22],
  FOG: 11 * 60,
  FOGS: [0.86, 0.95], // where the fog's noise begins to be fog, and where it is thick
  NIGHTS: 24 * 60, // s a step of what decides whether a night has an aurora or a glowing sea
  /* cloud: the cover (before the property); wind; sea: how much higher it runs than in fair weather; rain; gloom: how
     much of the day's light and colour is gone; mist: how thick; storm: how much of one it is */
  KEYS: [
    { b: 0.2, cloud: 0.05, wind: 0.22, sea: -0.14, rain: 0, gloom: 0, mist: 0.75, storm: 0 },
    { b: 0.35, cloud: 0.26, wind: 0.28, sea: -0.05, rain: 0, gloom: 0, mist: 0.9, storm: 0 },
    { b: 0.48, cloud: 0.44, wind: 0.34, sea: 0, rain: 0, gloom: 0, mist: 1, storm: 0 },
    { b: 0.63, cloud: 0.7, wind: 0.42, sea: 0.04, rain: 0, gloom: 0.2, mist: 1.3, storm: 0 },
    { b: 0.7, cloud: 0.88, wind: 0.5, sea: 0.1, rain: 0, gloom: 0.42, mist: 1.7, storm: 0 },
    { b: 0.76, cloud: 0.95, wind: 0.56, sea: 0.18, rain: 0.6, gloom: 0.55, mist: 2.3, storm: 0 },
    { b: 0.8, cloud: 1, wind: 0.68, sea: 0.34, rain: 0.8, gloom: 0.68, mist: 2.5, storm: 0.2 },
    { b: 0.87, cloud: 1, wind: 0.95, sea: 0.66, rain: 1, gloom: 0.82, mist: 2.6, storm: 1 },
  ],
  /* the property `weather`: where on the front (and in the fog) it stays */
  HELD: {
    clear: [0.2, 0],
    fair: [0.48, 0],
    overcast: [0.7, 0],
    rain: [0.77, 0],
    storm: [0.9, 0],
    fog: [0.5, 1],
  },
  /* where the rain is snow: this cold (`WORLD.temp`), and where it is all of it */
  SNOW: [-0.36, -0.5],

  step: (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  noise: (t, k) => WORLD.noise(t, 0, k),
  b(t) {
    return this.WEIGHT[0] * this.noise(t / this.SLOW[0], 811) + this.WEIGHT[1] * this.noise(t / this.SLOW[1], 812);
  },
  fog(t, b, temp, hour) {
    // (a morning's fog: from before sunrise till the sun has burnt it off)
    const early = this.step(3, 5, hour) * (1 - this.step(8, 10, hour)),
      v = this.noise(t / this.FOG, 813) + 0.12 * early + 0.06 * this.step(0.1, -0.5, temp);
    return this.step(this.FOGS[0], this.FOGS[1], v) * (1 - this.step(0.56, 0.66, b));
  },
  /* a row of KEYS at b, its numbers between those of the two it lies between */
  row(b, out = {}) {
    const K = this.KEYS;
    let i = 0;
    while (i < K.length - 2 && b > K[i + 1].b) i++;
    const p = K[i],
      q = K[i + 1],
      t = Math.max(0, Math.min(1, (b - p.b) / (q.b - p.b)));
    for (const k in p) if (k !== 'b') out[k] = p[k] + (q[k] - p[k]) * t;
    return out;
  },
  /* t: s; temp: the water's warmth; hour: the scene's; held: a name of HELD, or nothing */
  at(t, temp, hour, held, out = {}) {
    const h = this.HELD[held],
      b = h ? h[0] : this.b(t),
      f = h ? h[1] : this.fog(t, b, temp, hour);
    this.row(b, out);
    out.b = b;
    out.fog = f;
    out.wind *= 1 - 0.55 * f;
    out.sea -= 0.12 * f;
    out.mist += (15 - out.mist) * f;
    out.gloom = Math.max(out.gloom, 0.34 * f);
    out.snow = out.rain * this.step(this.SNOW[0], this.SNOW[1], temp);
    out.rain -= out.snow;
    // the lights of the north and the glow of warm seas: some nights have them (that it is night, and clear, is seen to
    // by who draws them)
    out.aurora = this.step(-0.22, -0.45, temp) * this.step(0.34, 0.56, this.noise(t / this.NIGHTS, 814));
    out.glow = this.step(0.28, 0.5, temp) * this.step(0.34, 0.56, this.noise(t / this.NIGHTS, 815));
    return out;
  },
  /* in a word, for the sheets and the tests */
  name(w) {
    if (w.fog > 0.5) return 'fog';
    if (w.storm > 0.5) return 'storm';
    if (w.rain + w.snow > 0.2) return w.snow > w.rain ? 'snow' : 'rain';
    return w.cloud > 0.62 ? 'overcast' : w.cloud > 0.2 ? 'fair' : 'clear';
  },
};
