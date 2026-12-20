// Fishing (stage 4): js/fish.js on its own — pure: shoals by place and time, a haul's make-up — and the work on the
// screen: the trawl's every phase, the catch on the deck, the crew, gulls and leaping fish, the bridge, the card
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('./support/harness');
const read = f => fs.readFileSync(path.resolve(__dirname, '..', 'js', f), 'utf8'),
  SRC = read('fish.js'),
  NOW = Date.UTC(2026, 5, 21, 12) / 1000;

/* js/world.js and js/fish.js alone: no THREE, no DOM, no Date; Math.random throws */
function pure() {
  const M = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k];
  M.random = () => {
    throw new Error('Math.random in a pure file');
  };
  const ctx = vm.createContext({ Math: M, Map, Set, Number, Infinity, NaN, Object, Array, String, Error });
  vm.runInContext(read('world.js') + SRC + '\nthis.WORLD = WORLD; this.FISH = FISH;', ctx);
  return ctx;
}

test('shoals are a pure function of the seed, the place and the time; they gather, drift and go', () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  expect(code).not.toMatch(/\bTHREE\b|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|performance/);
  const A = pure().FISH,
    B = pure().FISH,
    list = F => JSON.stringify(F.near(3000, -2000, 4000, NOW).map(s => [s.id, s.x, s.z, s.k, s.kind.id]));
  // (B asked about other places first: nothing depends on the order)
  B.near(-9000, 9000, 5000, NOW);
  expect(list(B)).toBe(list(A));
  expect(A.near(3000, -2000, 4000, NOW).length).toBeGreaterThan(3);
  // a minute on they have moved a little and are the same; a day on they are others
  const ids = t => A.near(3000, -2000, 4000, t).map(s => s.id),
    now = new Set(ids(NOW));
  expect(ids(NOW + 1).filter(i => now.has(i)).length).toBeGreaterThan(2);
  expect(ids(NOW + 86400).filter(i => now.has(i)).length).toBe(0);
  // followed through its time, one comes out of nothing and goes back into it, and never jumps
  const s0 = A.near(0, 0, 5000, NOW)[0],
    ks = [];
  let at = null,
    jump = 0;
  for (let t = NOW - A.SPAN; t < NOW + A.SPAN; t += 10) {
    const s = A.near(s0.x, s0.z, 900, t).find(q => q.id === s0.id);
    if (!s) continue;
    if (at) jump = Math.max(jump, Math.hypot(s.x - at.x, s.z - at.z));
    at = s;
    ks.push(s.k);
  }
  expect(ks[0]).toBeLessThan(0.05);
  expect(ks[ks.length - 1]).toBeLessThan(0.05);
  expect(Math.max(...ks)).toBe(1);
  expect(jump).toBeLessThan(5);
});

test('every shoal lives where its kind can, none at the start; every water has its fish', () => {
  const { WORLD: W, FISH: F } = pure();
  let n = 0;
  for (const [x, z] of [
    [0, 0],
    [-14500, -12300],
    [-9116, 15000],
    [20000, 4000],
  ])
    for (const s of F.near(x, z, 6000, NOW)) {
      n++;
      // (it was chosen for where it stands half way through its time; it drifts 160 m at most from there)
      const t = W.temp(s.x, s.z);
      expect(t).toBeGreaterThan(s.kind.t[0] - 0.1);
      expect(t).toBeLessThan(s.kind.t[1] + 0.1);
      expect(Math.hypot(s.x, s.z)).toBeGreaterThan(F.START_CLEAR - F.DRIFT);
    }
  expect(n).toBeGreaterThan(40);
  for (const t of [-0.95, -0.5, 0, 0.5, 0.95])
    for (const d of [30, 100, 300, 500]) expect(F.living(d, t).length, `${d} m at ${t}`).toBeGreaterThan(0);
  for (const k of F.KINDS) {
    expect(k.kg[1]).toBeGreaterThan(k.kg[0]);
    expect(F.KINDS.filter(q => q.id === k.id).length).toBe(1);
  }
});

test('a haul: the shoal above all, the heavier the more of it was taken; no fish over its record', () => {
  const { WORLD: W, FISH: F } = pure(),
    cod = F.KINDS.find(k => k.id === 'cod'),
    haul = (got, i) => F.haul({ main: got ? cod : null, rich: 1, got, depth: 90, temp: -0.4 }, W.stream(i, 1, 9));
  let full = 0,
    half = 0,
    none = 0;
  for (let i = 0; i < 40; i++) {
    const h = haul(1, i);
    expect(h.rows[0].kind.id).toBe('cod');
    expect(h.kg).toBeCloseTo(
      h.rows.reduce((s, r) => s + r.kg, 0),
      6
    );
    for (const r of h.rows) {
      expect(r.best).toBeLessThanOrEqual(r.kind.kg[1]);
      expect(r.kg).toBeGreaterThanOrEqual(r.best);
    }
    expect(new Set(h.rows.map(r => r.kind.id)).size).toBe(h.rows.length);
    expect(h.rows).toContain(h.top);
    full += h.kg;
    half += haul(0.5, i).kg;
    const e = haul(0, i);
    expect(e.rows.length).toBeGreaterThan(0);
    none += e.kg;
  }
  expect(half).toBeLessThan(full * 0.7);
  expect(none).toBeLessThan(full * 0.2);
});

test('left alone the skipper finds a shoal and fishes it: every phase in its order, the hold fills', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const seen = [],
      o = { way: 0, deck: 0, gulls: 0, worst: 0 };
    let t = 0;
    while (t < 2400 && !(TRAWL.hauls && TRAWL.phase === 'stowed')) {
      step(0.05);
      t += 0.05;
      if (seen[seen.length - 1] !== TRAWL.phase) seen.push(TRAWL.phase);
      if (TRAWL.phase === 'tow') o.tow = Math.max(o.tow || 0, SHIP.v);
      o.deck = Math.max(o.deck, CATCH.lying);
      o.gulls = Math.max(o.gulls, LIFE.flying);
      // (the gear never outruns her power, nor leaves its place)
      for (const m of [GEAR.cod, ...SHIP.model.parts.doors])
        if (![m.position.x, m.position.y, m.position.z].every(Number.isFinite)) o.worst++;
    }
    return Object.assign(o, {
      t,
      seen,
      hauls: TRAWL.hauls,
      hold: TRAWL.hold,
      kg: TRAWL.last && TRAWL.last.kg,
      net: [TRAWL.net, TRAWL.warp],
      left: CATCH.lying,
      heap: SHIP.model.parts.heap.visible,
      door: SHIP.model.parts.doors[0].position.toArray(),
      want: TRAWLER.door(1),
    });
  });
  expect(r.seen).toEqual(['stowed', 'shoot', 'tow', 'haul', 'lift', 'spill', 'sort', 'stow', 'stowed']);
  expect(r.hauls).toBe(1);
  expect(r.hold).toBeCloseTo(r.kg, 6);
  expect(r.tow).toBeLessThan(4.5);
  expect(r.deck).toBeGreaterThan(15);
  expect(r.gulls).toBeGreaterThan(8);
  expect(r.worst).toBe(0);
  // all of it aboard again, the deck clear
  expect(r.net).toEqual([0, 0]);
  expect(r.left).toBe(0);
  expect(r.heap).toBe(true);
  for (let i = 0; i < 3; i++) expect(r.door[i]).toBeCloseTo(r.want[i], 5);
});

test('an order comes first: the gear is hauled at once, and under an order she shoots nothing', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = {};
    __t.sim(20);
    o.shot = TRAWL.begin(null);
    __t.sim(8);
    o.before = [TRAWL.phase, TRAWL.net > 0.2];
    const net = TRAWL.net;
    HELM.setCourse(SHIP.hdg + 0.4);
    o.turned = [TRAWL.phase, Math.abs(TRAWL.net - net) < 1e-9];
    // (nothing was caught: the bag comes up empty and is stowed, no haul is counted)
    let t = 0;
    while (TRAWL.phase !== 'stowed' && t < 200) {
      step(0.05);
      t += 0.05;
    }
    o.after = [TRAWL.hauls, TRAWL.hold, CATCH.n];
    // over a shoal under a course: she sails on
    const s = FISH.near(0, 0, 9000, TRAWL.now()).find(q => q.k > 0.9);
    jumpTo(s.x, s.z + s.R + 60);
    TRAWL.rest = 0;
    HELM.setCourse(0);
    o.phases = new Set();
    for (let i = 0; i < 1200; i++) {
      step(0.05);
      o.phases.add(TRAWL.phase);
    }
    o.phases = [...o.phases];
    o.v = SHIP.v;
    return o;
  });
  expect(r.shot).toBe(true);
  expect(r.before).toEqual(['shoot', true]);
  expect(r.turned).toEqual(['haul', true]);
  expect(r.after).toEqual([0, 0, 0]);
  expect(r.phases).toEqual(['stowed']);
  expect(r.v).toBeGreaterThan(4.5);
});

test('a click on the fish of the compass: she makes for that shoal and fishes it, rested or not', async ({ wp }) => {
  for (const cam of ['horizon', 'iso']) {
    await wp.boot({ query: `?hour=13&camera=${cam}` });
    // (the nearest shoal some way off her quarter, so the fish is not over the marks of the card she heads by)
    await wp.run(() => {
      const s = FISH.near(0, 0, 9000, TRAWL.now()).find(q => q.k > 0.9);
      jumpTo(s.x + 330, s.z + 120);
      TRAWL.rest = 1e9;
      __t.sim(1);
    });
    const box = await wp.page.locator('#compass svg').boundingBox(),
      at = await wp.run(() => {
        const a = HUD.bearing(HUD.shoal) - HUD.viewAz() * DEG;
        return { x: Math.sin(a) * 0.4, y: -Math.cos(a) * 0.4, id: HUD.shoal.id };
      });
    await wp.page.mouse.click(box.x + box.width * (0.5 + at.x), box.y + box.height * (0.5 + at.y));
    const r = await wp.run(() => {
      step(0.05);
      const o = { mode: HELM.mode, id: HELM.fish, text: HUD.l2.textContent, fill: HUD.fin.getAttribute('fill') };
      let t = 0;
      while (TRAWL.phase === 'stowed' && t < 400) {
        step(0.05);
        t += 0.05;
      }
      o.shot = [TRAWL.phase, TRAWL.shoal.id, HELM.fish];
      while (TRAWL.phase !== 'haul' && t < 800) {
        step(0.05);
        t += 0.05;
      }
      step(0.05);
      o.got = TRAWL.got;
      o.after = HELM.mode;
      return o;
    });
    expect(r.mode).toBe('fish');
    expect(r.id).toBe(at.id);
    expect(r.text).toMatch(/^TO THE SHOAL · \d+ m$/);
    expect(r.fill).toBe('#ffd76a');
    expect(r.shot).toEqual(['shoot', at.id, null]);
    expect(r.got).toBeGreaterThan(0.3);
    expect(r.after).toBe('skipper');
  }
  // sent to another while she fishes: the gear comes in first; a click beside the fish is a course; a shoal that has
  // gone is given up
  const r = await wp.run(() => {
    const o = {},
      list = () => TRAWL.shoals.filter(s => s.k > 0.5 && !TRAWL.fished.has(s.id));
    jumpTo(0, 0);
    __t.sim(20);
    TRAWL.begin(null);
    __t.sim(10);
    HELM.goFish(list()[0]);
    o.turned = [TRAWL.phase, HELM.fish === list()[0].id];
    while (TRAWL.phase !== 'stowed') step(0.05);
    step(0.05);
    o.still = HELM.mode;
    const a = HUD.bearing(HUD.shoal) - HUD.viewAz() * DEG + 0.7;
    HUD.click(Math.sin(a) * 0.4, -Math.cos(a) * 0.4);
    step(0.05);
    o.beside = [HELM.mode, HELM.fish];
    HELM.goFish(list()[0]);
    step(0.05);
    TRAWL.fished.set(list()[0].id, TRAWL.now() + 999);
    step(0.05);
    o.gone = [HELM.mode, HELM.fish];
    return o;
  });
  expect(r.turned).toEqual(['haul', true]);
  expect(r.still).toBe('fish');
  expect(r.beside).toEqual(['course', null]);
  expect(r.gone).toEqual(['skipper', null]);
});

test('the net and the warps follow her way over the sea, and the scene may be moved under them', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = {},
      world = (m, i) => {
        const p = new V3().fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld);
        return [p.x + ORIGIN.x, p.y, p.z + ORIGIN.z];
      };
    __t.sim(30);
    TRAWL.begin(null);
    while (TRAWL.net < 0.95) step(0.05);
    SHIP.model.group.updateMatrixWorld(true);
    // the band's last section lies on the sea astern of her
    const B = GEAR.band,
      n = B.geometry.attributes.position.count,
      a = world(B, n - 3),
      h = waveH(a[0] - ORIGIN.x, a[2] - ORIGIN.z);
    o.seen = B.visible;
    o.astern = Math.hypot(a[0] - ORIGIN.x - SHIP.x, a[2] - ORIGIN.z - SHIP.z);
    o.high = a[1] - h;
    let bad = 0;
    for (const v of B.geometry.attributes.position.array) if (!Number.isFinite(v)) bad++;
    o.bad = bad;
    // the floating origin moves while it is out
    const x = SHIP.x + ORIGIN.x;
    ORIGIN.R = 10;
    rebase();
    ORIGIN.R = 1536;
    SHIP.model.group.updateMatrixWorld(true);
    GEAR.update(0);
    const b = world(B, n - 3);
    o.moved = Math.hypot(b[0] - a[0], b[2] - a[2]);
    o.ship = Math.abs(SHIP.x + ORIGIN.x - x);
    // towing: the warps run from the blocks into the water astern, the doors are out of sight
    while (TRAWL.phase !== 'tow') step(0.05);
    o.doors = SHIP.model.parts.doors.map(d => d.visible);
    o.warp = SHIP.model.parts.warps[0].scale.y;
    o.net = B.visible;
    return o;
  });
  expect(r.seen).toBe(true);
  expect(r.astern).toBeGreaterThan(35);
  expect(r.astern).toBeLessThan(65);
  expect(Math.abs(r.high)).toBeLessThan(0.7);
  expect(r.bad).toBe(0);
  expect(r.moved).toBeLessThan(0.2);
  expect(r.ship).toBeLessThan(1e-6);
  expect(r.doors).toEqual([false, false]);
  expect(r.warp).toBeGreaterThan(80);
  expect(r.net).toBe(false);
});

test('the crew: each at his place for the work, on the deck all the way there, never in the sea', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = { out: 0, through: 0, places: {} };
    __t.sim(20);
    TRAWL.begin(null);
    let t = 0;
    while (TRAWL.phase !== 'stowed' && t < 500) {
      if (TRAWL.phase === 'tow' && TRAWL.t > 30) {
        TRAWL.got = 0.6;
        TRAWL.go('haul');
      }
      step(0.05);
      t += 0.05;
      for (const m of CREW.men) {
        const half = TRAWLER.z(TRAWLER.uOf(m.x), TRAWLER.DECK) - TRAWLER.SKIN;
        if (Math.abs(m.z) > half - 0.1 || m.x < -12.9 || m.x > -0.4) o.out++;
        // the winch, the hatch, the drum: round them, not through
        for (const [x, z, w, d] of [
          [-2, 0, 0.6, 1.6],
          [-5, 0, 0.9, 0.8],
          [-8.3, 0, 0.8, 1.7],
        ])
          if (Math.abs(m.x - x) < w && Math.abs(m.z - z) < d) o.through++;
        if (!m.way.length) (o.places[TRAWL.phase] = o.places[TRAWL.phase] || new Set()).add(m.spot);
      }
    }
    for (const k in o.places) o.places[k] = [...o.places[k]];
    o.t = t;
    return o;
  });
  expect(r.t).toBeLessThan(499);
  expect(r.out).toBe(0);
  expect(r.through).toBe(0);
  expect(r.places.sort).toEqual(expect.arrayContaining(['poundS', 'poundP', 'poundF']));
  expect(r.places.haul).toEqual(expect.arrayContaining(['winch', 'sternS', 'sternP']));
});

test('gulls come for the catch and leave; fish leap over a shoal, on the beat a few more; nothing piles up', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = {},
      most = (sec, audio) => {
        let m = 0;
        for (let i = 0; i < sec * 4; i++) {
          __t.sim(0.25, audio);
          m = Math.max(m, LIFE.flying);
        }
        return m;
      };
    TRAWL.rest = 1e9; // (he only steams)
    o.few = most(40);
    TRAWL.phase = 'sort';
    TRAWL.last = { kg: 100 };
    CATCH.lying = 1;
    const upd = TRAWL.update;
    TRAWL.update = () => (TRAWL.smell = 1);
    o.many = most(60);
    let low = 1e9,
      lens = 1e9;
    for (let i = 0; i < 600; i++) {
      step(0.05);
      for (const b of LIFE.birds)
        if (b.on) {
          low = Math.min(low, b.p.y - waveH(b.p.x, b.p.z));
          lens = Math.min(lens, b.p.distanceTo(CAM.persp.position));
        }
    }
    o.low = low;
    o.lens = lens;
    TRAWL.update = upd;
    TRAWL.reset();
    TRAWL.rest = 1e9;
    __t.sim(150);
    o.later = LIFE.birds.filter(b => b.on && b.own).length;
    // beside a shoal that schools at the surface
    const s = FISH.near(0, 0, 9000, TRAWL.now()).find(q => q.k > 0.9 && q.kind.top);
    jumpTo(s.x + 100, s.z);
    TRAWL.rest = 1e9;
    HELM.leg = { x: SHIP.x, z: SHIP.z, thr: 0, until: 1e9 };
    const leap = LIFE.leap;
    let n = 0;
    LIFE.leap = function (...a) {
      n++;
      return leap.apply(this, a);
    };
    __t.sim(40);
    o.quiet = n;
    n = 0;
    __t.sim(40, 'mid');
    o.music = n;
    LIFE.leap = leap;
    o.over = !!LIFE.shoal;
    o.patch = WATER.U.shoals[0].value.w;
    o.pool = [LIFE.birds.length === LIFE.N, LIFE.leaps.length === LIFE.LEAPS];
    return o;
  });
  expect(r.few).toBeGreaterThan(0);
  expect(r.few).toBeLessThan(13);
  expect(r.many).toBeGreaterThan(r.few);
  expect(r.low).toBeGreaterThan(0.3);
  expect(r.lens).toBeGreaterThan(8); // none in the camera's face
  expect(r.later).toBeLessThan(8);
  expect(r.quiet).toBeGreaterThan(5); // they leap in silence too
  expect(r.music).toBeGreaterThan(r.quiet);
  expect(r.over).toBe(true);
  expect(r.patch).toBeGreaterThan(0.5);
  expect(r.pool).toEqual([true, true]);
});

test('the telegraph: a click on an order is the engine’s whoever steers, the hub gives it back, the lever is dragged', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  await wp.run(() => {
    TRAWL.rest = 1e9;
    __t.sim(1);
  });
  const box = await wp.page.locator('#bridge .telegraph').boundingBox(),
    at = async k => {
      const a = await wp.run(k => BRIDGE.angle(k) * DEG, k);
      return [box.x + box.width * (0.5 + Math.sin(a) * 0.33), box.y + box.height * (0.5 - Math.cos(a) * 0.33)];
    },
    look = sec =>
      wp.run(sec => {
        __t.sim(sec);
        return {
          eng: HELM.eng && HELM.eng.k,
          want: SHIP.want.thr,
          v: SHIP.v,
          mode: HELM.mode,
          say: [BRIDGE.t1.textContent, BRIDGE.t2.textContent],
          lever: BRIDGE.lever.getAttribute('transform'),
          angle: BRIDGE.angle(HELM.eng ? HELM.eng.k : 0),
        };
      }, sec);
  const own = await look(1);
  expect(own.eng).toBe(null);
  expect(own.say[1]).toBe('');
  await wp.page.mouse.click(...(await at(1)));
  const full = await look(40);
  expect(full.eng).toBe(1);
  expect(full.mode).toBe('skipper'); // he steers on: only the engine is the user's
  expect(full.say).toEqual(['FULL AHEAD', 'YOUR ORDER']);
  expect(full.v).toBeGreaterThan(4.6);
  expect(full.lever).toBe(`rotate(${full.angle})`);
  await wp.page.mouse.click(...(await at(0)));
  const stop = await look(60);
  expect(stop.eng).toBe(0);
  expect(stop.v).toBeLessThan(0.1);
  expect(stop.say[0]).toBe('ENGINE STOPPED');
  // the lever taken hold of and moved to the next orders
  await wp.page.mouse.move(...(await at(0)));
  await wp.page.mouse.down();
  await wp.page.mouse.move(...(await at(0.25)));
  await wp.page.mouse.move(...(await at(0.5)));
  await wp.page.mouse.up();
  await wp.page.mouse.move(...(await at(1)));
  const slow = await look(40);
  expect(slow.eng).toBe(0.5);
  expect(slow.v).toBeGreaterThan(2.2);
  expect(slow.v).toBeLessThan(2.8);
  // the hub, and beside the dial's orders (the maker's plate)
  await wp.page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.85);
  expect((await look(0.1)).eng).toBe(0.5);
  await wp.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect((await look(0.1)).eng).toBe(null);
});

test('the engine’s order: never faster than the gear, a marker or the pilot let her; it ends by itself; clicks off, none', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13&camera=iso' });
  const r = await wp.run(() => {
    const o = {};
    TRAWL.rest = 1e9;
    __t.sim(20);
    HELM.setEngine(1);
    TRAWL.begin(null);
    while (TRAWL.phase !== 'tow') step(0.05);
    __t.sim(5);
    o.tow = [SHIP.want.thr, TRAWL.cap()];
    TRAWL.reset();
    TRAWL.rest = 1e9;
    // the last metres to a marker are still slow ones
    HELM.mark = new V3(SHIP.x + SHIP.fwd.x * 24, 0, SHIP.z + SHIP.fwd.z * 24);
    step(0.05);
    o.mark = SHIP.want.thr;
    HELM.release();
    o.kept = HELM.eng && HELM.eng.k;
    // half ahead on a course: more than nothing, less than all
    HELM.setCourse(1);
    HELM.setEngine(0.75);
    step(0.05);
    o.course = SHIP.want.thr;
    HELM.setEngine(0.25);
    // (half an hour of the whole sea would be a long test: its end alone)
    HELM.eng.until -= HELM.COURSE_HOLD - 3;
    __t.sim(1);
    o.before = HELM.eng && HELM.eng.k;
    __t.sim(3);
    o.after = HELM.eng;
    HELM.setEngine(0);
    __t.props({ mousesteer: false });
    step(0.05);
    HELM.setEngine(0);
    o.off = HELM.eng;
    return o;
  });
  expect(r.tow[0]).toBe(r.tow[1]);
  expect(r.mark).toBeLessThan(0.5);
  expect(r.kept).toBe(1);
  expect(r.before).toBe(0.25);
  expect(r.course).toBe(0.75);
  expect(r.after).toBe(null);
  expect(r.off).toBe(null);
});

test('the gauges show what is: speed, depth, rudder, the strain on the warps; words for the work; the property', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = {},
      G = BRIDGE.g;
    TRAWL.rest = 1e9;
    HELM.setCourse(SHIP.hdg);
    __t.sim(40);
    o.speed = [G.speed.at * 12, SHIP.v * 1.944];
    o.hand = G.speed.hand.getAttribute('transform');
    o.depth = [G.depth.at, BRIDGE.deep(WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z))];
    o.marks = BRIDGE.DEEP.map((d, i) => Math.abs(BRIDGE.deep(d) - i / (BRIDGE.DEEP.length - 1)));
    o.idle = [G.strain.at, BRIDGE.w1.textContent];
    HELM.setCourse(SHIP.hdg + 1.5);
    __t.sim(2);
    o.stbd = G.rudder.at;
    HELM.setCourse(SHIP.hdg - 1.5);
    __t.sim(4);
    o.port = G.rudder.at;
    HELM.release();
    TRAWL.begin(null);
    while (TRAWL.phase !== 'tow') step(0.05);
    let lo = 1,
      hi = 0;
    for (let i = 0; i < 400; i++) {
      step(0.05);
      lo = Math.min(lo, G.strain.at);
      hi = Math.max(hi, G.strain.at);
    }
    o.tow = [lo, hi, BRIDGE.w1.textContent];
    __t.props({ instruments: false });
    step(0.05);
    o.off = getComputedStyle(BRIDGE.el).display;
    // the dials stand level with the compass
    __t.props({ instruments: true });
    step(0.05);
    const t = q => document.querySelector(q).getBoundingClientRect();
    o.level = [t('#compass svg').top - t('.telegraph').top, t('#compass svg').height - t('.telegraph').height];
    return o;
  });
  expect(r.speed[0]).toBeCloseTo(r.speed[1], 5);
  expect(r.speed[0]).toBeGreaterThan(8);
  expect(r.hand).toMatch(/^rotate\(-?\d+(\.5)?\)$/);
  expect(r.depth[0]).toBeCloseTo(r.depth[1], 6);
  expect(Math.max(...r.marks)).toBeLessThan(1e-9);
  expect(r.idle).toEqual([expect.closeTo(0, 3), 'GEAR ABOARD']);
  expect(r.stbd).toBeGreaterThan(0.6);
  expect(r.port).toBeLessThan(0.4);
  expect(r.tow[0]).toBeGreaterThan(0.2);
  expect(r.tow[1]).toBeLessThan(1);
  expect(r.tow[1] - r.tow[0]).toBeGreaterThan(0.02); // it works in a seaway
  expect(r.tow[2]).toMatch(/^TOWING · \d:\d\d$/);
  expect(r.off).toBe('none');
  expect(Math.abs(r.level[0])).toBeLessThan(1);
  expect(Math.abs(r.level[1])).toBeLessThan(1);
});

test('the dials after dark: the faces go dark, what is read on them shines green, and can be read at any hour', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const lum = c => {
        const v = c.match(/[\d.]+/g).map(Number);
        return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255;
      },
      // a word of a gauge against its enamel under the veil; a letter of the compass against its card
      word = document.querySelector('.gauge text'),
      letter = document.querySelector('#compass text'),
      read = () => {
        const v = +LUME.veils[0].getAttribute('opacity'),
          ink = lum(word.getAttribute('fill')),
          face = 0.89 * (1 - v);
        return { n: LUME.n, v, ink, gap: Math.abs(ink - face), letter: letter.getAttribute('fill') };
      },
      at = h => {
        CFG.fixedHour = h;
        step(0.05);
        return read();
      },
      o = { day: at(13), night: at(0), hours: [], worst: 0 };
    for (let h = 17; h <= 22; h += 0.05) {
      const q = at(h);
      o.hours.push(q.v);
      if (q.gap < 0.15) o.worst++;
    }
    o.brass = LUME.brass.map(e => e.style.filter);
    o.back = at(13);
    return o;
  });
  expect(r.day.v).toBe(0);
  expect(r.day.ink).toBeLessThan(0.15);
  expect(r.night.v).toBeGreaterThan(0.7);
  expect(r.night.ink).toBeGreaterThan(0.8);
  expect(r.night.letter).toBe('rgb(172,255,196)');
  // the dark comes by degrees, and there is hardly a moment when a word is lost on its face (steps of three minutes)
  for (let i = 1; i < r.hours.length; i++) expect(r.hours[i] - r.hours[i - 1]).toBeGreaterThanOrEqual(0);
  expect(Math.max(...r.hours.slice(1).map((v, i) => v - r.hours[i]))).toBeLessThan(0.12);
  expect(r.worst).toBeLessThanOrEqual(2);
  for (const f of r.brass) expect(f).toMatch(/^brightness/);
  expect(r.back).toEqual(r.day);
});

test('the catch card: what the haul was, for a while; its property', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = {},
      fish = () => {
        __t.sim(20);
        TRAWL.begin(null);
        while (TRAWL.phase !== 'tow') step(0.05);
        TRAWL.got = 0.9;
        TRAWL.shoal = { kind: FISH.kind('herring'), rich: 0.9 };
        TRAWL.go('haul');
        while (TRAWL.phase !== 'sort') step(0.05);
        step(0.05);
      };
    o.before = CARD.el.classList.contains('on');
    fish();
    o.on = CARD.el.classList.contains('on');
    o.head = CARD.el.querySelector('.no').textContent;
    o.rows = [...CARD.el.querySelectorAll('.row')].map(e => [
      e.querySelector('.nm').textContent,
      e.querySelector('.w').textContent,
      !!e.querySelector('canvas.fish'),
    ]);
    o.want = TRAWL.last.rows.slice(0, CARD.ROWS).map(q => q.kind.name);
    __t.sim(CARD.SHOW + 1);
    o.after = CARD.el.classList.contains('on');
    while (TRAWL.phase !== 'stowed') step(0.05);
    __t.props({ catchcard: false });
    fish();
    o.off = CARD.el.classList.contains('on');
    return o;
  });
  expect(r.before).toBe(false);
  expect(r.on).toBe(true);
  expect(r.head).toBe('HAUL 1');
  expect(r.rows.map(q => q[0])).toEqual(r.want);
  expect(r.rows[0][0]).toBe('Atlantic herring');
  for (const q of r.rows) {
    expect(q[1]).toMatch(/^\d+(\.\d)? k?g$/);
    expect(q[2]).toBe(true);
  }
  expect(r.after).toBe(false);
  expect(r.off).toBe(false);
});

test('no shader and no geometry is made after the start, whatever the gear does', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    // (he only steams while the land round the start is being built)
    TRAWL.rest = 1e9;
    __t.sim(20);
    __t.render();
    const M = renderer.info.memory,
      a = [M.programs, M.geometries],
      seen = new Set();
    for (let k = 0; k < 2; k++) {
      TRAWL.begin(null);
      while (TRAWL.phase !== 'stowed') {
        if (TRAWL.phase === 'tow' && TRAWL.t > 10) {
          TRAWL.got = 0.9;
          TRAWL.go('haul');
        }
        __t.sim(1);
        if (!seen.has(TRAWL.phase + k) || TRAWL.t % 12 < 1) __t.render();
        seen.add(TRAWL.phase + k);
      }
    }
    return { a, b: [M.programs, M.geometries], n: seen.size };
  });
  expect(r.n).toBe(16);
  expect(r.b[0]).toBe(r.a[0]);
  // (an island that came into range may be one more; the gear's own are all there from the start)
  expect(r.b[1]).toBeLessThanOrEqual(r.a[1] + 2);
});
