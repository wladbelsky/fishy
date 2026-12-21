'use strict';
/* ===== Calling at a harbour =====
   When her hold is nearly full the skipper makes for the nearest harbour, or she is sent there by a click on the little
   anchor of the compass (js/hud.js). `phase`:
     steam   to the sea buoy, round whatever island lies between (`course`); any order takes her off it
     in      along the fairway: the harbour's pilot has her now (berthing is never the user's: it would be a chore)
     moor    the last metre, her lines ashore
     land    the crane swings the catch out of her hold, tub by tub; the board on the pier is chalked up (`BOARD`)
     rest    a while alongside
     cast    the lines let go
     out     the other way round to the open sea; then she is whoever's she was
   An order given while the pilot has her is kept: alongside she casts off at once, on the way in she goes straight
   through and out; its time does not run meanwhile. `SHIP` is sailed by `SHIP.want` as ever, but for the engine going
   astern to stop her and the lines that hold her at the berth. */
const PORT = {
  LOST: 240, // s she may be no nearer to the buoy than she was: then it is given another way
  SHUN: 7200, // s a harbour she could not come to is left alone
  FULL: 0.8, // of the hold: the skipper makes for a harbour
  REACH: 20000, // m: a harbour further than this is not thought of
  BUOY: 55, // m: so near the fairway's first point the pilot takes over
  AHEAD: 24, // m along the fairway the pilot steers for
  SLOW: 0.04, // m/s²: how she loses her way towards the berth
  ASTERN: 0.16, // m/s²: … and how hard the engine can stop her
  FAST: [2.5, 3], // m/s: at most on the way in, on the way out
  TUBS: 16, // the most the crane makes of a hold
  TUB: 260, // kg: the least in one
  CYCLE: 11, // s a tub
  TIME: { moor: 9, rest: 18, cast: 5 },
  REST: [60, 140], // s at sea before he looks for fish again
  VIEW: 66, // degrees off her bow the view looks while she lies there: at the village
  phase: null,
  t: 0,
  p: null, // the harbour (js/world.js)
  was: null, // the one she was at last: its crane stands until she is well off
  asked: false, // by the user
  through: false, // an order is waiting: she does not stop
  tub: 0, // kg in the tub in the air
  n: 0, // tubs landed
  per: 0,
  full: 0, // kg she came with
  left: 0,
  line: 0, // how far her lines are made fast
  tryT: 0,
  seek: null, // the harbours still to be looked at: { list, job }
  near: null, // the nearest known: for the compass
  nearT: 0,
  best: null, // { d, t }: the nearest she has come to the buoy, and when
  shun: new Map(), // harbours she could not come to: island id → until
  side: {}, // island id → the side she goes round it
  look: null, // where `course` sends her, world
  lookT: 0,

  /* the pilot has her */
  holds() {
    return !!this.phase && this.phase !== 'steam';
  },
  alongside() {
    return this.phase === 'moor' || this.phase === 'land' || this.phase === 'rest';
  },
  /* the nearest harbours first, by their islands */
  list() {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      off = f => Math.hypot(f.x - x, f.z - z) - f.R;
    return WORLD.near(x, z, this.REACH, 'land')
      .filter(f => f.harbour && f.port !== null && !(this.shun.get(f.id) > T))
      .sort((a, b) => off(a) - off(b));
  },
  /* make for this harbour; `asked`: the user sends her */
  begin(p, asked) {
    this.p = p;
    this.asked = !!asked;
    this.through = false;
    this.look = null;
    this.lookT = 0;
    this.side = {};
    this.best = null;
    this.go('steam');
    if (asked) {
      HELM.crs = HELM.mark = HELM.fish = null;
      TRAWL.ordered();
    }
    HELM.leg = null;
  },
  /* the compass' anchor */
  order() {
    if (!CFG.steer || !this.near || this.holds()) return;
    this.begin(this.near, true);
    SOUND.bell(0);
  },
  go(phase) {
    this.phase = phase;
    this.t = 0;
  },
  /* another order was given (js/helm.js) */
  ordered() {
    if (this.phase === 'steam') this.drop();
    else if (this.phase === 'in') this.through = true;
    else if (this.alongside()) {
      this.settle();
      this.go('cast');
    }
  },
  drop() {
    this.phase = null;
    this.p = null;
    this.tryT = 60;
  },
  reset() {
    this.phase = this.p = this.was = this.seek = this.near = null;
    this.tryT = this.nearT = this.line = this.tub = 0;
    HARBOUR.stage(null);
    HARBOUR.moor(null, 0);
    BOARD.until = 0;
    BOARD.show(false);
  },

  /* ---- the skipper's own thought of it, and the compass' anchor ---- */
  think(dt) {
    if ((this.nearT -= dt) <= 0) {
      this.nearT = 2;
      this.near = this.phase ? this.p : this.nearest();
    }
    if (this.seek) {
      this.search();
      return;
    }
    this.tryT -= dt;
    if (this.phase || this.tryT > 0 || TRAWL.phase !== 'stowed' || HELM.mode !== 'skipper') return;
    if (TRAWL.hold >= TRAWL.CAP * this.FULL) {
      this.seek = { list: this.list(), job: null };
      this.tryT = 5;
    }
  },
  /* of the islands that are built */
  nearest() {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z;
    let best = null,
      bd = Infinity;
    for (const it of LAND.items.values()) {
      if (!it.port) continue;
      const d = Math.hypot(it.port.x - x, it.port.z - z);
      if (d < bd) {
        bd = d;
        best = it.port;
      }
    }
    return best;
  },
  /* looking for one is looking at the ground of some islands: a few pieces a step, until one has a harbour */
  search() {
    const s = this.seek;
    for (let i = 0; i < 2; i++) {
      if (!s.job) {
        const f = s.list.shift();
        if (!f) {
          this.seek = null;
          this.tryT = 120;
          return;
        }
        s.job = WORLD.portJob(f);
      }
      const r = s.job.next();
      if (!r.done) continue;
      s.job = null;
      if (r.value) {
        this.seek = null;
        if (!this.phase && HELM.mode === 'skipper') this.begin(r.value);
        return;
      }
    }
  },

  /* ---- to the sea buoy: straight, or by way of a point beside the island that is in the way ---- */
  steam(dt) {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      [bx, bz] = this.p.way.in[0],
      d = Math.hypot(bx - x, bz - z);
    if (d < this.BUOY && TRAWL.phase === 'stowed') {
      this.go('in');
      HARBOUR.stage(this.p);
      return;
    }
    // (no nearer for long — water the charts did not show: near the buoy the harbour's pilot comes out to her, far from it
    // she tries another harbour. Once she went round and round before one for sixteen hours)
    // (stopped by the telegraph she is not lost: she is waited for — else ten minutes hove to for the hidden award gave
    // up one harbour after another)
    if (!this.best || d < this.best.d - 25 || (HELM.eng && HELM.eng.k === 0)) this.best = { d, t: T };
    else if (T - this.best.t > this.LOST && TRAWL.phase === 'stowed') {
      if (d < 320) {
        this.go('in');
        HARBOUR.stage(this.p);
      } else {
        this.shun.set(this.p.f.id, T + this.SHUN);
        this.drop();
        this.tryT = 5;
      }
      return;
    }
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 4;
      this.look = this.course(x, z, bx, bz);
    }
    const [tx, tz] = this.look || [bx, bz];
    HELM.steer(tx - ORIGIN.x, tz - ORIGIN.z, d < 260 ? clamp(d / 260, 0.35, 1) : 1);
  },
  course(x, z, bx, bz) {
    let tx = bx,
      tz = bz;
    for (let turn = 0; turn < 4; turn++) {
      const f = this.blocked(x, z, tx, tz);
      if (!f) break;
      // beside it, clear of its shelf: on the side that is the shorter, and on that one from then on
      const l = Math.hypot(tx - x, tz - z) || 1,
        nx = -(tz - z) / l,
        nz = (tx - x) / l,
        R = f.R * 1.7 + 260,
        at = s => [f.x + nx * R * s, f.z + nz * R * s],
        long = ([px, pz]) => Math.hypot(px - x, pz - z) + Math.hypot(bx - px, bz - pz);
      if (!this.side[f.id]) this.side[f.id] = long(at(1)) < long(at(-1)) ? 1 : -1;
      const q = at(this.side[f.id]);
      // (already beside it: on past it)
      if (Math.hypot(q[0] - x, q[1] - z) < 160) break;
      [tx, tz] = q;
    }
    return [tx, tz];
  },
  /* the first island on the line, if any */
  blocked(x, z, tx, tz) {
    const STEP = 80,
      l = Math.hypot(tx - x, tz - z),
      n = Math.min(70, Math.ceil(l / STEP)),
      out = { id: 0 };
    for (let i = 1; i < n; i++) {
      const k = (i * STEP) / l,
        px = lerp(x, tx, k),
        pz = lerp(z, tz, k);
      if (WORLD.ground(px, pz, out) < -HELM.SAFE - 1) continue;
      const f = WORLD.near(px, pz, 4000, 'land').find(q => q.id === out.id);
      if (f && f.R && f.kind !== 'bank') return f;
    }
    return null;
  },

  /* ---- along a way: steers her for the point AHEAD m further on it; → how much of it is left, m ---- */
  follow(way, dt, vmax, stop) {
    const S = SHIP,
      x = ORIGIN.x + S.x,
      z = ORIGIN.z + S.z,
      long = i => Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]),
      at = (i, t) => [lerp(way[i][0], way[i + 1][0], t), lerp(way[i][1], way[i + 1][1], t)];
    // the nearest place on it
    let bd = Infinity,
      bi = 0,
      bt = 0;
    for (let i = 0; i < way.length - 1; i++) {
      const l = long(i),
        dx = (way[i + 1][0] - way[i][0]) / l,
        dz = (way[i + 1][1] - way[i][1]) / l,
        t = clamp(((x - way[i][0]) * dx + (z - way[i][1]) * dz) / l, 0, 1),
        [px, pz] = at(i, t),
        d = Math.hypot(px - x, pz - z);
      if (d < bd - 0.01) {
        bd = d;
        bi = i;
        bt = t;
      }
    }
    let rem = long(bi) * (1 - bt);
    for (let i = bi + 1; i < way.length - 1; i++) rem += long(i);
    // the point to steer for (past the way's end: on along its last piece)
    let i = bi,
      left = this.AHEAD + long(bi) * bt;
    while (i < way.length - 2 && left > long(i)) left -= long(i++);
    const [px, pz] = at(i, left / long(i)),
      v = stop ? clamp(Math.sqrt(2 * this.SLOW * Math.max(0, rem)), 0.4, vmax) : vmax;
    HELM.steer(px - ORIGIN.x, pz - ORIGIN.z, clamp(v / S.VMAX + (v - S.v) * 0.35, 0, 0.6));
    if (S.v > v) S.v = Math.max(v, S.v - this.ASTERN * dt);
    return rem;
  },

  /* ---- a step: from js/helm.js, while the pilot has her or she is on her way ---- */
  helm(dt) {
    const P = this.p;
    this.t += dt;
    if (this.phase === 'steam') this.steam(dt);
    else if (this.phase === 'in') {
      const rem = this.follow(P.way.in, dt, this.FAST[this.through ? 1 : 0], !this.through);
      if (rem < (this.through ? 14 : 2.5)) this.go(this.through ? 'out' : 'moor');
    } else if (this.phase === 'out') {
      if (this.follow(P.way.out, dt, this.FAST[1], false) < 25) this.done();
    } else {
      SHIP.want.hdg = P.berth.h;
      SHIP.want.thr = 0;
      HELM.tgt.set(P.berth.x - ORIGIN.x, 0, P.berth.z - ORIGIN.z);
    }
  },
  /* … and one when she has moved (js/main.js): the lines, the crane */
  update(dt) {
    this.think(dt);
    const P = this.p,
      S = SHIP,
      fast = this.alongside();
    this.line = clamp(this.line + (fast ? dt / 5 : -dt / 3), 0, 1);
    if (fast) {
      // the lines heave her in and hold her; the sea still works her a little at them
      const k = 1 - Math.exp(-dt / lerp(5, 1.6, this.line));
      S.x += (P.berth.x - ORIGIN.x - S.x) * k;
      S.z += (P.berth.z - ORIGIN.z - S.z) * k;
      S.hdg = angleWrap(S.hdg + angleWrap(P.berth.h - S.hdg) * k);
      S.v *= Math.exp(-dt / 1.2);
      S.r *= Math.exp(-dt / 0.6);
    }
    if (P && this.holds()) this.was = P;
    if (this.was) HARBOUR.moor(this.was, this.line);
    if (this.phase === 'moor') {
      if (this.t > this.TIME.moor) this.open();
    } else if (this.phase === 'land') this.crane();
    else if (this.phase === 'rest') {
      HARBOUR.swing(P, 0.5, 0, false);
      if (this.t > this.TIME.rest) this.go('cast');
    } else if (this.phase === 'cast' && this.t > this.TIME.cast) this.go('out');
    // the crane and the boxes stay until she is well off
    if (!this.holds() && this.was) {
      const far = Math.hypot(this.was.x - ORIGIN.x - S.x, this.was.z - ORIGIN.z - S.z);
      if (far > 900) {
        HARBOUR.stage(null);
        this.was = null;
      }
    }
    BOARD.update();
  },
  open() {
    this.full = this.left = TRAWL.hold;
    this.n = this.tub = 0;
    if (this.full < 1) {
      this.go('rest');
      return;
    }
    this.per = Math.max(this.TUB, this.full / this.TUBS);
    BOARD.begin(this.p, LOG.d.cargo, this.full);
    this.go('land');
  },
  /* a tub: down into the hold, up, round to the pier, down on the planks, back */
  crane() {
    const n = Math.floor(this.t / this.CYCLE),
      u = this.t / this.CYCLE - n,
      turn = smoothstep(0.26, 0.5, u) * (1 - smoothstep(0.72, 0.94, u)),
      down =
        // (in the hold at the cycle's start and end, on the planks in the middle of it)
        1 -
        smoothstep(0.12, 0.26, u) +
        smoothstep(0.48, 0.58, u) * (1 - smoothstep(0.64, 0.72, u)) +
        smoothstep(0.94, 1, u);
    if (n === this.n && u > 0.1 && !this.tub && this.left > 0) {
      this.tub = Math.min(this.per, this.left);
      this.left = this.left - this.tub < 1 ? 0 : this.left - this.tub;
      TRAWL.hold = this.left;
    }
    if (this.tub && (u > 0.6 || n > this.n)) {
      this.landed();
      this.n = n + (u > 0.6 ? 1 : 0);
    }
    HARBOUR.swing(this.p, turn, down, !!this.tub);
    if (this.left <= 0 && !this.tub && u > 0.72 && u < 0.94) {
      this.settle();
      this.go('rest');
    }
  },
  /* the tub is on the pier */
  landed() {
    this.tub = 0;
    const k = 1 - this.left / this.full;
    HARBOUR.boxes.count = Math.min(HARBOUR.BOXES, Math.ceil(k * (this.full / this.per) * 3));
    BOARD.chalk(k);
  },
  /* what has been landed is entered in the log, what has not stays in her hold */
  settle() {
    if (this.phase !== 'land') return;
    if (this.tub) this.landed();
    if (this.left < this.full) {
      LOG.land(this.full - this.left, this.left / this.full, this.p.f.id);
      YARD.check();
    }
    TRAWL.hold = this.left;
  },
  done() {
    this.drop();
    TRAWL.rest = Math.max(TRAWL.rest, rand(...this.REST));
    HELM.leg = null;
    HELM.course = SHIP.hdg;
  },
  /* how far off her bow the horizon view looks (js/camera.js): from the sea's side of her while the pilot has her,
     and towards the land when she lies there */
  view(usual) {
    if (!this.holds()) return usual;
    return (this.alongside() ? this.VIEW : usual) * this.p.s;
  },
  /* the land is at the back of a camera that looks south */
  behind() {
    return this.holds() && this.p.Z[1] < 0.3;
  },
  /* in words, under the compass */
  words() {
    const n = this.p.f.name.toUpperCase();
    if (this.phase === 'steam') return `TO ${n} HARBOUR`;
    if (this.phase === 'in') return 'THE PILOT BRINGS HER IN';
    return this.alongside() ? `ALONGSIDE AT ${n}` : 'THE PILOT TAKES HER OUT';
  },
};

/* ===== The tally board =====
   A slate on the pier: what is landed, a line a species, the numbers growing as the tubs come ashore; below them the
   whole of it and which landing of the log this is. There while the crane works and `STAY` s after. */
const BOARD = {
  STAY: 22,
  LINES: 7,
  el: null,
  on: false,
  until: 0,
  rows: [], // { kg, el }
  total: null,
  full: 0,
  init() {
    this.el = document.createElement('div');
    this.el.id = 'board';
    document.body.appendChild(this.el);
  },
  /* a line of it; → the element of its number */
  line(cls, a) {
    const e = document.createElement('div'),
      l = document.createElement('span'),
      r = document.createElement('span');
    e.className = cls;
    l.textContent = a;
    e.append(l, r);
    this.el.appendChild(e);
    return r;
  },
  begin(p, cargo, full) {
    const all = Object.entries(cargo).sort((a, b) => b[1] - a[1]),
      top = all.slice(0, this.LINES),
      named = top.reduce((s, q) => s + q[1], 0);
    this.el.textContent = '';
    this.line('t', p.name);
    this.rows = top.map(([id, kg]) => ({ kg, el: this.line('r', FISH.kind(id).name) }));
    // (the rest of the weight: more kinds than there are lines, or a log of before the cargo was kept by kinds)
    if (full - named > 1) this.rows.push({ kg: full - named, el: this.line('r', 'Other fish') });
    this.total = this.line('s', 'Landed');
    this.line('n', `Landing no. ${LOG.d.landings + 1}`);
    this.full = full;
    this.chalk(0);
    this.until = T + this.STAY;
  },
  chalk(k) {
    for (const r of this.rows) r.el.textContent = k > 0 ? kilos(r.kg * k) : '–';
    this.total.textContent = kilos(this.full * k);
  },
  show(on) {
    if (this.on === on) return;
    this.on = on;
    if (this.el) this.el.classList.toggle('on', on);
  },
  update() {
    if (PORT.phase === 'land') this.until = T + this.STAY;
    this.show(CFG.card && T < this.until);
  },
};
