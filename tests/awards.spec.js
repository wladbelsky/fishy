// Awards and paint (stage 7): js/awards.js on its own — pure: the list, what it opens, a look that may be worn — and on
// the screen: an award given and told, the yard clicked through, paint, name and ornaments on her, what is kept
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('./support/harness');
const read = f => fs.readFileSync(path.resolve(__dirname, '..', 'js', f), 'utf8'),
  SRC = read('awards.js');

/* js/world.js, js/fish.js and js/awards.js alone: no THREE, no DOM, no Date; Math.random throws */
function pure() {
  const M = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k];
  M.random = () => {
    throw new Error('Math.random in a pure file');
  };
  const ctx = vm.createContext({ Math: M, Map, Set, Number, Infinity, NaN, Object, Array, String, Error });
  vm.runInContext(read('world.js') + read('fish.js') + SRC + '\nthis.W = WORLD; this.F = FISH; this.A = AWARDS;', ctx);
  return ctx;
}
const blank = () => ({
  hauls: 0,
  kg: 0,
  landings: 0,
  landed: 0,
  kinds: {},
  big: 0,
  deep: 0,
  nights: 0,
  dawns: 0,
  moons: 0,
  waters: {},
  ports: {},
  sailed: 0,
  still: 0,
  stormy: 0,
  aurora: 0,
  glow: 0,
  nightstorm: 0,
  awards: {},
});

test('the awards: every row whole, every gift for an award there is, every award can be earned', () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  expect(code).not.toMatch(/\bTHREE\b|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|performance|localStorage/);
  const { A, F, W } = pure(),
    ids = A.LIST.map(a => a.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const a of A.LIST) {
    expect(a.name.length, a.id).toBeLessThan(26);
    expect(a.how.length, a.id).toBeLessThan(46);
    expect([1, 2, 3]).toContain(a.tier);
    expect(a.of).toBeGreaterThan(0);
    // a new log has come to none of them
    expect(A.far(a, blank()), a.id).toBe(0);
  }
  const all = [...A.PARTS.flatMap(([p]) => A.PAINT[p]), ...A.EXTRAS];
  for (const it of all) if (it.by) expect(ids, it.name).toContain(it.by);
  for (const [p] of A.PARTS) {
    expect(new Set(A.PAINT[p].map(q => q.id)).size).toBe(A.PAINT[p].length);
    expect(A.PAINT[p].filter(q => !q.by).length, p).toBeGreaterThan(1);
    expect(A.PAINT[p][0].by).toBeUndefined();
  }
  // every ornament is earned, and most awards open something
  expect(A.EXTRAS.every(q => q.by)).toBe(true);
  expect(ids.filter(id => A.gifts(id).length).length).toBeGreaterThan(ids.length * 0.8);
  // a log that has everything has every award; none asks for more than there is
  const d = blank();
  for (const k of F.KINDS) d.kinds[k.id] = { n: 1, kg: 1, best: k.kg[1] };
  Object.assign(d, { hauls: 500, landings: 99, landed: 25e4, big: F.MAX, deep: 520, nights: 99, dawns: 9, moons: 1 });
  Object.assign(d, { sailed: 1000 * A.MILE, still: 600, stormy: 180, aurora: 60, glow: 60, nightstorm: 180 });
  d.met = { dolphins: 1, whale: 1, orcas: 1, rig: 1, ghost: 1, carrier: 1, kraken: 1 };
  d.fest = Object.fromEntries(A.FESTS.map(f => [f.id, 600]));
  for (const z of W.ZONES) d.waters[z.name] = 1;
  for (let i = 0; i < 10; i++) d.ports['p' + i] = 1;
  expect(A.due(d).map(a => a.id)).toEqual(ids);
  expect(A.row('kind60').of).toBe(F.KINDS.length);
  expect(A.row('waters').of).toBe(W.ZONES.length);
  expect(A.row('legends').of).toBe(F.KINDS.filter(k => k.rare === 'l').length);
  // there is water so deep, and so rich a haul can come up
  let deep = 0;
  for (let x = -20000; x < 20000; x += 1500)
    for (let z = -20000; z < 20000; z += 1500) deep = Math.max(deep, W.depth(x, z));
  expect(deep).toBeGreaterThan(A.row('deep').of);
  expect(F.MAX * 1.15).toBeGreaterThan(A.row('big').of);
});

test('a look is only of what is open; a name is one line of capitals', () => {
  const { A } = pure(),
    d = blank(),
    want = { hull: 'white', house: 'cream', trim: 'nonsense', band: 'red', extras: ['cat', 'x'] };
  expect(A.look(null, d)).toEqual({
    hull: 'red',
    house: 'white',
    trim: 'yellow',
    band: 'blue',
    extras: [],
  });
  expect(A.look(want, d)).toEqual({
    hull: 'red',
    house: 'cream',
    trim: 'yellow',
    band: 'red',
    extras: [],
  });
  d.awards = { arctic: 1, land1: 1 };
  expect(A.look(want, d)).toMatchObject({ hull: 'white', extras: ['cat'] });
  expect(A.look({ extras: 'cat' }, d)).toMatchObject({ extras: [] });
  expect(A.called('  old   tom\n')).toBe('OLD TOM');
  expect(A.called('a name much longer than her bow is')).toHaveLength(A.NAME_MAX);
  expect(A.called(undefined)).toBe('');
});

test('a haul is entered with its hour, depth and water; an award is given once, told, and kept', async ({ wp }) => {
  await wp.boot({ query: '?hour=23' });
  const r = await wp.page.evaluate(() => {
    __t.sim(1);
    const haul = kg => {
        const k = FISH.KINDS[0];
        LOG.take({ kg, rows: [{ kind: k, n: 2, kg, best: 3 }], top: { kind: k, best: 3 } });
        YARD.check();
      },
      o = { none: Object.keys(LOG.d.awards) };
    SKY.phase = 0.5;
    haul(120);
    o.first = Object.keys(LOG.d.awards);
    o.night = [LOG.d.nights, LOG.d.moons, LOG.d.dawns, LOG.d.big, Object.values(LOG.d.waters)];
    o.deep = LOG.d.deep > 400;
    __t.sim(2);
    o.slip = [YARD.slip.classList.contains('on'), YARD.slip.innerText];
    const n = YARD.news.size;
    haul(0);
    o.again = YARD.news.size === n;
    // (nothing in the net is a haul, but not a night's)
    o.empty = [LOG.d.hauls, LOG.d.nights];
    o.kept = Object.keys(JSON.parse(localStorage.getItem('fishy.log.v1')).awards);
    __t.sim(30);
    o.gone = YARD.slip.classList.contains('on');
    o.miles = LOG.d.sailed > 20;
    return o;
  });
  expect(r.none).toEqual([]);
  expect(r.first.sort()).toEqual(['deep', 'haul1', 'moon']);
  expect(r.night).toEqual([1, 1, 0, 120, [1]]);
  expect(r.deep).toBe(true);
  expect(r.slip[0]).toBe(true);
  expect(r.slip[1]).toContain('First haul');
  expect(r.again).toBe(true);
  expect(r.empty).toEqual([2, 1]);
  expect(r.kept.sort()).toEqual(['deep', 'haul1', 'moon']);
  expect(r.gone).toBe(false);
  expect(r.miles).toBe(true);
});

test('the old lake: the engine stopped and ten minutes of nothing; one order is enough, a moment is not', async ({
  wp,
}) => {
  await wp.boot();
  const r = await wp.page.evaluate(() => {
    const o = { hidden: AWARDS.row('lake').hidden, hold: HELM.COURSE_HOLD };
    TRAWL.rest = 1e9;
    // (the log's own count alone: ten minutes of the whole sea would be a long test)
    const sit = s => {
      for (let i = 0; i < s; i++) LOG.tick(1);
      YARD.check();
      return 'lake' in LOG.d.awards;
    };
    o.sailing = sit(700);
    HELM.setEngine(0);
    o.moment = sit(300);
    // (an order in between: begun anew)
    HELM.setEngine(1);
    sit(1);
    HELM.setEngine(0);
    o.again = sit(400);
    o.ten = sit(Math.round(HELM.COURSE_HOLD) - 400);
    o.kept = JSON.parse(localStorage.getItem('fishy.log.v1')).still;
    return o;
  });
  expect(r).toMatchObject({ hidden: true, sailing: false, moment: false, again: false, ten: true });
  expect(r.kept).toBeGreaterThanOrEqual(580);
});

test('the feasts: their days, over a new year too; ten minutes at sea in them, with the page in sight', async ({
  wp,
}) => {
  const { A } = pure(),
    at = (m, d) => A.fest(m, d);
  expect([at(12, 24), at(12, 25), at(12, 31), at(1, 1), at(1, 10), at(1, 11)]).toEqual([
    null,
    'xmas',
    'xmas',
    'xmas',
    'xmas',
    null,
  ]);
  expect([at(10, 24), at(10, 31), at(11, 2), at(11, 3)]).toEqual([null, 'halloween', 'halloween', null]);
  expect([at(2, 9), at(2, 14), at(2, 17), at(6, 21)]).toEqual([null, 'valentine', null, null]);
  for (const f of A.FESTS) {
    const a = A.row(f.id);
    expect(a.fest, f.id).toBe(true);
    expect(A.gifts(f.id).length, f.id).toBeGreaterThan(0);
  }
  await wp.boot();
  const r = await wp.page.evaluate(() => {
    const o = {};
    // (the harness's day is midsummer: no feast)
    for (let i = 0; i < 30; i++) LOG.tick(1);
    o.june = { ...LOG.d.fest };
    LOG.date = () => new Date(2026, 11, 31, 22);
    for (let i = 0; i < 300; i++) LOG.tick(1);
    // (out of sight, as `AWAY` works off a pause: not counted)
    AWAY.on = true;
    for (let i = 0; i < 400; i++) LOG.tick(1);
    AWAY.on = false;
    o.half = LOG.d.fest.xmas;
    YARD.check();
    o.early = 'xmas' in LOG.d.awards;
    for (let i = 0; i < 300; i++) LOG.tick(1);
    YARD.check();
    o.got = 'xmas' in LOG.d.awards;
    LOG.save();
    o.kept = LOG.read().fest;
    localStorage.setItem(
      'fishy.log.v1',
      JSON.stringify({ ...LOG.d, fest: { xmas: 'lots', easter: 9e9, valentine: -5 } })
    );
    o.nonsense = LOG.read().fest;
    return o;
  });
  expect(r.june).toEqual({});
  expect(r.half).toBe(300);
  expect(r.early).toBe(false);
  expect(r.got).toBe(true);
  expect(r.kept).toEqual({ xmas: 600 });
  expect(r.nonsense).toEqual({});
});

test('the yard: what is open is worn at once, what is shut says why; it is there after a reload', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(() => {
    const o = {},
      $ = q => document.querySelector(q),
      $$ = q => [...document.querySelectorAll(q)],
      hex = c => c.getHex(),
      sw = name => $$('#yard .sw').find(b => b.title === name);
    LOG.d.awards = { arctic: 1, land1: 1 };
    $('#yardbtn').click();
    o.open = [YARD.open, !$('#yard').hidden];
    $$('#yard .tab')[0].click();
    sw('Arctic white').click();
    __t.sim(6);
    o.hull = [LOG.d.look.hull, hex(SHIP.model.U.c1.value) === AWARDS.colour('hull', 'white'), $('#yard .sw.on').title];
    // (dark letters on a light hull)
    o.ink = RIG.plate.ink.value.r < 0.2;
    sw('Coal black').click();
    o.shut = [LOG.d.look.hull, $('#yard .hint').textContent];
    o.name = [RIG.said, $('#yard .name').textContent, !!$('#yard input')];
    $$('#yard .tab')[1].click();
    const toy = n => $$('#yard .extra').find(b => b.textContent.includes(n));
    toy('cat').click();
    o.cat = [RIG.toys.cat.visible, LOG.d.look.extras];
    toy('lights').click();
    o.lights = [RIG.toys.lights.visible, $('#yard .hint').textContent];
    $$('#yard .tab')[2].click();
    o.rows = $$('#yard .aw').length;
    o.secret = JSON.stringify(AWARDS.LIST.map(a => a.name));
    $('#yard .x').click();
    o.closed = [YARD.open, $('#yard').hidden];
    LOG.d = LOG.read();
    RIG.dress(true);
    o.back = [LOG.d.look.hull, LOG.d.look.extras, RIG.toys.cat.visible];
    // a name of the user's own
    __t.props({ shipname: 'Old Tom' });
    __t.sim(0.1);
    o.own = RIG.said;
    __t.props({ shipname: '' });
    __t.sim(0.1);
    o.mine = RIG.said;
    __t.props({ awards: false });
    __t.sim(0.1);
    o.hidden = getComputedStyle($('#yardbtn')).display;
    return o;
  });
  expect(r.open).toEqual([true, true]);
  expect(r.hull).toEqual(['white', true, 'Arctic white']);
  expect(r.ink).toBe(true);
  expect(r.shut[0]).toBe('white');
  expect(r.shut[1]).toContain('Steady hands');
  // (in Wallpaper Engine there is nothing to type into: it says where)
  expect(r.name[0]).toBe('FISHY');
  expect(r.name[1]).toContain('properties');
  expect(r.name[2]).toBe(false);
  expect(r.cat).toEqual([true, ['cat']]);
  expect(r.lights[0]).toBe(false);
  expect(r.lights[1]).toContain('Night shift');
  expect(r.rows).toBeGreaterThan(3);
  expect(r.closed).toEqual([false, true]);
  expect(r.back).toEqual(['white', ['cat'], true]);
  expect(r.own).toBe('OLD TOM');
  expect(r.mine).toBe('FISHY');
  expect(r.hidden).toBe('none');
});

test('nonsense in the log is no award and no look', async ({ wp }) => {
  await wp.boot();
  const r = await wp.page.evaluate(() => {
    const o = JSON.parse(JSON.stringify(LOG.d));
    Object.assign(o, {
      awards: { arctic: 'yes', nothing: 5, haul1: 1700000000000 },
      look: { hull: 'white', extras: ['cat', 3], name: 'X' },
      ports: { 'a:1': -4, 'b:2': 2 },
      waters: { Soup: 3, 'Cold waters': 2 },
      nights: 'many',
      sailed: null,
    });
    localStorage.setItem('fishy.log.v1', JSON.stringify(o));
    const d = LOG.read();
    return [d.awards, d.look, d.ports, d.waters, d.nights, d.sailed];
  });
  expect(r[0]).toEqual({ haul1: 1700000000000 });
  expect(r[1]).toEqual({ hull: 'red', house: 'white', trim: 'yellow', band: 'blue', extras: [] });
  expect(r[2]).toEqual({ 'b:2': 2 });
  expect(r[3]).toEqual({ 'Cold waters': 2 });
  expect([r[4], r[5]]).toEqual([0, 0]);
});

test('every ornament is a thing on her, within a budget; putting them on makes no shader and no geometry', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=21' });
  const r = await wp.page.evaluate(async () => {
    __t.sim(2);
    await __t.render();
    const before = [renderer.info.memory.programs, renderer.info.memory.geometries],
      o = { box: {}, tris: 0 },
      glows = FX.glow.mesh.count;
    for (const a of AWARDS.LIST) LOG.d.awards[a.id] = 1;
    LOG.d.look.extras = AWARDS.EXTRAS.map(q => q.id);
    RIG.dress();
    o.all = AWARDS.EXTRAS.every(q => RIG.toys[q.id] && RIG.toys[q.id].visible);
    for (const id in RIG.toys) {
      const m = RIG.toys[id];
      m.traverse(q => q.geometry && (o.tris += q.geometry.attributes.position.count / 3));
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      o.box[id] = [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z];
    }
    __t.sim(1);
    await __t.render();
    o.glows = FX.glow.mesh.count - glows;
    CFG.shipName = 'Stella Maris';
    RIG.dress();
    __t.sim(1);
    await __t.render();
    o.made = [renderer.info.memory.programs - before[0], renderer.info.memory.geometries - before[1]];
    return o;
  });
  expect(r.all).toBe(true);
  // (all of them at once; the kraken's five arms down to her bilge are a quarter of it — the user, 2026-12-21)
  expect(r.tris).toBeLessThan(17500);
  for (const id in r.box) {
    const [x0, x1, y0, y1, z0, z1] = r.box[id];
    expect(x0, id).toBeGreaterThan(-13.5);
    expect(x1, id).toBeLessThan(16);
    // (what is painted on her plating may come down near the water; the kraken's arms rise from under it)
    expect(y0, id).toBeGreaterThan(id === 'kraken' ? -2.6 : id === 'orca' ? 0.2 : 1);
    expect(y1, id).toBeLessThan(13.5);
    // (what is painted lies on her plating, the broadest of her)
    expect(Math.max(-z0, z1), id).toBeLessThan(id === 'orca' || id === 'kraken' ? 3.95 : 3.6);
  }
  expect(r.glows).toBeGreaterThan(15);
  expect(r.made[0]).toBe(0);
  // (drawn now for the first time: the warm-up drew them already)
  expect(r.made[1]).toBeLessThanOrEqual(0);
});

test('the view goes to her side while the yard is open, and back', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&camera=horizon' });
  const r = await wp.page.evaluate(() => {
    __t.sim(20);
    const where = () => {
        const p = SHIP.model.group.position.clone().project(CAM.view);
        return [p.x, p.y];
      },
      off = () => Math.abs(angleWrap(CAM.az * DEG - SHIP.hdg)) / DEG,
      o = { was: [...where(), off()] };
    HELM.setCourse(SHIP.hdg);
    YARD.toggle(true);
    __t.sim(12);
    o.open = [...where(), off(), CAM.near];
    YARD.toggle(false);
    __t.sim(14);
    o.back = [...where(), off(), CAM.near, ...CAM.off];
    CAM.setMode('iso');
    YARD.toggle(true);
    __t.sim(4);
    o.iso = where();
    // (a click on the sea is still a click where it is)
    const p = new THREE.Vector3(SHIP.x + 20, 0, SHIP.z).project(CAM.view);
    o.pick = [p.x, p.y].every(v => Math.abs(v) < 1);
    YARD.toggle(false);
    return o;
  });
  expect(r.open[0]).toBeLessThan(r.was[0] - 0.12);
  expect(r.open[2]).toBeGreaterThan(60);
  expect(r.open[3]).toBeGreaterThan(1.3);
  expect(r.back[2]).toBeLessThan(40);
  expect(r.back.slice(3)).toEqual([1, 0, 0]);
  expect(r.iso[0]).toBeLessThan(-0.1);
  expect(r.pick).toBe(true);
});

for (const [name, size] of [
  ['a desktop', { width: 1280, height: 720 }],
  ['a telephone upright', { width: 375, height: 740 }],
  ['a telephone on its side', { width: 800, height: 360 }],
])
  test('the yard fits ' + name + ': nothing outside it, nothing that would need a wheel', async ({ wp }) => {
    await wp.page.setViewportSize(size);
    await wp.boot({ query: '?hour=12' });
    const r = await wp.page.evaluate(() => {
      const o = {};
      for (const a of AWARDS.LIST.slice(0, 14)) LOG.d.awards[a.id] = 1;
      YARD.toggle(true);
      for (const t of ['paint', 'extras', 'awards']) {
        YARD.tab = t;
        YARD.draw();
        const y = document.getElementById('yard').getBoundingClientRect();
        o[t] = [...document.querySelectorAll('#yard *')]
          .filter(e => {
            const b = e.getBoundingClientRect();
            return b.height && (b.bottom > y.bottom + 1 || b.right > y.right + 1 || b.left < y.left - 1);
          })
          .map(e => e.className);
        o.in = y.top >= 0 && y.bottom <= innerHeight + 1 && y.right <= innerWidth + 1;
        // (Wallpaper Engine's pages: no row goes under the foot and its arrows)
        const foot = document.querySelector('#yard .foot').getBoundingClientRect().top;
        o[t].push(
          ...[...document.querySelectorAll('#yard .list > *')]
            .filter(e => e.getBoundingClientRect().bottom > foot + 1)
            .map(e => 'under the foot: ' + e.className)
        );
      }
      // every award is on one of the pages
      const seen = new Set();
      for (let i = 0; i < 30; i++) {
        for (const e of document.querySelectorAll('#yard .aw')) seen.add(e.dataset.id);
        const a = document.querySelectorAll('#yard .foot .arrow')[1];
        if (a) a.click();
      }
      o.seen = seen.size;
      o.all = AWARDS.LIST.length;
      return o;
    });
    expect(r.in).toBe(true);
    expect([...r.paint, ...r.extras, ...r.awards]).toEqual([]);
    expect(r.seen).toBe(r.all);
  });

test('in a browser the yard’s lists scroll, and stay where they were scrolled to', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ we: false, query: '?hour=12' });
  const r = await wp.page.evaluate(() => {
    const o = {},
      list = () => document.querySelector('#yard .list');
    YARD.toggle(true);
    YARD.tab = 'awards';
    YARD.draw();
    o.awards = [document.querySelectorAll('#yard .aw').length, AWARDS.LIST.length];
    o.arrows = document.querySelectorAll('#yard .foot .arrow').length;
    o.scrolls = [getComputedStyle(list()).overflowY, list().scrollHeight > list().clientHeight];
    YARD.tab = 'extras';
    YARD.top = 0;
    YARD.draw();
    o.extras = [document.querySelectorAll('#yard .extra').length, AWARDS.EXTRAS.length];
    list().scrollTop = 60;
    list().dispatchEvent(new Event('scroll'));
    const was = list().scrollTop;
    document.querySelectorAll('#yard .extra')[0].click();
    o.kept = [was > 0, list().scrollTop === was];
    return o;
  });
  expect(r.awards[0]).toBe(r.awards[1]);
  expect(r.extras[0]).toBe(r.extras[1]);
  expect(r.arrows).toBe(0);
  expect(r.scrolls).toEqual(['auto', true]);
  expect(r.kept).toEqual([true, true]);
});

test('in a browser her name is typed in the yard: painted at once, the drawer’s too, there after a reload', async ({
  wp,
}) => {
  await wp.boot({ we: false, query: '?hour=12' });
  await wp.page.evaluate(() => {
    YARD.toggle(true);
    YARD.tab = 'paint';
    YARD.draw();
  });
  const field = wp.page.locator('#yard input.called');
  await expect(field).toHaveAttribute('placeholder', 'FISHY');
  await field.fill('"Чайка" <b>2');
  const r = await wp.page.evaluate(() => {
    const i = document.querySelector('#yard input.called');
    i.focus();
    // (a telephone's keyboard changes the window's size: the field stays)
    dispatchEvent(new Event('resize'));
    const same = document.querySelector('#yard input.called') === i;
    __t.sim(0.1);
    return {
      same,
      said: RIG.said,
      drawer: document.querySelector('#drawer [data-k="shipname"]').value,
      kept: JSON.parse(localStorage.getItem('fishy.settings.v2')).shipname,
    };
  });
  expect(r).toEqual({ same: true, said: '"ЧАЙКА" <B>2', drawer: '"Чайка" <b>2', kept: '"Чайка" <b>2' });
  await wp.page.reload();
  await wp.page.waitForFunction(() => typeof ready !== 'undefined' && ready);
  const back = await wp.page.evaluate(() => [
    RIG.said,
    document.querySelector('#drawer [data-k="shipname"]').value,
    document.querySelectorAll('#drawer b').length,
  ]);
  expect(back.slice(0, 2)).toEqual(['"ЧАЙКА" <B>2', '"Чайка" <b>2']);
  // an empty field: the name she had
  const none = await wp.page.evaluate(() => {
    SETTINGS.set('shipname', '');
    __t.sim(0.1);
    return [RIG.said, 'shipname' in JSON.parse(localStorage.getItem('fishy.settings.v2'))];
  });
  expect(none).toEqual(['FISHY', false]);
});
