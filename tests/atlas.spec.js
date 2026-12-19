// Species and the atlas (stage 5): the table of sixty and the shapes drawn from it (js/fishgen.js), the log that is kept
// (js/log.js), the portraits and the book (js/atlas.js)
const { test, expect } = require('./support/harness');

test('sixty species, each whole: a place to live, a page of the atlas, a shape that can be drawn, the same twice', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const out = { n: FISH.KINDS.length, bad: [], zones: {}, fams: {}, rare: {}, tris: 0, same: true };
    for (const k of FISH.KINDS) {
      out.zones[k.z] = (out.zones[k.z] || 0) + 1;
      out.fams[k.fam] = (out.fams[k.fam] || 0) + 1;
      out.rare[k.rare] = (out.rare[k.rare] || 0) + 1;
      const g = FISHGEN.build(k),
        a = g.attributes,
        n = a.position.count,
        b = g.boundingBox,
        size = b.max.clone().sub(b.min);
      const fine =
        FISHGEN.PATS.includes(k.pat) &&
        FISHGEN.FAM[k.fam] &&
        FISH.ZONES.some(z => z[0] === k.z) &&
        k.t[0] < k.t[1] &&
        k.d[0] < k.d[1] &&
        k.kg[0] < k.kg[1] &&
        /^[A-Z][a-z]+ [a-z]+$/.test(k.latin) &&
        ['position', 'normal', 'fish'].every(q => a[q].array.every(Number.isFinite)) &&
        g.index.array.every(i => i < n) &&
        size.x > 0.7 &&
        size.x < 2.2 &&
        size.y > 0.04 &&
        Object.keys(a).length <= 3;
      if (!fine) out.bad.push(k.id);
      out.tris = Math.max(out.tris, g.index.count / 3);
      const h = FISHGEN.build(k);
      if (h.attributes.position.array.some((v, i) => v !== a.position.array[i])) out.same = false;
      g.dispose();
      h.dispose();
    }
    out.low = Object.keys(FISHGEN.FAM).map(f => {
      const g = FISHGEN.low(f),
        ok = ['position', 'normal', 'color', 'kit'].every(q => g.attributes[q].array.every(Number.isFinite)),
        t = g.index.count / 3;
      g.dispose();
      return [ok, t];
    });
    return out;
  });
  expect(r.n).toBe(60);
  expect(r.bad).toEqual([]);
  expect(r.zones).toEqual({ cold: 14, mild: 18, warm: 20, deep: 4, legend: 4 });
  expect(Object.keys(r.fams).length).toBe(9);
  expect(r.rare).toEqual({ c: 24, u: 24, r: 8, l: 4 });
  expect(r.tris).toBeLessThan(9000);
  expect(r.same).toBe(true);
  for (const [ok, t] of r.low) {
    expect(ok).toBe(true);
    expect(t).toBeLessThan(420); // (hundreds of them lie on the deck)
  }
});

/* a haul of given rows, entered as the trawl does it */
const enter = rows => {
  const h = {
      rows: rows.map(([id, n, kg, best]) => ({ kind: FISH.kind(id), n, kg, best })),
      kg: rows.reduce((s, q) => s + q[2], 0),
    },
    top = h.rows[0];
  h.top = top;
  LOG.take(h);
  ATLAS.took(h);
  return h.rows.map(q => [q.fresh, q.record]);
};

test('the log: a haul is entered, the first and the largest marked; a reload keeps it, and the ship where she was', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  await wp.run(`window.enter = ${enter}`);
  const a = await wp.run(() => {
    const o = {};
    o.first = enter([
      ['cod', 10, 50, 9],
      ['plaice', 3, 2, 0.9],
    ]);
    o.second = enter([
      ['cod', 5, 25, 12],
      ['plaice', 2, 1, 0.5],
    ]);
    jumpTo(3000, -800);
    SHIP.hdg = 1.25;
    __t.sim(LOG.EVERY + 1);
    o.at = [ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z, SHIP.hdg];
    o.saved = JSON.parse(localStorage.getItem('fishy.log.v1'));
    LOG.save();
    return o;
  });
  expect(a.first).toEqual([
    [true, false],
    [true, false],
  ]);
  expect(a.second).toEqual([
    [false, true],
    [false, false],
  ]);
  expect(a.saved.kinds.cod).toMatchObject({ n: 15, kg: 75, best: 12 });
  expect(a.saved.hauls).toBe(2);
  await wp.page.reload();
  await wp.page.waitForFunction(() => typeof shadersReady !== 'undefined' && shadersReady);
  const b = await wp.run(() => ({
    found: LOG.found(),
    best: LOG.has('cod').best,
    hauls: TRAWL.hauls,
    at: [ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z, SHIP.hdg],
    btn: ATLAS.count.textContent,
  }));
  expect(b.found).toBe(2);
  expect(b.best).toBe(12);
  expect(b.hauls).toBe(2);
  expect(b.btn).toBe('2/60');
  for (let i = 0; i < 2; i++) expect(Math.abs(b.at[i] - a.at[i])).toBeLessThan(3);
  expect(Math.abs(b.at[2] - a.at[2])).toBeLessThan(0.05);
});

test('a log that is nonsense is no reason to stop; the old lake’s is never touched; another world keeps the fish, not the place', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const out = [],
      at = s => {
        localStorage.setItem('fishy.log.v1', s);
        const d = LOG.read();
        return [d.hauls, Object.keys(d.kinds), d.at];
      };
    localStorage.setItem('fishy.catch', '{"old":1}');
    for (const s of ['', '{', 'null', '7', '{"v":9}', '{"v":1,"kinds":{"cod":{"n":-3},"nofish":{"n":4}},"hauls":"x"}'])
      out.push(at(s));
    const ok = { v: 1, seed: WORLD.SEED, hauls: 3, kg: 9, hold: 1, at: [10, 20, 1] };
    ok.kinds = { cod: { n: 2, kg: 9, best: 1e9, first: 5, water: 'x' } };
    const good = at(JSON.stringify(ok)),
      best = LOG.read().kinds.cod.best,
      far = at(JSON.stringify({ ...ok, seed: 77 }));
    // on an island she is not put
    const f = WORLD.near(0, 0, 6000, 'sights').find(q => q.kind === 'island');
    LOG.d.at = [f.x, f.z, 0];
    const land = LOG.place();
    LOG.save();
    return { out, good, best, far, land, old: localStorage.getItem('fishy.catch') };
  });
  for (const [hauls, kinds, at] of r.out) expect([hauls, kinds, at]).toEqual([0, [], null]);
  expect(r.good).toEqual([3, ['cod'], [10, 20, 1]]);
  expect(r.best).toBe(45); // no larger than a cod grows
  expect(r.far).toEqual([3, ['cod'], null]);
  expect(r.land).toBe(null);
  expect(r.old).toBe('{"old":1}');
});

test('the skipper’s quest: towards the water of what is missing, none when the book is full', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const all = keep => {
        LOG.d.kinds = {};
        for (const k of FISH.KINDS) if (!keep(k)) LOG.d.kinds[k.id] = { n: 1, kg: 1, best: 1, first: 0, water: '' };
      },
      o = {};
    all(k => k.z === 'warm' && k.t[0] >= 0.45);
    o.south = LOG.quest(0);
    all(k => k.id === 'capelin');
    o.north = LOG.quest(0);
    all(() => false);
    o.full = LOG.quest(0);
    all(k => k.id === 'cod');
    o.here = LOG.quest(-0.5);
    // and he goes: an hour and a half of legs with only the south missing
    all(k => k.z === 'warm' && k.t[0] >= 0.45);
    jumpTo(0, 0);
    HELM.leg = null;
    TRAWL.rest = 1e9;
    const t0 = WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z);
    let x = 0,
      z = 0;
    for (let i = 0; i < 30; i++) {
      const L = HELM.nextLeg();
      SHIP.x = L.x;
      SHIP.z = L.z;
      SHIP.hdg = HELM.course;
      rebase();
      x = ORIGIN.x + SHIP.x;
      z = ORIGIN.z + SHIP.z;
    }
    o.warmer = WORLD.temp(x, z) - t0;
    return o;
  });
  expect(r.south).toBeGreaterThan(0.4);
  expect(r.north).toBeLessThan(-0.3);
  expect(r.full).toBe(null);
  expect(r.here).toBe(null);
  expect(r.warmer).toBeGreaterThan(0.2);
});

test('the portraits: every one is drawn and unlike the next; no shader for them after the start', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(async () => {
    __t.render();
    const before = renderer.info.memory.programs,
      pics = FISH.KINDS.filter((k, i) => i % 5 === 0 || k.rare === 'l').map(k => [k.id, STUDIO.picture(k)]);
    for (let i = 0; i < 400 && (STUDIO.queue.length || STUDIO.busy); i++) {
      // (a frame of three's, as the loop makes it: without it the uniforms stay those of the first)
      renderer._nodes.nodeFrame.update();
      STUDIO.tick();
      await new Promise(q => setTimeout(q, 10));
    }
    const seen = new Set(),
      out = [];
    for (const [id, cv] of pics) {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let on = 0,
        edge = 0,
        sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const x = (i / 4) % cv.width,
          y = Math.floor(i / 4 / cv.width);
        if (d[i + 3] < 40) continue;
        on++;
        sum += d[i] * 3 + d[i + 1] * 5 + d[i + 2] + x * 0.01;
        if (x < 2 || y < 2 || x > cv.width - 3 || y > cv.height - 3) edge++;
      }
      seen.add(Math.round(sum));
      out.push([id, on / (cv.width * cv.height), edge]);
    }
    return { out, n: seen.size, before, after: renderer.info.memory.programs, kept: STUDIO.kept.size };
  });
  expect(r.n).toBe(r.out.length);
  expect(r.kept).toBe(r.out.length);
  for (const [id, part, edge] of r.out) {
    expect(part, id).toBeGreaterThan(0.015);
    expect(part, id).toBeLessThan(0.75);
    expect(edge, id + ' is cut off').toBe(0);
  }
  expect(r.after).toBe(r.before);
});

test('the atlas: the button, the tabs, what is hidden and what is told, a species’ own page, the marks of the new', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  await wp.run(`window.enter = ${enter}`);
  await wp.run(() => {
    enter([
      ['cod', 10, 50, 9.4],
      ['coelacanth', 1, 60, 60],
    ]);
    __t.sim(0.1);
  });
  const page = wp.page,
    at = page.locator('#atlas');
  await expect(at).toBeHidden();
  await expect(page.locator('#atlasbtn')).toHaveClass(/new/);
  await page.click('#atlasbtn');
  await expect(at).toBeVisible();
  await expect(page.locator('#atlas .found')).toHaveText('2 of 60 species');
  expect(await page.locator('#atlas .tab').count()).toBe(5);
  // it opens where something new is; a hidden one tells its water, not its name
  await expect(page.locator('#atlas .cell[data-id=cod] .nm')).toHaveText('Atlantic cod');
  await expect(page.locator('#atlas .cell[data-id=cod] .sub')).toHaveText('Record 9.4 kg');
  await expect(page.locator('#atlas .cell[data-id=haddock] .nm')).toHaveText('Not found yet');
  await expect(page.locator('#atlas .cell[data-id=haddock]')).toHaveClass(/hid/);
  // every species of every tab is on one of its pages, and nothing is wider or higher than the book
  const seen = await wp.run(() => {
    const ids = new Set();
    let over = 0;
    for (const [z] of FISH.ZONES) {
      ATLAS.go(z);
      for (let p = 0; p < ATLAS.pages; p++) {
        ATLAS.go(z, p);
        for (const c of document.querySelectorAll('#atlas .cell')) ids.add(c.dataset.id);
        const s = document.querySelector('#atlas .sheet');
        if (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) over++;
      }
    }
    return [ids.size, over];
  });
  expect(seen).toEqual([60, 0]);
  await page.click('#atlas .tab >> nth=4');
  await page.click('#atlas .cell[data-id=coelacanth]');
  await expect(page.locator('#atlas .leaf .nm')).toHaveText('Coelacanth');
  await expect(page.locator('#atlas .leaf .latin')).toHaveText('Latimeria chalumnae');
  await expect(page.locator('#atlas .facts')).toContainText('60 kg');
  expect(await page.locator('#atlas .fact .k').allTextContents()).toEqual([
    'Rarity',
    'Habitat',
    'Depth',
    'Max weight',
    'Record',
    'Total caught',
    'First caught',
  ]);
  expect(await wp.run(() => STUDIO.live && STUDIO.live.kind.id)).toBe('coelacanth');
  await page.click('#atlas .leaf .arrow >> nth=1');
  await expect(page.locator('#atlas .leaf .nm')).toHaveText('Not found yet');
  await page.click('#atlas .x');
  await expect(at).toBeHidden();
  expect(await wp.run(() => [STUDIO.live, ATLAS.news.size])).toEqual([null, 0]);
  // a narrow window has more pages, and all of them still
  await page.setViewportSize({ width: 380, height: 700 });
  const small = await wp.run(() => {
    ATLAS.toggle(true);
    ATLAS.go('warm');
    const ids = new Set(),
      n = ATLAS.pages;
    for (let p = 0; p < n; p++) {
      ATLAS.go('warm', p);
      for (const c of document.querySelectorAll('#atlas .cell')) ids.add(c.dataset.id);
    }
    ATLAS.toggle(false);
    __t.props({ atlas: false });
    step(0.05);
    return [n > 1, ids.size, getComputedStyle(ATLAS.btn).display];
  });
  expect(small).toEqual([true, 20, 'none']);
});

test('a legend in the haul: one of it lies on the heap and glows, the card marks it new', async ({ wp }) => {
  await wp.boot({ query: '?hour=23' });
  const r = await wp.run(() => {
    __t.sim(20);
    const real = FISH.haul;
    FISH.haul = () => {
      const rows = [
        { kind: FISH.kind('herring'), n: 800, kg: 200, best: 0.5 },
        { kind: FISH.kind('giantsquid'), n: 1, kg: 130, best: 130 },
        { kind: FISH.kind('thorny'), n: 1, kg: 3, best: 3 },
      ];
      return { kg: 333, rows, top: rows[1] };
    };
    TRAWL.begin(null);
    while (TRAWL.phase !== 'tow') step(0.05);
    TRAWL.go('haul');
    while (TRAWL.phase !== 'sort') step(0.05);
    FISH.haul = real;
    const n = f => CATCH.items.slice(0, CATCH.n).filter(i => i.fam === f).length,
      leg = CATCH.items.find(i => i.legend);
    step(0.05);
    return {
      squid: n('squid'),
      ray: n('ray'),
      herring: n('herring') > 20,
      st: leg.st,
      big: leg.s,
      tags: [...document.querySelectorAll('#card .row')].map(
        e => e.className + ':' + (e.querySelector('.tag') || {}).textContent
      ),
      shown: CATCH.meshes.squid.visible,
      cod: CATCH.meshes.cod.visible,
    };
  });
  expect(r.squid).toBe(1);
  expect(r.ray).toBe(1);
  expect(r.herring).toBe(true);
  expect(r.st).toBe(2);
  expect(r.big).toBeGreaterThan(1.1);
  expect(r.tags[1]).toBe('row l:NEW');
  expect(r.shown).toBe(true);
  expect(r.cod).toBe(false);
});
