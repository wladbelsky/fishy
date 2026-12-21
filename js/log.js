'use strict';
/* ===== The ship's log: what is kept from one start to the next =====
   One record in localStorage (`fishy.log.v1`): how much has been caught, every species found — how many, how heavy, the
   largest, when and in what water the first —, what is in the hold, and where she is, so that a voyage goes on where
   the PC was put out. Written after each haul and every `EVERY` s (the place), never more.
   - What is read is not trusted: a record half written, of a later version or of nonsense starts an empty log and is
     not a reason to stop (`read`). Without storage (private mode; Wallpaper Engine's screensaver wipes it) the log
     lasts for the page.
   - `take(haul)` enters a haul and marks its rows: `fresh` — a species not seen before, `record` — the largest yet.
   - `quest(t)`: the warmth of the water that still hides species — the skipper's reason to go north or south. */
const LOG = {
  KEY: 'fishy.log.v1',
  EVERY: 30, // s between two notes of her place
  FULL: 0.06, // of a month to either side of a full moon that is still one
  DAWN: 1.25, // h to either side of sunrise
  NIGHT: 0.6, // how dark (`SKYB.night`) a storm is to be one by night
  d: null,
  t: 0,
  lull: 0, // s she has lain so now

  blank: () => ({
    v: 1,
    seed: WORLD.SEED,
    began: Date.now(),
    hauls: 0,
    kg: 0,
    hold: 0,
    cargo: {},
    landings: 0,
    landed: 0,
    kinds: {},
    at: null,
    bound: null, // the grounds the skipper is bound for: [x, z]
    // (what the awards ask about, js/awards.js: the largest haul, the deepest, how many by night, at dawn, under a full
    // moon, in which waters, the harbours landed at, how far she has sailed — m)
    big: 0,
    deep: 0,
    nights: 0,
    dawns: 0,
    moons: 0,
    waters: {},
    ports: {},
    sailed: 0,
    still: 0, // s: the longest she lay with her engine stopped by the user's order
    stormy: 0, // s in a storm, under an aurora, in a glowing sea; in a storm by night
    nightstorm: 0,
    aurora: 0,
    glow: 0,
    met: {}, // what she has come by at sea (an id of MEET.KINDS) → how many times
    fest: {}, // s at sea in a feast's days, the page in sight (an id of AWARDS.FESTS)
    awards: {}, // id → when
    look: null,
  }),
  read() {
    let o = null;
    try {
      o = JSON.parse(localStorage.getItem(this.KEY) || 'null');
    } catch (e) {
      /* no storage, or not a record */
    }
    const d = this.blank(),
      num = v => (Number.isFinite(v) && v >= 0 ? v : 0);
    if (!o || o.v !== 1) {
      d.look = AWARDS.look(null, d);
      return d;
    }
    d.began = num(o.began) || d.began;
    d.hauls = Math.floor(num(o.hauls));
    d.kg = num(o.kg);
    d.hold = num(o.hold);
    d.landings = Math.floor(num(o.landings));
    d.landed = num(o.landed);
    for (const k of FISH.KINDS) if (o.cargo && num(o.cargo[k.id]) > 0) d.cargo[k.id] = num(o.cargo[k.id]);
    for (const k of FISH.KINDS) {
      const q = o.kinds && o.kinds[k.id];
      if (!q || !(num(q.n) > 0)) continue;
      d.kinds[k.id] = {
        n: Math.floor(num(q.n)),
        kg: num(q.kg),
        best: Math.min(num(q.best), k.kg[1]),
        first: num(q.first),
        water: String(q.water || '').slice(0, 40),
      };
    }
    for (const k of ['big', 'deep', 'sailed', 'still', 'stormy', 'aurora', 'glow', 'nightstorm']) d[k] = num(o[k]);
    for (const k of ['nights', 'dawns', 'moons']) d[k] = Math.floor(num(o[k]));
    for (const z of WORLD.ZONES)
      if (o.waters && num(o.waters[z.name]) > 0) d.waters[z.name] = Math.floor(o.waters[z.name]);
    for (const id of Object.keys(o.ports || {}).slice(0, 500))
      if (num(o.ports[id]) > 0) d.ports[id.slice(0, 40)] = Math.floor(o.ports[id]);
    for (const id of MEET.KINDS) if (o.met && num(o.met[id]) > 0) d.met[id] = Math.floor(o.met[id]);
    for (const f of AWARDS.FESTS) if (o.fest && num(o.fest[f.id]) > 0) d.fest[f.id] = num(o.fest[f.id]);
    for (const q of AWARDS.LIST) if (o.awards && num(o.awards[q.id]) > 0) d.awards[q.id] = o.awards[q.id];
    d.look = AWARDS.look(o.look, d);
    const a = o.at,
      g = o.bound;
    if (o.seed === WORLD.SEED && Array.isArray(g) && g.length === 2 && g.every(Number.isFinite)) d.bound = g;
    // (a place in another world is no place in this one)
    if (o.seed === WORLD.SEED && Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) d.at = a;
    return d;
  },
  init() {
    this.d = this.read();
    addEventListener('pagehide', () => this.save());
    // (a code loaded by another page of this browser, or on another monitor: this one starts again with it, and does
    // not write its own log back over it)
    addEventListener('storage', e => {
      if (e.key !== SAVE.KEY || e.newValue === e.oldValue || this.frozen) return;
      this.frozen = true;
      location.reload();
    });
  },
  frozen: false, // a code was loaded: the page, going, does not write its own log back over it (js/log.js, SAVE)
  save() {
    if (this.frozen) return;
    // (in a harbour's hands she is noted at the end of its fairway: she is started in open water)
    const b = PORT.holds() ? PORT.p.way.out.at(-1) : [ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z];
    this.d.at = [b[0], b[1], SHIP.hdg].map(v => Math.round(v * 100) / 100);
    this.d.bound = HELM.bound ? [Math.round(HELM.bound.x), Math.round(HELM.bound.z)] : null;
    this.d.seed = WORLD.SEED;
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.d));
    } catch (e) {
      /* no storage: kept while the page lives */
    }
  },
  date: () => new Date(), // (a test gives another day)
  tick(dt) {
    this.d.sailed += Math.max(0, SHIP.v) * dt;
    this.lull = HELM.eng && HELM.eng.k === 0 && !PORT.holds() ? this.lull + dt : 0;
    this.d.still = Math.max(this.d.still, this.lull);
    if (WEATHER.now.storm > 0.6) {
      this.d.stormy += dt;
      if (SKYB.night > this.NIGHT) this.d.nightstorm += dt;
    }
    if (WEATHER.aurora > 0.45) this.d.aurora += dt;
    if (WEATHER.glow > 0.45) this.d.glow += dt;
    // (a feast is kept with somebody to see it, as what is met at sea)
    if (!AWAY.on) {
      const t = this.date(),
        f = AWARDS.fest(t.getMonth() + 1, t.getDate());
      if (f) this.d.fest[f] = (this.d.fest[f] || 0) + dt;
    }
    if ((this.t += dt) < this.EVERY) return;
    this.t = 0;
    this.save();
  },
  /* where she was, if she may be there still: [x, z, heading] */
  place() {
    const a = this.d.at;
    return a && WORLD.clear(a[0], a[1], HELM.SAFE + 2) ? a : null;
  },
  has(id) {
    return this.d.kinds[id] || null;
  },
  found() {
    return Object.keys(this.d.kinds).length;
  },
  take(h) {
    const d = this.d,
      water = WORLD.zone(WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z)).name;
    d.hauls++;
    d.kg += h.kg;
    if (h.kg > 0) {
      const hour = sceneHour(T);
      d.big = Math.max(d.big, h.kg);
      d.deep = Math.max(d.deep, WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z));
      d.waters[water] = (d.waters[water] || 0) + 1;
      if (SKYB.night > 0.6) {
        d.nights++;
        if (Math.abs(SKY.phase - 0.5) < this.FULL) d.moons++;
      }
      if (Math.abs(hour - SUNRISE) < this.DAWN) d.dawns++;
    }
    for (const r of h.rows) {
      const was = d.kinds[r.kind.id];
      r.fresh = !was;
      r.record = !!was && r.best > was.best;
      const q = was || (d.kinds[r.kind.id] = { n: 0, kg: 0, best: 0, first: Date.now(), water });
      q.n += r.n;
      q.kg += r.kg;
      q.best = Math.max(q.best, r.best);
      d.cargo[r.kind.id] = (d.cargo[r.kind.id] || 0) + r.kg;
    }
    this.save();
  },
  /* so many kilos landed at a harbour (its island's id); `left`: the part of the hold that stayed in it */
  land(kg, left, port) {
    const d = this.d;
    d.landings++;
    d.landed += kg;
    if (port) d.ports[port] = (d.ports[port] || 0) + 1;
    for (const id in d.cargo)
      if (left > 0) d.cargo[id] *= left;
      else delete d.cargo[id];
    d.hold *= left;
    this.save();
  },
  /* the warmth to make for from water of the warmth t: where the species not yet found live — the commoner and the
     nearer, the sooner; null: nothing is missing, or it is here */
  quest(t) {
    let best = 0,
      want = null;
    for (const k of FISH.KINDS) {
      if (this.d.kinds[k.id]) continue;
      // (well inside its water, not on the edge of it)
      const in0 = k.t[0] <= -1 ? -1 : k.t[0] + 0.08,
        in1 = k.t[1] >= 1 ? 1 : k.t[1] - 0.08,
        to = clamp(t, in0, in1),
        v = k.w / (1 + 4 * Math.abs(to - t));
      if (v > best) {
        best = v;
        want = to;
      }
    }
    return want === null || Math.abs(want - t) < 0.02 ? null : want;
  },
};

/* ===== The log moved by a code (stage 15; the user, 2026-12-20: a code, no QR) =====
   The whole log as one line: its JSON squeezed (`deflate-raw`, where the browser has it) and written in the letters of
   an address (base64url), behind a head that says how. Copied from the yard's awards (js/yard.js), put in by the
   browser's drawer (js/settings.js) or by Wallpaper Engine's property `savecode` — there loaded once (`fishy.code`:
   the last code loaded, so a property given again starts nothing). A code loaded is written over this log (the log it
   replaces kept in `fishy.log.before`) and the page starts again with it; what is read is checked as any log is
   (`LOG.read`). */
const SAVE = {
  HEAD: ['FISHY0-', 'FISHY1-'], // plain, squeezed
  KEY: 'fishy.code',
  BEFORE: 'fishy.log.before',
  LONG: 65536, // letters a code may have at most (a full book is some 3000)
  MOST: 1 << 20, // bytes a code may open into at most (a full book's log is some 8000): no code is a bomb
  CHUNK: 0x8000, // bytes given to one String.fromCharCode (its arguments are limited)
  /* bytes through a (de)compression stream, at most `most` of them out */
  async squeeze(bytes, how, most = Infinity) {
    const r = new Blob([bytes]).stream().pipeThrough(new how('deflate-raw')).getReader(),
      parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      if ((n += value.length) > most) {
        r.cancel().catch(() => {});
        throw new Error('too long');
      }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    n = 0;
    for (const p of parts) out.set(p, (n += p.length) - p.length);
    return out;
  },
  async code() {
    LOG.save();
    const bytes = new TextEncoder().encode(JSON.stringify(LOG.d));
    let z = bytes;
    try {
      if (window.CompressionStream) z = await this.squeeze(bytes, CompressionStream);
    } catch (e) {
      // (a browser whose stream has no `deflate-raw`: the plain code)
      z = bytes;
    }
    return this.HEAD[z === bytes ? 0 : 1] + this.b64(z);
  },
  /* the code in what was put in (spaces, line breaks, quotes or words round it), or null */
  pick(text) {
    const m = String(text || '')
      .replace(/[\s\u200b-\u200d\ufeff]+/g, '')
      .match(/FISHY[01]-[A-Za-z0-9_-]+/);
    return m && m[0].length <= this.LONG ? m[0] : null;
  },
  /* a code → the log in it, or null */
  async read(code) {
    try {
      const c = this.pick(code);
      if (!c) return null;
      const raw = this.unb64(c.slice(this.HEAD[0].length)),
        bytes = c[5] === '1' ? await this.squeeze(raw, DecompressionStream, this.MOST) : raw,
        o = bytes.length <= this.MOST && JSON.parse(new TextDecoder().decode(bytes));
      return o && typeof o === 'object' && o.v === 1 ? o : null;
    } catch (e) {
      return null;
    }
  },
  /* a code put in: written over this log, and the page started again with it; false: it was no code */
  async load(code) {
    const o = await this.read(code);
    if (!o) return false;
    try {
      const was = localStorage.getItem(LOG.KEY);
      if (was) localStorage.setItem(this.BEFORE, was);
      localStorage.setItem(LOG.KEY, JSON.stringify(o));
      localStorage.setItem(this.KEY, this.pick(code));
    } catch (e) {
      return false;
    }
    LOG.frozen = true;
    location.reload();
    return true;
  },
  /* Wallpaper Engine's property: a code there is loaded, once */
  offer(code) {
    const c = this.pick(code);
    if (!c || !LOG.d) return;
    let last = null;
    try {
      last = localStorage.getItem(this.KEY);
    } catch (e) {
      /* no storage: nothing could be kept of it either */
      return;
    }
    if (last !== c) this.load(c);
  },
  /* the code to the clipboard (in Wallpaper Engine too, where no key reaches the page): true if it went */
  async copy() {
    const code = this.code();
    code.catch(() => {});
    // (the code given as a promise, so the click still counts while it is made: Safari's way, Chromium's too)
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        const blob = code.then(c => new Blob([c], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
        return true;
      }
    } catch (e) {
      /* the next way */
    }
    let c;
    try {
      c = await code;
      await navigator.clipboard.writeText(c);
      return true;
    } catch (e) {
      if (!c) return false;
    }
    // (the old way: a field out of sight selected and copied; read-only, so a telephone shows no keyboard)
    const t = Object.assign(document.createElement('textarea'), { value: c, readOnly: true });
    t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    t.remove();
    return ok;
  },
  b64(u) {
    let s = '';
    for (let i = 0; i < u.length; i += this.CHUNK) s += String.fromCharCode(...u.subarray(i, i + this.CHUNK));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  unb64: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
};
