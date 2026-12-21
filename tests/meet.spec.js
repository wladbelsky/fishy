// What is met at sea (stage 12): js/meet.js on its own — pure: what comes where and when — the oil rigs of js/world.js,
// and on the screen the ships (js/traffic.js), the whales, orcas and dolphins (js/beasts.js), the ghost, the log's marks
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('./support/harness');
const read = f => fs.readFileSync(path.resolve(__dirname, '..', 'js', f), 'utf8');

/* js/world.js and js/meet.js alone: no THREE, no DOM, no Date; Math.random throws */
function pure() {
  const M = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k];
  M.random = () => {
    throw new Error('Math.random in a pure file');
  };
  const ctx = vm.createContext({ Math: M, Map, Set, Number, Infinity, NaN, Object, Array, String, Error });
  vm.runInContext(read('world.js') + read('meet.js') + '\nthis.W = WORLD; this.M = MEET;', ctx);
  return ctx;
}
// (a stream of numbers that is the same every time)
const stream = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test('what may be met: by the water, the hour and the weather; every id once; the ghost only at its time', () => {
  const code = read('meet.js')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  expect(code).not.toMatch(/\bTHREE\b|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|performance/);
  const { M } = pure(),
    ids = M.KINDS;
  expect(new Set(ids).size).toBe(ids.length);
  const at = (temp, o = {}) => ({ temp, night: 0, storm: 0, fog: 0, ...o }),
    odds = (id, n) =>
      M.odds(
        [...M.SHIPS, ...M.BEASTS].find(r => r.id === id),
        n
      );
  // the ice's own, the warm water's own
  expect(odds('icebreaker', at(-0.9))).toBeGreaterThan(1);
  expect(odds('icebreaker', at(0))).toBe(0);
  expect(odds('orcas', at(0.5))).toBe(0);
  expect(odds('dolphins', at(-0.8))).toBe(0);
  expect(odds('dolphins', at(0.6))).toBeGreaterThan(1);
  expect(odds('whale', at(-0.4))).toBeGreaterThan(0.9);
  // a lifeboat in a storm and never else; no yacht in one
  expect(odds('lifeboat', at(0))).toBe(0);
  expect(odds('lifeboat', at(0, { storm: 1 }))).toBeGreaterThan(5);
  expect(odds('yacht', at(0.3, { storm: 1 }))).toBe(0);
  expect(odds('yacht', at(0.3, { night: 1 }))).toBeLessThan(odds('yacht', at(0.3)));
  // chosen by their odds: what may not be is never chosen, what may is
  const r = stream(7),
    seen = {};
  for (let i = 0; i < 3000; i++) {
    const q = M.choose(M.SHIPS, at(-0.9), r);
    seen[q.id] = (seen[q.id] || 0) + 1;
  }
  expect(seen.lifeboat).toBeUndefined();
  expect(seen.yacht).toBeUndefined();
  expect(seen.icebreaker).toBeGreaterThan(seen.coaster);
  expect(seen.tall).toBeUndefined();
  expect(M.choose(M.SHIPS, at(0), r, q => q.id !== 'tug').id).toBe('tug');
  expect(M.choose(M.BEASTS, at(0.6), r, q => q.id === 'dolphins' || q.id === 'whale')).toBeNull();
  // the ghost: deep in the night or in a thick fog, never in a storm nor by day
  expect(M.haunted(at(0))).toBe(0);
  expect(M.haunted(at(0, { night: 1 }))).toBe(1);
  expect(M.haunted(at(0, { fog: 1 }))).toBe(1);
  expect(M.haunted(at(0, { night: 1, storm: 1 }))).toBe(0);
});

test('oil rigs: the world puts them in open water of the right depth, the same every time, and she keeps off them', () => {
  const { W } = pure(),
    rigs = [];
  for (let x = -60000; x <= 60000; x += 6000)
    for (let z = -60000; z <= 60000; z += 6000)
      for (const f of W.near(x + 3000, z + 3000, 4300, 'sights')) if (f.kind === 'rig') rigs.push(f);
  const one = [...new Map(rigs.map(f => [f.id, f])).values()];
  expect(one.length).toBeGreaterThan(3);
  expect(one.length).toBeLessThan(60);
  for (const f of one) {
    const d = W.depth(f.x, f.z);
    expect(d, f.name).toBeGreaterThan(W.RIG.DEPTH[0]);
    expect(d, f.name).toBeLessThan(W.RIG.DEPTH[1]);
    expect(f.name).toMatch(/ Rig$/);
    expect(W.temp(f.x, f.z)).toBeGreaterThan(W.RIG.ICE - 0.3);
    expect(W.clear(f.x, f.z, 1)).toBe(false);
    expect(W.clear(f.x + W.RIG.OFF + 30, f.z, 1)).toBe(true);
    expect(Math.hypot(f.x, f.z)).toBeGreaterThan(W.START_CLEAR);
  }
  // another world asked again: the same rigs where they were
  const again = pure().W,
    f = one[0];
  expect(again.near(f.x, f.z, 50, 'sights').map(q => q.name)).toEqual([f.name]);
});

test('ships of every kind come through clear water, the small ones across the view; none runs her down', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    HELM.setCourse(SHIP.hdg);
    __t.sim(2);
    const out = { kinds: {}, near: Infinity, boats: 0 };
    for (const s of TRAFFIC.ships) {
      if (s.key === 'boats') continue;
      const ok = TRAFFIC.launch(s);
      out.kinds[s.key] = ok;
    }
    // one laid right at her: she turns away, and nothing comes nearer than her length's worth
    const y = TRAFFIC.ships.find(s => s.key === 'yacht');
    Object.assign(y, {
      on: true,
      x: SHIP.x + SHIP.fwd.x * 400,
      z: SHIP.z + SHIP.fwd.z * 400,
      hdg: SHIP.hdg + Math.PI,
      v: 4,
    });
    y.group.visible = true;
    for (let i = 0; i < 2400; i++) {
      step(0.05);
      out.near = Math.min(out.near, Math.hypot(y.x - SHIP.x, y.z - SHIP.z));
    }
    // the small boats by the start's island
    jumpTo(-900, 1900);
    for (let i = 0; i < 5 && !TRAFFIC.ships.some(s => s.key === 'boats' && s.on); i++)
      TRAFFIC.launch(TRAFFIC.ships.find(s => s.key === 'boats'));
    out.boats = TRAFFIC.ships
      .filter(s => s.key === 'boats' && s.on)
      .map(s => WORLD.depth(ORIGIN.x + s.x, ORIGIN.z + s.z));
    return out;
  });
  for (const k in r.kinds) expect(r.kinds[k], k).toBe(true);
  expect(Object.keys(r.kinds).length).toBe(11);
  expect(r.near, 'kept clear of her').toBeGreaterThan(20);
  expect(r.boats.length).toBeGreaterThan(0);
  for (const d of r.boats) expect(d).toBeGreaterThan(5);
});

test('a whale, orcas, dolphins: each comes, is seen, goes; none comes through her', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const out = {};
    jumpTo(0, 0);
    HELM.setCourse(2.6);
    __t.sim(10);
    for (const k of ['whale', 'orcas', 'dolphins']) {
      LOG.d.met = {};
      BEASTS.begin(k);
      let shown = 0,
        nearest = Infinity,
        n = 0;
      for (; n < 12000 && BEASTS.sort; n++) {
        step(0.05);
        for (const a of k === 'whale' ? [BEASTS.whale] : BEASTS[k])
          if (a.m.visible) {
            shown++;
            // (her hull: 28 m long, 7 broad; a dolphin's place is before her stem)
            const dx = a.x - SHIP.x,
              dz = a.z - SHIP.z,
              along = dx * SHIP.fwd.x + dz * SHIP.fwd.z,
              across = Math.abs(-dx * SHIP.fwd.z + dz * SHIP.fwd.x);
            if (Math.abs(along) < 15 && across < nearest) {
              nearest = across;
              out.why = {
                k,
                i: a.i,
                along,
                across,
                come: BEASTS.come,
                t: BEASTS.t,
                v: SHIP.v,
                dh: angleWrap(BEASTS.h - SHIP.hdg),
                y: a.y,
              };
            }
          }
      }
      out[k] = { met: LOG.d.met[k] || 0, shown, gone: !BEASTS.sort, s: n * 0.05, nearest };
    }
    return out;
  });
  for (const k of ['whale', 'orcas', 'dolphins']) {
    expect(r[k].met, k).toBe(1);
    expect(r[k].shown, k).toBeGreaterThan(20);
    expect(r[k].gone, k).toBe(true);
    expect(r[k].nearest, k + ' ' + JSON.stringify(r.why)).toBeGreaterThan(4);
  }
  expect(r.whale.s).toBeGreaterThan(60);
});

test('the ghost: comes at her time only, keeps off, goes as she is come near; noted once', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const out = {};
    // by day, with all the chance there is, nothing
    const odds = MEET.GHOST;
    MEET.GHOST = 1;
    __t.sim(5);
    out.day = GHOST.on;
    CFG.fixedHour = 1;
    __t.sim(5);
    out.night = GHOST.on;
    MEET.GHOST = odds;
    out.off = Math.hypot(GHOST.x - SHIP.x, GHOST.z - SHIP.z);
    __t.sim(25);
    out.k = GHOST.k;
    out.met = LOG.d.met.ghost || 0;
    // come near her, and she is gone
    GHOST.x = SHIP.x + SHIP.fwd.x * 60;
    GHOST.z = SHIP.z + SHIP.fwd.z * 60;
    __t.sim(10);
    out.gone = GHOST.on;
    return out;
  });
  expect(r.day).toBe(false);
  expect(r.night).toBe(true);
  expect(r.off).toBeGreaterThan(250);
  expect(r.k).toBeGreaterThan(0.9);
  expect(r.met).toBe(1);
  expect(r.gone).toBe(false);
});

test('what is met is kept in the log, only with somebody to see it; awards are given for it; nonsense is read as none', async ({
  wp,
}) => {
  await wp.boot();
  const r = await wp.run(() => {
    const out = {};
    AWAY.on = true;
    BEASTS.begin('dolphins');
    BEASTS.come = 1;
    BEASTS.update(0.05);
    out.away = LOG.d.met.dolphins || 0;
    AWAY.on = false;
    BEASTS.seen = false;
    BEASTS.update(0.05);
    out.seen = LOG.d.met.dolphins || 0;
    YARD.check();
    out.award = !!LOG.d.awards.dolphins;
    LOG.save();
    return out;
  });
  expect(r).toEqual({ away: 0, seen: 1, award: true });
  // a log with nonsense in it
  await wp.run(() => {
    // (the page writes its log as it goes)
    LOG.save = () => {};
    const o = JSON.parse(localStorage.getItem('fishy.log.v1'));
    o.met = { dolphins: 'a lot', whale: -3, leviathan: 9, rig: 2 };
    localStorage.setItem('fishy.log.v1', JSON.stringify(o));
  });
  await wp.boot({ keep: true });
  expect(await wp.run(() => LOG.d.met)).toEqual({ rig: 2 });
});

/* the second part (stage 14): js/wonders.js */
test('the wonders by lot: each in its weather (the kraken only in a storm, the balloon only on a fair day)', () => {
  const { M } = pure(),
    at = (temp, o = {}) => ({ temp, night: 0, storm: 0, fog: 0, ...o }),
    odds = (id, n) =>
      M.odds(
        M.WONDERS.find(r => r.id === id),
        n
      );
  for (const id of [
    'container',
    'submarine',
    'balloon',
    'kraken',
    'seals',
    'walrus',
    'sharks',
    'jellies',
    'helicopter',
    'meteor',
  ])
    expect(M.KINDS, id).toContain(id);
  expect(odds('kraken', at(0))).toBe(0);
  expect(odds('kraken', at(0, { storm: 1 }))).toBeGreaterThan(0.2);
  expect(odds('balloon', at(0.3))).toBeGreaterThan(0.5);
  expect(odds('balloon', at(0.3, { storm: 0.4 }))).toBe(0);
  expect(odds('balloon', at(0.3, { night: 1 }))).toBe(0);
  expect(odds('submarine', at(0.95))).toBe(0);
});

test('the wonders on the screen: each comes, is seen, is noted once in sight, never under her; no shader is made', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(async () => {
    const o = { programs: renderer.info.memory.programs, seen: {} },
      ids = ['container', 'submarine', 'balloon', 'kraken'];
    TRAWL.rest = 1e9;
    for (const id of ids) {
      WONDERS.begin(id);
      let shown = false,
        near = Infinity;
      for (let i = 0; i < 900 && WONDERS.cur; i++) {
        __t.sim(0.1);
        const m =
          id === 'kraken'
            ? WONDERS.arms[0]
            : WONDERS[{ container: 'container', submarine: 'sub', balloon: 'balloon' }[id]];
        if (m.visible) {
          shown = true;
          near = Math.min(near, Math.hypot(m.position.x - SHIP.x, m.position.z - SHIP.z));
        }
        if (i === 40) await __t.render();
      }
      o.seen[id] = [shown, LOG.d.met[id] || 0, Math.round(near)];
      WONDERS.end();
    }
    // the helicopter: to the rig she is near, down on its deck, up and away
    const rig = WORLD.near(0, 0, 40000, 'sights').filter(f => f.kind === 'rig')[0];
    jumpTo(rig.x + 700, rig.z);
    __t.sim(2);
    WONDERS.heliNext = 0;
    const phases = new Set();
    for (let i = 0; i < 4000 && (WONDERS.copter || phases.size === 0); i++) {
      __t.sim(0.1);
      if (WONDERS.copter) phases.add(WONDERS.copter.phase);
    }
    o.heli = [...phases];
    o.made = renderer.info.memory.programs - o.programs;
    return o;
  });
  for (const id of ['container', 'submarine', 'balloon', 'kraken']) {
    expect(r.seen[id][0], id).toBe(true);
    expect(r.seen[id][1], id).toBe(1);
    // (never under her: the container is put `BOX.SIDE` 16–40 m off her course and she shoves it off nearer than
    // `BOX.OFF`; a test that turned her onto it, by another draw of the seeded stream, had it 6 m off her middle)
    expect(r.seen[id][2], id).toBeGreaterThan(10);
  }
  expect(r.heli).toEqual(['in', 'down', 'out']);
  expect(r.made).toBe(0);
});
