'use strict';
/* ===== The bridge: the engine telegraph and the gauges =====
   Beside the compass, of a size with it and of the same brass (the user, 2026-12-19: these in place of an echo sounder).
   - **The telegraph** is the throttle: a lever over a dial of five orders, STOP … FULL AHEAD (`ORDERS`). Its lever lies at
     what is asked of the engine; the small red hand answers as the engine room does — what the engine is doing now. A
     click on an order, or the lever dragged to it, is the user's (`HELM.setEngine`): she runs at that whoever steers,
     but no faster than her gear in the water or a danger ahead lets her; a click on the hub in the middle gives the
     engine back. Nobody having touched it, the lever moves by itself: it is the skipper's.
   - **The gauges**: her speed, the water under her, how full her hold is, her rudder, the strain on the warps; and a
     clock with the hour of the scene.
   - Under them what the gear is doing, in words.
   One SVG a dial, built here; a hand is turned only when it has moved by half a degree, words are written only when they
   change. Property `instruments` (CFG.instruments) hides it all. */
const BRIDGE = {
  ORDERS: [
    { k: 0, t: ['STOP'], say: 'ENGINE STOPPED' },
    { k: 0.25, t: ['DEAD', 'SLOW'], say: 'DEAD SLOW AHEAD' },
    { k: 0.5, t: ['SLOW'], say: 'SLOW AHEAD' },
    { k: 0.75, t: ['HALF'], say: 'HALF AHEAD' },
    { k: 1, t: ['FULL'], say: 'FULL AHEAD' },
  ],
  SWEEP: 104, // degrees to each side of the dial's top the orders lie in
  HUB: 0.27, // of the dial's radius: a click nearer the middle is on the hub
  KNOT: 1.944,
  DEEP: [0, 10, 50, 200, 600], // m: the depth gauge's marks, evenly apart — it is the shallows that matter
  STRAIN: { tow: 3.4, heave: 4.3, net: 1.4, MAX: 6 }, // t on the warps: towing, hauling them, the net alone
  el: null,
  was: {},
  g: {}, // the gauges: { hand, lo, hi, at (what it shows) }
  strain: 0,
  _n: 0,

  mk(tag, at, parent) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (parent) parent.appendChild(e);
    return e;
  },
  /* a place r from the middle at so many degrees from the top, clockwise */
  pol: (r, deg) => [+(r * Math.sin(deg * DEG)).toFixed(2), +(-r * Math.cos(deg * DEG)).toFixed(2)],
  /* a sector of a ring between r0 and r1, from a to b degrees */
  arc(r0, r1, a, b) {
    const big = b - a > 180 ? 1 : 0,
      [x0, y0] = this.pol(r1, a),
      [x1, y1] = this.pol(r1, b),
      [x2, y2] = this.pol(r0, b),
      [x3, y3] = this.pol(r0, a);
    return `M${x0},${y0} A${r1},${r1} 0 ${big} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${big} 0 ${x3},${y3} Z`;
  },
  word(svg, t, x, y, size, o = {}) {
    const e = this.mk(
      'text',
      {
        x,
        y,
        fill: '#1d1a14',
        'font-size': size,
        'font-weight': 700,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        ...o,
      },
      svg
    );
    e.textContent = t;
    return LUME.paint(e, { halo: size * 0.2 });
  },
  /* a dial's case: the brass bezel and its face, with gradients of its own (a hidden drawing's are not to be had) */
  dial(parent, cls, label) {
    const mk = this.mk,
      svg = mk('svg', { viewBox: '-104 -104 208 208', class: cls, role: 'img', 'aria-label': label }, parent),
      defs = mk('defs', {}, svg),
      n = ++this._n,
      grad = (id, kind, at, stops) => {
        const g = mk(kind, { id: id + n, ...at }, defs);
        for (const [o, c, a] of stops) mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a ?? 1 }, g);
        return `url(#${id + n})`;
      };
    const brass = grad('bBrass', 'linearGradient', { x1: 0.15, y1: 0, x2: 0.85, y2: 1 }, [
        [0, '#f3dc9c'],
        [0.35, '#b98a3a'],
        [0.6, '#7a5620'],
        [1, '#d9b566'],
      ]),
      enamel = grad('bFace', 'radialGradient', { cx: 0.5, cy: 0.4, r: 0.68 }, [
        [0, '#fbf5e3'],
        [0.75, '#ece2c6'],
        [1, '#c9bb95'],
      ]);
    svg.glass = grad('bGlass', 'linearGradient', { x1: 0.2, y1: 0, x2: 0.7, y2: 1 }, [
      [0, '#ffffff', 0.34],
      [0.42, '#ffffff', 0.03],
      [1, '#ffffff', 0],
    ]);
    svg.brass = brass;
    mk('circle', { r: 101, fill: '#05080f', opacity: 0.55 }, svg);
    mk('circle', { r: 99, fill: brass }, svg);
    mk('circle', { r: 90.5, fill: '#1b1408' }, svg);
    mk('circle', { r: 89, fill: enamel }, svg);
    // four screws in the bezel
    for (const d of [45, 135, 225, 315]) {
      const [x, y] = this.pol(94.8, d);
      mk('circle', { cx: x, cy: y, r: 2.5, fill: '#6b4a1a', stroke: '#f3dc9c', 'stroke-width': 0.6 }, svg);
    }
    // (what is painted on a face — an order's sector, a gauge's bands — goes into `under`, and is in the dark with it)
    svg.under = mk('g', {}, svg);
    LUME.veil(101, svg);
    return svg;
  },
  angle(k) {
    return (k * 2 - 1) * this.SWEEP;
  },
  telegraph(box) {
    const mk = this.mk,
      svg = this.dial(box, 'telegraph', 'Engine telegraph'),
      n = this.ORDERS.length,
      w = (2 * this.SWEEP) / (n - 1); // a sector's width, degrees
    this.cells = this.ORDERS.map((o, i) => {
      const a = this.angle(o.k),
        cell = mk('path', { d: this.arc(41, 87, a - w / 2, a + w / 2), fill: '#1c4f7c', opacity: 0 }, svg.under);
      // the words lie along the rim: each order is read from the middle of the dial
      const g = mk('g', { transform: `rotate(${a})` }, svg);
      o.words = o.t.map((t, j) =>
        this.word(g, t, 0, -72 + (j - (o.t.length - 1) / 2) * 14, i === 0 ? 15 : 13.5, {
          'letter-spacing': 0.6,
          fill: i === 0 ? '#a3261c' : '#1d1a14',
        })
      );
      return cell;
    });
    for (let i = 0; i <= n; i++) {
      const a = -this.SWEEP - w / 2 + i * w,
        p = this.pol(41, a),
        q = this.pol(88, a);
      const rule = mk('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: '#1d1a14', 'stroke-width': 1.3 }, svg);
      LUME.paint(rule, { by: 'stroke', k: 0.6 });
    }
    const ring = mk('circle', { r: 41, fill: 'none', stroke: '#1d1a14', 'stroke-width': 1.3 }, svg);
    LUME.paint(ring, { by: 'stroke', k: 0.6 });
    this.word(svg, 'AHEAD', 0, 62, 11.5, { 'letter-spacing': 2.4 });
    this.word(svg, 'FISHY · 28 m', 0, 77, 7, { 'font-weight': 400, opacity: 0.75 });
    // the answer from the engine room: a slim red hand inside the ring
    this.reply = mk('g', {}, svg);
    LUME.paint(mk('polygon', { points: '0,-58 -4.5,-38 4.5,-38', fill: '#c23a2a' }, this.reply), { halo: 4 });
    mk('circle', { r: 89, fill: svg.glass, 'pointer-events': 'none' }, svg);
    // the lever: over the glass; its end is a frame round the order it lies at, so that the word is read through it, and
    // a knob to take hold of past the rim
    this.lever = LUME.dull(mk('g', {}, svg));
    for (const [c, w] of [
      ['#3a2a08', 7.4],
      [svg.brass, 5],
    ]) {
      mk('path', { d: 'M0,0 L0.01,-54', stroke: c, 'stroke-width': w + 2.6 }, this.lever);
      mk(
        'rect',
        { x: -25, y: -89, width: 50, height: 34, rx: 6, fill: 'none', stroke: c, 'stroke-width': w },
        this.lever
      );
    }
    mk('circle', { cy: -97, r: 10, fill: '#15110c', stroke: '#f3dc9c', 'stroke-width': 1.2 }, this.lever);
    mk('circle', { cx: -3, cy: -100, r: 2.6, fill: '#ffffff', opacity: 0.4 }, this.lever);
    LUME.dull(mk('circle', { r: 21, fill: svg.brass, stroke: '#3a2a08', 'stroke-width': 1.2 }, svg));
    // the hub's lamp: lit while the order is the user's
    this.lamp = mk('circle', { r: 7.5, fill: '#3a2a08', stroke: '#1b1408', 'stroke-width': 1 }, svg);
    const at = e => {
      const r = svg.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5];
    };
    let held = false;
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const [x, y] = at(e);
      held = this.click(x, y);
      // (a pointer that is not there any more cannot be held: the click has done its work)
      if (held && e.pointerId !== undefined)
        try {
          svg.setPointerCapture(e.pointerId);
        } catch (q) {
          held = false;
        }
      e.preventDefault();
    });
    svg.addEventListener('pointermove', e => {
      if (held && e.buttons & 1) this.click(...at(e), true);
    });
    svg.addEventListener('pointerup', () => (held = false));
    svg.addEventListener('pointercancel', () => (held = false));
  },
  /* a click at (x, y) of the dial, each −0.5 … 0.5 from its middle; `drag`: the lever is being moved → true if the lever
     was taken hold of */
  click(x, y, drag) {
    const r = Math.hypot(x, y) * (208 / 89);
    if (!drag && r > 1.16) return false;
    if (r < this.HUB) {
      if (!drag) HELM.setEngine(null);
      return false;
    }
    const a = Math.atan2(x, -y) / DEG,
      n = this.ORDERS.length,
      w = (2 * this.SWEEP) / (n - 1);
    // (under the last of the orders is the maker's plate; a lever dragged there stays at its stop)
    if (!drag && Math.abs(a) > this.SWEEP + w / 2) return false;
    HELM.setEngine(this.ORDERS[clamp(Math.round((a + this.SWEEP) / w), 0, n - 1)].k);
    return true;
  },
  /* a gauge: its name, its unit, marks [value 0 … 1, word], its hand's sweep from lo to hi degrees; `bands`: [from, to,
     colour] of the sweep */
  gauge(box, key, name, unit, marks, bands = [], lo = -130, hi = 130) {
    const mk = this.mk,
      svg = this.dial(box, 'gauge', name);
    for (const [a, b, c] of bands)
      mk('path', { d: this.arc(76, 86, lerp(lo, hi, a), lerp(lo, hi, b)), fill: c, opacity: 0.8 }, svg.under);
    marks.forEach(([v, t], i) => {
      const a = lerp(lo, hi, v),
        line = (d, r, sw) => {
          const p = this.pol(87, d),
            q = this.pol(r, d);
          const mark = mk(
            'line',
            { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: '#1d1a14', 'stroke-width': sw },
            svg
          );
          LUME.paint(mark, { by: 'stroke', k: sw > 2 ? 1 : 0.7 });
        };
      line(a, 72, 2.6);
      if (i < marks.length - 1)
        for (let j = 1; j < 5; j++) line(lerp(a, lerp(lo, hi, marks[i + 1][0]), j / 5), 80, 1.1);
      const p = this.pol(52, a);
      this.word(svg, t, p[0], p[1], 25);
    });
    this.word(svg, name, 0, 59, 19, { 'letter-spacing': 0.5 });
    this.word(svg, unit, 0, 76, 13, { 'font-weight': 400, 'font-style': 'italic' });
    const hand = mk('g', {}, svg);
    LUME.paint(mk('polygon', { points: '0,-80 -4.2,4 -3,20 3,20 4.2,4', fill: '#17130d' }, hand), { halo: 5 });
    LUME.dull(mk('circle', { r: 9, fill: svg.brass, stroke: '#3a2a08', 'stroke-width': 1 }, svg));
    mk('circle', { r: 89, fill: svg.glass }, svg);
    this.g[key] = { hand, lo, hi };
  },
  /* a clock with the hour of the scene */
  clock(box) {
    const mk = this.mk,
      svg = this.dial(box, 'gauge', 'Clock');
    for (let i = 0; i < 12; i++) {
      const p = this.pol(87, i * 30),
        q = this.pol(i % 3 ? 78 : 71, i * 30),
        line = mk(
          'line',
          { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: '#1d1a14', 'stroke-width': i % 3 ? 1.8 : 3 },
          svg
        );
      LUME.paint(line, { by: 'stroke' });
      if (i % 3 === 0) this.word(svg, String(i || 12), ...this.pol(53, i * 30), 25);
    }
    const hand = pts => {
      const g = mk('g', {}, svg);
      LUME.paint(mk('polygon', { points: pts, fill: '#17130d' }, g), { halo: 5 });
      return g;
    };
    this.hour = hand('0,-46 -5,0 0,12 5,0');
    this.minute = hand('0,-76 -3.4,0 0,14 3.4,0');
    LUME.dull(mk('circle', { r: 7, fill: svg.brass, stroke: '#3a2a08', 'stroke-width': 1 }, svg));
    mk('circle', { r: 89, fill: svg.glass }, svg);
  },
  init() {
    const div = (cls, parent) => {
      const e = document.createElement('div');
      e.className = cls;
      parent.appendChild(e);
      return e;
    };
    this.el = document.createElement('div');
    this.el.id = 'bridge';
    const a = div('inst', this.el),
      b = div('inst', this.el);
    this.telegraph(a);
    b.classList.add('wide');
    const six = div('six', b),
      even = (n, t) => Array.from({ length: n }, (_, i) => [i / (n - 1), t(i)]);
    this.gauge(
      six,
      'speed',
      'SPEED',
      'knots',
      even(5, i => String(i * 3))
    );
    this.gauge(
      six,
      'depth',
      'DEPTH',
      'metres',
      even(this.DEEP.length, i => String(this.DEEP[i])),
      [[0, 1 / 4, '#c23a2a']]
    );
    this.gauge(
      six,
      'hold',
      'HOLD',
      'tonnes',
      even(TRAWL.CAP / 1000 + 1, i => String(i)),
      [[PORT.FULL, 1, '#c23a2a']]
    );
    this.gauge(
      six,
      'rudder',
      'RUDDER',
      'degrees',
      [
        [0, '30'],
        [1 / 3, '10'],
        [0.5, '0'],
        [2 / 3, '10'],
        [1, '30'],
      ],
      [
        [0, 0.48, '#c23a2a'],
        [0.52, 1, '#2f8a55'],
      ],
      -90,
      90
    );
    this.gauge(
      six,
      'strain',
      'WARPS',
      'tonnes',
      even(4, i => String(i * 2)),
      [[5 / 6, 1, '#c23a2a']]
    );
    this.clock(six);
    this.t1 = div('hd', a);
    this.t2 = div('md', a);
    this.w1 = div('hd', b);
    this.w2 = div('md', b);
    // (a line more, empty: the compass has three, and the dials stand level with it)
    for (const e of [a, b]) div('md', e).textContent = '\u00a0';
    document.body.appendChild(this.el);
    this.strip();
    this.update(0);
  },
  /* on a telephone, in place of the dials (style.css, `SMALL` there): the orders in a row, the work, the hold as a bar */
  strip() {
    const el = (this.small = document.createElement('div')),
      add = (tag, cls, parent) => {
        const e = document.createElement(tag);
        e.className = cls;
        parent.appendChild(e);
        return e;
      };
    el.id = 'strip';
    const row = add('div', 'tel', el);
    this.keys = this.ORDERS.map(o => {
      const b = add('button', 'key', row);
      b.type = 'button';
      b.textContent = o.t.join(' ');
      b.setAttribute('aria-label', o.say);
      // (the user's own order again: the engine is given back)
      b.addEventListener('click', () => HELM.setEngine(HELM.eng && HELM.eng.k === o.k ? null : o.k));
      return b;
    });
    const low = add('div', 'low', el);
    this.s1 = add('span', 'work', low);
    this.bar = add('i', '', add('span', 'bar', low));
    this.s2 = add('span', 'kg', low);
    document.body.appendChild(el);
  },
  turn(el, key, deg) {
    const v = Math.round(deg * 2) / 2;
    if (this.was[key] === v) return;
    this.was[key] = v;
    el.setAttribute('transform', `rotate(${v})`);
  },
  text(el, key, s) {
    if (this.was[key] === s) return;
    this.was[key] = s;
    el.textContent = s;
  },
  needle(key, v) {
    const g = this.g[key];
    g.at = clamp(v, 0, 1);
    this.turn(g.hand, key, lerp(g.lo, g.hi, g.at));
  },
  /* where a depth lies on its gauge, 0 … 1 */
  deep(d) {
    const D = this.DEEP;
    let i = 0;
    while (i < D.length - 2 && d > D[i + 1]) i++;
    return clamp((i + (d - D[i]) / (D[i + 1] - D[i])) / (D.length - 1), 0, 1);
  },
  /* the nearest order on the dial to so much engine */
  nearest(k) {
    return this.ORDERS.reduce((a, b) => (Math.abs(b.k - k) < Math.abs(a.k - k) ? b : a));
  },
  /* t on the warps: towing, heaving, the net alone; her pitching jerks them, the music's middle a little more */
  pull(dt) {
    const R = TRAWL,
      W = this.STRAIN,
      base =
        R.phase === 'haul' ? (R.warp > 0 ? W.heave : W.net) : R.warp > 0 ? W.tow * R.warp : R.net > 0 ? W.net * 0.6 : 0,
      gear = (MOOD.gear - MOOD.FLOOR.gear) / (1 - MOOD.FLOOR.gear),
      jerk = base * (clamp(SHIP.vp * 3.5, -0.3, 0.45) + 0.03 * Math.sin(T * 9) + 0.16 * gear * Math.sin(T * 5.3));
    this.strain += (Math.max(0, base + jerk) - this.strain) * (1 - Math.exp(-dt / 0.35));
    return this.strain;
  },
  /* what the gear is doing, in words: [the work, about it] */
  words() {
    const R = TRAWL,
      mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    switch (R.phase) {
      case 'shoot':
        return ['SHOOTING THE NET', R.net < 1 ? 'NET OFF THE DRUM' : 'PAYING OUT THE WARPS'];
      case 'tow':
        return [
          `TOWING · ${mmss(R.t)}`,
          R.got > 0 ? `IN THE NET · ${Math.round(R.got * 100)} %` : 'NOTHING IN THE NET YET',
        ];
      case 'haul':
        return ['HAULING', R.warp > 0 ? 'WARPS COMING IN' : 'NET ON THE DRUM'];
      case 'lift':
        return ['COD END ALONGSIDE', ''];
      case 'spill':
      case 'sort':
        return ['SORTING THE CATCH', R.last ? kilos(R.last.kg) : ''];
    }
    if (PORT.phase === 'land') return ['LANDING THE CATCH', `${kilos(TRAWL.hold)} STILL BELOW`];
    if (PORT.phase) return [PORT.holds() ? 'IN HARBOUR' : 'MAKING FOR HARBOUR', this.hold()];
    if (TRAWL.hold >= TRAWL.CAP) return ['THE HOLD IS FULL', this.hold()];
    if (WEATHER.now.storm > 0.5) return ['RIDING OUT THE STORM', this.hold()];
    if (HELM.mode === 'fish' || (HELM.leg && HELM.leg.shoal)) return ['MAKING FOR A SHOAL', this.hold()];
    if (HELM.bound && HELM.mode === 'skipper')
      return [`BOUND FOR ${WORLD.zone(WORLD.temp(HELM.bound.x, HELM.bound.z)).name.toUpperCase()}`, this.hold()];
    return ['GEAR ABOARD', this.hold()];
  },
  hold() {
    return TRAWL.hauls ? `${TRAWL.hauls} ${TRAWL.hauls === 1 ? 'HAUL' : 'HAULS'} · ${kilos(TRAWL.hold)}` : '';
  },
  update(dt) {
    if (!this.el) return;
    const show = !!CFG.instruments;
    if (this.was.show !== show) {
      this.was.show = show;
      this.el.style.display = this.small.style.display = show ? '' : 'none';
    }
    const pull = this.pull(dt);
    if (!show) return;
    const S = SHIP,
      mine = HELM.eng !== null,
      // (by himself the skipper orders what the dial has: the lever goes from one order to the next)
      o = this.nearest(mine ? HELM.eng.k : S.want.thr);
    this.lie = (this.lie ?? o.k) + (o.k - (this.lie ?? o.k)) * (1 - Math.exp(-dt / 0.22));
    this.turn(this.lever, 'lever', this.angle(this.lie));
    this.turn(this.reply, 'reply', this.angle(clamp(S.thr, 0, 1)));
    if (this.was.order !== o) {
      this.was.order = o;
      this.ORDERS.forEach((q, i) => {
        this.cells[i].setAttribute('opacity', q === o ? 0.92 : 0);
        for (const e of q.words) LUME.day(e, q === o ? '#ffffff' : i === 0 ? '#a3261c' : '#1d1a14');
      });
    }
    if (this.was.mine !== mine) {
      this.was.mine = mine;
      this.lamp.setAttribute('fill', mine ? '#ffb63a' : '#3a2a08');
    }
    const key = this.ORDERS.indexOf(o) + (mine ? 10 : 0);
    if (this.was.key !== key) {
      this.was.key = key;
      this.keys.forEach((b, i) => {
        b.classList.toggle('on', this.ORDERS[i] === o);
        b.classList.toggle('mine', mine && this.ORDERS[i] === o);
      });
    }
    this.text(this.t1, 't1', o.say);
    this.text(this.t2, 't2', mine ? 'YOUR ORDER' : '');
    this.needle('speed', (Math.max(0, S.v) * this.KNOT) / 12);
    this.needle('depth', this.deep(WORLD.depth(ORIGIN.x + S.x, ORIGIN.z + S.z)));
    this.needle('hold', TRAWL.hold / TRAWL.CAP);
    const h = sceneHour(T);
    this.turn(this.hour, 'hour', (h % 12) * 30);
    this.turn(this.minute, 'minute', (h % 1) * 360);
    this.needle('rudder', 0.5 + S.rud * 0.5);
    this.needle('strain', pull / this.STRAIN.MAX);
    const [a, b] = this.words();
    this.text(this.w1, 'w1', a);
    this.text(this.w2, 'w2', b);
    this.text(this.s1, 's1', a);
    this.text(this.s2, 's2', `HOLD ${kilos(TRAWL.hold)}`);
    const full = Math.round(clamp(TRAWL.hold / TRAWL.CAP, 0, 1) * 100);
    if (this.was.full !== full) {
      this.was.full = full;
      this.bar.style.width = full + '%';
    }
  },
};
/* a weight in words: 840 kg, 1.24 t */
function kilos(k) {
  return k < 1000 ? `${Math.round(k)} kg` : `${(k / 1000).toFixed(2)} t`;
}
