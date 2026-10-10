'use strict';
/* The catch log.
 *
 * Unlike js/settings.js this runs inside Wallpaper Engine too — it is part of the wallpaper, not a
 * developer convenience. Two consequences:
 *   - WE forwards clicks and mouse movement but NOT the wheel, so the list is paged with click
 *     targets. Never put a scroll container in here.
 *   - The click target is the scene itself (the boat), hit-tested in render-target pixels, so it
 *     keeps working at any window size or pixel scale.
 *
 * Uncaught species are listed as silhouettes: the point of fifty species is having something left
 * to find. */

/* Rarest first in the log; junk last, it is the least interesting thing to have caught. */
const TIER_ORDER = { legendary: 0, rare: 1, uncommon: 2, common: 3, junk: 4 };

const UI = {
  el: null, open: false, page: 0, perPage: 8,

  init() {
    const el = document.createElement('div');
    el.id = 'log';
    el.hidden = true;
    document.body.appendChild(el);
    this.el = el;

    el.addEventListener('click', e => {
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const act = a.dataset.act;
      if (act === 'close') this.toggle(false);
      if (act === 'prev') { this.page--; this.render(); }
      if (act === 'next') { this.page++; this.render(); }
      e.stopPropagation();
    });

    const canvas = document.getElementById('c');
    canvas.addEventListener('mousemove', e => {
      const on = CFG.showCatchLog && CFG.bite && this.hitChest(RENDER.fromScreen(e.clientX, e.clientY));
      if (on !== FISHER.hover) { FISHER.hover = on; canvas.style.cursor = on ? 'pointer' : ''; }
    });
    canvas.addEventListener('mouseleave', () => { FISHER.hover = false; canvas.style.cursor = ''; });
    canvas.addEventListener('click', e => {
      if (!CFG.showCatchLog || !CFG.bite) return;
      const p = RENDER.fromScreen(e.clientX, e.clientY);
      if (this.hitBoat(p)) this.toggle(!this.open);
      else if (this.open) this.toggle(false);
    });
    return this;
  },

  /* Hovering the chest lifts its lid a little, so it reads as something to click. WE forwards mouse
   * movement to wallpapers, not only clicks. */
  hitChest(p) {
    if (!FISHER.ready || !FISHER.chest) return false;
    const g = FISHER.group.position, c = FISHER.chest;
    const cx = g.x + c.position.x, cy = g.y + c.position.y + c.scale.y * 0.3;
    return Math.abs(p.x - cx) < c.scale.x * 0.5 + 5 && Math.abs(p.y - cy) < c.scale.y + 5;
  },

  /* Generous box around the hull — the boat is ~20 px tall, a pixel-exact target would be unusable. */
  hitBoat(p) {
    if (!FISHER.ready) return false;
    const g = FISHER.group.position, b = FISHER.parts[0].mesh.scale;
    return Math.abs(p.x - g.x) < Math.abs(b.x) * 0.6 && Math.abs(p.y - g.y) < Math.abs(b.y) * 2.2;
  },

  toggle(v) {
    this.open = v === undefined ? !this.open : v;
    this.el.hidden = !this.open;
    if (this.open) { this.page = 0; this.render(); }
  },

  render() {
    // caught species first, then the ones still to find; inside each group the rarest first, then
    // table order. Every key is fixed per species, so the order never shuffles between openings.
    const rank = s => (CATCH.log[s.id] ? 0 : 10) + (TIER_ORDER[s.tier] ?? 5);
    const sp = CATCH.species.map((s, i) => [s, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(e => e[0]);
    if (!sp.length) return;
    const pages = Math.max(1, Math.ceil(sp.length / this.perPage));
    this.page = (this.page % pages + pages) % pages;
    const from = this.page * this.perPage;

    let h = `<div class="hdr"><span>CATCH LOG</span>` +
            `<span class="cnt">${CATCH.caught}/${sp.length}</span>` +
            `<button data-act="close">×</button></div><div class="list">`;
    for (const s of sp.slice(from, from + this.perPage)) {
      const e = CATCH.log[s.id];
      if (e) {
        const d = new Date(e.first);
        h += `<div class="it ${s.tier}"><img src="${asset('assets/fish/' + s.id + '.png')}" alt="">` +
             `<span class="nm">${s.name}</span><span class="n">x${e.n}</span>` +
             `<span class="bst">${e.best} cm</span>` +
             `<span class="dt">${d.toLocaleDateString()}</span></div>`;
      } else {
        h += `<div class="it unk"><img src="${asset('assets/fish/' + s.id + '.png')}" alt="">` +
             `<span class="nm">???</span><span class="n"></span><span class="bst"></span><span class="dt"></span></div>`;
      }
    }
    h += `</div><div class="pg"><button data-act="prev">◀</button>` +
         `<span>${this.page + 1}/${pages}</span><button data-act="next">▶</button></div>`;
    this.el.innerHTML = h;
  },
};
