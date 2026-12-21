'use strict';
/* ===== The trawl: how she fishes =====
   One round of work, and everything that moves in it: `phase` —
     stowed  steaming: the doors on their gallows, the net on its drum, the cod end heaped by the stern
     shoot   the net runs off the drum and over the stern, then the doors go down and the warps run out
     tow     at four knots through a shoal: the warps taut into the water astern
     haul    the warps come in, the doors up to their gallows, the net onto the drum; the cod end breaks the surface
     lift    the bag comes up the stern, streaming, and hangs under the gantry
     spill   it is opened: the fish pour onto the deck
     sort    the crew throw the catch below (the catch card: js/card.js)
     stow    the bag is lowered and heaped again
   **The gear is two numbers**, not a film: `net` (0 on the drum … 1 all of it in the water) and `warp` (0 the doors
   at the gallows … 1 at the depth they fish). Shooting runs them up, hauling runs them down, so an order in the middle
   of shooting simply turns the gear round where it is.
   - **Who decides**: the skipper goes looking for shoals (js/helm.js, `fishLeg`) and shoots over one; a shoal pointed
     at on the compass (`HELM.goFish`) she makes for and fishes at once, rested or not. **An order comes first**: under
     a marker or a course she shoots nothing, and any order given while she fishes has the gear hauled.
   - The gear holds her back (`cap`), whoever steers.
   - Everything lies **in the ship's own frame** (children of her group: nothing to do at a rebase) but is worked out on
     the sea: what is astern lies along the way she came (`astern`, her wake's track) and floats on `waveH`.
   - The catch is worked out by js/fish.js (pure) from the shoal, how much of it the net went through, and the ground.
     `hold`: kg below, `hauls`: how many — kept in the ship's log (js/log.js), which every haul is entered in. */
const TRAWL = {
  LEN: 34, // m of net
  OUT: 95, // m: how far astern the doors tow
  DEEP: 42, // m: how deep they are drawn (nobody sees them: it is the warps' angle)
  ROLL: 8.3, // m of the net's way from the drum over the stern roller to the water
  HEAP: 3.3, // … and how far along it the cod end lies heaped
  // s: each part of the work
  TIME: { net: 24, warp: 26, heave: 30, draw: 26, lift: 13, spill: 6.5, sort: 36, stow: 7 },
  TOW: [45, 200], // s: a tow at least, at most
  REST: [25, 70], // s of steaming before he looks for the next shoal
  FULL: 55, // s inside a shoal fill the net
  THR: { shoot: 0.34, tow: 0.42, haul: 0.24, lift: 0.14, spill: 0.14, sort: 0.5, stow: 0.6 }, // the most engine then
  SEE: 2600, // m: shoals this near are known (the compass, the gulls, the skipper)
  SAFE: 20, // m of water he wants for a tow
  N: CFG.low ? 110 : 220, // fish on the deck at most
  phase: 'stowed',
  t: 0, // s in the phase
  net: 0,
  warp: 0,
  rest: 20,
  bag: 0, // how full the cod end is, 0 … 1
  got: 0, // how much of the shoal it has taken
  fishing: false, // the net has been down at all in this round
  shoal: null, // the one she fishes
  crs: 0, // the bearing of the tow
  off: 0, // s the pilot has held her off her course in it
  shoals: [], // those known, the nearest first
  fished: new Map(), // … and those she has been through: id → until (s)
  last: null, // the last haul (js/fish.js)
  hauls: 0,
  hold: 0,
  smell: 0, // how much there is for a gull
  clock: 0, // the world's time at T = 0, s
  lookT: 0,
  THINK: 3, // s between two looks round for a shoal to make for
  choiceT: 0,
  BEAT: 2.5, // s the cod end hangs waiting for a beat, at most
  CAP: 5000, // kg: what her hold takes (the last haul may be more: it is not thrown back)
  STORM: 0.5, // the weather's `storm` over which he shoots nothing: he rides it out with his gear aboard
  NEWS: 900, // m further the skipper goes for a shoal of a kind he has not caught yet
  strain: 0,

  /* ---- the state ---- */
  out() {
    return this.net > 0 || this.phase === 'shoot' || this.phase === 'lift';
  },
  /* the most engine she may use now */
  cap() {
    return this.THR[this.phase] ?? 1;
  },
  now() {
    return this.clock + T;
  },
  go(phase) {
    this.phase = phase;
    this.t = 0;
  },
  /* an order was given: what is out comes in first */
  ordered() {
    if (this.phase === 'shoot' || this.phase === 'tow') this.go('haul');
  },
  /* the shoal he would make for now: near, rich, not yet fished, clear water to it */
  choice() {
    if (this.phase !== 'stowed' || this.rest > 0 || T < this.choiceT || this.hold >= this.CAP) return null;
    // (he rides a storm out with his gear aboard)
    if (WEATHER.now.storm > this.STORM) return null;
    // (the water all the way to each of them is looked at: not every step)
    this.choiceT = T + this.THINK;
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z;
    let best = null;
    // (on his way to other grounds he stops seldom, and not for what is behind him)
    const way = HELM.passage();
    if (way && T - HELM.lastHaul < HELM.PASSING) return null;
    for (const s of this.shoals) {
      if (s.k < 0.5 || this.fished.has(s.id)) continue;
      if (way && Math.abs(angleWrap(Math.atan2(s.x - x, -(s.z - z)) - way.brg)) > 1.1) continue;
      const turn = Math.abs(angleWrap(Math.atan2(s.x - x, -(s.z - z)) - SHIP.hdg)),
        // (a kind not in the atlas yet is worth a way)
        cost = s.dist * (1 + 0.25 * turn) - 500 * s.rich - (LOG.has(s.kind.id) ? 0 : this.NEWS);
      if (best && cost >= best.cost) continue;
      let ok = true;
      for (let d = 40; d < s.dist + 200 && ok; d += 60)
        ok = WORLD.clear(x + ((s.x - x) * d) / s.dist, z + ((s.z - z) * d) / s.dist, HELM.SAFE + 4);
      if (ok) best = { cost, s };
    }
    return best && best.s;
  },
  /* shoot over this shoal (null: over whatever is here): the tow's bearing is the one clear for longest near the way
     she is heading */
  begin(shoal) {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z;
    let best = -1;
    for (let k = 0; k < 13; k++) {
      const h = SHIP.hdg + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 12 * DEG;
      let d = 30;
      while (d < 700 && WORLD.clear(x + Math.sin(h) * d, z - Math.cos(h) * d, this.SAFE)) d += 30;
      if (d > best + 60) {
        best = d;
        this.crs = angleWrap(h);
      }
    }
    if (best < 300) return false; // no room for a tow
    this.shoal = shoal;
    HELM.fish = null; // (what she was sent for is done: the tow is the skipper's)
    this.got = this.bag = this.off = 0;
    this.fishing = false;
    this.go('shoot');
    return true;
  },
  /* where the net fishes, in the world: the doors' distance astern along her track */
  _n: new V3(),
  mouth() {
    const p = this.astern(this.OUT * this.warp, this._n);
    p.x += ORIGIN.x;
    p.z += ORIGIN.z;
    return p;
  },
  update(dt) {
    const S = SHIP,
      tm = this.TIME;
    this.t += dt;
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.5;
      const now = this.now();
      this.shoals = FISH.near(ORIGIN.x + S.x, ORIGIN.z + S.z, this.SEE, now);
      for (const [id, until] of this.fished) if (until < now) this.fished.delete(id);
    }
    if (this.phase === 'stowed') {
      this.rest -= dt;
      // (come to his shoal, the skipper keeps his own rules: a storm risen on the way, or a full hold, and he does not)
      const sent = HELM.mode === 'fish' ? HELM.quarry() : null,
        mine = this.hold < this.CAP && WEATHER.now.storm <= this.STORM,
        own = mine && this.rest <= 0 && HELM.mode === 'skipper' && HELM.leg && HELM.leg.shoal ? this.shoals[0] : null,
        s = sent || (own && own.k > 0.5 && !this.fished.has(own.id) ? own : null);
      if (s && s.dist < s.R + 70 && S.v > 1.2) {
        if (!this.begin(s)) this.fished.set(s.id, this.now() + 300);
      }
    } else if (this.phase === 'shoot') {
      if (this.net < 1) this.net = Math.min(1, this.net + dt / tm.net);
      else if ((this.warp += dt / tm.warp) >= 1) {
        this.warp = 1;
        this.fishing = true;
        this.go('tow');
      }
    } else if (this.phase === 'tow') {
      const m = this.mouth(),
        s = this.shoals.find(q => q.k > 0.2 && Math.hypot(q.x - m.x, q.z - m.z) < q.R);
      if (s) {
        // (what she was sent for may have drifted: the one the net goes through is the one it takes)
        this.shoal = s;
        this.fished.set(s.id, this.now() + FISH.SPAN);
        this.got = Math.min(1, this.got + (dt * s.k) / this.FULL);
      }
      this.off = HELM.avoid === null ? 0 : this.off + dt;
      // (only grazed by the net, the shoal may still be ahead of it)
      const through = this.got > 0.12 && !s;
      if (this.t > this.TOW[1] || (this.t > this.TOW[0] && (through || this.got >= 1)) || this.off > 6) this.go('haul');
    } else if (this.phase === 'haul') {
      if (this.warp > 0) this.warp = Math.max(0, this.warp - dt / tm.heave);
      else if ((this.net -= dt / tm.draw) <= this.ALONG) {
        this.net = this.ALONG;
        // (hauled before it had fished: there is nothing in it)
        if (this.fishing) this.land();
        this.go('lift');
      }
    } else if (this.phase === 'lift') {
      // (with music on the cod line is slipped on a beat: it is waited for, a little)
      if (this.t >= tm.lift + this.BEAT || (this.t >= tm.lift && (MOOD.energy < 0.12 || MOOD.hit(0.3)))) {
        this.net = 0;
        this.go(this.fishing ? 'spill' : 'stow');
      }
    } else if (this.phase === 'spill') {
      if (this.t >= tm.spill + 1.6) {
        LOG.take(this.last);
        ATLAS.took(this.last);
        YARD.check();
        this.go('sort');
      }
    } else if (this.phase === 'sort') {
      if (this.t >= 3 && !CATCH.lying) {
        this.hold += this.last.kg;
        LOG.d.hold = this.hold;
        LOG.save();
        this.go('stow');
      }
    } else if (this.phase === 'stow' && this.t >= tm.stow) {
      this.rest = rand(...this.REST);
      this.go('stowed');
    }
    // what a gull smells: the catch while it is on the way up or on the deck, the offal a while after
    const want = { haul: 0.55, lift: 1, spill: 1, sort: 0.9, stow: 0.6, tow: 0.22, shoot: 0.3 }[this.phase] ?? 0;
    this.smell += (want - this.smell) * (1 - Math.exp(-dt / (want > this.smell ? 5 : 30)));
    GEAR.update(dt);
    CATCH.update(dt);
  },
  /* the cod end is alongside: what is in it */
  land() {
    const s = this.shoal && this.got > 0.02 ? this.shoal : null,
      x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z,
      h = FISH.haul(
        {
          main: s && s.kind,
          rich: s ? s.rich : 0.5,
          got: this.got,
          depth: WORLD.depth(x, z),
          temp: WORLD.temp(x, z),
        },
        Math.random
      );
    // (the shoal missed, over a bank shoaler than anything lives: the bag is empty, as one hauled before it had
    // fished — nothing to land, no haul counted; given to the heap it threw at every step and the picture stood)
    if (!h.rows.length) {
      this.fishing = false;
      return;
    }
    this.hauls++;
    HELM.hauled();
    this.last = h;
    this.bag = clamp(Math.pow(this.last.kg / (FISH.MAX * 0.8), 0.45), 0.35, 1);
    CATCH.load(this.last);
  },
  /* a place `d` m astern of her stern along the way she came, in the scene */
  astern(d, out) {
    const S = SHIP,
      f = S.fwd,
      tr = WAKE.track;
    let x = S.x - f.x * 12.4,
      z = S.z - f.z * 12.4,
      dx = -f.x,
      dz = -f.z;
    for (let i = 1; i < tr.length && d > 0; i++) {
      const p = tr[i],
        l = Math.hypot(p.sx - x, p.sz - z);
      if (l < 0.4) continue;
      const ux = (p.sx - x) / l,
        uz = (p.sz - z) / l;
      if (l >= d) return out.set(x + ux * d, 0, z + uz * d);
      d -= l;
      x = p.sx;
      z = p.sz;
      dx = ux;
      dz = uz;
    }
    return out.set(x + dx * d, 0, z + dz * d);
  },
  /* the gear aboard again at once (she was put elsewhere) */
  reset() {
    this.net = this.warp = this.bag = this.got = this.smell = 0;
    this.shoal = null;
    this.rest = rand(...this.REST);
    this.lookT = 0;
    this.go('stowed');
    CATCH.clear();
    GEAR.update(0);
  },
  init() {
    this.clock = Date.now() / 1000;
    this.hauls = LOG.d.hauls;
    this.hold = LOG.d.hold;
    GEAR.init();
    CATCH.init();
    this.reset();
    this.rest = 12;
  },
};
// the net's end is at the water's edge under her stern when so much of it is still out
TRAWL.ALONG = (TRAWL.ROLL - TRAWL.HEAP + 0.6) / (TRAWL.ROLL + TRAWL.LEN - TRAWL.HEAP);

/* ===== The gear as it is seen: the drum and the net on it, the net over the stern, the doors, the warps, the cod end =====
   The net is one band laid anew every step along its way (`way`: off the drum, over the roller, down to the water,
   then along her track); what is drawn of it is always its after part, measured from the cod end (`W(q)`: its
   half-breadth q m from it), so it slides and never stretches. */
const GEAR = {
  NS: CFG.low ? 22 : 34, // the band's cross-sections
  NU: 5, // points across
  FLOATS: 20,
  A: [-8.9, 3.35], // the top of the drum, the roller: [x, y] in her frame
  B: [-13.35, 3.02],
  C: -15.6, // where it meets the water
  band: null,
  floats: null,
  cod: null,
  hoist: null,
  ax: new V3(0, -1, 0), // the way the bag hangs, in her frame, and how fast it swings
  av: new V3(),
  neck: new V3(), // where it is made fast
  full: 0, // how much is in it as drawn
  wetT: 0,
  _inv: new THREE.Matrix4(),
  _p: new V3(),
  _q: new V3(),
  _m: new THREE.Matrix4(),
  _quat: new THREE.Quaternion(),
  _d: new V3(),

  init() {
    const g = SHIP.model.group,
      mat = SHIP.model.mat,
      K = KIT;
    // the band: a grid of NS × NU points, rewritten in place
    const n = this.NS * this.NU,
      geo = new THREE.BufferGeometry(),
      idx = [],
      col = new Float32Array(n * 3),
      kit = new Float32Array(n * 4),
      c = new THREE.Color(0x2f8a6a);
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      kit.set([KIND.net, 0, 0, 0], i * 4);
    }
    for (let i = 0; i < this.NS - 1; i++)
      for (let j = 0; j < this.NU - 1; j++) {
        const a = i * this.NU + j,
          b = a + this.NU;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        new Float32Array(n * 3).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3
      )
    );
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('kit', new THREE.BufferAttribute(kit, 4));
    geo.setIndex(idx);
    this.band = new THREE.Mesh(geo, mat);
    // its floats
    K.open();
    K.ink(0xf08a24, KIND.paint).cyl([0, -0.17, 0], [0, 0, 0], 0.1, 0.2, 8).cyl([0, 0, 0], [0, 0.17, 0], 0.2, 0.1, 8);
    const fg = K.mesh(mat).geometry;
    this.floats = new THREE.InstancedMesh(fg, mat, this.FLOATS);
    // the cod end: a bag along −Y from its neck at 0, as long and as wide as 1, lumpy with what is in it
    const rnd = seeded(0xc0d);
    K.open();
    const prof = [
        [0, 0.1],
        [0.08, 0.2],
        [0.22, 0.52],
        [0.42, 0.86],
        [0.62, 1],
        [0.8, 0.94],
        [0.93, 0.62],
        [1, 0.12],
      ],
      ns = 14,
      lump = prof.map((_, i) => Array.from({ length: ns }, () => (i > 1 && i < 7 ? 0.93 + rnd() * 0.14 : 1)));
    K.ink(0x8fa39b, KIND.net).skin(
      prof.map(([y, r], i) =>
        Array.from({ length: ns + 1 }, (_, j) => {
          const a = (j / ns) * TAU,
            q = r * lump[i][j % ns];
          return [Math.cos(a) * q, -y, Math.sin(a) * q];
        })
      ),
      null,
      null
    );
    // the lines round it that keep it from bursting
    K.ink(0xe8922a, KIND.paint);
    for (const i of [3, 4, 5]) K.torus([0, -prof[i][0], 0], 'y', prof[i][1] * 1.02, 0.022, 14, 4);
    this.cod = K.mesh(mat);
    // the hoist: the wire from the gantry to its neck
    K.open();
    K.ink(0x555a5e, KIND.rope).cyl([0, 0, 0], [0, 1, 0], 0.035, 0.035, 4, false);
    this.hoist = K.mesh(mat);
    for (const m of [this.band, this.floats, this.cod, this.hoist]) {
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      m.visible = false;
      g.add(m);
    }
  },
  /* half the net's breadth, q m from its end */
  W: q => 0.4 + 3.6 * smoothstep(1, 26, q),
  /* a point s m along the net's way, in her frame → out; `sink`: how far it has gone under */
  way(s, sink, out) {
    const A = this.A,
      B = this.B,
      l1 = 4.6;
    if (s < l1) {
      const k = s / l1;
      // (it sags between the drum and the roller)
      return out.set(lerp(A[0], B[0], k), lerp(A[1], B[1], k) - 0.5 * Math.sin(Math.PI * k), 0);
    }
    const a = TRAWL.astern(Math.max(0, s - TRAWL.ROLL) + (-12.4 - this.C), this._p);
    a.y = waveH(a.x, a.z) + 0.07 - sink;
    a.applyMatrix4(this._inv);
    if (s >= TRAWL.ROLL) return out.copy(a);
    const k = (s - l1) / (TRAWL.ROLL - l1);
    return out.set(lerp(B[0], a.x, k), lerp(B[1], a.y, k * k), a.z * k);
  },
  update(dt) {
    const S = SHIP,
      P = S.model.parts,
      R = TRAWL,
      ph = R.phase;
    this._inv.copy(S.model.group.matrixWorld).invert();
    // ---- the drum turns with the net, and is as thick as what is left on it
    const on = 1 - R.net,
      v = this.was === undefined ? 0 : R.net - this.was;
    this.was = R.net;
    P.drum.rotation.z = P.roll.rotation.z = angleWrap(P.drum.rotation.z + (v * (R.LEN + R.ROLL)) / lerp(0.4, 0.88, on));
    const thick = lerp(0.36, 1, on);
    P.roll.scale.set(thick, thick, 1);
    // ---- the doors and the warps
    const k = R.warp,
      a = Math.min(1, k / 0.12),
      b = Math.max(0, (k - 0.12) / 0.88),
      tight = 0.02 + 0.1 * ((MOOD.gear - MOOD.FLOOR.gear) / (1 - MOOD.FLOOR.gear)) * (k > 0 ? 1 : 0);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1,
        D = P.doors[i],
        p0 = TRAWLER.door(s),
        e = this._q;
      if (k <= 0) e.set(p0[0], p0[1], p0[2]);
      else {
        const w = R.astern(3.4 + b * R.OUT, this._p);
        w.y = waveH(w.x, w.z) - 1.2 - R.DEEP * b;
        w.applyMatrix4(this._inv);
        w.z += s * (4.5 + 9 * b);
        e.set(lerp(p0[0], w.x, a), lerp(p0[1], w.y, a * a), lerp(p0[2], w.z, a));
      }
      D.position.copy(e);
      D.visible = b < 0.12;
      // (a warp under strain trembles: the music's middle more than its own)
      const q = TRAWLER.block(s),
        sh = Math.sin(T * 31 + i * 2) * tight;
      P.warps[i].matrixAutoUpdate = true;
      TRAWLER.between(q, [e.x, e.y + 0.25 + sh * b, e.z + sh * b], this._m).decompose(
        P.warps[i].position,
        P.warps[i].quaternion,
        P.warps[i].scale
      );
    }
    // ---- the net over the stern: from the drum (or, its wings handed to the doors, from astern) to the cod end
    const tail = lerp(R.HEAP, R.ROLL + R.LEN, R.net),
      head = Math.min(tail, k * R.OUT * 0.9),
      sink = Math.pow(k, 1.5) * 40,
      seen = R.net > 0 && sink < 3 && ph !== 'lift';
    this.band.visible = this.floats.visible = seen;
    if (seen) this.lay(head, tail, sink);
    // ---- the cod end
    this.bag(dt, tail, sink);
    P.heap.visible = ph === 'stowed';
    // ---- the hold's cover slides off for the catch
    const open = ph === 'spill' || ph === 'sort' || PORT.phase === 'land' ? 1 : 0;
    this.lid = (this.lid || 0) + clamp(open - (this.lid || 0), -dt / 2.5, dt / 2.5);
    const e = smoothstep(0, 1, this.lid);
    P.cover.position.set(-5.0 + 1.1 * e, TRAWLER.DECK + 0.48 + 0.08 * Math.min(1, e * 8), -0.35 * e);
    this.churn(head, tail, seen);
  },
  lay(head, tail, sink) {
    const pos = this.band.geometry.attributes.position,
      nor = this.band.geometry.attributes.normal,
      A = pos.array,
      N = nor.array,
      U = this.NU,
      p = this._q,
      pts = (this._pts = this._pts || Array.from({ length: this.NS }, () => new V3()));
    for (let i = 0; i < this.NS; i++) this.way(lerp(head, tail, i / (this.NS - 1)), sink, pts[i]);
    for (let i = 0; i < this.NS; i++) {
      const s = lerp(head, tail, i / (this.NS - 1)),
        a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(this.NS - 1, i + 1)],
        l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1,
        tx = (b.x - a.x) / l,
        ty = (b.y - a.y) / l,
        // square to its way, level: to starboard
        hl = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        sx = -(b.z - a.z) / hl,
        sz = (b.x - a.x) / hl,
        // (as wide as the drum on deck, as the roller lets it over the stern; astern it opens)
        w = Math.min(this.W(tail - s), lerp(1.5, 9, smoothstep(R_OPEN[0], R_OPEN[1], s)));
      for (let j = 0; j < U; j++) {
        const u = (j / (U - 1)) * 2 - 1,
          o = (i * U + j) * 3,
          lift = 0.16 * (1 - u * u) + 0.05 * Math.sin(s * 2.1 + j * 2.4);
        A[o] = pts[i].x + sx * w * u;
        A[o + 1] = pts[i].y + lift;
        A[o + 2] = pts[i].z + sz * w * u;
        N[o] = -ty * Math.sign(tx || -1) * -1 + sx * u * 0.25;
        N[o + 1] = Math.abs(tx) + 0.15;
        N[o + 2] = sz * u * 0.25;
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    // the floats: along both edges, at their own places on the net
    const F = this.floats,
      q = this._quat.identity(),
      one = this._d;
    for (let i = 0; i < this.FLOATS; i++) {
      const side = i % 2 ? 1 : -1,
        at = 3 + Math.floor(i / 2) * 3.2,
        s = tail - at;
      if (s < Math.max(head, 0.6)) one.setScalar(0);
      else {
        const f = ((s - head) / Math.max(0.01, tail - head)) * (this.NS - 1),
          i0 = Math.min(this.NS - 2, Math.floor(f)),
          t = f - i0,
          e = side < 0 ? 0 : U - 1,
          o = (i0 * U + e) * 3,
          r = o + U * 3;
        p.set(lerp(A[o], A[r], t), lerp(A[o + 1], A[r + 1], t) + 0.12, lerp(A[o + 2], A[r + 2], t));
        one.setScalar(1);
      }
      F.setMatrixAt(i, this._m.compose(p, q, one));
    }
    F.instanceMatrix.needsUpdate = true;
  },
  /* the cod end: slack behind the net, full and floating when it is hauled, lifted, emptied, lowered */
  bag(dt, tail, sink) {
    const R = TRAWL,
      ph = R.phase,
      C = this.cod,
      H = [-11.5, 6.35, 0], // where it hangs
      n = this.neck,
      ax = this.ax;
    const seen = ph !== 'stowed' && !(R.net > 0 && sink > 3);
    C.visible = seen;
    this.hoist.visible = ph === 'lift' || ph === 'spill' || ph === 'sort' || ph === 'stow';
    if (!seen) {
      this.full = 0;
      return;
    }
    const heavy = ph === 'haul' && R.warp <= 0 ? R.bagGuess() : R.bag;
    let want = ph === 'haul' || ph === 'lift' ? heavy : 0;
    if (ph === 'spill') want = R.bag * (1 - smoothstep(0.5, R.TIME.spill, R.t));
    this.full += (want - this.full) * (1 - Math.exp(-dt / (ph === 'spill' ? 0.25 : 1.2)));
    const len = lerp(1.9, 3.0, this.full),
      rad = lerp(0.3, 1.12, this.full);
    // the way "down" is in her frame: what it swings about when it hangs
    const down = this._d.set(0, -1, 0).transformDirection(this._inv);
    if (ph === 'shoot' || ph === 'haul') {
      this.way(tail - 0.4, sink, n);
      const b = this.way(tail + 1.6, sink, this._q);
      if (tail < R.ROLL) {
        // (on the deck still: from its heap up to the roller)
        const k = smoothstep(R.HEAP, R.HEAP + 1.6, tail);
        n.y = lerp(TRAWLER.DECK + 0.45, n.y, k);
        b.y = lerp(TRAWLER.DECK + 0.35, b.y, k);
      }
      ax.copy(b).sub(n).normalize();
      // (a full one swims: half of it shows)
      n.y += 0.1 + this.full * 0.12;
      this.av.set(0, 0, 0);
    } else if (ph === 'lift') {
      const u = smoothstep(0, 1, R.t / R.TIME.lift),
        w = this.way(R.ROLL + 0.2, 0, this._q),
        K = [
          [w.x, w.y + 0.2, w.z, -1, 0.02],
          [-14.1, 4.1, w.z * 0.5, -0.7, -0.71],
          [-12.7, 6.2, 0, -0.32, -0.95],
          [H[0], H[1], H[2], 0, -1],
        ],
        f = Math.min(2.999, u * 3),
        i = Math.floor(f),
        t = f - i,
        a = K[i],
        b = K[i + 1];
      n.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
      const free = smoothstep(0.7, 1, u);
      ax.set(lerp(a[3], b[3], t), lerp(a[4], b[4], t), 0)
        .lerp(down, free)
        .normalize();
      // (it comes off the roller with a swing)
      this.av.set(0.35, 0, 0.12);
      // the sea runs out of it
      this.wetT += dt * 26;
      while (this.wetT > 1) {
        this.wetT--;
        this.drip(n, ax, len, rad);
      }
    } else {
      // it hangs: a pendulum in a rolling ship; stowing lowers it onto the deck
      const low = ph === 'stow' ? smoothstep(0, 0.85, R.t / R.TIME.stow) : 0,
        w2 = 9.8 / 3.4;
      this.av.addScaledVector(this._q.copy(down).sub(ax), w2 * dt).multiplyScalar(Math.exp(-dt * 0.28));
      ax.addScaledVector(this.av, dt).normalize();
      n.set(H[0], lerp(H[1], TRAWLER.DECK + 1.6, low), 0);
      if (ph === 'spill' && R.t < R.TIME.spill) {
        this.wetT += dt * 8;
        while (this.wetT > 1) {
          this.wetT--;
          this.drip(n, ax, len, rad);
        }
      }
    }
    C.position.copy(n);
    C.quaternion.setFromUnitVectors(_gDown, ax);
    C.scale.set(rad, len, rad);
    if (this.hoist.visible)
      TRAWLER.between([n.x, n.y - 0.1, n.z], [-11.1, 7.0, 0], this._m).decompose(
        this.hoist.position,
        this.hoist.quaternion,
        this.hoist.scale
      );
  },
  drip(n, ax, len, rad) {
    const u = 0.45 + Math.random() * 0.6,
      a = Math.random() * TAU,
      p = SHIP.local(
        this._p.set(
          n.x + ax.x * len * u + Math.cos(a) * rad * 0.8,
          n.y + ax.y * len * u,
          n.z + Math.sin(a) * rad * 0.8
        ),
        this._q
      ),
      f = SHIP.fwd;
    FX.spray.spawn(p.x, p.y, p.z, f.x * SHIP.v, -0.4, f.z * SHIP.v, 0.75, 0.16, 0.42, 0.55);
  },
  /* the white water the net and the bag make: one more ribbon of the ship's wake (js/wake.js, `extra`) */
  churn(head, tail, seen) {
    const E = WAKE.extra,
      M = E.N,
      R = TRAWL,
      a = Math.max(R.ROLL, head);
    E.on = seen && tail > a + 1;
    if (!E.on) return;
    for (let i = 0; i < M; i++) {
      const s = lerp(a, tail + 1.5, i / (M - 1)),
        p = R.astern(s - R.ROLL + (-12.4 - this.C), this._p),
        e = smoothstep(tail - 6, tail, s) * this.full,
        // (it is drawn through the water when it comes in: whiter than when it is let go)
        f = (R.phase === 'haul' ? 0.5 : 0.28) * smoothstep(0, 4, tail - a);
      E.x[i] = p.x;
      E.z[i] = p.z;
      E.w[i] = Math.min(this.W(tail - s), 4) + 1.2 + 1.4 * e;
      E.f[i] = i === M - 1 ? 0 : f + 0.9 * e;
    }
  },
};
const R_OPEN = [7, 16],
  _gDown = new V3(0, -1, 0);
/* how full the bag looks before it is weighed: by how much of the shoal it took */
TRAWL.bagGuess = function () {
  if (!this.fishing) return 0;
  return clamp(0.35 + 0.65 * Math.sqrt(this.got * (this.shoal ? this.shoal.rich : 0.2)), 0.35, 1);
};

/* ===== The catch on the deck: fish that fall, lie, flap, and are thrown below =====
   An instanced fish for each family of shape (js/fishgen.js, `low`), in her frame. Each lies in a heap by the stern in the place its number has (the first at the
   bottom), so the heap grows from the planks up and is taken down from the top. */
const CATCH = {
  meshes: {}, // family → its instances
  BIG: 1.9, // m: the largest fish drawn on the deck
  SMALL: 0.36,
  used: {}, // family → how many of them this haul has
  items: [],
  n: 0, // how many this haul shows
  poured: 0,
  lying: 0,
  acc: 0,
  _m: new THREE.Matrix4(),
  _q: new THREE.Quaternion(),
  _e: new THREE.Euler(0, 0, 0, 'YXZ'),
  _p: new V3(),
  _s: new V3(),
  _c: new THREE.Color(),

  init() {
    const rnd = seeded(0xf15);
    for (const f in FISHGEN.FAM) {
      const m = (this.meshes[f] = KIT.many(FISHGEN.low(f), SHIP.model.mat, TRAWL.N));
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.visible = false;
      m.count = 0;
      SHIP.model.group.add(m);
    }
    for (let i = 0; i < TRAWL.N; i++) {
      // its place in the heap: widest at the planks, higher towards the middle
      const r = Math.sqrt(rnd()),
        a = rnd() * TAU,
        h = i / TRAWL.N;
      this.items.push({
        st: 0,
        hx: -11.25 + Math.cos(a) * r * 1.45 * (1 - 0.35 * h),
        hz: Math.sin(a) * r * 1.75 * (1 - 0.35 * h),
        hy: TRAWLER.DECK + 0.1 + h * 0.95 * (1 - 0.75 * r * r),
        yaw: rnd() * TAU,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        roll: 0,
        rx: 0,
        s: 1,
        t: 0,
        flop: 0,
      });
    }
  },
  /* what will pour out: so many fish for so many kilos, of the haul's kinds in their shares */
  load(h) {
    const N = TRAWL.N;
    this.n = Math.round(clamp(0.16 + 0.84 * Math.pow(h.kg / FISH.MAX, 0.7), 0.16, 1) * N);
    for (const f in this.meshes) this.used[f] = 0;
    for (let i = 0; i < this.n; i++) {
      // the topmost are one of each kind: what came up alone is seen, and lies on the heap
      let w = h.rows[this.n - 1 - i];
      if (!w) {
        let r = Math.random() * h.kg;
        for (const q of h.rows) {
          if (q.n === 1 && q !== h.rows[0]) continue;
          w = q;
          if ((r -= q.kg) <= 0) break;
        }
      }
      const it = this.items[i],
        k = w.kind,
        F = FISHGEN.FAM[k.fam],
        M = this.meshes[k.fam];
      it.fam = k.fam;
      it.at = this.used[k.fam]++;
      it.legend = k.rare === 'l';
      // (its size as drawn: larger than life for the small ones, or they would be specks)
      it.s = clamp(0.5 * Math.pow(w.n === 1 ? w.best : k.kg[0], 0.2), this.SMALL, this.BIG) * rand(0.88, 1.12);
      it.fat = k.g.h && F.h ? clamp(k.g.h / F.h, 0.5, 1.9) : 1;
      // (wet scales: lighter than the back's own colour)
      KIT.tint(M, it.at, this._c.setHex(k.back).lerp(_belly.setHex(k.belly), 0.35 + 0.3 * Math.random()));
      it.st = 0;
    }
    this.poured = 0;
    this.acc = 0;
  },
  clear() {
    for (const it of this.items) it.st = 0;
    this.lying = this.n = this.poured = 0;
    for (const f in this.meshes) {
      this.meshes[f].count = 0;
      this.meshes[f].visible = false;
    }
  },
  /* the crew take the topmost: thrown from the heap to the open hold (js/crew.js gives the hand it leaves) */
  toss(from) {
    for (let i = this.n - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.st !== 2) continue;
      const tm = 0.95,
        to = [-5 + rand(-0.5, 0.5), TRAWLER.DECK + 0.35, rand(-0.45, 0.45)];
      Object.assign(it, { st: 3, t: 0, x: from[0], y: from[1], z: from[2] });
      it.vx = (to[0] - it.x) / tm;
      it.vz = (to[2] - it.z) / tm;
      it.vy = (to[1] - it.y) / tm + 0.5 * 9.8 * tm;
      return true;
    }
    return false;
  },
  update(dt) {
    const R = TRAWL;
    if (!this.n) return;
    if (R.phase === 'spill' && this.poured < this.n) {
      // out of the bag's foot, a stream that thins
      this.acc += (dt * this.n) / (R.TIME.spill - 1.2);
      const n = GEAR.neck,
        ax = GEAR.ax;
      while (this.acc >= 1 && this.poured < this.n) {
        this.acc--;
        const it = this.items[this.poured++],
          l = 2.6;
        Object.assign(it, {
          st: 1,
          t: 0,
          x: n.x + ax.x * l + rand(-0.4, 0.4),
          y: n.y + ax.y * l + rand(-0.3, 0.2),
          z: n.z + ax.z * l + rand(-0.4, 0.4),
          rx: rand(-9, 9),
          roll: rand(TAU),
        });
        // (so that it lands in its own place)
        const tm = 0.62;
        it.vx = (it.hx - it.x) / tm;
        it.vz = (it.hz - it.z) / tm;
        it.vy = (it.hy - it.y) / tm + 0.5 * 9.8 * tm;
      }
    }
    let shown = 0,
      lying = 0;
    for (let i = 0; i < this.n; i++) {
      const it = this.items[i];
      it.t += dt;
      let tilt = 0,
        roll = 0;
      if (it.st === 1 || it.st === 3) {
        it.vy -= 9.8 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.roll += it.rx * dt;
        tilt = Math.sin(it.roll) * 0.9;
        roll = it.roll;
        if (it.st === 1 && it.y <= it.hy && it.vy < 0) {
          it.st = 2;
          it.t = 0;
          it.flop = rand(0.1, 1.5);
        } else if (it.st === 3 && it.vy < 0 && it.y < TRAWLER.DECK + 0.45) it.st = 4;
      }
      if (it.st === 2) {
        lying++;
        // it flaps now and then, less and less
        it.flop -= dt;
        let up = 0,
          wag = 0;
        if (it.flop < 0) {
          const u = -it.flop / 0.32;
          if (u >= 1) it.flop = rand(0.3, 1.5) * (1 + it.t * 0.22);
          else {
            up = Math.sin(u * Math.PI) * 0.22;
            wag = Math.sin(u * 12) * 0.5;
          }
        }
        it.x = it.hx;
        it.y = it.hy + up;
        it.z = it.hz;
        // (they lie on their sides)
        // (a ray on its belly)
        roll = (it.fam === 'ray' || it.fam === 'squid' ? 0 : Math.PI / 2) + Math.sin(it.yaw * 5) * 0.35 + wag;
        tilt = Math.sin(it.yaw * 3) * 0.14;
      }
      if (it.st === 0 || it.st === 4) this._s.setScalar(0);
      else this._s.set(it.s, it.s * it.fat, it.s);
      this._q.setFromEuler(this._e.set(roll, it.yaw, tilt));
      this.meshes[it.fam].setMatrixAt(it.at, this._m.compose(this._p.set(it.x, it.y, it.z), this._q, this._s));
      // a legend glows on the deck
      if (it.legend && it.st && it.st < 4)
        FX.glow.add(SHIP.local(_gLeg.set(it.x, it.y + 0.15, it.z), _gLeg), _gold, 3.4, 0.5 + 0.12 * Math.sin(T * 2.1));
      if (it.st && it.st < 4) shown++;
    }
    this.lying = lying + (R.phase === 'spill' ? 1 : 0);
    for (const f in this.meshes) {
      const M = this.meshes[f];
      M.count = this.used[f];
      M.visible = shown > 0 && this.used[f] > 0;
      if (M.visible) M.instanceMatrix.needsUpdate = true;
    }
    if (!shown && R.phase === 'stow') this.clear();
  },
};
const _belly = new THREE.Color(),
  _gold = new THREE.Color(1, 0.72, 0.28),
  _gLeg = new V3();
