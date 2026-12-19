'use strict';
/* ===== The catch card =====
   What the haul was, for `SHOW` s once it lies on the deck: its number and weight, a row a kind (a drawing of the fish,
   its name, how much of it), the finest fish of it, what is in the hold. Top right, over the sea; it takes no clicks.
   The fish are drawn from the numbers of their kind (js/fish.js: height, tail, colours) as an SVG path — stage 5 puts
   renders of the same model there. Property `catchcard` (CFG.card). */
const CARD = {
  SHOW: 18,
  ROWS: 5, // at most: the rest are summed up in a line
  el: null,
  until: -1,
  shown: 0, // the haul it shows
  n: 0, // fish drawn so far (a gradient's id is the document's)

  init() {
    this.el = document.createElement('div');
    this.el.id = 'card';
    document.body.appendChild(this.el);
  },
  /* a fish, its head to the left, in a box of 100 × 44 */
  fish(k) {
    const NS = 'http://www.w3.org/2000/svg',
      mk = (tag, at, parent) => {
        const e = document.createElementNS(NS, tag);
        for (const a in at) e.setAttribute(a, at[a]);
        if (parent) parent.appendChild(e);
        return e;
      },
      hex = c => '#' + c.toString(16).padStart(6, '0'),
      id = 'fish' + ++this.n,
      svg = mk('svg', { viewBox: '0 0 100 44', 'aria-hidden': 'true' }),
      g = mk('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, mk('defs', {}, svg)),
      h = clamp(k.sh[0] * 41, 6, 19), // half its height
      f = k.sh[1],
      back = hex(k.back),
      y = 22;
    for (const [o, c] of [
      [0, back],
      [0.42, back],
      [0.72, hex(k.belly)],
      [1, hex(k.belly)],
    ])
      mk('stop', { offset: o, 'stop-color': c }, g);
    // the tail: forked the more, the deeper its notch
    const th = 7 + 7 * f;
    mk('path', { d: `M80,${y} L96,${y - th} L${95 - 9 * f},${y} L96,${y + th} Z`, fill: back }, svg);
    // the fins: a flatfish has a fringe all round
    if (k.flat) mk('ellipse', { cx: 44, cy: y, rx: 36, ry: h + 3.5, fill: back, opacity: 0.65 }, svg);
    else {
      mk('path', { d: `M34,${y - h * 0.9} Q44,${y - h - 8} 62,${y - h * 0.62} Z`, fill: back }, svg);
      mk('path', { d: `M50,${y + h * 0.85} Q58,${y + h + 5} 66,${y + h * 0.55} Z`, fill: back, opacity: 0.8 }, svg);
    }
    mk(
      'path',
      {
        d: `M5,${y + 1} C14,${y - h * 1.15} 46,${y - h * 1.25} 84,${y - 2.2} L84,${y + 2.2} C46,${y + h * 1.25} 14,${y + h * 1.1} 5,${y + 1} Z`,
        fill: `url(#${id})`,
      },
      svg
    );
    mk(
      'path',
      { d: `M25,${y - h * 0.5} Q29,${y} 25,${y + h * 0.55}`, fill: 'none', stroke: '#0008', 'stroke-width': 1 },
      svg
    );
    if (!k.flat)
      mk(
        'path',
        { d: `M30,${y + 2} Q40,${y + 3} 41,${y + 7} Q34,${y + 7} 30,${y + 2} Z`, fill: back, opacity: 0.9 },
        svg
      );
    mk('circle', { cx: 15, cy: y - h * 0.18, r: 2.1, fill: '#f5f1e2' }, svg);
    mk('circle', { cx: 15, cy: y - h * 0.18, r: 1.2, fill: '#101418' }, svg);
    return svg;
  },
  show(h, n, hold) {
    const E = this.el,
      add = (cls, text, parent = E) => {
        const e = document.createElement('div');
        e.className = cls;
        if (text !== undefined) e.textContent = text;
        parent.appendChild(e);
        return e;
      },
      kg = v => (v < 1 ? `${Math.round(v * 1000)} g` : v < 10 ? `${v.toFixed(1)} kg` : `${Math.round(v)} kg`);
    E.textContent = '';
    const head = add('head');
    add('no', `HAUL ${n}`, head);
    add('kg', kilos(h.kg), head);
    for (const r of h.rows.slice(0, this.ROWS)) {
      const row = add('row');
      row.appendChild(this.fish(r.kind));
      add('nm', r.kind.name, row);
      add('w', kg(r.kg), row);
    }
    add('best', `Finest: ${h.top.kind.name}, ${kg(h.top.best)}`);
    add('hold', `In the hold ${kilos(hold)}`);
    this.until = T + this.SHOW;
    this.shown = n;
  },
  update() {
    const R = TRAWL,
      E = this.el;
    if (!E) return;
    if (R.phase === 'sort' && R.last && this.shown !== R.hauls && CFG.card)
      this.show(R.last, R.hauls, R.hold + R.last.kg);
    const on = CFG.card && T < this.until;
    if (on !== this.on) {
      this.on = on;
      E.classList.toggle('on', on);
    }
  },
};
