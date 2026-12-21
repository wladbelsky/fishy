'use strict';
/* ===== The yard: awards, paint, ornaments, her name =====
   A panel at the right (on a telephone: the lower half of the screen) with three tabs, opened by the medal over the
   atlas' button. She sails on in what is left of the picture: while the panel is open the camera moves her into the
   middle of that, comes nearer and stands off her side (`view`, `shift`, `close`; js/camera.js), so that what is chosen
   is seen on her at once.
   - What may be chosen is js/awards.js' word; a paint or an ornament not yet earned is shown with a lock, and a click
     on it says what it is given for.
   - `check` asks for awards that are due: after a haul, a landing, and every `EVERY` s for the miles. One earned is
     told by a slip at the top of the picture (`#award`), one after the other; many at once (a log from before there
     were awards) by one slip for all.
   - Nothing scrolls: the awards are paged. Her name is the user's own, the property `shipname`: in a browser it is typed
     at the top of the paints, in Wallpaper Engine (which passes no keys) among the wallpaper's properties.
   Property `awards` (CFG.awards) hides the button and the slips; what is worn stays worn. */
const YARD = {
  EVERY: 5,
  SLIP: 7.5, // s a slip is up
  MANY: 3, // more than so many at once are told together
  WIDE: 392, // px: the panel's breadth beside the picture
  SIDE: 78, // degrees off her bow the view looks while the panel is open
  CLOSE: 1.55, // how much nearer it comes
  UPRIGHT: 0.98, // … in a window held upright: the whole length of her is to be seen
  NEAREST: 230, // %: no nearer than this zoom (walking round her it would go through her gantry)
  ROW: 53, // px an award is high (style.css, `#yard .aw`)
  open: false,
  tab: 'paint',
  page: 0,
  turn: 0, // degrees the view was walked round by hand
  hint: '',
  news: new Set(), // awards earned since the list was last looked at
  slips: [],
  up: 0,
  t: 0,
  el: null,
  btn: null,
  PICS: {
    net: '<path d="M-6,-6 L6,6 M-6,0 L0,6 M0,-6 L6,0 M6,-6 L-6,6 M6,0 L0,6 M0,-6 L-6,0"/>',
    anchor:
      '<circle cy="-7" r="1.7"/><path d="M0,-5.3 V7 M-4,-2.4 H4 M-6.6,1.6 C-6.2,5.8 -3,7 0,7 C3,7 6.2,5.8 6.6,1.6"/>',
    scales: '<path d="M0,-7 V6 M-6,-5 H6 M-6,-5 L-8,1 H-4 Z M6,-5 L4,1 H8 Z M-3,6 H3"/>',
    book: '<path d="M0,-4 C-2,-6 -5,-6 -7,-5 V5 C-5,4 -2,4 0,6 C2,4 5,4 7,5 V-5 C5,-6 2,-6 0,-4 V6"/>',
    snow: '<path d="M0,-7.5 V7.5 M-6.5,-3.7 L6.5,3.7 M-6.5,3.7 L6.5,-3.7 M-2,-6 L0,-4 L2,-6 M-2,6 L0,4 L2,6"/>',
    sun: '<circle r="3.2"/><path d="M0,-7.6 V-5.2 M0,7.6 V5.2 M-7.6,0 H-5.2 M7.6,0 H5.2 M-5.3,-5.3 L-3.7,-3.7 M5.3,5.3 L3.7,3.7 M-5.3,5.3 L-3.7,3.7 M5.3,-5.3 L3.7,-3.7"/>',
    compass:
      '<path d="M0,-8 L1.8,-1.8 L8,0 L1.8,1.8 L0,8 L-1.8,1.8 L-8,0 L-1.8,-1.8 Z"/><circle r="5.4" opacity="0.6"/>',
    fish: '<path d="M-7.5,0 C-4,-4.6 1.5,-4.6 4.5,0 C1.5,4.6 -4,4.6 -7.5,0 Z M4.5,0 L8,-3.4 V3.4 Z"/><circle cx="-4" cy="-0.8" r="0.5"/>',
    star: '<path d="M0,-7.6 L2.2,-2.6 L7.4,-2.2 L3.4,1.4 L4.7,6.6 L0,3.8 L-4.7,6.6 L-3.4,1.4 L-7.4,-2.2 L-2.2,-2.6 Z"/>',
    moon: '<path d="M2.4,-7.2 A7.4,7.4 0 1 0 7.2,3.4 A6,6 0 0 1 2.4,-7.2 Z"/>',
    deep: '<path d="M-7,-5 C-5.4,-7 -3.6,-7 -2,-5 C-0.4,-3 1.4,-3 3,-5 C4.4,-6.8 6,-6.8 7,-5.6 M0,-1.5 V7 M-3.2,3.8 L0,7 L3.2,3.8"/>',
    bolt: '<path d="M1.6,-8 L-4.4,1 H-0.4 L-2,8 L4.8,-2 H0.8 Z"/>',
    beam: '<path d="M-8,-2.4 H-4.6 V2.4 H-8 Z M-4.6,-1.6 L7.8,-6.6 M-4.6,1.6 L7.8,6.6 M-6.3,2.4 V5 M-8,5 H-4.6"/>',
    lights:
      '<path d="M-7,5 C-6,-1 -5,-5 -3.6,-7 M-3,6 C-2.4,0 -1,-4 0.4,-6.6 M1.2,5.4 C1.8,0 3,-3 4.4,-5.6 M5.2,6 C5.6,2.4 6.4,0 7.4,-2"/>',
    wave: '<path d="M-8,3 C-5,3 -5,-4 0,-4 C3.6,-4 4.6,-1 2.6,0.4 C1.4,1.2 0.2,0.2 0.8,-0.8 M0,-4 C6,-5 6,3 8,3 M-7,6.4 H7"/>',
    boat: '<path d="M-7.5,1 H7.5 L5,5.6 H-5 Z M-1,1 L5.4,-7.4 C6.6,-4 7,-2 6.8,0"/>',
    dolphin:
      '<path d="M-7.6,3.4 C-4,-4.6 4,-5.6 7.6,-1.4 C5,-1.6 3.2,-0.6 2,0.8 M-1.4,-3.6 L0.6,-6.4 L1.6,-3.4 M-7.6,3.4 L-7.8,6.2 M-7.6,3.4 L-5,4.6"/>',
    whale:
      '<path d="M0,6.8 V-1 C0,-3 -2,-5 -6.8,-5.6 C-5.2,-3 -3.2,-1.4 0,-1 C3.2,-1.4 5.2,-3 6.8,-5.6 C2,-5 0,-3 0,-1 M-6,6.8 H6"/>',
    fin: '<path d="M-7.6,4.4 C-4,3.6 -2,1 -0.6,-7.6 C0.4,-3 2.6,1.6 7.6,4.4 M-7.6,6.8 H7.6"/>',
    rig: '<path d="M-6,7 L-4.4,-1 M6,7 L4.4,-1 M-5.6,-1 H5.6 M-5.6,-2.6 H5.6 M-1.4,-2.6 L0,-8 L1.4,-2.6 M4.4,-1.8 L7.4,-6.4 M7,-6.8 C7.8,-7.8 6.8,-8.6 7.6,-9"/>',
    ghost:
      '<path d="M-6.4,4.4 H6.4 L4.6,7 H-4.6 Z M0,4.4 V-7.4 M-4.6,-5.6 C-2.6,-4.6 2.6,-4.6 4.6,-5.6 L4,-1.2 L1.8,-2.6 L-0.6,-0.8 L-2.6,-2 L-4.2,-0.6 Z"/>',
    tree: '<path d="M0,-8 L4,-3 H2 L5.5,1.5 H3 L7,6 H-7 L-3,1.5 H-5.5 L-2,-3 H-4 Z M-1,6 V8 H1 V6"/>',
    // (squat and ribbed, a carved face, a stalk: not an apple)
    pumpkin:
      '<path d="M-1,-4.2 C-4.5,-5.2 -8,-3.6 -8,0.6 C-8,4.6 -4.8,6.6 -1,6 C-0.4,6.6 0.4,6.6 1,6 C4.8,6.6 8,4.6 8,0.6 C8,-3.6 4.5,-5.2 1,-4.2 Z M-1,-4.2 C-1.2,-5.8 -0.4,-7.6 1.6,-8 M-4,-4.6 C-5.6,-1.6 -5.6,3.2 -4,5.6 M4,-4.6 C5.6,-1.6 5.6,3.2 4,5.6 M-4.4,-0.8 L-2.6,-2.4 L-2,-0.6 Z M4.4,-0.8 L2.6,-2.4 L2,-0.6 Z M-4.2,2 L-2.6,3.6 L-1,2.4 L0,3.8 L1,2.4 L2.6,3.6 L4.2,2"/>',
    heart:
      '<path d="M0,7 C-4,3.6 -7.6,0.6 -7.6,-3 C-7.6,-5.8 -5.4,-7.4 -3.4,-7.4 C-1.8,-7.4 -0.6,-6.4 0,-5 C0.6,-6.4 1.8,-7.4 3.4,-7.4 C5.4,-7.4 7.6,-5.8 7.6,-3 C7.6,0.6 4,3.6 0,7 Z"/>',
    kraken:
      '<path d="M-7,7 C-7,2 -3,1 -4,-3 C-5,-6 -2,-8 0,-6 M-2,7 C-2,3 1,2 0,-1 C-1,-4 2,-5 3,-3 M3,7 C3,4 6,3 6,0 C6,-3 8,-3 8,-1 M-4,-3 L-3,-2 M0,-1 L1,0 M6,0 L7,1"/>',
    jet: '<path d="M0,-8 L1.3,-2.6 L7.4,2.4 V3.8 L1.3,2 L1,5 L3.4,6.8 V7.8 L0,7 L-3.4,7.8 V6.8 L-1,5 L-1.3,2 L-7.4,3.8 V2.4 L-1.3,-2.6 Z"/>',
  },
  METAL: { 1: ['#e7b184', '#8a4f26'], 2: ['#f3f5f6', '#7d8a92'], 3: ['#ffe9a0', '#b27a17'] },

  init() {
    const b = (this.btn = ATLAS.div('', null, document.body, () => this.toggle()));
    b.id = 'yardbtn';
    b.title = 'Awards and paint';
    b.innerHTML =
      '<svg viewBox="-24 -24 48 48" aria-hidden="true"><path d="M-9,-20 L-3,-3 M9,-20 L3,-3" stroke="#b5342a" stroke-width="6.5"/><circle cy="5" r="12" fill="#e9c46a" stroke="#2a1d08" stroke-width="1.6"/><circle cy="5" r="8.6" fill="none" stroke="#8a5f1a" stroke-width="1.3"/><path d="M0,-1.4 L1.9,3 L6.6,3.4 L3,6.5 L4.1,11 L0,8.6 L-4.1,11 L-3,6.5 L-6.6,3.4 L-1.9,3 Z" fill="#8a5f1a"/></svg>';
    this.count = ATLAS.div('n', '', b);
    const E = (this.el = ATLAS.div('', null, document.body));
    E.id = 'yard';
    E.hidden = true;
    this.slip = ATLAS.div('', null, document.body);
    this.slip.id = 'award';
    // (not while her name is being typed: a telephone's keyboard is a change of the window's size)
    addEventListener('resize', () => {
      const a = document.activeElement;
      if (this.open && !(a && a.tagName === 'INPUT' && this.el.contains(a))) this.draw();
    });
    this.check();
    this.update(0);
  },
  toggle(on = !this.open) {
    this.open = on;
    this.el.hidden = !on;
    document.body.classList.toggle('yarding', on);
    this.turn = 0;
    this.hint = this.copied = '';
    // (a browser's list from its top: what is new is first, and the old place was another tab's)
    if (on) this.top = 0;
    if (on) {
      if (ATLAS.open) ATLAS.toggle(false);
      if (this.news.size) this.tab = 'awards';
      this.page = 0;
      this.draw();
    } else this.news.clear();
  },
  small: () => matchMedia('(max-width: 760px), (max-height: 480px)').matches,

  /* ---- what the camera asks (js/camera.js) ---- */
  /* the bearing off her bow it looks along: from off her side, not from astern of her */
  view(usual) {
    // (at a pier from the sea's side of her)
    return this.open ? this.SIDE * (PORT.holds() ? PORT.p.s : 1) + this.turn : usual;
  },
  /* how far the middle of what is left of the picture is from the window's, px right and down of it */
  shift() {
    if (!this.open) return [0, 0];
    const flat = innerWidth > innerHeight;
    if (this.small() && !flat) return [0, 0.02 * innerHeight - this.el.offsetHeight / 2];
    // (a little up as well: clear of the dials)
    return [-Math.min(this.WIDE, innerWidth * 0.5) / 2, -innerHeight * (this.small() ? 0 : 0.055)];
  },
  close() {
    const up = innerWidth < innerHeight;
    return this.open ? Math.min(up ? this.UPRIGHT : this.CLOSE, this.NEAREST / CFG.zoom) : 1;
  },

  /* ---- awards: asked for, given, told ---- */
  check() {
    const d = LOG.d,
      due = AWARDS.due(d);
    if (!due.length) return;
    for (const a of due) {
      d.awards[a.id] = Date.now();
      this.news.add(a.id);
    }
    if (due.length > this.MANY) this.slips.push({ many: due.length });
    else this.slips.push(...due.map(a => ({ a })));
    LOG.save();
    if (this.open) this.draw();
  },
  medal(a, got, size) {
    const [c0, c1] = got ? this.METAL[a.tier] : ['#4d5f72', '#26333f'],
      ink = got ? '#3a2408' : '#8fa2b3',
      id = `m${a.id}${got ? 1 : 0}${size}`;
    return (
      `<svg class="medal" viewBox="-14 -14 28 28" width="${size}" height="${size}" aria-hidden="true">` +
      `<defs><linearGradient id="${id}" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${c0}"/>` +
      `<stop offset="1" stop-color="${c1}"/></linearGradient></defs>` +
      `<circle r="13" fill="url(#${id})" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>` +
      `<circle r="10.9" fill="none" stroke="${ink}" stroke-width="0.5" opacity="0.6"/>` +
      `<g fill="none" stroke="${ink}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">` +
      `${this.PICS[got || !a.hidden ? a.pic : 'star']}</g></svg>`
    );
  },
  /* what an award opened, in words */
  opened(a) {
    const g = AWARDS.gifts(a.id);
    if (!g.length) return '';
    const part = p => (AWARDS.PARTS.find(q => q[0] === p) || ['', ''])[1].toLowerCase();
    return g.map(({ part: p, it }) => (p === 'extra' ? it.name : `${it.name} (${part(p)})`)).join(', ');
  },
  tell(s) {
    const E = this.slip;
    E.textContent = '';
    if (s.many) {
      E.innerHTML = this.medal({ id: 'many', tier: 3, pic: 'star' }, true, 46);
      const t = ATLAS.div('txt', null, E);
      ATLAS.div('k', 'FROM THE LOG', t);
      ATLAS.div('nm', `${s.many} awards`, t);
      ATLAS.div('g', 'See what they opened: the medal, bottom right', t);
      return;
    }
    E.innerHTML = this.medal(s.a, true, 46);
    const t = ATLAS.div('txt', null, E),
      g = this.opened(s.a);
    ATLAS.div('k', 'AWARD', t);
    ATLAS.div('nm', s.a.name, t);
    ATLAS.div('g', g ? `${s.a.how} · ${g}` : s.a.how, t);
  },

  /* ---- the panel ---- */
  draw() {
    const E = this.el,
      d = LOG.d,
      div = ATLAS.div.bind(ATLAS),
      has = AWARDS.count(d.awards);
    E.textContent = '';
    const head = div('head', null, E);
    div('title', 'THE YARD', head);
    div('x', '×', head, () => this.toggle(false)).title = 'Close';
    const tabs = div('tabs', null, E);
    for (const [id, name] of [
      ['paint', 'Paint'],
      ['extras', 'Extras'],
      ['awards', `Awards ${has}/${AWARDS.LIST.length}`],
    ])
      div(
        'tab' + (this.tab === id ? ' on' : '') + (id === 'awards' && this.news.size ? ' new' : ''),
        name,
        tabs,
        () => {
          this.tab = id;
          this.page = 0;
          this.top = 0;
          this.hint = this.copied = '';
          this.draw();
        }
      );
    const body = div('body ' + this.tab, null, E);
    this[this.tab](body, div, d);
  },
  /* a choice was made: worn at once, kept */
  wear(part, id) {
    const l = LOG.d.look;
    if (part === 'extra') l.extras = l.extras.includes(id) ? l.extras.filter(q => q !== id) : [...l.extras, id];
    else l[part] = id;
    LOG.d.look = AWARDS.look(l, LOG.d);
    RIG.dress();
    LOG.save();
    this.draw();
  },
  /* what is said of a thing not yet earned */
  lock(it) {
    const a = AWARDS.row(it.by),
      d = LOG.d;
    // (what a secret opens is a secret too: not named, as in the list)
    this.hint = a.hidden
      ? 'Something for an award nobody will tell you about'
      : `${it.name}: for “${a.name}”. ${a.how}${a.of > 1 ? ` (${this.so(a, d)})` : ''}`;
    this.draw();
  },
  so(a, d) {
    // (what is counted in seconds is told in shares: nobody is asked to sit 180 s)
    if (a.of >= 60 && (a.fest || ['storm', 'aurora', 'glow'].includes(a.id)))
      return `${Math.floor((AWARDS.far(a, d) / a.of) * 100)} %`;
    const v = AWARDS.far(a, d);
    return `${v < 10 && v % 1 ? v.toFixed(1) : Math.floor(v)} of ${a.of}`;
  },
  paint(B, div, d) {
    const l = d.look,
      name = div('name', null, B);
    if (window.SETTINGS) {
      // (in a browser it is typed here; it is the same setting as the drawer's)
      const i = document.createElement('input');
      Object.assign(i, { type: 'text', className: 'called', maxLength: AWARDS.NAME_MAX, spellcheck: false });
      i.autocomplete = 'off';
      i.placeholder = AWARDS.NAME;
      i.value = CFG.shipName;
      i.setAttribute('aria-label', 'Ship’s name');
      i.addEventListener('input', () => SETTINGS.set('shipname', i.value));
      i.addEventListener('keydown', e => e.key === 'Enter' && i.blur());
      name.appendChild(i);
      div('pen', '✎', name);
    } else {
      div('called', RIG.name(), name);
      div('note', 'Ship’s name: in the wallpaper’s properties', name);
    }
    for (const [part, label] of AWARDS.PARTS) {
      const row = div('part', null, B),
        on = AWARDS.PAINT[part].find(q => q.id === l[part]),
        t = div('what', null, row);
      div('', label, t);
      div('is', on.name, t);
      const s = div('swatches', null, row);
      for (const it of AWARDS.PAINT[part]) {
        const open = AWARDS.open(it, d),
          b = div('sw' + (it === on ? ' on' : '') + (open ? '' : ' shut'), null, s, () => {
            this.hint = '';
            if (open) this.wear(part, it.id);
            else this.lock(it);
          });
        b.style.setProperty('--c', '#' + it.c.toString(16).padStart(6, '0'));
        b.title = it.name;
        b.setAttribute('aria-label', `${label}: ${it.name}${open ? '' : ', locked'}`);
      }
    }
    const foot = div('foot', null, B);
    // (no standing hint, the user, 2026-12-21: only what is said of a lock clicked on)
    div('hint', this.hint, foot);
    if (CFG.cam !== 'iso') {
      const w = div('walk', null, foot);
      for (const [c, k] of [
        ['⟲', 45],
        ['⟳', -45],
      ])
        div('arrow', c, w, () => (this.turn += k)).title = 'Walk round her';
    }
  },
  XROW: 46, // px an ornament is high (`#yard .extra`)
  copied: '', // what the awards' foot says (the save code copied)
  COPIED: 'Copied: put it in on the other (its settings; in Wallpaper Engine its properties, Save code)',
  top: 0, // px the list is scrolled down (a browser's)
  /* a list, and the foot under it with its `hint`; → the rows to draw, and `keep` once they are. In a browser it
     scrolls (a wheel, a finger); Wallpaper Engine passes no wheel, so there it is in pages — of what fits once the
     foot has its height (measured before it had, the last rows went under the arrows) */
  list(B, div, rows, row, hint, more) {
    const list = div('list', null, B),
      foot = div('foot', null, B);
    if (hint) div('hint', hint, foot);
    if (more) more(foot);
    if (!CFG.we) {
      list.classList.add('scroll');
      list.addEventListener('scroll', () => (this.top = list.scrollTop), { passive: true });
      return { list, rows, keep: () => (list.scrollTop = this.top) };
    }
    const n = foot.children.length;
    // (the arrows are there while it is measured: they take the hint's width)
    this.pager(foot, div, 2);
    const per = Math.max(2, Math.floor((list.clientHeight + this.GAP) / (row + this.GAP))),
      pages = Math.ceil(rows.length / per);
    while (foot.children.length > n) foot.lastChild.remove();
    this.page = Math.min(this.page, pages - 1);
    this.pager(foot, div, pages);
    return { list, rows: rows.slice(this.page * per, (this.page + 1) * per), keep: () => {} };
  },
  GAP: 5, // px between two rows of a list (`#yard .list`)
  extras(B, div, d) {
    const { list, rows, keep } = this.list(B, div, AWARDS.EXTRAS, this.XROW, this.hint);
    for (const it of rows) {
      const open = AWARDS.open(it, d),
        on = d.look.extras.includes(it.id),
        a = AWARDS.row(it.by),
        r = div('extra' + (on ? ' on' : '') + (open ? '' : ' shut'), null, list, () =>
          open ? this.wear('extra', it.id) : this.lock(it)
        );
      div('tick', null, r);
      div('nm', open || !a.hidden ? it.name : '· · ·', r);
      div('by', open ? (on ? 'Aboard' : 'Ashore') : a.hidden ? 'a secret' : a.name, r);
    }
    keep();
  },
  /* ‹ 1 / 2 › under a list that does not fit */
  pager(foot, div, pages) {
    if (pages < 2) return;
    const go = k => () => {
      this.page = (this.page + k + pages) % pages;
      this.draw();
    };
    div('arrow', '‹', foot, go(-1));
    div('', `${this.page + 1} / ${pages}`, foot);
    div('arrow', '›', foot, go(1));
  },
  awards(B, div, d) {
    // (what is new first, then the nearest to being earned, then what is had)
    const rank = a => (this.news.has(a.id) ? 2 : d.awards[a.id] ? -1 : a.hidden ? -0.5 : AWARDS.far(a, d) / a.of),
      all = AWARDS.LIST.slice().sort((a, b) => rank(b) - rank(a)),
      { list, rows, keep } = this.list(B, div, all, this.ROW, this.copied, foot =>
        // (her log as a code, to be put in elsewhere: js/log.js)
        div('code', 'Save code', foot, () =>
          SAVE.copy().then(ok => {
            this.copied = ok ? this.COPIED : 'Could not copy it';
            this.draw();
          })
        )
      );
    for (const a of rows) {
      const got = d.awards[a.id],
        told = got || !a.hidden,
        r = div('aw' + (got ? ' got' : ''), null, list);
      r.dataset.id = a.id;
      r.innerHTML = this.medal(a, !!got, 40);
      const t = div('txt', null, r);
      div('nm', told ? a.name : 'A secret', t);
      div('how', told ? a.how : 'You will know', t);
      if (got) div('when', this.opened(a) || ATLAS.date(got), t);
      else if (told) {
        const p = div('far', null, t),
          i = div('', null, div('bar', null, p));
        i.style.width = `${(AWARDS.far(a, d) / a.of) * 100}%`;
        div('', this.so(a, d), p);
      }
      if (this.news.has(a.id)) div('tag', 'NEW', r);
    }
    keep();
  },

  /* ---- once a step: the button, the miles, the slips ---- */
  update(dt) {
    const show = !!CFG.awards,
      s = `${AWARDS.count(LOG.d.awards)}/${AWARDS.LIST.length}`;
    if (this.was !== show) {
      this.was = show;
      this.btn.style.display = show ? '' : 'none';
      if (!show && this.open) this.toggle(false);
    }
    if (this.said !== s) this.count.textContent = this.said = s;
    const n = this.news.size > 0;
    if (this.lit !== n) this.btn.classList.toggle('new', (this.lit = n));
    if ((this.t += dt) > this.EVERY) {
      this.t = 0;
      this.check();
    }
    if (this.up > 0 && (this.up -= dt) <= 0) {
      this.slip.classList.remove('on');
      this.rest = 1;
    } else if (this.up <= 0 && !this.open && this.slips.length && (this.rest = (this.rest || 0) - dt) <= 0) {
      const next = this.slips.shift();
      if (!show) return;
      this.tell(next);
      this.slip.classList.add('on');
      this.up = this.SLIP;
    }
  },
};
