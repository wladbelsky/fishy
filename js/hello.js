'use strict';
/* ===== A word at the first start =====
   One card, once (`fishy.hello` in localStorage): that she sails and fishes by herself, and what may be clicked — with
   the marks as they look on the dials and buttons. It is over the picture, not in its way: the sea goes on behind it, a
   click anywhere takes it away, and by itself it goes after `STAY` s, for a wallpaper nobody clicks on.
   Where nothing can be kept (no storage) it is not shown: it would come at every start. `?hello=1` shows it. */
const HELLO = {
  KEY: 'fishy.hello',
  WAIT: 2.5, // s after the splash
  STAY: 50,
  el: null,
  left: 0,
  wait: 0,
  MARKS: {
    compass:
      '<circle r="20" fill="#0f2747" stroke="#c79a48" stroke-width="3.4"/><path d="M0,-14 L3.4,0 L0,14 L-3.4,0 Z" fill="#e9dfc4"/><path d="M0,-14 L3.4,0 L-3.4,0 Z" fill="#d9674a"/><path d="M-14,0 H-8 M8,0 H14" stroke="#e9dfc4" stroke-width="1.8"/>',
    fish: '<path d="M-17,0 C-9,-11 5,-11 11,0 C5,11 -9,11 -17,0 Z" fill="#8fd3cf" stroke="#0b2033" stroke-width="1.6"/><path d="M10,0 L19,-8 V8 Z" fill="#8fd3cf" stroke="#0b2033" stroke-width="1.6" stroke-linejoin="round"/><circle cx="-9" cy="-2.4" r="1.5" fill="#0b2033"/>',
    anchor:
      '<g fill="none" stroke="#f1e8cd" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><circle cy="-14" r="3.6"/><path d="M0,-10 V16 M-7,-5 H7 M-14,4 C-13,13 -6,16 0,16 C6,16 13,13 14,4"/></g>',
    engine:
      '<circle r="20" fill="#ece2c6" stroke="#c79a48" stroke-width="3.4"/><path d="M0,0 L11,-13" stroke="#7a5620" stroke-width="5" stroke-linecap="round"/><circle r="5" fill="#b98a3a" stroke="#3a2a08" stroke-width="1.2"/><path d="M-13,-6 L-10,-4.6 M-6,-13 L-4.8,-10 M13,6 L10,4.6" stroke="#1d1a14" stroke-width="2"/>',
    book: '<path d="M0,-11 C-6,-15 -13,-15 -18,-13 L-18,12 C-13,10 -6,10 0,14 C6,10 13,10 18,12 L18,-13 C13,-15 6,-15 0,-11 Z" fill="#f1e8cd" stroke="#2a1d08" stroke-width="1.6" stroke-linejoin="round"/><path d="M0,-11 V14" stroke="#2a1d08" stroke-width="1.6"/><path d="M-14,-1 C-11,-5 -7,-5 -5,-2 L-3,-4 V2 L-5,0 C-7,3 -11,3 -14,-1 Z" fill="#2f6b8a"/>',
    medal:
      '<path d="M-9,-20 L-3,-3 M9,-20 L3,-3" stroke="#b5342a" stroke-width="6.5"/><circle cy="5" r="12" fill="#e9c46a" stroke="#2a1d08" stroke-width="1.6"/><path d="M0,-1.4 L1.9,3 L6.6,3.4 L3,6.5 L4.1,11 L0,8.6 L-4.1,11 L-3,6.5 L-6.6,3.4 L-1.9,3 Z" fill="#8a5f1a"/>',
  },
  /* what is said of each: [mark, name, words, the property that hides it] */
  ROWS: [
    ['compass', 'The compass', 'A click sets her course. Its middle gives her back to the skipper', 'compass'],
    ['fish', 'The little fish', 'Points to the nearest shoal. A click sends her to fish it', 'compass'],
    ['anchor', 'The anchor', 'Points to the nearest harbour. A click sends her in to land the catch', 'compass'],
    ['engine', 'The telegraph', 'How fast she goes: click an order from STOP to FULL', 'instruments'],
    ['book', 'The atlas', 'Sixty species to find, with the record of each', 'atlas'],
    ['medal', 'The yard', 'Awards, and the paints and ornaments they open', 'awards'],
  ],

  init() {
    const asked = QS.has('hello');
    if (!asked && (navigator.webdriver || !this.first())) return;
    this.wait = this.WAIT;
  },
  /* nobody has seen it yet — and that it has been seen can be kept */
  first() {
    try {
      if (localStorage.getItem(this.KEY)) return false;
      localStorage.setItem(this.KEY, 'shown');
      localStorage.removeItem(this.KEY);
      // (a log of some hauls is somebody who knows his way about)
      return LOG.d.hauls < 3;
    } catch (e) {
      return false;
    }
  },
  show() {
    const div = ATLAS.div.bind(ATLAS),
      E = (this.el = div('', null, document.body));
    E.id = 'hello';
    const C = div('card', null, E);
    div('t', 'WELCOME ABOARD', C);
    div(
      'lead',
      'She sails and fishes by herself, through the hours of your day. Music stirs the sea. Nothing has to be done.',
      C
    );
    if (CFG.steer) {
      div('if', 'If you would like the helm:', C);
      const G = div('rows', null, C);
      for (const [mark, name, words, prop] of this.ROWS) {
        if (!CFG[prop]) continue;
        const r = div('row', null, G);
        r.innerHTML = `<svg viewBox="-24 -24 48 48" aria-hidden="true">${this.MARKS[mark]}</svg>`;
        const t = div('txt', null, r);
        div('nm', name, t);
        div('w', words, t);
      }
    }
    div('go', 'Cast off', C, () => this.close());
    E.addEventListener('pointerdown', e => e.target === E && this.close());
    // (shown from the next frame on: so that it comes in, and does not jump)
    requestAnimationFrame(() => E.classList.add('on'));
    this.left = this.STAY;
    try {
      localStorage.setItem(this.KEY, 'shown');
    } catch (e) {
      /* no storage: for this page only */
    }
  },
  close() {
    const E = this.el;
    if (!E) return;
    this.el = null;
    E.classList.remove('on');
    setTimeout(() => E.remove(), 700);
  },
  update(dt) {
    if (this.wait > 0 && shadersReady && (this.wait -= dt) <= 0) this.show();
    if (this.el && (this.left -= dt) <= 0) this.close();
  },
};
