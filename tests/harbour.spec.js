// Harbours (stage 6): where js/world.js puts them, on its own; the way in, the landing, the way out; orders while the
// pilot has her; the quiet water; what is kept in the log; nothing piled up by the coming and going
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('./support/harness');

/* js/world.js alone: no THREE, no DOM, no Date; Math.random throws */
function pure() {
  const M = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k];
  M.random = () => {
    throw new Error('Math.random in a pure file');
  };
  const ctx = vm.createContext({ Math: M, Map, Set, Number, Infinity, NaN, Object, Array, String, Error });
  vm.runInContext(
    fs.readFileSync(path.resolve(__dirname, '..', 'js', 'world.js'), 'utf8') + '\nthis.WORLD = WORLD;',
    ctx
  );
  return ctx.WORLD;
}
const ports = (W, R = 24000) =>
  W.near(0, 0, R, 'land')
    .filter(f => f.harbour)
    .map(f => W.port(f))
    .filter(Boolean);

test('harbours: the same for a seed, one on the first island, a pier in deep water with a clear way in and out', () => {
  const W = pure(),
    B = pure(),
    all = ports(W);
  // (asked in another order, and a piece at a time)
  for (const f of B.near(0, 0, 24000, 'land').reverse()) for (const _ of B.portJob(f));
  const list = ps => JSON.stringify(ps.map(p => [p.name, p.x, p.z, p.s, p.houses]));
  expect(list(ports(B))).toBe(list(all));
  expect(all.length).toBeGreaterThan(6);
  expect(all.some(p => p.name === 'Gannet Rock harbour')).toBe(true);
  for (const p of all) {
    const dot = p.X[0] * p.Z[0] + p.X[1] * p.Z[1];
    expect(Math.abs(dot)).toBeLessThan(1e-9);
    expect(W.depth(p.berth.x, p.berth.z), p.name).toBeGreaterThan(W.PORT.WAY);
    // she heads along the pier
    expect(Math.abs(Math.sin(p.berth.h) * p.Z[0] - Math.cos(p.berth.h) * p.Z[1])).toBeLessThan(1e-9);
    for (const way of [p.way.in, p.way.out])
      for (let i = 0; i < way.length - 1; i++)
        for (let k = 0; k <= 1; k += 0.1) {
          const x = way[i][0] + (way[i + 1][0] - way[i][0]) * k,
            z = way[i][1] + (way[i + 1][1] - way[i][1]) * k;
          expect(W.depth(x, z), p.name).toBeGreaterThan(4.5);
        }
    // the ways meet at the berth; the pier reaches the shore; the marks are afloat
    expect(p.way.in.at(-1)).toEqual(p.way.out[0]);
    expect(W.ground(...W.inPort(p, 0, p.D + 40)), p.name).toBeGreaterThan(0);
    for (const m of p.marks) expect(W.depth(m.x, m.z), p.name).toBeGreaterThan(4);
    // no ice lies before it
    for (const b of W.near(p.x, p.z, 3000, 'bergs')) expect(Math.hypot(b.x - p.x, b.z - p.z)).toBeGreaterThan(600);
  }
});

test('every harbour can be come to from the open sea by a ship that keeps off the shallows', () => {
  const W = pure();
  let n = 0;
  for (const p of ports(W, 45000)) {
    n++;
    for (const [x, z] of [p.way.in[0], p.way.out.at(-1)]) {
      let ways = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        let clear = true;
        // (7 m: what she keeps under her at sea, js/helm.js, SAFE)
        for (let d = 0; d <= 600 && clear; d += 20) clear = W.depth(x + Math.sin(a) * d, z - Math.cos(a) * d) > 7;
        if (clear) ways++;
      }
      expect(ways, p.name).toBeGreaterThan(0);
    }
  }
  expect(n).toBeGreaterThan(30);
});

test('a way to a harbour is laid round the shoals and the rocks before it', () => {
  const W = pure(),
    all = ports(W, 30000),
    lay = (x, z, p) => {
      const job = W.routeJob(x, z, ...p.way.in[0], 8.5);
      let r,
        n = 0;
      do r = job.next();
      while (!r.done && ++n < 20000);
      return r.value;
    };
  // (from the west of Turtle Point a shoal lies before its harbour, and rocks on the way to Gannet Rock: she went round
  // and round at their edge, and the order was dropped — a player, 2026-12-23)
  for (const [name, x, z] of [
    ['Turtle Point', -24856, 1039],
    ['Turtle Point', -22872, 4631],
    ['Gannet Rock', -7668, 2477],
  ]) {
    const p = all.find(q => q.f.name === name),
      [bx, bz] = p.way.in[0],
      way = lay(x, z, p);
    expect(W.runs(x, z, bx, bz, 8.5), name).toBe(false);
    expect(way.length).toBeGreaterThan(1);
    expect(way.at(-1)).toEqual([bx, bz]);
    let long = 0;
    [[x, z], ...way].reduce((a, b) => {
      long += Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k <= 50; k++)
        expect(W.depth(a[0] + ((b[0] - a[0]) * k) / 50, a[1] + ((b[1] - a[1]) * k) / 50)).toBeGreaterThan(7);
      return b;
    });
    expect(long).toBeLessThan(Math.hypot(bx - x, bz - z) * 1.8);
  }
  // to every one from all round it
  for (const p of all)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4,
        x = p.x + Math.sin(a) * 3000,
        z = p.z - Math.cos(a) * 3000;
      if (W.clear(x, z, 12)) expect(lay(x, z, p), `${p.name} ${k}`).not.toBe(null);
    }
});

test('villages: streets, houses on dry ground facing them, off the road, a church in most, one thing of its own', () => {
  const W = pure(),
    all = ports(W),
    // (how far a point is from a street's middle line)
    off = (s, u, v) => {
      let best = Infinity;
      for (let i = 0; i < s.pts.length - 1; i++) {
        const [a, b] = [s.pts[i], s.pts[i + 1]],
          du = b[0] - a[0],
          dv = b[1] - a[1],
          t = Math.max(0, Math.min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1)));
        best = Math.min(best, Math.hypot(a[0] + du * t - u, a[1] + dv * t - v));
      }
      return best;
    };
  let churches = 0,
    marks = 0;
  const sizes = [];
  for (const p of all) {
    expect(p.houses.length, p.name).toBeGreaterThan(5);
    expect(p.houses.length).toBeLessThanOrEqual(W.PORT.HOUSES);
    sizes.push(p.houses.length);
    const kinds = p.streets.map(s => s.kind);
    expect(kinds, p.name).toContain('front');
    expect(kinds, p.name).toContain('road');
    // the road begins where the pier's arm meets the land
    const road = p.streets.find(s => s.kind === 'road');
    expect(Math.abs(road.pts[0][1] - p.foot), p.name).toBeLessThan(3);
    for (const s of p.streets)
      for (const [u, v] of s.pts) expect(W.ground(...W.inPort(p, u, v)), p.name).toBeGreaterThan(0);
    for (const h of p.houses) {
      expect(W.ground(...W.inPort(p, h.u, h.v)), p.name).toBeGreaterThan(1.8);
      if (h.kind === 'church') continue;
      // its door is towards a street, a few metres off
      const du = -Math.sin(h.turn),
        dv = -Math.cos(h.turn),
        u = h.u + du * (h.d / 2 + W.VILLAGE.SET + 1),
        v = h.v + dv * (h.d / 2 + W.VILLAGE.SET + 1),
        near = Math.min(...p.streets.map(s => off(s, u, v) - s.w / 2));
      expect(near, p.name + ' ' + h.kind).toBeLessThan(2.5);
      // and no house stands on a street
      for (const s of p.streets)
        expect(off(s, h.u, h.v), p.name).toBeGreaterThan(s.w / 2 + Math.min(h.w, h.d) / 2 - 0.5);
    }
    for (const t of p.things) expect(W.ground(...W.inPort(p, t.u, t.v)), p.name + ' ' + t.kind).toBeGreaterThan(0.4);
    churches += p.houses.filter(h => h.kind === 'church').length;
    if (p.mark) marks++;
    expect(p.houses.filter(h => h.kind === 'tavern').length, p.name).toBe(1);
  }
  expect(churches).toBeGreaterThan(all.length * 0.6);
  expect(churches).toBeLessThanOrEqual(all.length);
  expect(marks).toBeGreaterThan(all.length * 0.85);
  // a hamlet here, a little town there
  expect(Math.min(...sizes)).toBeLessThan(14);
  expect(Math.max(...sizes)).toBeGreaterThan(28);
});

/* in the page: Gannet Rock's harbour, she a little way off its sea buoy with `kg` in her hold */
const off = (wp, kg) =>
  wp.page.evaluate(kg => {
    window.till = (f, max) => {
      let t = 0;
      while (!f() && t < max) {
        step(0.05);
        t += 0.05;
      }
      return f();
    };
    const f = WORLD.near(0, 0, 6000, 'land').find(q => q.name === 'Gannet Rock'),
      P = WORLD.port(f),
      w = P.way.in[0];
    jumpTo(w[0] + (w[0] - P.x) * 0.15, w[1] + (w[1] - P.z) * 0.15);
    LOG.d.cargo = kg ? { cod: kg * 0.75, haddock: kg * 0.25 } : {};
    LOG.d.hold = TRAWL.hold = kg;
    TRAWL.rest = 1e9;
    window.P = P;
  }, kg);

test('with a full hold the skipper goes in by himself, lands it all and goes out again', async ({ wp }) => {
  await wp.boot();
  await off(wp, 4200);
  const r = await wp.page.evaluate(() => {
    const o = { seen: [], min: 1e9, hold: [] },
      see = f => () => {
        if (o.seen.at(-1) !== PORT.phase) o.seen.push(PORT.phase);
        o.min = Math.min(o.min, WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z));
        return f();
      };
    till(
      see(() => PORT.phase === 'land'),
      900
    );
    o.off = Math.hypot(P.berth.x - ORIGIN.x - SHIP.x, P.berth.z - ORIGIN.z - SHIP.z);
    o.turn = Math.abs(angleWrap(P.berth.h - SHIP.hdg));
    o.words = PORT.words();
    o.mode = HELM.mode;
    __t.sim(60);
    o.half = TRAWL.hold;
    o.board = [BOARD.on, BOARD.el.innerText, HARBOUR.boxes.count, HARBOUR.crane.group.visible];
    o.lines = HARBOUR.lines.every(l => l.visible);
    o.still = SHIP.v;
    till(
      see(() => PORT.phase === 'rest'),
      300
    );
    o.hold = TRAWL.hold;
    o.log = [LOG.d.landings, LOG.d.landed, Object.keys(LOG.d.cargo).length, LOG.d.hold];
    o.kept = JSON.parse(localStorage.getItem('fishy.log.v1')).landings;
    till(
      see(() => !PORT.phase),
      400
    );
    o.gone = Math.hypot(P.x - ORIGIN.x - SHIP.x, P.z - ORIGIN.z - SHIP.z);
    __t.sim(1);
    o.after = HELM.mode;
    return o;
  });
  expect(r.seen).toEqual([null, 'steam', 'in', 'moor', 'land', 'rest', 'cast', 'out', null]);
  expect(r.min).toBeGreaterThan(4.5);
  expect(r.off).toBeLessThan(0.6);
  expect(r.turn).toBeLessThan(0.03);
  expect(r.mode).toBe('port');
  expect(r.words).toContain('GANNET ROCK');
  expect(r.half).toBeLessThan(4200);
  expect(r.half).toBeGreaterThan(0);
  expect(r.board[0]).toBe(true);
  expect(r.board[1]).toContain('Atlantic cod');
  expect(r.board[2]).toBeGreaterThan(3);
  expect(r.board[3]).toBe(true);
  expect(r.lines).toBe(true);
  expect(r.still).toBeLessThan(0.05);
  expect(r.hold).toBe(0);
  expect(r.log).toEqual([1, 4200, 0, 0]);
  expect(r.kept).toBe(1);
  expect(r.gone).toBeGreaterThan(300);
  expect(r.after).toBe('skipper');
});

test('the anchor on the compass sends her there; an order on the way takes her off it', async ({ wp }) => {
  await wp.boot();
  await off(wp, 300);
  const r = await wp.page.evaluate(() => {
    const o = {};
    till(() => PORT.near, 30);
    o.quiet = PORT.phase;
    const a = HUD.bearing(PORT.near) - HUD.viewAz() * DEG;
    HUD.click(Math.sin(a) * HUD.FISH[0], -Math.cos(a) * HUD.FISH[0]);
    o.sent = [PORT.phase, PORT.asked];
    __t.sim(2);
    o.mode = HELM.mode;
    HELM.setCourse(1);
    __t.sim(1);
    o.course = [PORT.phase, HELM.mode];
    return o;
  });
  expect(r.quiet).toBe(null);
  expect(r.sent).toEqual(['steam', true]);
  expect(r.mode).toBe('port');
  expect(r.course).toEqual([null, 'course']);
});

test('sent to a harbour behind a shoal she goes round it, and it is told how long it will be', async ({ wp }) => {
  await wp.boot();
  const r = await wp.page.evaluate(() => {
    const p = WORLD.port(WORLD.near(-21646, 3494, 3000, 'land').find(f => f.name === 'Turtle Point')),
      o = { near: 1e9, turn: 0 };
    jumpTo(-23100, 1850);
    PORT.begin(p, true);
    // (what decides where she is, as js/main.js does it out of sight: a quarter of an hour of whole steps is long)
    let t = 0,
      h = SHIP.hdg;
    for (; t < 1200 && PORT.phase && PORT.phase !== 'moor'; t += 0.1) {
      T += 0.1;
      HELM.update(0.1);
      SHIP.sail(0.1);
      PORT.update(0.1);
      TRAWL.update(0.1);
      if (Math.abs(SHIP.x) > ORIGIN.R || Math.abs(SHIP.z) > ORIGIN.R) rebase();
      o.turn += Math.abs(angleWrap(SHIP.hdg - h));
      h = SHIP.hdg;
      o.near = Math.min(o.near, WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z));
      if (!o.words && t > 20) {
        o.words = PORT.words();
        o.at = t;
      }
      if (!o.in && PORT.phase === 'in') {
        o.in = t;
        o.first = PORT.words();
      }
    }
    o.end = PORT.phase;
    o.t = t;
    // barred, the one who sent her is told
    PORT.reset();
    jumpTo(0, 0);
    PORT.begin(WORLD.port(WORLD.near(0, 0, 6000, 'land').find(f => f.name === 'Gannet Rock')), true);
    for (let i = 0; i < 300 && PORT.phase; i++) (PORT.helm(1), (T += 1));
    HELM.update(0.05);
    HUD.update(0.05);
    o.told = HUD.l2.textContent;
    // the skipper's next call leaves it to be read; the anchor stays, though there is no other, and opens it again
    const g = WORLD.port(WORLD.near(0, 0, 6000, 'land').find(f => f.name === 'Gannet Rock'));
    PORT.begin(p, false);
    HELM.update(0.05);
    HUD.update();
    o.still = HUD.l2.textContent;
    PORT.drop();
    const items = LAND.items;
    LAND.items = new Map([[1, { port: g }]]);
    o.shut = PORT.shun.get(g.f.id) > T;
    PORT.near = PORT.nearest();
    LAND.items = new Map([
      [1, { port: g }],
      [2, { port: p }],
    ]);
    o.other = PORT.nearest().name;
    LAND.items = items;
    o.anchor = PORT.near && PORT.near.name;
    PORT.order();
    o.again = [PORT.phase, PORT.asked, PORT.shun.has(g.f.id), PORT.noteT];
    return o;
  });
  expect(r.end).toBe('moor');
  expect(r.near).toBeGreaterThan(5);
  expect(r.turn, 'no circles').toBeLessThan(9);
  const said = +r.words.match(/^TO TURTLE POINT HARBOUR · (\d+) MIN$/)[1];
  expect(Math.abs(said - (r.t - r.at) / 60)).toBeLessThan(1.2);
  expect(r.t - r.in, 'the fairway').toBeLessThan(190);
  expect(r.first).toBe('THE PILOT BRINGS HER IN · 3 MIN');
  expect(r.told).toBe('NO WAY IN TO GANNET ROCK');
  expect(r.still).toBe('NO WAY IN TO GANNET ROCK');
  expect(r.shut).toBe(true);
  expect(r.anchor).toBe('Gannet Rock harbour');
  expect(r.other).toBe('Turtle Point harbour');
  expect(r.again).toEqual(['steam', true, false, 0]);
});

test('an order while the pilot has her waits: she casts off, what was landed stays landed', async ({ wp }) => {
  await wp.boot();
  await off(wp, 2000);
  const r = await wp.page.evaluate(() => {
    const o = {};
    PORT.begin(P, true);
    till(() => PORT.phase === 'land', 900);
    till(() => PORT.n === 3, 100);
    HELM.setCourse(2);
    o.cast = PORT.phase;
    o.sum = LOG.d.landed + TRAWL.hold;
    o.left = TRAWL.hold;
    o.cargo = Object.values(LOG.d.cargo).reduce((a, b) => a + b, 0);
    __t.sim(20);
    o.mode = HELM.mode;
    till(() => !PORT.phase, 400);
    __t.sim(1);
    o.then = [HELM.mode, +HELM.crs.hdg.toFixed(3)];
    // on the way in: straight through
    HELM.release();
    LOG.d.hold = TRAWL.hold = 500;
    PORT.begin(P, true);
    till(() => PORT.phase === 'in', 900);
    HELM.setCourse(1);
    const seen = new Set();
    till(() => (seen.add(PORT.phase), !PORT.phase), 700);
    o.through = [...seen];
    return o;
  });
  expect(r.cast).toBe('cast');
  expect(r.sum).toBeCloseTo(2000, 3);
  expect(r.left).toBeGreaterThan(500);
  expect(r.cargo).toBeCloseTo(r.left, 1);
  expect(r.mode).toBe('port');
  expect(r.then).toEqual(['course', 2]);
  expect(r.through).toEqual(['in', 'out', null]);
});

test('with a full hold she shoots nothing; the hold and the hour are on their gauges', async ({ wp }) => {
  await wp.boot({ query: '?hour=9' });
  const r = await wp.page.evaluate(() => {
    TRAWL.hold = TRAWL.CAP;
    TRAWL.rest = 0;
    TRAWL.choiceT = 0;
    const s = FISH.near(0, 0, 9000, TRAWL.now())[0];
    jumpTo(s.x - 60, s.z);
    TRAWL.rest = 0;
    const none = TRAWL.choice();
    HELM.goFish(s);
    __t.sim(3);
    return {
      none,
      fish: HELM.fish,
      names: [...document.querySelectorAll('#bridge .wide svg')].map(e => e.getAttribute('aria-label')),
      hour: BRIDGE.hour.getAttribute('transform'),
    };
  });
  expect(r.none).toBe(null);
  expect(r.fish).toBe(null);
  expect(r.names).toEqual(['SPEED', 'DEPTH', 'HOLD', 'RUDDER', 'WARPS', 'Clock']);
  expect(r.hour).toContain('270');
});

test('the sea is quiet behind the pier, on either side of a rebase, and as ever without one', async ({ wp }) => {
  await wp.boot();
  await off(wp, 0);
  const r = await wp.page.evaluate(() => {
    // (she is put there: far from her the sea that is drawn is level)
    const high = (u, v) => {
      const [x, z] = WORLD.inPort(P, u, v);
      jumpTo(x, z);
      __t.sim(2);
      let m = 0;
      for (let i = 0; i < 60; i++) {
        step(0.05);
        for (let k = 0; k < 6; k++) m = Math.max(m, Math.abs(waveH(x - ORIGIN.x + k * 7, z - ORIGIN.z)));
      }
      return m;
    };
    __t.sim(4);
    const o = { out: high(0, -700), in: high(0, -12) };
    const at = [WAVE.lee.x + ORIGIN.x, WAVE.lee.z + ORIGIN.z];
    rebase(ORIGIN.STEP, 0);
    o.moved = Math.hypot(WAVE.lee.x + ORIGIN.x - at[0], WAVE.lee.z + ORIGIN.z - at[1]);
    jumpTo(0, 0);
    LAND.refresh?.();
    __t.sim(1);
    o.k = WATER.U.leeK.value;
    o.far = PORT.phase;
    return o;
  });
  expect(r.in).toBeLessThan(r.out * 0.55);
  expect(r.in).toBeGreaterThan(0);
  expect(r.moved).toBeLessThan(0.01);
  expect(r.k).toBe(0);
});

test('a harbour is lit at night; coming and going leaves nothing behind and makes no shader', async ({ wp }) => {
  test.setTimeout(150000);
  await wp.boot({ query: '?hour=12' });
  await off(wp, 0);
  const r = await wp.page.evaluate(async () => {
    const look = async () => {
        LAND.refresh?.();
        till(() => [...LAND.items.values()].every(i => i.mesh), 60);
        __t.sim(1);
        await __t.render();
      },
      go = p => jumpTo(p.way.in[0][0], p.way.in[0][1]),
      Q = WORLD.near(0, 0, 14000, 'land')
        .filter(f => f.harbour && f.name !== 'Gannet Rock')
        .map(f => WORLD.port(f))[0],
      o = { n: [], programs: renderer.info.memory.programs, built: 0, let: 0 },
      build = HARBOUR.build;
    // (each harbour's own geometry, from its making to its end: the renderer's count alone also goes up by what is
    // everybody's and only now came into the view)
    HARBOUR.build = function* (p, grid) {
      const r = yield* build.call(HARBOUR, p, grid);
      o.built++;
      r.mesh.geometry.addEventListener('dispose', () => o.let++);
      return r;
    };
    for (let i = 0; i < 3; i++) {
      go(P);
      await look();
      HARBOUR.stage(P);
      await look();
      HARBOUR.stage(null);
      go(Q);
      await look();
      o.n.push(renderer.info.memory.geometries);
      o.here = [...LAND.items.values()].filter(i => i.port).length;
    }
    go(P);
    await look();
    o.day = FX.glow.mesh.count;
    CFG.fixedHour = 23;
    CFG.timeMode = 'fixed';
    __t.sim(3);
    await __t.render();
    o.night = FX.glow.mesh.count;
    o.made = renderer.info.memory.programs - o.programs;
    return o;
  });
  expect(r.built).toBeGreaterThan(3);
  expect(r.built - r.let).toBeLessThanOrEqual(r.here);
  expect(r.n[2]).toBeLessThan(r.n[0] + 8);
  expect(r.night).toBeGreaterThan(r.day + 8);
  expect(r.made).toBe(0);
});
