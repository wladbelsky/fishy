'use strict';
/* The bite, the catch, and the log of what has been landed.
 *
 * A bite must feel earned, not metronomic: `charge` builds while the room is quiet (the fish are
 * settling) and is spent by a strong musical peak. So a bite tends to land just after a lull breaks
 * — which is also when a player would be looking at the wallpaper.
 *
 * Species are weighted by tier, by the hour (nocturnal fish bite at night) and slightly by how loud
 * the music is. The hour mattering here is deliberate: the day cycle should change what *happens*,
 * not only how the scene looks.
 *
 * The log is keyed by species id, never by index, so adding species later cannot corrupt a
 * collection someone has spent weeks filling. */

const CATCH = {
  species: [], byId: {}, tierWeight: {},
  state: 'idle', t: 0, charge: 0, cooldown: 4,
  current: null,           // { sp, size } while something is on the line
  log: {}, caught: 0,
  _dirty: false, _saveAt: 0,

  STORE: 'fishy.catch',
  SCHEMA: 1,

  /* Timings, seconds. `show` is long on purpose: it is the payoff. */
  T: { nibble: 2.4, hooked: 2.8, show: 5.0, stow: 1.8 },

  /* The table comes from the js/assets.js bundle, not a fetch: fetch() of a local JSON file is
   * refused on file://. Kept async-shaped so main.js waits on it like the other loaders. */
  load(onDone) {
    const d = typeof FISH_DATA !== 'undefined' ? FISH_DATA : { species: [], tierWeight: {} };
    this.species = d.species;
    this.tierWeight = d.tierWeight;
    for (const s of this.species) this.byId[s.id] = s;
    this.restore();
    setTimeout(() => onDone && onDone(), 0);
    return this;
  },

  /* ---------------------------------------------------------------- persistence
   * localStorage in WE is per monitor, wiped by screensaver mode and can vanish when CEF resets
   * its cache. It is still the only store there is, so: prefixed key (file:// pages share one
   * origin with the sibling wallpapers), every access guarded, and writes batched. */

  restore() {
    if (!CFG.saveCatch) return;
    try {
      const d = JSON.parse(localStorage.getItem(this.STORE));
      if (d && d.v === this.SCHEMA && d.log) this.log = d.log;
    } catch (e) { /* unreadable or absent: start a fresh collection */ }
    this.caught = Object.keys(this.log).length;
  },

  save(force) {
    if (!CFG.saveCatch || (!this._dirty && !force)) return;
    try {
      localStorage.setItem(this.STORE, JSON.stringify({ v: this.SCHEMA, log: this.log }));
      this._dirty = false;
    } catch (e) { /* full or blocked: the scene must not care */ }
  },

  record(sp, size) {
    const e = this.log[sp.id] || (this.log[sp.id] = { n: 0, best: 0, first: Date.now() });
    e.n++;
    if (size > e.best) e.best = size;
    this.caught = Object.keys(this.log).length;
    this._dirty = true;
  },

  /* ---------------------------------------------------------------- picking */

  /* nightness 0..1. Returns a species, weighted. */
  pick(nightness, energy) {
    let total = 0;
    const w = [];
    for (const sp of this.species) {
      // -1 strictly diurnal .. +1 strictly nocturnal
      const nf = clamp(1 + sp.night * (nightness * 2 - 1), 0.05, 3);
      // a loud passage stirs up the bigger fish a little
      const ef = sp.tier === 'common' ? 1 - 0.25 * energy : 1 + 0.35 * energy;
      const k = (this.tierWeight[sp.tier] || 1) * nf * ef;
      w.push(k); total += k;
    }
    let r = Math.random() * total;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return this.species[i]; }
    return this.species[0];
  },

  /* Skewed small: a record should mean something. */
  rollSize(sp) {
    const u = Math.pow(Math.random(), 2.2);
    return Math.round(lerp(sp.size[0], sp.size[1], u));
  },

  /* ---------------------------------------------------------------- state machine */

  force(id, nightness) {
    const sp = (id && this.byId[id]) || this.pick(nightness === undefined ? 0.5 : nightness, 0.5);
    this.current = { sp, size: this.rollSize(sp) };
    this.state = 'hooked'; this.t = 0;
    return this.current;
  },

  update(dt, nightness) {
    this.t += dt;
    if (this.cooldown > 0) this.cooldown -= dt;

    if (this._dirty && RT() - this._saveAt > 10) { this._saveAt = RT(); this.save(); }

    if (!CFG.bite) { this.state = 'idle'; this.current = null; return; }

    switch (this.state) {
      case 'idle': {
        // fish settle while it is quiet; `bitefrequency` just scales how fast
        const rate = clamp(CFG.biteFrequency, 0, 10) / 5;
        this.charge += dt * rate * (0.25 + 0.75 * WORLD.calm);
        break;
      }
      case 'nibble':
        if (this.t > this.T.nibble) {
          // not every nibble is a fish; a miss keeps the bite from feeling scheduled
          if (Math.random() < 0.62) {
            const sp = this.pick(nightness, WORLD.energy);
            this.current = { sp, size: this.rollSize(sp) };
            this.go('hooked');
          } else {
            this.go('idle'); this.cooldown = 6; this.charge = 0;
          }
        }
        break;
      case 'hooked':
        if (this.t > this.T.hooked) this.go('show');
        break;
      case 'show':
        if (this.t > this.T.show) {
          if (this.current) this.record(this.current.sp, this.current.size);
          this.go('stow');
        }
        break;
      case 'stow':
        if (this.t > this.T.stow) { this.current = null; this.go('idle'); this.cooldown = 20; this.charge = 0; }
        break;
    }
  },

  go(s) { this.state = s; this.t = 0; },

  /* A musical peak. Returns true if it started something. */
  onBeat(strength) {
    if (!CFG.bite || this.state !== 'idle' || this.cooldown > 0) return false;
    // a quiet stretch must have passed, and the peak must be a real one
    if (this.charge < 15 || strength < 0.45) return false;
    this.go('nibble');
    return true;
  },

  /* 0..1, how far under the float should be pulled right now. */
  floatDip() {
    switch (this.state) {
      case 'nibble': return 0.35 * Math.max(0, Math.sin(this.t * 7.5));
      case 'hooked': return 1;
      default: return 0;
    }
  },
};
