// The world (stage 3): js/world.js on its own — pure, one seed one sea — and the world drawn round the camera
// (js/land.js), the helm keeping her off it (js/helm.js), what sails past (js/traffic.js)
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('./support/harness');
const SRC = fs.readFileSync(path.resolve(__dirname, '..', 'js', 'world.js'), 'utf8');

/* js/world.js alone, with nothing of a browser: no THREE, no DOM, no Date; Math.random throws */
function pureWorld() {
  const M = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k];
  M.random = () => {
    throw new Error('Math.random in a pure file');
  };
  const ctx = vm.createContext({ Math: M, Map, Set, Number, Infinity, NaN, Object, Array, String, Error });
  vm.runInContext(SRC + '\nthis.WORLD = WORLD;', ctx);
  return ctx.WORLD;
}

test('the world is a pure function of its seed: the same sea every time, another seed another sea', () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  expect(code).not.toMatch(/\bTHREE\b|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|performance/);
  const A = pureWorld(),
    B = pureWorld(),
    pts = [];
  for (let i = 0; i < 60; i++) pts.push([((i * 7919) % 40000) - 20000, ((i * 104729) % 40000) - 20000]);
  const sample = W => pts.map(([x, z]) => [W.depth(x, z).toFixed(4), W.temp(x, z).toFixed(5)]).join('|');
  // (B asked in another order: a cell's contents never depend on what was asked before)
  for (const [x, z] of [...pts].reverse()) B.near(x, z, 3000, 'buoys');
  expect(sample(B)).toBe(sample(A));
  const C = pureWorld();
  C.reseed(7);
  expect(sample(C)).not.toBe(sample(A));
  // a cell's lights, buoys and bergs the same too
  const dump = W => JSON.stringify([W.near(-3000, 4000, 9000, 'sights'), W.near(-12000, -11000, 6000, 'bergs')]);
  expect(dump(pureWorld())).toBe(dump(A));
});

test('the zones: the ice to the north, the tropics to the south; the start is open water with an island in sight', () => {
  const W = pureWorld();
  expect(W.zone(W.temp(0, -30000)).short).toBe('ARCTIC');
  expect(W.zone(W.temp(0, 30000)).short).toBe('TROPICAL');
  expect(W.zone(W.temp(0, 0)).short).toBe('TEMPERATE');
  let shallowest = Infinity;
  for (let a = 0; a < 360; a += 10)
    for (let d = 0; d <= 1500; d += 50) shallowest = Math.min(shallowest, W.depth(Math.sin(a) * d, -Math.cos(a) * d));
  expect(shallowest).toBeGreaterThan(30);
  const isle = W.near(0, 0, 5000, 'sights').find(f => f.light);
  expect(isle && isle.name).toBe('Gannet Rock');
  expect(W.ground(isle.light.x, isle.light.z)).toBeGreaterThan(3);
  // and further out the world has all it promises
  const C = [];
  for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) C.push(W.finish(W.cell(i, j)));
  const n = k => C.reduce((s, c) => s + c[k].length, 0);
  expect(n('sights')).toBeGreaterThan(40);
  expect(n('buoys')).toBeGreaterThan(20);
  expect(n('bergs')).toBeGreaterThan(20);
  // every buoy floats in water, every berg in deep water, every light on its island
  for (const c of C) {
    for (const b of c.buoys) expect(W.depth(b.x, b.z)).toBeGreaterThan(8);
    for (const b of c.bergs) expect(W.depth(b.x, b.z)).toBeGreaterThan(40);
    for (const f of c.land) if (f.light) expect(W.ground(f.light.x, f.light.z)).toBeGreaterThan(0);
  }
});

test('an island has a shore: beaches round most of it, cliffs only on its heads; mountains in the north, cays in the south', () => {
  const W = pureWorld(),
    styles = new Set(),
    share = [];
  let high = 0;
  for (let i = -6; i < 6; i++)
    for (let j = -6; j < 6; j++)
      for (const f of W.finish(W.cell(i, j)).land) {
        if (f.kind !== 'island') continue;
        styles.add(f.style);
        // round it: how high the land is 15 m in from the coast
        let cliff = 0,
          beach = 0;
        for (let a = 0; a < 72; a++) {
          const x = Math.sin((a / 36) * Math.PI),
            z = -Math.cos((a / 36) * Math.PI);
          let s = f.R * 2.2;
          while (s > 15 && W.rise(f, f.x + x * s, f.z + z * s) <= 0) s -= 3;
          const h = W.rise(f, f.x + x * (s - 15), f.z + z * (s - 15));
          if (h > 12) cliff++;
          if (h < 4) beach++;
          high = Math.max(high, W.rise(f, f.x + x * f.R * 0.2, f.z + z * f.R * 0.2));
        }
        share.push(cliff / 72);
        expect(cliff / 72, `${f.name}: cliffs`).toBeLessThan(0.45);
        expect(beach / 72, `${f.name}: beaches`).toBeGreaterThan(0.35);
        // (and no wall under the sea: the pilot's water comes by degrees)
        expect(W.rise(f, f.x, f.z)).toBeGreaterThan(0);
      }
  expect([...styles].sort()).toEqual(['cliff', 'fjell', 'hill', 'low']);
  expect(share.length).toBeGreaterThan(30);
  expect(share.reduce((a, b) => a + b, 0) / share.length).toBeLessThan(0.12);
  expect(high).toBeGreaterThan(80);
});

test('the land drawn is the land the world says, and so is the sea’s map of depths', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const out = { land: 0, worst: 0, map: 0, mapWorst: 0 };
    for (const it of LAND.items.values()) {
      if (it.kind !== 'island' || !it.mesh) continue;
      const p = it.mesh.geometry.attributes.position,
        n = it.mesh.geometry.userData.ground;
      for (let i = 0; i < n; i += 97) {
        const x = p.getX(i) + it.mesh.position.x + ORIGIN.x,
          z = p.getZ(i) + it.mesh.position.z + ORIGIN.z;
        out.worst = Math.max(out.worst, Math.abs(WORLD.ground(x, z) - p.getY(i)));
        out.land++;
      }
    }
    // the map's texels at their middles
    const M = LAND.MAP,
      D = LAND.dtex.image.data,
      R = LAND.U.rect.value,
      d = M.SIZE / M.N;
    for (let j = 3; j < M.N; j += 17)
      for (let i = 5; i < M.N; i += 13) {
        const k = (j * M.N + i) * 4,
          x = R.x + ORIGIN.x + (i + 0.5) * d,
          z = R.y + ORIGIN.z + (j + 0.5) * d,
          dep = Math.max(0, Math.min(M.DMAX, WORLD.depth(x, z))),
          got = Math.pow(D[k] / 255, 2) * M.DMAX;
        // (eight bits of the square root: a few metres in deep water, centimetres in the shallows)
        out.mapWorst = Math.max(out.mapWorst, Math.abs(got - dep) / (1 + Math.sqrt(dep) * 0.6));
        out.map++;
      }
    return out;
  });
  expect(r.land).toBeGreaterThan(50);
  expect(r.worst).toBeLessThan(1e-3);
  expect(r.map).toBeGreaterThan(100);
  expect(r.mapWorst).toBeLessThan(1);
});

test('she keeps off the land and the ice whoever steers: a course onto an island, a marker on it, the skipper among skerries', async ({
  wp,
}) => {
  // (the start island 1.2 km off her bow)
  await wp.boot({ query: '?hour=13&at=-900,1900' });
  const r = await wp.run(() => {
    const isle = WORLD.cell(0, 0).land[0],
      sx = () => ORIGIN.x + SHIP.x,
      sz = () => ORIGIN.z + SHIP.z,
      out = { least: Infinity, moved: 0, marker: 0 };
    const x0 = sx(),
      z0 = sz();
    HELM.setCourse(Math.atan2(isle.x - sx(), -(isle.z - sz())));
    for (let i = 0; i < 6000; i++) {
      step(0.05);
      out.least = Math.min(out.least, WORLD.depth(sx(), sz()));
    }
    out.moved = Math.hypot(sx() - x0, sz() - z0);
    // a marker dropped on the island is put out in the water, between it and her
    const p = new V3(isle.x - ORIGIN.x, 0, isle.z - ORIGIN.z);
    HELM.seaward(p);
    out.marker = WORLD.depth(p.x + ORIGIN.x, p.z + ORIGIN.z);
    return out;
  });
  expect(r.least).toBeGreaterThan(HELM_SAFE - 1);
  expect(r.moved).toBeGreaterThan(400);
  expect(r.marker).toBeGreaterThan(HELM_SAFE);
});
const HELM_SAFE = 7;

test('the skipper among skerries and shoals for twenty minutes: never aground', async ({ wp }) => {
  // (the first skerries west of the start, and a marked shoal beside them)
  await wp.boot({ query: '?hour=13&at=-4300,2700' });
  const r = await wp.run(() => {
    let least = Infinity,
      legs = new Set();
    for (let i = 0; i < 24000; i++) {
      step(0.05);
      least = Math.min(least, WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z));
      if (HELM.leg) legs.add(HELM.leg);
    }
    return { least, legs: legs.size, mode: HELM.mode };
  });
  expect(r.mode).toBe('skipper');
  expect(r.legs).toBeGreaterThan(3);
  expect(r.least).toBeGreaterThan(HELM_SAFE - 1);
});

test('what comes in range is built, what leaves is let go: nothing piles up over a voyage', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const look = () => {
      __t.sim(1);
      __t.render();
      return renderer.info.memory.geometries;
    };
    const first = look(),
      seen = [];
    // the ice, the tropics, far out east, and home
    for (const [x, z] of [
      [-14500, -12300],
      [-9200, 15000],
      [42000, 3000],
      [-21000, -13300],
      [0, 0],
    ]) {
      jumpTo(x, z);
      seen.push([LAND.items.size, look()]);
    }
    return { first, seen, last: look(), memo: WORLD.memo.size };
  });
  expect(r.seen.every(([n]) => n > 0)).toBe(true);
  expect(r.last).toBeLessThanOrEqual(r.first + 2);
  expect(r.memo).toBeLessThan(700);
});

test('no shader is made after the start, whatever the world shows: ice, floes, a lighthouse’s beams, a ship passing', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13&at=500,-500' });
  const r = await wp.run(() => {
    __t.render();
    const before = renderer.info.memory.programs;
    jumpTo(-14500, -12300);
    __t.sim(2);
    __t.render();
    __t.props({ camera: 'iso' });
    __t.sim(1);
    __t.render();
    __t.props({ camera: 'horizon' });
    jumpTo(-900, 1900);
    CFG.fixedHour = 23;
    __t.sim(3);
    __t.render();
    for (const s of TRAFFIC.ships) {
      TRAFFIC.launch(s);
      s.x += Math.sin(s.hdg) * 6000;
      s.z -= Math.cos(s.hdg) * 6000;
    }
    __t.sim(2);
    __t.render();
    // what is met at sea: the rig near by, a whale, orcas, dolphins, the ghost
    {
      let g = null;
      for (let r = 0; r < 12 && !g; r++) g = WORLD.near(0, 0, 8000 + r * 6000, 'sights').find(f => f.kind === 'rig');
      jumpTo(g.x + 300, g.z);
    }
    __t.sim(1);
    __t.render();
    for (const k of ['whale', 'orcas', 'dolphins']) {
      BEASTS.begin(k);
      BEASTS.come = 1;
      __t.sim(k === 'whale' ? 3 : 6);
      for (const a of [BEASTS.whale, ...BEASTS.orcas, ...BEASTS.dolphins]) a.m.visible = a.m.visible || k === 'whale';
      __t.render();
    }
    GHOST.appear();
    GHOST.k = 1;
    __t.sim(0.5);
    __t.render();
    // the second part (stage 14): by lot, the helicopter, the fins, the jellyfish, a shooting star
    for (const k of ['container', 'submarine', 'balloon', 'kraken']) {
      WONDERS.begin(k);
      __t.sim(k === 'kraken' || k === 'submarine' ? 16 : 2);
      __t.render();
      WONDERS.end();
    }
    WONDERS.heliNext = 0;
    WONDERS.SHARK.CHANCE = 1;
    TRAWL.smell = 1;
    WONDERS.JELLY.SHARE = 1;
    WONDERS.starNext = 0;
    __t.sim(3);
    for (const m of [WONDERS.heli, ...WONDERS.fins, WONDERS.jellies, WONDERS.seals, WONDERS.walrus]) m.visible = true;
    __t.render();
    return { before, after: renderer.info.memory.programs, beams: LAND.beams.count, floes: 0 };
  });
  expect(r.beams).toBeGreaterThan(0);
  expect(r.after).toBe(r.before);
});

test('the compass names the water and the island in sight', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const a = await wp.run(() => [HUD.l3.textContent, HUD.l4.textContent]);
  expect(a[0]).toMatch(/^TEMPERATE WATERS · \d+ m$/);
  expect(a[1]).toMatch(/^GANNET ROCK LIGHT · \d\.\d km [NESW]+$/);
  const b = await wp.run(() => {
    jumpTo(-14500, -12300);
    __t.sim(0.2);
    return HUD.l3.textContent;
  });
  expect(b).toMatch(/^ARCTIC WATERS/);
});

test('floes ride the sea round her, and she shoves those in her way aside', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&at=-14684,-12334' });
  const r = await wp.run(() => {
    // (steered at the nearest floe some way off)
    const sx = ORIGIN.x + SHIP.x,
      sz = ORIGIN.z + SHIP.z,
      F = WORLD.FLOE;
    let best = null;
    for (let i = Math.floor(sx / F) - 2; i <= Math.floor(sx / F) + 2; i++)
      for (let j = Math.floor(sz / F) - 2; j <= Math.floor(sz / F) + 2; j++)
        for (const f of WORLD.floes(i, j)) {
          const d = Math.hypot(f.x - sx, f.z - sz);
          if (d > 60 && f.s > 6 && (!best || d < best.d)) best = { d, f };
        }
    // (her course laid at it again every second: she turns as she gathers way)
    for (let k = 0; k < 40; k++) {
      const p = LAND.pushed.get(best.f.id) || [0, 0];
      HELM.setCourse(Math.atan2(best.f.x + p[0] - ORIGIN.x - SHIP.x, -(best.f.z + p[1] - ORIGIN.z - SHIP.z)));
      __t.sim(1);
    }
    const M = LAND.floes,
      m = new THREE.Matrix4(),
      p = new V3();
    let inHull = 0;
    for (let i = 0; i < M.count; i++) {
      M.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      const ax = p.x - SHIP.x,
        az = p.z - SHIP.z,
        along = ax * SHIP.fwd.x + az * SHIP.fwd.z,
        across = Math.abs(ax * -SHIP.fwd.z + az * SHIP.fwd.x);
      if (Math.abs(along) < 10 && across < 2.5) inHull++;
    }
    return { n: M.count, pushed: LAND.pushed.size, inHull };
  });
  expect(r.n).toBeGreaterThan(30);
  expect(r.pushed).toBeGreaterThan(0);
  expect(r.inHull).toBe(0);
});

test('ships pass on the horizon through clear water, and are let go when they are far', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const out = [];
    for (const s of TRAFFIC.ships) {
      const ok = TRAFFIC.launch(s),
        x = s.x,
        z = s.z;
      out.push({ ok, x, z, hdg: s.hdg });
    }
    __t.sim(20);
    for (let i = 0; i < 3; i++) {
      const s = TRAFFIC.ships[i];
      out[i].moved = Math.hypot(s.x - out[i].x, s.z - out[i].z);
    }
    // sent far off and going away, they are let go
    for (const s of TRAFFIC.ships) {
      s.x += Math.sin(s.hdg) * 20000;
      s.z -= Math.cos(s.hdg) * 20000;
    }
    __t.sim(0.2);
    out.push(TRAFFIC.ships.filter(s => s.on).length);
    return out;
  });
  for (const s of r.slice(0, 3)) {
    expect(s.ok).toBe(true);
    expect(s.moved).toBeGreaterThan(50);
  }
  expect(r.at(-1)).toBe(0);
});

test('an island sailed past is forgotten: the same voyage over and over leaves nothing behind', async ({ wp }) => {
  test.setTimeout(150000);
  await wp.boot({ query: '?hour=13&camera=iso' });
  const r = await wp.page.evaluate(async () => {
    TRAWL.rest = 1e9;
    const there = [
        [0, 0],
        [-9100, 15000],
        [14000, -9000],
      ],
      out = [];
    for (let k = 0; k < 4; k++) {
      for (const [x, z] of there) {
        jumpTo(x, z);
        LAND.refresh();
        for (let i = 0; i < 300 && ![...LAND.items.values()].every(q => q.mesh); i++) step(0.05);
        await __t.render();
      }
      // (what the renderer keeps of every object it has drawn, and who listens for the end of the land's material)
      out.push([renderer._objects._renderObjects.size, LAND.mat._listeners.dispose.length]);
    }
    return out;
  });
  expect(r[1][0]).toBeGreaterThan(20);
  expect(r[3][0]).toBeLessThanOrEqual(r[1][0] + 2);
  expect(r[3][1]).toBeLessThanOrEqual(r[1][1] + 2);
});

test('the skipper goes to other waters after a few hauls, stops seldom on the way, and is not held in a rut', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.page.evaluate(() => {
    const o = {};
    // (all but the ice's own: polar cod, capelin and the like are missing — the world's coldest end at -0.3)
    for (const k of FISH.KINDS) if (k.t[1] > -0.3) LOG.d.kinds[k.id] = { n: 1, kg: 1, best: 1, first: 1, water: '' };
    o.quest = LOG.quest(WORLD.temp(0, 0));
    HELM.trip = 2;
    HELM.hauled();
    o.one = HELM.bound;
    HELM.hauled();
    const b = HELM.bound;
    // (only the cold's species are missing: north)
    o.temp = [WORLD.temp(0, 0), WORLD.temp(b.x, b.z)];
    o.far = Math.hypot(b.x, b.z);
    o.words = BRIDGE.words()[0];
    LOG.save();
    o.kept = LOG.read().bound;
    // just hauled: no stop, whatever shoals there are
    TRAWL.rest = TRAWL.choiceT = 0;
    o.choice = TRAWL.choice();
    TRAWL.rest = 1e9;
    const from = Math.hypot(b.x - ORIGIN.x - SHIP.x, b.z - ORIGIN.z - SHIP.z);
    __t.sim(300);
    o.nearer = from - Math.hypot(b.x - ORIGIN.x - SHIP.x, b.z - ORIGIN.z - SHIP.z);
    jumpTo(b.x + 500, b.z);
    HELM.leg = null;
    __t.sim(1);
    o.there = [HELM.bound, HELM.trip > 1];
    // held on the spot: other grounds
    const x = SHIP.x,
      z = SHIP.z;
    for (let i = 0; i < 620; i++) {
      HELM.rut(1);
      SHIP.x = x;
      SHIP.z = z;
    }
    o.rut = !!HELM.bound;
    return o;
  });
  expect(r.one).toBe(null);
  expect(r.quest, 'something is missing in the cold').toBeLessThan(-0.3);
  expect(r.temp[1]).toBeLessThan(r.temp[0] - 0.15);
  expect(r.far).toBeGreaterThan(4900);
  expect(r.words).toContain('BOUND FOR');
  expect(r.kept).toHaveLength(2);
  expect(r.choice).toBe(null);
  expect(r.nearer).toBeGreaterThan(500);
  expect(r.there).toEqual([null, true]);
  expect(r.rut).toBe(true);
});

test('a harbour she cannot come to is given up for another', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.page.evaluate(() => {
    const p = WORLD.port(WORLD.near(0, 0, 6000, 'land').find(f => f.name === 'Gannet Rock'));
    jumpTo(0, 0);
    TRAWL.rest = 1e9;
    PORT.begin(p, false);
    // (as if the way were barred: she gets no nearer; her way is laid first, a piece a step, then LOST s go by)
    const hold = SHIP.update;
    SHIP.update = () => {};
    for (let i = 0; i < 320 && PORT.phase; i++) (PORT.helm(1), (T += 1));
    SHIP.update = hold;
    return [PORT.phase, PORT.shun.get(p.f.id) > T, PORT.list().includes(p.f)];
  });
  expect(r).toEqual([null, true, false]);
});
