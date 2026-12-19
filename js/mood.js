'use strict';
/* ===== Music → the world's liveliness =====
   This is the layer that keeps the wallpaper from being an audio visualiser. Nothing in the scene is driven *from
   zero*: every parameter is `floor + (1 − floor) · music`, so with the speakers off the sea still swells, the gear
   still works and the water still glints. Music only decides how alive the world is, never whether it is alive.
   If an effect would read as "a bar reacting to sound", it does not belong here.

     swell    bass      the sea's swell, the ship pitching, large slow motion
     gear     mid       warps and rigging under strain, gulls, fish under the surface
     sparkle  high      glints, spray, small lights
     energy   loudness  anything that scales with the whole mix
     beats    discrete peaks → the bow slamming a wave, a fish jumping, the cod end opened, the next lightning
   js/audio.js (AudioAnalyzer) is a verbatim copy of music-engine's; this file is the only place its numbers become
   scene behaviour. */
const MOOD = {
  swell: 0.5,
  gear: 0.3,
  sparkle: 0.2,
  energy: 0,
  calm: 1,
  beats: [],
  raw: { swell: 0, gear: 0, sparkle: 0, energy: 0 },

  /* Idle floors: what the scene does in total silence. Deliberately high — the difference between silence and loud
     music is a change of degree. */
  FLOOR: { swell: 0.4, gear: 0.25, sparkle: 0.18 },

  /* rise quickly, fall slowly: water and steel have mass, and a fast release reads as flicker */
  ATTACK: 0.1,
  RELEASE: 0.55,

  update(dt, an) {
    const react = clamp(CFG.audioReactivity, 0, 2);
    // the analyzer's bands are roughly 0..1 but can spike: a soft knee rather than a clip
    const knee = v => v / (1 + v * 0.35);
    const tgt = {
      swell: knee(an.bass * 1.35),
      gear: knee(an.mid * 1.6),
      sparkle: knee(an.high * 1.9),
      energy: knee(an.intensity * 1.2),
    };
    for (const k in this.raw) {
      const up = tgt[k] > this.raw[k],
        a = 1 - Math.exp(-dt / (up ? this.ATTACK : this.RELEASE));
      this.raw[k] += (tgt[k] - this.raw[k]) * a;
    }
    for (const k of ['swell', 'gear', 'sparkle']) {
      const f = this.FLOOR[k];
      this[k] = f + (1 - f) * clamp(this.raw[k] * react, 0, 1);
    }
    this.energy = clamp(this.raw.energy * react, 0, 1);
    // 1 while the room is quiet; what should recede under music keys off this
    this.calm = clamp(1 - this.energy * 0.9, 0, 1);

    // discrete peaks, tagged with the band that carried them so the scene can answer in kind
    const q = an.takeBeats();
    if (q.length) {
      const lo = an.bass,
        md = an.mid,
        hi = an.high,
        band = lo >= md && lo >= hi ? 'bass' : md >= hi ? 'mid' : 'high';
      for (const strength of q) this.beats.push({ strength: clamp(strength * react, 0, 1), band });
      if (this.beats.length > 8) this.beats.splice(0, this.beats.length - 8);
    }
  },

  /* the step's beats: everybody may answer them (`now`), each once a step */
  now: [],
  turn() {
    this.now = this.beats;
    this.beats = [];
  },
  /* is there one this step, so strong, carried by that band (any, if none is named)? */
  hit(strength, band) {
    for (const b of this.now) if (b.strength >= strength && (!band || b.band === band)) return true;
    return false;
  },
};

/* The wind: one field for everything that blows — the sea's roughness, the clouds' drift, smoke, flags. A slow base
   that never stops, gusts now and then; the music adds to it without ever being its source. */
const WIND = {
  k: 0.35,
  gust: 0,
  next: 12,
  dir: 0.6, // radians: where it blows towards, from +X round to +Z
  update(dt) {
    // (the weather's, js/front.js; it wanders and gusts round that the more the harder it blows)
    const w = WEATHER.now.wind,
      base = w + w * (0.32 * Math.sin(T * 0.05) + 0.2 * Math.sin(T * 0.131 + 1.7));
    this.next -= dt;
    if (this.next <= 0) {
      this.gust = 1;
      this.next = 15 + Math.random() * 25;
    }
    this.gust = Math.max(0, this.gust - dt / 4.5); // a gust swells in and dies over ~4 s
    const g = Math.sin(this.gust * Math.PI) * (0.2 + 0.6 * w),
      want = clamp(base + g + 0.15 * MOOD.energy, 0.1, 1.25);
    this.k += (want - this.k) * (1 - Math.exp(-dt * 1.5));
  },
};
