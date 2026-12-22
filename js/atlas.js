'use strict';
/* ===== The studio: portraits of fish =====
   A fish of js/fishgen.js drawn by itself, off the scene, by the same renderer: into a target of its own, read back and
   put on a canvas of the page. `picture(kind)` → a canvas that is filled when its turn comes (one a frame; each species
   is drawn once and kept); `live`: the one on an open page of the atlas, swimming, some twenty times a second.
   Its material is made under the splash (`warm`): the studio has a scene, a camera and a light of its own. */
const STUDIO = {
  SMALL: [512, 256], // drawn; a picture is half of it on a side: that is its smoothing
  BIG: [1024, 512],
  FPS: 20, // of the live one
  scene: null,
  cam: null,
  mesh: null,
  U: null,
  rt: {},
  kept: new Map(), // id → the canvas every picture of it is copied from
  queue: [], // ids to draw
  waits: new Map(), // id → canvases to fill
  busy: false,
  live: null, // { kind, cv, t }
  fit: null, // whose size `k` and `mid` are
  k: 1,
  mid: [0, 0],
  _b: new THREE.Box3(),
  _p: new V3(),
  _e: new THREE.Euler(),

  init() {
    this.U = FISHGEN.uniforms();
    this.scene = new THREE.Scene();
    this.mesh = new THREE.Mesh(FISHGEN.build(FISH.KINDS[0]), FISHGEN.material(this.U));
    this.mesh.frustumCulled = false;
    this.mesh.kindId = FISH.KINDS[0].id;
    this.scene.add(this.mesh);
    // (a long lens: the frame is 1 high and 2 wide at the fish)
    this.cam = new THREE.PerspectiveCamera(2 * Math.atan(0.5 / 8) * (180 / Math.PI), 2, 1, 20);
    this.cam.position.set(0, 0, 8);
    this.cam.updateMatrixWorld();
    for (const k of ['SMALL', 'BIG'])
      this.rt[k] = new THREE.RenderTarget(this[k][0], this[k][1], { depthBuffer: true, generateMipmaps: false });
  },
  /* put a species before the camera: its mesh, its colours, the side it is best known by; `turn`: radians more */
  pose(kind, turn = 0) {
    const m = this.mesh,
      G = FISHGEN.shape(kind);
    if (m.kindId !== kind.id) {
      m.geometry.dispose();
      m.geometry = FISHGEN.build(kind);
      m.kindId = kind.id;
    }
    FISHGEN.dress(this.U, kind);
    // from a little before it and above; a ray from well above, so that its wings are seen; a flatfish as it lies on
    // the bottom, so that its eyes are seen to stand up. The head to the left.
    const ray = kind.fam === 'ray',
      pitch = ray ? 0.95 : G.hammer ? 0.5 : kind.fam === 'squid' ? 0.3 : kind.fam === 'flat' ? -0.45 : 0.1,
      yaw = ray ? 0.5 : G.hammer ? 0.75 : kind.fam === 'flat' ? 0.3 : kind.fam === 'shark' ? 0.32 : 0.2;
    m.rotation.copy(this._e.set(pitch, Math.PI + yaw + turn, 0, 'XYZ'));
    // as large as the frame takes it: by its own points as they are seen from this side (a box round a ray would be half
    // air). One that turns keeps the size it has from its best side.
    const c = Math.cos(pitch),
      sn = Math.sin(pitch),
      cy = Math.cos(Math.PI + yaw),
      sy = Math.sin(Math.PI + yaw);
    if (this.fit !== kind.id) {
      this.fit = kind.id;
      const P = m.geometry.attributes.position.array,
        b = this._b.makeEmpty();
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i] * cy + P[i + 2] * sy,
          z = -P[i] * sy + P[i + 2] * cy;
        b.expandByPoint(this._p.set(x, P[i + 1] * c - z * sn, 0));
      }
      this.k = Math.min(1.84 / (b.max.x - b.min.x), 0.86 / (b.max.y - b.min.y));
      this.mid = [-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2];
    }
    m.scale.setScalar(this.k);
    m.position.set(this.mid[0] * this.k, this.mid[1] * this.k, 0);
    m.updateMatrixWorld();
  },
  shoot(rt) {
    const was = renderer.getRenderTarget(),
      al = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(rt);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(was);
    renderer.setClearAlpha(al);
  },
  /* under the splash: both targets drawn into once, so every program is made */
  warm() {
    this.pose(FISH.KINDS[0]);
    this.shoot(this.rt.SMALL);
    this.shoot(this.rt.BIG);
  },
  /* the target's pixels onto a canvas of its size */
  async develop(rt, cv) {
    const w = rt.width,
      h = rt.height,
      px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h),
      g = cv.getContext('2d'),
      im = g.createImageData(w, h),
      D = im.data,
      // (WebGL gives the bottom row first)
      flip = !GPU.webgpu;
    for (let y = 0; y < h; y++) {
      const o = (flip ? h - 1 - y : y) * w * 4;
      D.set(px.subarray(o, o + w * 4), y * w * 4);
    }
    g.putImageData(im, 0, 0);
  },
  /* a canvas with the species' portrait on it, at once or as soon as it has been drawn */
  picture(kind) {
    const cv = Object.assign(document.createElement('canvas'), {
      width: this.SMALL[0] / 2,
      height: this.SMALL[1] / 2,
    });
    cv.className = 'fish';
    const k = this.kept.get(kind.id);
    if (k) cv.getContext('2d').drawImage(k, 0, 0);
    else {
      if (!this.waits.has(kind.id)) {
        this.waits.set(kind.id, []);
        this.queue.push(kind.id);
      }
      this.waits.get(kind.id).push(cv);
    }
    return cv;
  },
  /* once a frame, before the scene is drawn: the next portrait, or the live one's next picture */
  tick() {
    if (this.busy) return;
    if (this.queue.length) {
      const id = this.queue.shift(),
        kind = FISH.kind(id);
      this.U.t.value = 0.6;
      this.pose(kind);
      this.shoot(this.rt.SMALL);
      const raw = Object.assign(document.createElement('canvas'), { width: this.SMALL[0], height: this.SMALL[1] });
      this.run(this.develop(this.rt.SMALL, raw), () => {
        const cv = Object.assign(document.createElement('canvas'), { width: raw.width / 2, height: raw.height / 2 });
        cv.getContext('2d').drawImage(raw, 0, 0, cv.width, cv.height);
        this.kept.set(id, cv);
        for (const w of this.waits.get(id) || []) w.getContext('2d').drawImage(cv, 0, 0);
        this.waits.delete(id);
      });
      return;
    }
    const L = this.live;
    if (!L || RT() - L.at < 1 / this.FPS) return;
    L.at = RT();
    const t = L.at - L.from;
    this.U.t.value = t;
    this.pose(L.kind, 0.34 * Math.sin(t * 0.45));
    this.shoot(this.rt.BIG);
    this.run(this.develop(this.rt.BIG, L.raw), () => {
      const g = L.cv.getContext('2d');
      g.clearRect(0, 0, L.cv.width, L.cv.height);
      g.drawImage(L.raw, 0, 0, L.cv.width, L.cv.height);
    });
  },
  run(p, done) {
    this.busy = true;
    p.then(done)
      .catch(e => console.warn('a portrait failed', e))
      .then(() => (this.busy = false));
  },
  /* the fish that swims on an open page (null: none) */
  show(kind, cv) {
    this.live = kind && {
      kind,
      cv,
      raw: Object.assign(document.createElement('canvas'), { width: this.BIG[0], height: this.BIG[1] }),
      from: RT(),
      at: -1e9,
    };
  },
};

/* ===== The atlas =====
   A book behind a round button, bottom right: a tab for each of js/fish.js' `ZONES`, on it every species that lives
   there — found, its portrait, its name and the largest caught; not found, its shadow and the water to look in. A click
   on one opens its page: it swims there, with all the log knows of it. Nothing scrolls (Wallpaper Engine passes no
   wheel): a tab has as many pages as the window makes of it. A species found since the book was last open is marked.
   Property `atlas` (CFG.atlas): the button is shown. */
const ATLAS = {
  el: null,
  btn: null,
  tab: 'cold',
  page: 0,
  kind: null, // the species whose page is open
  open: false,
  news: new Set(), // ids found since the book was last open
  RARE: { c: 'Common', u: 'Uncommon', r: 'Rare', l: 'Legend' },
  MONTHS: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  CELL: [150, 128], // px: what a species' card takes, at least

  div(cls, text, parent, click) {
    const e = document.createElement(click ? 'button' : 'div');
    e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (click) {
      e.type = 'button';
      e.addEventListener('click', click);
    }
    if (parent) parent.appendChild(e);
    return e;
  },
  init() {
    const b = (this.btn = this.div('', null, document.body, () => this.toggle()));
    b.id = 'atlasbtn';
    b.title = 'Atlas of species';
    b.innerHTML =
      '<svg viewBox="-24 -24 48 48" aria-hidden="true"><path d="M0,-11 C-6,-15 -13,-15 -18,-13 L-18,12 C-13,10 -6,10 0,14 C6,10 13,10 18,12 L18,-13 C13,-15 6,-15 0,-11 Z" fill="#f1e8cd" stroke="#2a1d08" stroke-width="1.6" stroke-linejoin="round"/><path d="M0,-11 L0,14" stroke="#2a1d08" stroke-width="1.6"/><path d="M-14,-1 C-11,-5 -7,-5 -5,-2 L-3,-4 L-3,2 L-5,0 C-7,3 -11,3 -14,-1 Z" fill="#2f6b8a"/><path d="M4,-5 L14,-7 M4,0 L14,-2 M4,5 L14,3" stroke="#8a7a58" stroke-width="1.5"/></svg>';
    this.count = this.div('n', '', b);
    const E = (this.el = this.div('', null, document.body));
    E.id = 'atlas';
    E.hidden = true;
    // (a click beside the book closes it)
    E.addEventListener('pointerdown', e => {
      if (e.target === E) this.toggle(false);
    });
    this.book = this.div('book', null, E);
    addEventListener('resize', () => this.open && this.draw());
    this.update();
  },
  toggle(on = !this.open) {
    this.open = on;
    this.el.hidden = !on;
    if (on) {
      if (YARD.open) YARD.toggle(false);
      // (it opens where something new is)
      const id = [...this.news][0];
      if (id) this.tab = FISH.kind(id).z;
      this.page = 0;
      this.kind = null;
      this.draw();
    } else {
      this.news.clear();
      STUDIO.show(null);
    }
  },
  /* a haul has been entered in the log */
  took(h) {
    for (const r of h.rows) if (r.fresh) this.news.add(r.kind.id);
    if (this.open) this.draw();
  },
  go(tab, page = 0, kind = null) {
    Object.assign(this, { tab, page, kind });
    this.draw();
  },
  kg: v =>
    v < 1
      ? `${Math.max(1, Math.round(v * 1000))} g`
      : v < 10
        ? `${v.toFixed(1)} kg`
        : v < 1000
          ? `${Math.round(v)} kg`
          : `${(v / 1000).toFixed(v < 1e5 ? 2 : 0)} t`,
  /* the waters of a range of warmth, in words: the zones of js/world.js it reaches well into */
  waters(k) {
    const Z = WORLD.ZONES,
      on = Z.filter((z, i) => {
        const lo = i ? Z[i - 1].upTo : -1,
          hi = Math.min(1, z.upTo);
        return Math.min(k.t[1], hi) - Math.max(k.t[0], lo) > 0.1;
      }).map(z => z.short.toLowerCase()),
      cap = s => s[0].toUpperCase() + s.slice(1);
    return on.length > 1 ? `${cap(on[0])} to ${on[on.length - 1]} waters` : `${cap(on[0])} waters`;
  },
  depths: k => (k.d[1] >= 600 ? (k.d[0] >= 100 ? `deeper than ${k.d[0]} m` : 'any depth') : `${k.d[0]}–${k.d[1]} m`),
  draw() {
    const B = this.book;
    B.textContent = '';
    STUDIO.show(null);
    const head = this.div('head', null, B);
    this.div('title', 'ATLAS OF THE SEA', head);
    this.div('found', `${LOG.found()} of ${FISH.KINDS.length} species`, head);
    this.div('x', '×', head, () => this.toggle(false)).title = 'Close';
    const tabs = this.div('tabs', null, B);
    for (const [z, name] of FISH.ZONES) {
      const all = FISH.KINDS.filter(k => k.z === z),
        n = all.filter(k => LOG.has(k.id)).length,
        t = this.div('tab' + (z === this.tab ? ' on' : ''), name, tabs, () => this.go(z));
      this.div('of', `${n}/${all.length}`, t);
      if (all.some(k => this.news.has(k.id))) t.classList.add('new');
    }
    if (this.kind) this.leaf(this.div('leaf', null, B), this.kind);
    else this.sheet(this.div('sheet', null, B));
    const d = LOG.d,
      foot = this.div('foot', null, B);
    this.div(
      '',
      `${d.hauls} ${d.hauls === 1 ? 'haul' : 'hauls'} · ${this.kg(d.kg)} in all · ${d.landings} ${d.landings === 1 ? 'landing' : 'landings'}`,
      foot
    );
    if (!this.kind && this.pages > 1) {
      const p = this.div('pages', null, foot);
      this.div('arrow', '‹', p, () => this.go(this.tab, (this.page + this.pages - 1) % this.pages));
      this.div('', `${this.page + 1} / ${this.pages}`, p);
      this.div('arrow', '›', p, () => this.go(this.tab, (this.page + 1) % this.pages));
    }
    this.div('', this.since(), foot);
  },
  since() {
    return `Log begun ${this.date(LOG.d.began)}`;
  },
  date(ms) {
    const d = new Date(ms);
    return `${d.getDate()} ${this.MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  },
  /* a tab: its species in a grid of as many as there is room for */
  sheet(el) {
    const all = FISH.KINDS.filter(k => k.z === this.tab),
      w = el.clientWidth,
      h = el.clientHeight,
      // (a few species are shown large: two and two)
      cols = clamp(Math.floor(w / this.CELL[0]), 1, all.length <= 4 ? 2 : 5),
      rows = clamp(Math.floor(h / this.CELL[1]), 1, Math.ceil(all.length / cols)),
      per = cols * rows;
    this.pages = Math.ceil(all.length / per);
    this.page = Math.min(this.page, this.pages - 1);
    el.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    el.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    for (const k of all.slice(this.page * per, (this.page + 1) * per)) {
      const q = LOG.has(k.id),
        c = this.div(`cell ${k.rare}${q ? '' : ' hid'}`, null, el, () => this.go(this.tab, this.page, k));
      c.dataset.id = k.id;
      c.appendChild(STUDIO.picture(k));
      this.div('nm', q ? k.name : 'Not found yet', c);
      this.div('sub', q ? `Record ${this.kg(q.best)}` : `${this.waters(k)}, ${this.depths(k)}`, c);
      if (this.news.has(k.id)) this.div('tag', 'NEW', c);
      else if (k.rare !== 'c') this.div('tag rare', this.RARE[k.rare], c);
    }
  },
  /* a species' own page */
  leaf(el, k) {
    const q = LOG.has(k.id),
      all = FISH.KINDS.filter(z => z.z === k.z),
      i = all.indexOf(k),
      step = d => () => this.go(this.tab, this.page, all[(i + d + all.length) % all.length]);
    el.className = `leaf ${k.rare}${q ? '' : ' hid'}`;
    const top = this.div('top', null, el);
    this.div('arrow', '‹', top, step(-1));
    const pic = this.div('pic', null, top),
      cv = Object.assign(document.createElement('canvas'), { width: STUDIO.BIG[0], height: STUDIO.BIG[1] });
    pic.appendChild(cv);
    this.div('arrow', '›', top, step(1));
    const name = this.div('names', null, el);
    this.div('nm', q ? k.name : 'Not found yet', name);
    this.div('latin', q ? k.latin : '· · ·', name);
    const facts = this.div('facts', null, el),
      fact = (a, b) => {
        const f = this.div('fact', null, facts);
        this.div('k', a, f);
        this.div('v', b, f);
      };
    fact('Rarity', this.RARE[k.rare]);
    fact('Habitat', this.waters(k));
    fact('Depth', k.d[1] < 600 ? this.depths(k) : k.d[0] < 100 ? 'Any' : `${k.d[0]} m and deeper`);
    if (q) {
      fact('Max weight', this.kg(k.kg[1]));
      fact('Record', this.kg(q.best));
      fact('Total caught', `${q.n.toLocaleString('en-GB')} · ${this.kg(q.kg)}`);
      fact('First caught', `${this.date(q.first)}, ${q.water.toLowerCase()}`);
    }
    this.div('back', '‹ Back to the sheet', el, () => this.go(this.tab, this.page));
    STUDIO.show(k, cv);
  },
  /* once a step: the button */
  update() {
    const show = !!CFG.atlas,
      s = `${LOG.found()}/${FISH.KINDS.length}`;
    if (this.was !== show) {
      this.was = show;
      this.btn.style.display = show ? '' : 'none';
      if (!show && this.open) this.toggle(false);
    }
    if (this.said !== s) this.count.textContent = this.said = s;
    const n = this.news.size > 0;
    if (this.lit !== n) this.btn.classList.toggle('new', (this.lit = n));
  },
};
