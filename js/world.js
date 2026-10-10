'use strict';
/* Music -> the world's liveliness.
 *
 * This is the layer that keeps the wallpaper from being an audio visualiser. Nothing in the scene
 * is driven *from zero*: every parameter is `floor + (1 - floor) * music`, so with the speakers off
 * the lake still swells, the float still plays and the fireflies still drift. Music only decides
 * how alive the world is, never whether it is alive.
 *
 * If an effect would read as "a bar reacting to sound", it does not belong here.
 *
 *   swell    bass   waves, ripples, the boat rocking, large slow motion
 *   rodLife  mid    the rod, the line, the float, fish under the surface
 *   sparkle  high   fireflies, small particles, glints
 *   energy   loudness, for anything that scales with the whole mix
 *   beats    discrete peaks -> splashes, short light changes
 */

const WORLD = {
  swell: 0.5, rodLife: 0.3, sparkle: 0.2, energy: 0, calm: 1,
  beats: [],
  _raw: { swell: 0, rodLife: 0, sparkle: 0, energy: 0 },

  /* Idle floors. These are what the scene looks like in total silence, and they are deliberately
   * high: the difference between silence and loud music should be a change of degree. */
  FLOOR: { swell: 0.40, rodLife: 0.25, sparkle: 0.18 },

  /* Rise quickly, fall slowly — water and foliage have mass, and a fast release reads as flicker. */
  ATTACK: 0.10, RELEASE: 0.55,

  update(dt, an) {
    const react = clamp(CFG.audioReactivity, 0, 2);
    // the analyzer's bands are roughly 0..1 but can spike; soft-knee them rather than clipping
    const knee = v => v / (1 + v * 0.35);
    const tgt = {
      swell: knee(an.bass * 1.35),
      rodLife: knee(an.mid * 1.6),
      sparkle: knee(an.high * 1.9),
      energy: knee(an.intensity * 1.2),
    };
    for (const k in this._raw) {
      const up = tgt[k] > this._raw[k];
      const a = 1 - Math.exp(-dt / (up ? this.ATTACK : this.RELEASE));
      this._raw[k] += (tgt[k] - this._raw[k]) * a;
    }
    for (const k of ['swell', 'rodLife', 'sparkle']) {
      const f = this.FLOOR[k];
      this[k] = f + (1 - f) * clamp(this._raw[k] * react, 0, 1);
    }
    this.energy = clamp(this._raw.energy * react, 0, 1);
    // 1 while the room is quiet; things that should recede under music key off this
    this.calm = clamp(1 - this.energy * 0.9, 0, 1);

    // discrete peaks, tagged with the band that carried them so the scene can answer in kind
    const q = an.takeBeats();
    if (q.length) {
      const lo = an.bass, md = an.mid, hi = an.high;
      const band = lo >= md && lo >= hi ? 'bass' : md >= hi ? 'mid' : 'high';
      for (const strength of q) this.beats.push({ strength: clamp(strength * react, 0, 1), band });
      if (this.beats.length > 8) this.beats.splice(0, this.beats.length - 8);
    }
  },

  /* Consumed once per frame by whoever answers beats. */
  takeBeats() { const b = this.beats; this.beats = []; return b; },
};

/* The wind: one field everything that blows shares — the reeds and the bush sway with it, clouds
 * drift faster in it, the lake roughens a little. A slow base that never stops, gusts now and then,
 * and the music adds to it without ever being its source (it has a floor like everything here). */
const WIND = {
  k: 0.35, gust: 0, _next: 12,

  update(dt) {
    const base = 0.32 + 0.12 * Math.sin(T * 0.05) + 0.08 * Math.sin(T * 0.131 + 1.7);
    this._next -= dt;
    if (this._next <= 0) { this.gust = 1; this._next = 15 + Math.random() * 25; }
    this.gust = Math.max(0, this.gust - dt / 4.5);            // a gust swells in and dies over ~4 s
    const g = Math.sin(this.gust * Math.PI) * 0.45;
    const want = clamp(base + g + 0.15 * WORLD.energy, 0.2, 1);
    this.k += (want - this.k) * (1 - Math.exp(-dt * 1.5));
  },
};
