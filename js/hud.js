'use strict';
/* ===== What is drawn over the picture: the compass =====
   A ship's compass in a corner, and a second way to steer (the user, 2026-12-19): **it is the view seen from above**
   — its top is where the camera looks, in either view — so a click on it means the same direction as a click on the
   sea would: the card turns under a fixed lubber's mark as the view swings, the little ship in its middle lies as she
   heads.
   - a click on the card: hold that bearing, full ahead (`HELM.setCourse`) — a brass bug rides the rim at it;
   - a click on the ship in the middle: nothing is ordered any more (`HELM.release`). **While the user has ordered
     something she is amber, with a ring round her** (`HELM.told`; the user, 2026-12-20): that is what to click to give
     her back to the skipper, and then she is ivory again;
   - a flag on the rim is the bearing of the marker buoy; **a small fish that of the nearest shoal** worth fishing — a
     click on it sends her there to fish it (`HELM.goFish`), and it turns to brass while she is on her way.
   - a small anchor that of the nearest harbour in range: a click on it sends her there (`PORT.order`).
   Under it: the water she is in and its depth (stage 3: js/world.js's zones), the nearest island in sight with its
   bearing, and what the user has ordered — nothing when the skipper has her (the user, 2026-12-19). Her heading and
   speed in figures only on a telephone, which has no dials.
   It is an SVG built here (no file is loaded, no font: the letters are the system's serif). Its parts are turned by
   their `transform` and only when the angle has changed by a tenth of a degree; the words are written when they
   change. Property `compass` (CFG.compass) hides it. */
/* ===== The instruments after dark =====
   By day the dials are read by the day's own light. As it goes a veil comes over their faces (`veil`), their brass dulls
   (`dull`), and what is read on them — marks, words, hands — shines by itself in a soft green, as if painted with
   phosphorus (`paint`): the compass, the telegraph and the gauges all alike (the user, 2026-12-19). `night(n)`, 0 day …
   1 night, changes nothing but colours, and only when the light has changed by a step. */
const LUME = {
  GLOW: [172, 255, 196],
  HALO: '#37ff80', // round a word or a hand, thin
  VEIL: 0.8, // how much of a face the dark takes
  BRASS: 0.4, // how bright the brass is then
  // the faces darken with the dusk, but the paint takes over within this part of it: half way both would be one grey,
  // and nothing to read
  TURN: [0.4, 0.56],
  STEPS: 60,
  n: 0,
  items: [],
  veils: [],
  brass: [],
  rgb: h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
  /* an element whose colour (`by`: fill or stroke) goes over to the glow's, so much of it (`k`); `halo`: how wide a
     bloom it has; `to`: another colour instead (what is not to be seen at night) */
  paint(e, { k = 1, halo = 0, by = 'fill', to = null } = {}) {
    const it = { e, by, k, halo, day: this.rgb(e.getAttribute(by)), to: to ? this.rgb(to) : this.GLOW };
    if (halo) {
      for (const [a, v] of [
        ['stroke', this.HALO],
        ['stroke-width', halo],
        ['stroke-linejoin', 'round'],
        ['paint-order', 'stroke'],
      ])
        e.setAttribute(a, v);
    }
    this.items.push(it);
    e.lume = it;
    this.put(it);
    return e;
  },
  put(it) {
    const lit = smoothstep(this.TURN[0], this.TURN[1], this.n),
      c = it.day.map((v, i) => Math.round(lerp(v, it.to[i], lit * it.k)));
    it.e.setAttribute(it.by, `rgb(${c})`);
    if (it.halo) it.e.setAttribute('stroke-opacity', (0.3 * lit).toFixed(3));
  },
  /* its colour by day is another one now; `k`: so much of it goes over to the glow's (0: the same by night) */
  day(e, hex, k = e.lume.k) {
    e.lume.day = this.rgb(hex);
    e.lume.k = k;
    this.put(e.lume);
  },
  /* the dark over a face: put in after the face and before what shines on it */
  veil(r, parent) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [a, v] of [
      ['r', r],
      ['fill', '#04080d'],
      ['opacity', 0],
      ['pointer-events', 'none'],
    ])
      e.setAttribute(a, v);
    parent.appendChild(e);
    this.veils.push(e);
  },
  dull(e) {
    this.brass.push(e);
    return e;
  },
  night(n) {
    n = Math.round(n * this.STEPS) / this.STEPS;
    if (n === this.n) return;
    this.n = n;
    for (const it of this.items) this.put(it);
    for (const e of this.veils) e.setAttribute('opacity', (this.VEIL * n).toFixed(3));
    for (const e of this.brass) e.style.filter = n ? `brightness(${lerp(1, this.BRASS, n).toFixed(3)})` : '';
  },
};
const HUD = {
  el: null,
  card: null,
  ship: null,
  bug: null,
  flag: null,
  fish: null,
  shoal: null, // the one the fish on the rim points to
  HULL: ['#f1e8cd', '#ff9d2e'], // the little ship in the middle: the skipper's, under the user's order
  FISH: [0.4, 0.092], // where that fish is, of the drawing's width from its middle, and how near a click on it is
  l1: null,
  l2: null,
  l3: null,
  l4: null,
  SIGHT: 6000, // m: an island this near is named under the compass
  was: {},
  POINTS: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  HUB: 0.24, // of the radius: a click nearer the middle than this is on the ship
  KNOT: 1.944,

  /* where the view looks, a bearing in degrees */
  viewAz() {
    return CFG.cam === 'iso' ? CAM.ISO_AZ : CAM.az;
  },
  init() {
    const NS = 'http://www.w3.org/2000/svg',
      mk = (tag, at, parent) => {
        const e = document.createElementNS(NS, tag);
        for (const k in at) e.setAttribute(k, at[k]);
        if (parent) parent.appendChild(e);
        return e;
      },
      pol = (r, deg) => [r * Math.sin(deg * DEG), -r * Math.cos(deg * DEG)],
      pts = a => a.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
    const box = (this.el = document.createElement('div'));
    box.id = 'compass';
    const svg = mk('svg', { viewBox: '-104 -104 208 208', role: 'img', 'aria-label': 'Compass' }, box);
    const defs = mk('defs', {}, svg);
    const grad = (id, kind, at, stops) => {
      const g = mk(kind, { id, ...at }, defs);
      for (const [o, c, a] of stops) mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a ?? 1 }, g);
    };
    grad('cBrass', 'linearGradient', { x1: 0.15, y1: 0, x2: 0.85, y2: 1 }, [
      [0, '#f3dc9c'],
      [0.35, '#b98a3a'],
      [0.6, '#7a5620'],
      [1, '#d9b566'],
    ]);
    grad('cCard', 'radialGradient', { cx: 0.5, cy: 0.42, r: 0.62 }, [
      [0, '#17355a'],
      [0.7, '#0c1f3a'],
      [1, '#071225'],
    ]);
    grad('cGlass', 'linearGradient', { x1: 0.2, y1: 0, x2: 0.7, y2: 1 }, [
      [0, '#ffffff', 0.2],
      [0.45, '#ffffff', 0.02],
      [1, '#ffffff', 0],
    ]);
    // the bezel
    mk('circle', { r: 101, fill: '#05080f', opacity: 0.55 }, svg);
    mk('circle', { r: 99, fill: 'url(#cBrass)' }, svg);
    mk('circle', { r: 90.5, fill: '#1b1408' }, svg);
    LUME.veil(101, svg);
    // ---- the card: everything that turns with the world
    const card = (this.card = mk('g', {}, svg));
    mk('circle', { r: 89, fill: 'url(#cCard)' }, card);
    mk('circle', { r: 71, fill: 'none', stroke: '#e9dfc4', 'stroke-width': 0.5, opacity: 0.35 }, card);
    mk('circle', { r: 50, fill: 'none', stroke: '#e9dfc4', 'stroke-width': 0.4, opacity: 0.22 }, card);
    LUME.veil(89.5, card);
    for (let d = 0; d < 360; d += 5) {
      const big = d % 45 === 0,
        mid = d % 15 === 0,
        a = pol(88, d),
        b = pol(big ? 78 : mid ? 81.5 : 84.5, d);
      const tick = mk(
        'line',
        {
          x1: a[0],
          y1: a[1],
          x2: b[0],
          y2: b[1],
          stroke: '#e9dfc4',
          'stroke-width': big ? 1.5 : mid ? 0.9 : 0.5,
          opacity: big ? 0.95 : mid ? 0.7 : 0.45,
        },
        card
      );
      LUME.paint(tick, { by: 'stroke' });
    }
    // the rose: sixteen points, each a light half and a dark one; the north one red
    const point = (deg, len, half, light, dark) => {
      const tip = pol(len, deg),
        l = pol(half, deg - 90),
        r = pol(half, deg + 90);
      // (by night only the four long points shine, and those faintly)
      LUME.paint(
        mk('polygon', { points: pts([tip, l, [0, 0]]), fill: light }, card),
        len > 50 ? { k: 0.75 } : { to: '#16202a' }
      );
      LUME.paint(mk('polygon', { points: pts([tip, r, [0, 0]]), fill: dark }, card), { to: '#0c141b' });
    };
    for (let d = 22.5; d < 360; d += 45) point(d, 30, 3.2, '#8f8a78', '#4d4a40');
    for (let d = 45; d < 360; d += 90) point(d, 44, 5.5, '#cfc6ab', '#6f6a5b');
    for (const d of [90, 180, 270]) point(d, 60, 8, '#f1e8cd', '#857f6c');
    point(0, 62, 8.5, '#ee6a4a', '#a23a26');
    for (const [t, d, sz, col] of [
      ['N', 0, 17, '#ff7d5c'],
      ['E', 90, 14, '#f1e8cd'],
      ['S', 180, 14, '#f1e8cd'],
      ['W', 270, 14, '#f1e8cd'],
    ]) {
      const p = pol(69, d),
        e = mk(
          'text',
          {
            x: p[0],
            y: p[1],
            fill: col,
            'font-size': sz,
            'font-weight': 700,
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            transform: `rotate(${d} ${p[0].toFixed(2)} ${p[1].toFixed(2)})`,
          },
          card
        );
      e.textContent = t;
      LUME.paint(e, { halo: 4 });
    }
    // on the rim: the course ordered (a brass bug), the marker (a flag), the nearest shoal (a fish)
    this.bug = mk('g', { visibility: 'hidden' }, card);
    mk(
      'polygon',
      {
        points: '0,-78 -7,-97 7,-97',
        fill: '#ffd76a',
        stroke: '#3a2a08',
        'stroke-width': 1.2,
        'stroke-linejoin': 'round',
      },
      this.bug
    );
    this.flag = mk('g', { visibility: 'hidden' }, card);
    mk('line', { x1: 0, y1: -74, x2: 0, y2: -93, stroke: '#1b1408', 'stroke-width': 1.6 }, this.flag);
    mk(
      'polygon',
      { points: '0,-93 11,-89.5 0,-86', fill: '#ff7a33', stroke: '#1b1408', 'stroke-width': 0.8 },
      this.flag
    );
    this.fish = mk('g', { visibility: 'hidden' }, card);
    this.fin = mk(
      'path',
      {
        d: 'M0,-90 C4,-86 4,-80 1,-77 L4,-73 L-4,-73 L-1,-77 C-4,-80 -4,-86 0,-90 Z',
        // (larger than it was drawn, about its own middle: it is a button)
        transform: 'translate(0 -83) scale(1.4) translate(0 82)',
        fill: '#8fe0d2',
        stroke: '#06202a',
        'stroke-width': 0.9,
        'stroke-linejoin': 'round',
      },
      this.fish
    );
    this.anchor = mk('g', { visibility: 'hidden' }, card);
    this.fluke = mk(
      'path',
      {
        d: 'M0,-92 L0,-74 M-4.5,-87 L4.5,-87 M-8,-80 C-7.5,-75 -4,-73.5 0,-73.5 C4,-73.5 7.5,-75 8,-80',
        fill: 'none',
        stroke: '#f1e8cd',
        'stroke-width': 2.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      this.anchor
    );
    mk('circle', { cy: -94.4, r: 2.4, fill: 'none', stroke: '#f1e8cd', 'stroke-width': 1.7 }, this.anchor);
    // ---- the ship in the middle, lying as she heads
    this.ship = mk('g', {}, svg);
    mk('circle', { r: 21, fill: '#071225', opacity: 0.72, stroke: '#e9dfc4', 'stroke-width': 0.5 }, this.ship);
    this.ring = mk('circle', { r: 21, fill: 'none', stroke: this.HULL[1], 'stroke-width': 2 }, this.ship);
    this.ring.setAttribute('visibility', 'hidden');
    this.hull = mk(
      'path',
      {
        d: 'M0,-17 C5,-10 6.5,-3 6.5,4 L6,14 L-6,14 L-6.5,4 C-6.5,-3 -5,-10 0,-17 Z',
        fill: this.HULL[0],
        stroke: '#1b1408',
        'stroke-width': 1,
        'stroke-linejoin': 'round',
      },
      this.ship
    );
    LUME.paint(this.hull, { k: 0.85 });
    const house = mk('rect', { x: -3.4, y: -6, width: 6.8, height: 6.5, rx: 1, fill: '#b23a2c' }, this.ship);
    LUME.paint(house, { to: '#1d3a2a' });
    // ---- what does not turn: the lubber's mark at the top, the glass
    LUME.paint(
      mk('polygon', { points: '0,-76 -6,-90 6,-90', fill: '#f3dc9c', stroke: '#1b1408', 'stroke-width': 1 }, svg)
    );
    mk('circle', { r: 89, fill: 'url(#cGlass)', 'pointer-events': 'none' }, svg);
    this.l1 = document.createElement('div');
    this.l1.className = 'hd';
    this.l2 = document.createElement('div');
    this.l2.className = 'md';
    this.l3 = document.createElement('div');
    this.l3.className = 'zn';
    this.l4 = document.createElement('div');
    this.l4.className = 'md';
    box.append(this.l1, this.l3, this.l4, this.l2);
    document.body.appendChild(box);
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const r = svg.getBoundingClientRect();
      this.click((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
      e.preventDefault();
    });
    this.update(0);
  },
  /* a click at (x, y) of the compass, each −0.5 … 0.5 from its middle */
  click(x, y) {
    // (the drawing's 104 units to a side against the card's 89)
    const r = Math.hypot(x, y) * (208 / 89);
    if (r > 1.14) return;
    if (r < this.HUB) {
      if (HELM.told) SOUND.bell(1);
      HELM.release();
    } else {
      // (the fish and the anchor: the nearer of the two to the click)
      const f = this.shoal ? this.off(this.shoal, x, y) : Infinity,
        a = PORT.near ? this.off(PORT.near, x, y) : Infinity;
      if (f < this.FISH[1] && f <= a) HELM.goFish(this.shoal);
      else if (a < this.FISH[1]) PORT.order();
      else HELM.setCourse(this.viewAz() * DEG + Math.atan2(x, -y));
    }
  },
  /* how far a click is from the mark on the rim of a place in the world */
  off(s, x, y) {
    const a = this.bearing(s) - this.viewAz() * DEG;
    return Math.hypot(x - Math.sin(a) * this.FISH[0], y + Math.cos(a) * this.FISH[0]);
  },
  /* the bearing of a place in the world from her, radians */
  bearing(s) {
    return Math.atan2(s.x - ORIGIN.x - SHIP.x, -(s.z - ORIGIN.z - SHIP.z));
  },
  turn(el, key, deg, on) {
    const w = this.was,
      v = on === false ? null : Math.round(deg * 10) / 10;
    if (w[key] === v) return;
    w[key] = v;
    if (v === null) el.setAttribute('visibility', 'hidden');
    else {
      el.setAttribute('visibility', 'visible');
      el.setAttribute('transform', `rotate(${v})`);
    }
  },
  text(el, key, s) {
    if (this.was[key] === s) return;
    this.was[key] = s;
    el.textContent = s;
  },
  update() {
    if (!this.el) return;
    const show = !!CFG.compass;
    if (this.was.show !== show) {
      this.was.show = show;
      this.el.style.display = show ? '' : 'none';
    }
    if (!show) return;
    const S = SHIP,
      H = HELM,
      az = this.viewAz(),
      brg = (x, z) => Math.atan2(x - S.x, -(z - S.z)) / DEG;
    this.turn(this.card, 'card', -az);
    this.turn(this.ship, 'ship', S.hdg / DEG - az);
    const told = H.told;
    if (this.was.told !== told) {
      this.was.told = told;
      LUME.day(this.hull, this.HULL[told ? 1 : 0], told ? 0 : 0.85);
      this.ring.setAttribute('visibility', told ? 'visible' : 'hidden');
    }
    this.turn(this.bug, 'bug', H.crs ? H.crs.hdg / DEG : 0, !!H.crs);
    this.turn(this.flag, 'flag', H.mark ? brg(H.mark.x, H.mark.z) : 0, !!H.mark);
    const q = H.quarry(),
      sh = (this.shoal = q || TRAWL.shoals.find(s => s.k > 0.5 && !TRAWL.fished.has(s.id)) || null);
    this.turn(this.fish, 'fish', sh ? this.bearing(sh) / DEG : 0, !!sh);
    if (this.was.sent !== !!q) {
      this.was.sent = !!q;
      this.fin.setAttribute('fill', q ? '#ffd76a' : '#8fe0d2');
    }
    const hb = PORT.near;
    this.turn(this.anchor, 'anchor', hb ? this.bearing(hb) / DEG : 0, !!hb);
    if (this.was.called !== !!PORT.phase) {
      this.was.called = !!PORT.phase;
      this.fluke.setAttribute('stroke', PORT.phase ? '#ffd76a' : '#f1e8cd');
    }
    const hd = ((Math.round(S.hdg / DEG) % 360) + 360) % 360,
      pt = this.POINTS[Math.round(hd / 22.5) % 16];
    this.text(
      this.l1,
      'l1',
      `${String(hd).padStart(3, '0')}° ${pt}  ·  ${(Math.max(0, S.v) * this.KNOT).toFixed(1)} kn`
    );
    const dist = p => Math.round(Math.hypot(p.x - S.x, p.z - S.z) / 10) * 10;
    this.text(
      this.l2,
      'l2',
      H.mode === 'mark'
        ? `TO THE MARKER · ${dist(H.mark)} m`
        : H.mode === 'course'
          ? `COURSE ${String(((Math.round(H.crs.hdg / DEG) % 360) + 360) % 360).padStart(3, '0')}°`
          : H.mode === 'fish' && q
            ? `TO THE SHOAL · ${Math.round(q.dist / 10) * 10} m`
            : H.mode === 'port' && PORT.p && PORT.asked
              ? PORT.words()
              : T < PORT.noteT
                ? PORT.note
                : ''
    );
    // the water: its zone and depth (to the metre in shallows, to ten in deep water)
    const wx = ORIGIN.x + S.x,
      wz = ORIGIN.z + S.z,
      dep = WORLD.depth(wx, wz),
      dm = dep < 100 ? Math.round(dep) : Math.round(dep / 10) * 10;
    this.text(this.l3, 'l3', `${WORLD.zone(WORLD.temp(wx, wz)).name.toUpperCase()} · ${dm} m`);
    const st = LAND.sight(this.SIGHT),
      nm = st ? (st.f.light ? st.f.light.name : st.f.name).toUpperCase() : '';
    this.text(
      this.l4,
      'l4',
      st
        ? `${nm} · ${(st.d / 1000).toFixed(1)} km ${this.POINTS[Math.round((((st.brg % 360) + 360) % 360) / 22.5) % 16]}`
        : ''
    );
  },
};
