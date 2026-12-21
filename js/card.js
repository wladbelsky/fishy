'use strict';
/* ===== The catch card =====
   What the haul was, for `SHOW` s once it lies on the deck: its number and weight, a row a kind (a drawing of the fish,
   its name, how much of it), the finest fish of it, what is in the hold. Top right, over the sea; it takes no clicks.
   The fish are the atlas' portraits (js/atlas.js, `STUDIO.picture`). A species never caught before is marked NEW, the
   largest of its kind so far RECORD. Property `catchcard` (CFG.card). */
const CARD = {
  SHOW: 18,
  ROWS: 5, // at most: the rest are summed up in a line
  el: null,
  until: -1,
  shown: 0, // the haul it shows

  init() {
    this.el = document.createElement('div');
    this.el.id = 'card';
    document.body.appendChild(this.el);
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
      kg = ATLAS.kg;
    E.textContent = '';
    const head = add('head');
    add('no', `HAUL ${n}`, head);
    add('kg', kilos(h.kg), head);
    for (const r of h.rows.slice(0, this.ROWS)) {
      const row = add('row');
      row.classList.add(r.kind.rare);
      row.appendChild(STUDIO.picture(r.kind));
      add('nm', r.kind.name, row);
      if (r.fresh || r.record) add('tag', r.fresh ? 'NEW' : 'RECORD', row);
      add('w', kg(r.kg), row);
    }
    if (h.top) add('best', `Finest: ${h.top.kind.name}, ${kg(h.top.best)}`);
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
