'use strict';
/* ===== What is heard: the sea, the weather, the gulls, her bow — and shanties =====
   **A browser only** (`allowed`): in Wallpaper Engine the music is the user's own, and a desktop that hisses is not asked
   for. `?sound=1` / `?sound=0` is an order. After Earth Fleet's js/music.js, whose lessons it keeps:
   - The files are scripts (assets/audio/<name>.mp3.js = AUDIODATA(name, mime, base64)): a page opened from the disk may
     load a script but may not read a sound file. What there is: assets/audio/tracks.js.
   - **Nothing is asked for until it is to be heard**, not even the list; **a file that is not there is no error**: it is
     crossed off. With none at all `state` is 'none' and the drawer says so (a copy without assets/audio).
   - A browser lets a page sound only after a click: until then it waits. A page that is hidden is silent, and goes on
     from where it stopped.

   **Every sound has its cause in the picture**, and none is a recording of a whole scene:
   - the beds (`levels`): the sea, which gives way to a storm's as the weather's sea rises; rain as it rains; the water
     along her side by her way; surf near a coast; a colony of seals and gulls, faint, near icebergs;
   - her engine (`engine`): its revolutions and its load are those the red hand of the telegraph shows; stopped, it is
     silent; the trawl's winch (`winch`): while it turns, hauling or paying out, and not a moment longer;
   - the bow (`bow`): called by js/ship.js at the very moment she comes down on a sea and throws it up, as hard as that;
   - her bell (`bell`): two strokes as an order of where to go is taken (js/helm.js, js/port.js), two lower ones as she
     is handed back to the skipper (js/hud.js); the engine telegraph's gong as its lever is put over (`HELM.setEngine`);
   - thunder (`thunder`): after its own lightning, later and duller the further off it was;
   - gulls (`cries`): a bird that is there cries from where it is.

   **The music** goes by the situation (`situation`: the hour, fog, a storm, the harbour, a haul), a pause between two
   tracks in which there is only the sea. **It moves the world as any music does** (`feed`): the page's analyzer hears it,
   so the swell and the gulls answer what is really playing; the synthetic beat a silent page has is put off meanwhile. */
const AUDIO_WAIT = {},
  SOUND_V = (/[?&]v=(\d+)/.exec((document.currentScript && document.currentScript.src) || '') || [0, 1])[1];
function AUDIODATA(name, mime, b64) {
  const take = AUDIO_WAIT[name];
  if (!take) return;
  delete AUDIO_WAIT[name];
  const s = atob(b64),
    u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  take(new Blob([u], { type: mime }));
}
const SOUND = {
  DIR: 'assets/audio/',
  KEY: 'fishy.sound', // what differs from `DEF`
  DEF: { music: true, musicVol: 70, sea: true, seaVol: 60, works: true, worksVol: 70 },
  set: {},
  state: 'idle', // 'idle' → 'asking' → 'ready' | 'none' (nothing to play)
  theirs: '', // the user's own: 'file' (our music is silent), 'mic' (all of it: the microphone would hear us)
  ctx: null,
  locked: false,
  told: null, // the drawer: told when what is playing, or what there is, has changed
  bad: new Set(), // files that were not there

  heard: null,
  RATE: 32000, // Hz the loops and the single sounds are kept at once decoded (there is nothing above 16 kHz in a sea)
  /* each bed's loudest, as a gain (the files are all as loud) */
  BED: { sea: 0.75, storm: 1.2, rain: 0.34, hull: 0.73, shore: 0.42, ice: 0.3, engine: 1.27, winch: 1.39 },
  WORKS: ['engine', 'winch'], // … the beds that are her machinery: a switch and a volume of their own
  EASE: 1.6, // s a bed takes to rise and to go
  QUICK: { winch: 0.3 }, // … one that is switched
  /* how fast a bed is played (1: as it was made): [the engine ticking over, full ahead] */
  REVS: [0.74, 1.06],
  IDLE: 0.5, // of the engine's loudness is there when it ticks over
  /* the winch by the trawl's phase: [how hard it works, how fast it turns] */
  WINCH: { shoot: [0.75, 1.1], haul: [1, 0.94], lift: [0.9, 0.86], stow: [0.5, 1.04] },
  pace: { engine: 1, winch: 1 },
  REST: 120, // s a bed nobody has heard for is let go (a minute of it is 18 MB)
  SHORE: [80, 750], // m off the coast: all of the surf, none of it
  ICE: [100, 800],
  beds: {},
  sheets: {},
  off: { shore: 1e9, ice: 1e9 }, // m to the nearest coast and berg
  lookT: 0,
  cryT: 3,
  lastHit: -1,
  BELL: [0.3, 0.36, 0.45], // how loud: an order, she is handed back, the telegraph
  RUNG: 1.5, // s a stroke waits for its file (the first order may be the click that lets the page sound), then is let go
  bellT: -1e9,
  bellN: 0,
  BOW: 0.735, // how loud her bow is on a sea (the user: a third less than it was)
  /* thunder is heard this many m off a second after its flash: three times as fast as it is, or nobody would put the two
     together (a real strike here would be heard ten seconds later, when the next one flashes) */
  BANG: 1100,

  /* ---- the music ---- */
  PAUSE: [7, 22], // s of the sea alone between two tracks
  SHORT: [1, 4], // … in a storm and in harbour
  FADE: 5, // s a track takes to go when something else begins
  HAULS: 900, // s from one haul's music to the next: she hauls every ten minutes, and there are but two of them
  /* these do not wait for the track that is playing to end */
  AT_ONCE: ['storm', 'harbour', 'quay', 'haul'],
  /* a situation that lasts for hours with few tracks of its own has every n-th from another */
  MIX: { morning: [2, 'day'], evening: [3, 'night'] },
  mood: null,
  now: null, // what is playing: { f, el, src, an, g, vol, to }
  going: [], // fading out
  bags: {},
  turn: 0,
  wait: 1.5,
  haulT: -1e9,
  clock: 0,

  get allowed() {
    if (QS.has('sound')) return QS.get('sound') !== '0';
    return !CFG.we && !navigator.webdriver;
  },
  /* something may be heard now */
  get live() {
    return !!this.ctx && !this.locked && this.state === 'ready' && (this.set.music || this.set.sea || this.set.works);
  },

  init() {
    Object.assign(this.set, this.DEF);
    try {
      const o = JSON.parse(localStorage.getItem(this.KEY)) || {};
      for (const k in this.DEF) if (typeof o[k] === typeof this.DEF[k]) this.set[k] = o[k];
    } catch (e) {
      /* no storage, or nonsense in it: as it comes */
    }
    for (const k of ['musicVol', 'seaVol', 'worksVol']) this.set[k] = clamp(+this.set[k] || 0, 0, 100);
    this.tell(); // (the drawer was made before)
    if (!this.allowed) return;
    // (a touch is a click to the browser only when the finger is lifted)
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
      addEventListener(e, () => this.unlock(), { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => this.shown());
    let last = performance.now();
    setInterval(() => {
      const t = performance.now(),
        dt = Math.min(0.5, (t - last) / 1000);
      last = t;
      if (shadersReady) this.tick(dt);
    }, 33);
  },
  /* from the drawer */
  change(k, v) {
    this.set[k] = v;
    const o = {};
    for (const i in this.DEF) if (this.set[i] !== this.DEF[i]) o[i] = this.set[i];
    try {
      localStorage.setItem(this.KEY, JSON.stringify(o));
    } catch (e) {
      /* no storage: for this page */
    }
  },
  unlock() {
    this.locked = false;
    if (!this.ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      const c = (this.ctx = new A()),
        // (a bow, a thunder and a track at once: held under full scale, never cut off at it)
        lim = c.createDynamicsCompressor();
      lim.threshold.value = -4;
      lim.knee.value = 3;
      lim.ratio.value = 18;
      lim.attack.value = 0.003;
      lim.release.value = 0.25;
      lim.connect(c.destination);
      this.out = lim;
      // (the sea and all that is in it; her machinery)
      for (const b of ['bus', 'hers']) {
        this[b] = c.createGain();
        this[b].gain.value = 0;
        this[b].connect(lim);
      }
    }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  },
  shown() {
    if (!this.ctx) return;
    const all = [this.now, ...this.going].filter(c => c && c.el);
    if (document.hidden) {
      for (const c of all) c.el.pause();
      this.ctx.suspend().catch(() => {});
    } else {
      this.ctx.resume().catch(() => {});
      for (const c of all) this.play(c);
    }
  },

  /* ---- the files ---- */
  script(src) {
    return new Promise(done => {
      const s = document.createElement('script'),
        end = ok => {
          s.remove();
          done(ok);
        };
      s.onload = () => end(true);
      s.onerror = () => end(false);
      s.src = src;
      document.head.append(s);
    });
  },
  ask() {
    this.state = 'asking';
    this.script(this.DIR + 'tracks.js?v=' + SOUND_V).then(() => {
      this.state = typeof AUDIO_FILES === 'object' ? 'ready' : 'none';
      this.tell();
    });
  },
  tell() {
    if (this.told) this.told();
  },
  /* a file as a blob, or null */
  load(name) {
    return new Promise(res => {
      AUDIO_WAIT[name] = res;
      this.script(this.DIR + name + '.js?v=' + AUDIO_V).then(() => {
        if (!AUDIO_WAIT[name]) return;
        delete AUDIO_WAIT[name];
        this.miss(name);
        res(null);
      });
    });
  },
  miss(name) {
    this.bad.add(name);
    const A = AUDIO_FILES,
      all = [...A.music, ...Object.values(A.beds), ...Object.values(A.sheets)];
    if (all.every(x => this.bad.has(x.f))) {
      this.state = 'none';
      this.tell();
    }
  },
  /* decoded, at `RATE`; null if it is not there or cannot be read */
  async buffer(name) {
    const b = await this.load(name);
    if (!b) return null;
    try {
      return await new OfflineAudioContext(2, 1, this.RATE).decodeAudioData(await b.arrayBuffer());
    } catch (e) {
      this.miss(name);
      return null;
    }
  },

  /* ---- what goes on and on ---- */
  levels() {
    const w = WEATHER.now,
      L = this._l,
      rough = smoothstep(0.1, 0.6, w.sea) * 0.5 * Math.PI,
      way = clamp(SHIP.v / SHIP.VMAX, 0, 1),
      // (the isometric view is from a hundred metres up)
      near = CFG.cam === 'iso' ? 0.7 : 1,
      B = this.BED;
    L.sea = B.sea * Math.cos(rough) * (0.8 + 0.5 * WIND.k) * (1 - 0.3 * w.fog);
    L.storm = B.storm * Math.sin(rough);
    L.rain = B.rain * Math.pow(w.rain, 0.6);
    L.hull = B.hull * near * Math.pow(way, 1.4) * (1 - 0.45 * Math.sin(rough));
    L.shore = B.shore * (1 - smoothstep(...this.SHORE, this.off.shore));
    L.ice =
      B.ice *
      (1 - smoothstep(...this.ICE, this.off.ice)) *
      (1 - 0.8 * SKYB.night) *
      (1 - smoothstep(0.1, 0.5, w.storm));
    L.engine = B.engine * near * this.engine();
    L.winch = B.winch * near * this.winch();
    return L;
  },
  /* how loud the engine is (0 … 1). It is shut down while she lies at her berth, and when the telegraph is at stop */
  engine() {
    const k = clamp(SHIP.thr, 0, 1),
      still = PORT.phase === 'land' || PORT.phase === 'rest' || (HELM.eng && HELM.eng.k === 0);
    this.pace.engine = lerp(...this.REVS, k);
    return still && k < 0.02 ? 0 : lerp(this.IDLE, 1, k);
  },
  /* … and the winch: it turns only while something is wound */
  winch() {
    const R = TRAWL,
      w = this.WINCH[R.phase],
      // (the bag hangs, waiting to be opened; it is on the deck)
      done = (R.phase === 'lift' || R.phase === 'stow') && R.t >= R.TIME[R.phase];
    // (it runs down as it stops)
    this.pace.winch = w && !done ? w[1] : 0.6;
    return w && !done ? w[0] : 0;
  },
  _l: {},
  /* how far off the nearest coast and the nearest berg are */
  look(dt) {
    if ((this.lookT -= dt) > 0) return;
    this.lookT = 1;
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      near = (R, what, r) =>
        WORLD.near(x, z, R, what).reduce((m, f) => Math.min(m, Math.hypot(f.x - x, f.z - z) - r(f)), 1e9);
    this.off.shore = near(4500, 'sights', f => (f.kind === 'rig' ? -1e6 : f.R || 0));
    this.off.ice = near(this.ICE[1] + 200, 'bergs', f => f.r);
  },
  bed(k, want, dt) {
    const d = AUDIO_FILES.beds[k],
      b = this.beds[k] || (this.beds[k] = { buf: null, asked: false, src: null, g: null, v: 0, idle: 0 });
    if (!d || this.bad.has(d.f)) return;
    if (want > 0.004) {
      b.idle = 0;
      if (!b.buf) {
        if (!b.asked) {
          b.asked = true;
          this.buffer(d.f).then(x => {
            b.buf = x;
            b.asked = false;
          });
        }
        return;
      }
      if (!b.src) {
        b.g = this.ctx.createGain();
        b.g.gain.value = b.v = 0;
        b.g.connect(this.WORKS.includes(k) ? this.hers : this.bus);
        b.src = this.ctx.createBufferSource();
        b.src.buffer = b.buf;
        b.src.loop = true;
        [b.src.loopStart, b.src.loopEnd] = d.loop;
        if (this.pace[k]) b.src.playbackRate.value = this.pace[k];
        b.src.connect(b.g);
        b.src.start(0, d.loop[0] + Math.random() * (d.loop[1] - d.loop[0]));
      }
    } else b.idle += dt;
    if (b.src) {
      const ease = this.QUICK[k] || this.EASE;
      b.v += (want - b.v) * (1 - Math.exp(-dt / ease));
      if (this.pace[k]) b.src.playbackRate.setTargetAtTime(this.pace[k], this.ctx.currentTime, 0.35);
      b.g.gain.setTargetAtTime(b.v, this.ctx.currentTime, 0.04);
      if (b.idle > 15) {
        b.src.stop();
        b.src.disconnect();
        b.g.disconnect();
        b.src = b.g = null;
      }
    }
    if (b.idle > this.REST) b.buf = null;
  },

  /* ---- single sounds ---- */
  sheet(k) {
    const d = AUDIO_FILES.sheets[k],
      s = this.sheets[k] || (this.sheets[k] = { buf: null, asked: false });
    if (d && !s.buf && !s.asked && !this.bad.has(d.f)) {
      s.asked = true;
      this.buffer(d.f).then(x => (s.buf = x));
    }
    return s.buf ? d : null;
  },
  /* one of a sheet's: { gain, rate, pan (−1 … 1), low (Hz: what is above it is lost on the way), late (s), bus } */
  one(k, i, { gain = 1, rate = 1, pan = 0, low = 0, late = 0, bus = this.bus } = {}) {
    const d = this.sheet(k);
    if (!d || !(gain > 0)) return false;
    const c = this.ctx,
      at = c.currentTime + late,
      [from, len] = d.slots[i],
      src = c.createBufferSource(),
      g = c.createGain();
    src.buffer = this.sheets[k].buf;
    src.playbackRate.value = rate;
    g.gain.value = gain;
    const row = [src, g];
    if (low) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = low;
      f.Q.value = 0.3;
      row.push(f);
    }
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      row.push(p);
    }
    row.push(bus);
    for (let n = 0; n < row.length - 1; n++) row[n].connect(row[n + 1]);
    // (the sheet's sounds have a quarter of a second of nothing between them)
    src.start(at, from - 0.02, len + 0.1);
    src.onended = () => row.slice(0, -1).forEach(n => n.disconnect());
    this.heard = { k, i, gain, late }; // (the last one: to look at)
    return true;
  },
  get sounding() {
    return (
      this.live && this.set.sea && this.theirs !== 'mic' && !document.hidden && !AWAY.on && this.ctx.state === 'running'
    );
  },
  /* an order was given — 0 where to go, 1 she is the skipper's again, 2 the engine's: it is answered (`tick` rings it) */
  bell(n) {
    this.bellT = this.clock;
    this.bellN = n;
  },
  /* she came down on a sea, so hard (0 … 1) */
  bow(k) {
    if (!this.sounding) return;
    const d = this.sheet('bow');
    if (!d) return;
    let j = 0;
    for (let i = 1; i < d.k.length; i++) if (Math.abs(d.k[i] - k) < Math.abs(d.k[j] - k)) j = i;
    let i = j * d.per + randi(0, d.per - 1);
    if (i === this.lastHit) i = j * d.per + ((i + 1) % d.per);
    this.lastHit = i;
    const loud = x => 0.05 + 0.075 * x;
    this.one('bow', i, {
      gain: (this.BOW * loud(k) * (CFG.cam === 'iso' ? 0.7 : 1)) / loud(d.k[j]),
      rate: rand(0.93, 1.07),
      pan: rand(-0.15, 0.15),
    });
  },
  /* lightning struck `far` m off at the bearing `az` (radians), so strong a storm */
  thunder(far, az, k) {
    if (!this.sounding) return;
    const d = this.sheet('thunder'),
      [a, b] = WEATHER.FAR,
      u = clamp((far - a) / (b - a), 0, 1);
    if (!d) return;
    this.one('thunder', randi(0, d.slots.length - 1), {
      gain: lerp(1, 0.55, u) * lerp(0.6, 1, k),
      rate: rand(0.85, 1.05) * lerp(1.04, 0.92, u),
      pan: 0.6 * Math.sin(az - CAM.az * DEG),
      low: lerp(7000, 1500, u),
      late: far / this.BANG,
    });
  },
  /* the gulls that are there: the more of them, the more is cried, each from where it flies */
  cries(dt) {
    const up = LIFE.birds.filter(b => b.on),
      n = up.length;
    if (!n) return;
    this.cryT -= dt * (0.25 + 0.09 * n + 1.2 * TRAWL.smell * (n > 6 ? 1 : 0));
    if (this.cryT > 0) return;
    this.cryT = rand(2, 7);
    // (one of three, the nearest: those over her are heard oftener than those over a shoal half a kilometre off)
    const iso = CFG.cam === 'iso',
      e = iso ? CAM.tgt : CAM.view.position,
      b = [0, 1, 2]
        .map(() => up[randi(0, up.length - 1)])
        .sort((p, q) => p.p.distanceToSquared(e) - q.p.distanceToSquared(e))[0],
      d = this.sheet('gulls');
    if (!b || !d) return;
    const dx = b.p.x - e.x,
      dz = b.p.z - e.z,
      far = Math.hypot(dx, dz, iso ? 60 : b.p.y - e.y),
      flock = n > 8 && Math.random() < 0.35,
      i = flock ? randi(d.near, d.slots.length - 1) : randi(0, d.near - 1),
      az = (iso ? CAM.ISO_AZ : CAM.az) * DEG;
    this.one('gulls', i, {
      gain: (flock ? 0.2 : 0.34) * clamp(45 / far, 0.12, 1) * rand(0.7, 1),
      rate: rand(0.92, 1.1),
      // (how far to the right of the way the view looks it is)
      pan: (0.7 * (dx * Math.cos(az) + dz * Math.sin(az))) / Math.max(20, Math.hypot(dx, dz)),
      low: clamp(700000 / far, 2200, 12000),
    });
  },

  /* ---- the music ---- */
  situation() {
    const w = WEATHER.now,
      m = this.mood,
      night = SKYB.night > 0.55,
      hour = sceneHour(T);
    if (w.storm > (m === 'storm' ? 0.15 : 0.45)) return 'storm';
    if (PORT.holds() && PORT.phase !== 'out') return night ? 'quay' : 'harbour';
    if (
      (TRAWL.phase === 'haul' || TRAWL.phase === 'lift' || TRAWL.phase === 'spill') &&
      (m === 'haul' || this.clock - this.haulT > this.HAULS)
    )
      return 'haul';
    if (w.fog > (m === 'fog' ? 0.25 : 0.5)) return 'fog';
    if (night) return 'night';
    return hour < 9.5 ? 'morning' : hour < 17 ? 'day' : 'evening';
  },
  list(mood) {
    return AUDIO_FILES.music.filter(f => f.on.includes(mood) && !this.bad.has(f.f));
  },
  /* the next of a situation's: every one once, in an order shuffled anew, before any is heard again; never the same twice
     running */
  pick(mood) {
    const mix = this.MIX[mood];
    if (mix && ++this.turn % mix[0] === 0 && this.list(mix[1]).length) mood = mix[1];
    const l = this.list(mood);
    if (!l.length) return null;
    let bag = (this.bags[mood] || []).filter(f => l.includes(f));
    if (!bag.length) {
      bag = [...l];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = randi(0, i);
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    if (bag.length > 1 && bag[bag.length - 1] === this.last) bag.unshift(bag.pop());
    this.last = bag.pop();
    this.bags[mood] = bag;
    return this.last;
  },
  start(f) {
    const c = (this.now = { f, el: null, vol: 1, to: 1, off: false });
    this.load(f.f).then(blob => {
      if (c.off) return;
      if (!blob) {
        if (this.now === c) this.now = null;
        return;
      }
      const el = (c.el = new Audio());
      c.url = URL.createObjectURL(blob);
      c.src = this.ctx.createMediaElementSource(el);
      // (heard by the world before its loudness is set: how loud the user likes it is not how lively the sea is)
      c.an = this.ctx.createAnalyser();
      c.an.fftSize = 2048;
      c.an.smoothingTimeConstant = 0.5;
      c.g = this.ctx.createGain();
      c.g.gain.value = 0;
      c.src.connect(c.an);
      c.an.connect(c.g);
      c.g.connect(this.out);
      el.onended = () => this.drop(c);
      el.onerror = () => {
        this.miss(f.f);
        this.drop(c);
      };
      el.src = c.url;
      if (!document.hidden) this.play(c);
      this.tell();
    });
  },
  play(c) {
    c.el.play().catch(e => {
      const n = e && e.name;
      if (n === 'AbortError') return; // paused before it had begun: the page was hidden
      if (n === 'NotAllowedError') this.locked = true;
      else if (n === 'NotSupportedError') this.miss(c.f.f);
      this.drop(c);
    });
  },
  /* out with what is playing, over so many s */
  stop(fade) {
    const c = this.now;
    if (!c) return;
    this.now = null;
    c.off = true;
    if (!c.el) return;
    c.to = 0;
    c.rate = 1 / Math.max(0.05, fade);
    this.going.push(c);
    this.tell();
  },
  drop(c) {
    c.off = true;
    if (c.el) {
      c.el.onended = c.el.onerror = null;
      c.el.pause();
      c.el.removeAttribute('src');
      for (const n of [c.src, c.an, c.g]) n.disconnect();
      URL.revokeObjectURL(c.url);
      c.el = null;
    }
    if (this.now === c) this.now = null;
    this.going = this.going.filter(x => x !== c);
    this.tell();
  },
  /* the drawer's button */
  next() {
    this.stop(1.2);
    this.wait = 0.8;
  },
  music(dt) {
    const on = this.live && this.set.music && !this.theirs;
    if (!on) this.stop(1);
    else {
      const m = this.situation();
      if (m !== this.mood) {
        this.mood = m;
        if (m === 'haul') this.haulT = this.clock;
        if (this.AT_ONCE.includes(m) && !(this.now && this.now.f.on.includes(m))) {
          this.wait = Math.min(this.wait, this.now ? this.FADE * 0.6 : 0.5);
          this.stop(this.FADE);
        }
      }
      if (!this.now && (this.wait -= dt) <= 0) {
        const f = this.pick(m);
        this.wait = rand(...(this.AT_ONCE.includes(m) ? this.SHORT : this.PAUSE)); // for the one after
        if (f) this.start(f);
      }
    }
    const V = this.set.musicVol / 100;
    for (const c of [this.now, ...this.going]) {
      if (!c || !c.el) continue;
      if (c.to < c.vol) c.vol = Math.max(0, c.vol - dt * c.rate);
      const v = V * (c.f.loud || 1);
      c.g.gain.setTargetAtTime(v * Math.sin((c.vol * Math.PI) / 2), this.ctx.currentTime, 0.03);
      if (c.vol <= 0) this.drop(c);
    }
    // (between two tracks the analyzer hears a silence, not nothing)
    if (this.now && this.now.el && !this.now.el.paused) this.feed(this.now.an);
    else if (on) window.onAudio(this._0 || (this._0 = new Array(128).fill(0)));
  },
  /* the music as the 128 values Wallpaper Engine would give (as WebAudioSource of js/audio.js does it for a file) */
  feed(an) {
    const F = this._f || (this._f = new Float32Array(an.frequencyBinCount)),
      A = this._a || (this._a = new Array(128)),
      hz = this.ctx.sampleRate / an.fftSize;
    an.getFloatFrequencyData(F);
    for (let b = 0; b < 64; b++) {
      const lo = Math.floor((30 * Math.pow(16000 / 30, b / 64)) / hz),
        hi = Math.max(lo + 1, Math.ceil((30 * Math.pow(16000 / 30, (b + 1) / 64)) / hz));
      let s = 0;
      for (let k = lo; k < hi; k++) s += Math.pow(10, F[k] / 20);
      const v = clamp((20 * Math.log10(s / (hi - lo) + 1e-9) + 75) / 60, 0, 1);
      A[b] = A[b + 64] = v * v;
    }
    window.onAudio(A);
  },
  /* the synthetic beat of a page nothing plays on: not while something of ours is heard */
  demo(arr) {
    if (!this.live || this.theirs) window.onAudio(arr);
  },

  tick(dt) {
    this.clock += dt;
    if (document.hidden || !this.ctx) return;
    if (this.state === 'idle' && (this.set.music || this.set.sea || this.set.works)) this.ask();
    if (this.state !== 'ready') return;
    // (put to sleep by the system: a call, another device)
    if (this.ctx.state !== 'running' && !this.locked && (this.wakeT = (this.wakeT || 0) - dt) < 0) {
      this.wakeT = 2;
      this.ctx.resume().catch(() => {});
    }
    this.music(dt);
    const may = this.live && this.theirs !== 'mic',
      on = may && this.set.sea,
      works = may && this.set.works;
    this.bus.gain.setTargetAtTime(on ? this.set.seaVol / 100 : 0, this.ctx.currentTime, 0.1);
    this.hers.gain.setTargetAtTime(works ? this.set.worksVol / 100 : 0, this.ctx.currentTime, 0.1);
    if (on) {
      this.look(dt);
      this.sheet('bow');
      // (her bell is wanted at once when it is: a click may be the first thing the page hears)
      this.sheet('bell');
      if (WEATHER.now.storm > 0.02) this.sheet('thunder');
      this.cries(dt);
    }
    if (works && this.sheet('bell') && this.clock - this.bellT < this.RUNG) {
      this.bellT = -1e9;
      this.one('bell', this.bellN, { gain: this.BELL[this.bellN], bus: this.hers });
    }
    const L = this.levels();
    for (const k in this.BED) this.bed(k, (this.WORKS.includes(k) ? works : on) ? L[k] : 0, dt);
  },
};
