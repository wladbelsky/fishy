// The sea and the sky of stage 1: the waves as one table for JavaScript and the shader, foam, the sun's and the moon's
// arcs, the moon's phase, clouds
const { test, expect } = require('./support/harness');

for (const cam of ['horizon', 'iso'])
  test(`the waves (${cam}'s table): bounded, level on average, smooth in time; a normal is a normal`, async ({
    wp,
  }) => {
    await wp.boot({ query: `?hour=13&camera=${cam}` });
    await wp.sim(3);
    const r = await wp.run(() => {
      const top = WAVE.comps.slice(0, WAVE.GEO).reduce((a, c) => a + c.A, 0) * WAVE.amp;
      let hi = 0,
        sum = 0,
        n = 0,
        bad = 0;
      const o = {};
      for (let x = -120; x <= 120; x += 7)
        for (let z = -120; z <= 120; z += 7) {
          const h = waveH(x, z);
          hi = Math.max(hi, Math.abs(h));
          sum += h;
          n++;
          waveAt(x, z, o);
          if (Math.abs(Math.hypot(o.nx, o.ny, o.nz) - 1) > 1e-6 || o.ny < 0.5) bad++;
        }
      // a twentieth of a second on, the sea has hardly moved
      const a = waveH(10, -30);
      step(0.05);
      const b = waveH(10, -30);
      return {
        top,
        hi,
        mean: sum / n,
        bad,
        jump: Math.abs(b - a),
        comps: WAVE.comps.length,
        geo: WAVE.GEO,
        kind: WAVE.kind,
        same: WAVE.comps === WAVE.sets[WAVE.kind] && WAVE.ph === WAVE.phs[WAVE.kind],
        seen: Object.keys(WATER.meshes).filter(k => WATER.meshes[k].visible),
      };
    });
    // the view's own table, for what floats and for what is drawn
    expect(r.kind).toBe(cam);
    expect(r.same).toBe(true);
    expect(r.seen).toEqual([cam]);
    expect(r.hi).toBeGreaterThan(r.top * 0.4); // waves there are
    expect(r.hi).toBeLessThanOrEqual(r.top + 1e-9);
    expect(Math.abs(r.mean)).toBeLessThan(r.top * 0.12);
    expect(r.bad).toBe(0);
    expect(r.jump).toBeLessThan(0.15);
    expect(r.geo).toBeLessThan(r.comps); // the short ones only shade
  });
test('what floats rides the sea the shader draws: the helm’s marker is on the surface, leaning with it', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13&camera=iso' });
  const r = await wp.run(() => {
    HELM.mark = new V3(SHIP.x + 400, 0, SHIP.z + 300);
    const out = [];
    let lean = 0;
    for (let i = 0; i < 40; i++) {
      step(0.25);
      const b = HELM.buoy;
      out.push(Math.abs(b.position.y - waveH(HELM.mark.x, HELM.mark.z)));
      lean = Math.max(lean, b.up.clone().applyQuaternion(b.quaternion).angleTo(b.up));
    }
    return { off: Math.max(...out), lean, seen: HELM.buoy.visible };
  });
  expect(r.seen).toBe(true);
  expect(r.off).toBeLessThan(1e-6);
  expect(r.lean).toBeGreaterThan(0.02); // it leans
  expect(r.lean).toBeLessThan(0.6); // and does not capsize
});
/* the floating origin of stage 2 moves the world under the ship: the sea must not notice */
test('moving the world keeps the sea as it is', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  await wp.sim(2);
  const worst = await wp.run(() => {
    const at = [
        [0, 0],
        [31, -12],
        [-70, 44],
      ],
      before = at.map(([x, z]) => waveH(x, z)),
      dx = 4096,
      dz = -2048;
    WAVE.rebase(dx, dz);
    WAVE.cx -= dx;
    WAVE.cz -= dz;
    return Math.max(...at.map(([x, z], i) => Math.abs(waveH(x - dx, z - dz) - before[i])));
  });
  expect(worst).toBeLessThan(1e-6);
});
test('the bass lifts the swell from a floor that is a sea already', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  await wp.sim(10);
  const quiet = await wp.run(() => WATER.amp);
  expect(quiet).toBeGreaterThan(0.75);
  await wp.sim(12, 'bass');
  const loud = await wp.run(() => WATER.amp);
  expect(loud).toBeGreaterThan(quiet * 1.3);
  expect(loud).toBeLessThan(2.3);
  await wp.sim(20);
  expect(await wp.run(() => WATER.amp)).toBeLessThan(loud * 0.85); // and it settles again
});
test('the sea moves, and it breaks into foam by day in both views', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&camera=iso' });
  const r = await wp.run(() => {
    const grab = () => {
      __t.render();
      const cv = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }),
        g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(renderer.domElement, 0, 0, 320, 180);
      return g.getImageData(0, 0, 320, 180).data;
    };
    const white = d => {
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 190 && d[i + 1] > 190 && d[i + 2] > 190) n++;
      return n / (d.length / 4);
    };
    const a = grab();
    __t.sim(1.5);
    const b = grab();
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]);
    __t.props({ camera: 'horizon' });
    __t.sim(0.1);
    const h = grab();
    return { iso: white(a), moved: diff / (a.length / 4), horizon: white(h.subarray(h.length * 0.45)) };
  });
  expect(r.iso).toBeGreaterThan(0.004);
  expect(r.iso).toBeLessThan(0.2);
  expect(r.horizon).toBeGreaterThan(0.002);
  expect(r.moved).toBeGreaterThan(3);
});

/* the sun and the moon ride low arcs across the south, so that the horizon view has them in its frame while they are
   up: the promise of js/sky.js */
test('the sun by day and the moon by night are in the horizon view’s frame, and the light is theirs', async ({
  wp,
}) => {
  // (the view held still, looking south: what the arcs are staged for)
  await wp.boot({ query: '?hour=13&camerafollow=0' });
  const r = await wp.run(() => {
    const out = { sunOut: [], moonOut: [], low: [], both: 0, dark: 0 },
      v = new V3();
    for (let h = 0; h < 24; h += 0.25) {
      CFG.fixedHour = h;
      step(0.05);
      const seen = d => {
        v.copy(d).multiplyScalar(1000).add(CAM.persp.position).project(CAM.persp);
        return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1;
      };
      if (SKYB.sun.vis > 0.9 && !seen(SKY.sunDir)) out.sunOut.push(h);
      if (SKYB.moon.vis > 0.9 && !seen(SKY.moonDir)) out.moonOut.push(h);
      if (SKY.light.y < 0.029) out.low.push(h);
      if (SKYB.sun.vis > 0.5 && SKYB.moon.vis > 0.5) out.both++;
      if (SKY.lightK < 0.01) out.dark++;
      // the light on the scene is the body that is up
      if (SKY.light.distanceTo(SKY.moonlit ? SKY.moonDir : SKY.sunDir) > 0.05 && SKY.light.y > 0.04) out.low.push(-h);
    }
    return out;
  });
  expect(r.sunOut).toEqual([]);
  expect(r.moonOut).toEqual([]);
  expect(r.low).toEqual([]);
  expect(r.both).toBeLessThanOrEqual(2); // at dawn and dusk both are in the sky for a moment, on opposite sides
  expect(r.dark).toBeLessThan(4); // (quarters of an hour at the handover)
});
test('the moon’s phase is the date’s', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => ({
    // the new moon of the eclipse of 8 April 2024, the full moon of 23 April, the full moon of 24 June 2021
    new24: moonPhase(Date.UTC(2024, 3, 8, 18, 21)),
    full24: moonPhase(Date.UTC(2024, 3, 23, 23, 49)),
    full21: moonPhase(Date.UTC(2021, 5, 24, 18, 40)),
    now: SKY.phase,
  }));
  expect(Math.min(r.new24, 1 - r.new24)).toBeLessThan(0.02);
  expect(Math.abs(r.full24 - 0.5)).toBeLessThan(0.02);
  expect(Math.abs(r.full21 - 0.5)).toBeLessThan(0.02);
  expect(r.now).toBeCloseTo(await wp.run(() => moonPhase(Date.now())), 6);
});
test('clouds: the property sets how much sky they take, none at all at 0', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    __t.sim(30);
    const usual = SKY.cover;
    __t.props({ clouds: 0 });
    __t.sim(60);
    const none = SKY.cover;
    __t.props({ clouds: 200 });
    __t.sim(60);
    return { usual, none, many: SKY.cover };
  });
  expect(r.usual).toBeGreaterThan(0.2);
  expect(r.none).toBeLessThan(0.01);
  expect(r.many).toBeGreaterThan(r.usual * 1.5);
  expect(r.many).toBeLessThanOrEqual(0.92);
});
test('the generated textures are the same at every start', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const sum = a => a.reduce((s, v, i) => (s + v * ((i % 251) + 1)) % 1e9, 0);
    const a = tileNoise(64, 11, 4, 4),
      b = tileNoise(64, 11, 4, 4),
      c = tileNoise(64, 12, 4, 4);
    // it tiles: the last column runs into the first as smoothly as any two neighbours
    let seam = 0,
      inside = 0;
    for (let y = 0; y < 64; y++) {
      seam = Math.max(seam, Math.abs(a[y * 64 + 63] - a[y * 64]));
      inside = Math.max(inside, Math.abs(a[y * 64 + 31] - a[y * 64 + 32]));
    }
    return { same: sum(a) === sum(b), other: sum(a) !== sum(c), seam, inside, size: TEX.noise.image.width };
  });
  expect(r.same).toBe(true);
  expect(r.other).toBe(true);
  expect(r.seam).toBeLessThan(r.inside * 3 + 0.02);
  expect(r.size).toBe(256);
});

test('a sea a view: the table changes with the camera at once, whole — what floats and what is drawn; both run on', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  await wp.sim(2);
  const r = await wp.run(async () => {
    const o = {},
      seen = () => Object.keys(WATER.meshes).filter(k => WATER.meshes[k].visible),
      ph = k => WAVE.phs[k].slice();
    o.tables = Object.keys(WAVE.TABLES);
    o.count = [WAVE.sets.horizon.length, WAVE.sets.iso.length];
    // their bearings spread to both sides of where the sea runs
    const off = WAVE.TABLES.iso.rows.map(r => r[2]);
    o.sides = [Math.min(...off), Math.max(...off)];
    // drawn from a seed: the same table at every start
    o.again = JSON.stringify(WAVE.gen(WAVE.ISO)) === JSON.stringify(WAVE.TABLES.iso);
    // the isometric sea is shorter: waves of the ship's own size
    o.long = [WAVE.sets.horizon[0].L, WAVE.sets.iso[0].L];
    o.before = [WAVE.kind, seen()];
    const hH = waveH(SHIP.x + 30, SHIP.z + 10),
      a = [ph('horizon'), ph('iso')];
    // a frame drawn straight after the property, with no step between: the view's sea already
    __t.props({ camera: 'iso' });
    await __t.render();
    o.after = [WAVE.kind, seen(), WATER.U.ph[0].value.x === WAVE.phs.iso[0]];
    o.differs = Math.abs(waveH(SHIP.x + 30, SHIP.z + 10) - hH) > 1e-3;
    __t.sim(5);
    const b = [ph('horizon'), ph('iso')];
    // both tables' phases went on: back in the other view, its sea is where it would have been
    o.ran = [a[0][0] !== b[0][0], a[1][0] !== b[1][0]];
    o.afloat = Math.abs(waveH(SHIP.x, SHIP.z) - SHIP.heave) < 1.2;
    __t.props({ camera: 'horizon' });
    step(0.05);
    o.back = [WAVE.kind, seen()];
    return o;
  });
  expect(r.tables).toEqual(['horizon', 'iso']);
  expect(r.count[0]).toBe(7);
  // (many of them, to both sides of the sea's way: the same shapes do not come again)
  expect(r.count[1]).toBeGreaterThanOrEqual(12);
  expect(r.count[1]).toBeLessThanOrEqual(16);
  expect(r.sides[0]).toBeLessThan(-0.3);
  expect(r.sides[1]).toBeGreaterThan(0.3);
  expect(r.again).toBe(true);
  expect(r.long[1]).toBeLessThan(r.long[0] * 0.7);
  expect(r.before).toEqual(['horizon', ['horizon']]);
  expect(r.after).toEqual(['iso', ['iso'], true]);
  expect(r.differs).toBe(true);
  expect(r.ran).toEqual([true, true]);
  expect(r.afloat).toBe(true);
  expect(r.back).toEqual(['horizon', ['horizon']]);
});

test('the horizon is no line: the sea and the sky melt into one mist, by day, at dusk and by night', async ({ wp }) => {
  // (looking east, over open sea: no island, no light's path)
  await wp.boot({ query: '?hour=13&az=90&clouds=0' });
  const r = await wp.run(() => {
    const cv = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }),
      g = cv.getContext('2d', { willReadFrequently: true }),
      // the largest step between a row and the one under it, about the horizon (each row's mean over the frame)
      step2 = () => {
        __t.render();
        g.drawImage(renderer.domElement, 0, 0, innerWidth, innerHeight);
        const q = new V3(CAM.persp.position.x + 1e6, 0, CAM.persp.position.z).project(CAM.persp),
          y0 = Math.round(((1 - q.y) / 2) * innerHeight),
          rows = [];
        for (let y = y0 - 8; y < y0 + 8; y++) {
          const d = g.getImageData(0, y, innerWidth, 1).data;
          let s = 0;
          for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
          rows.push(s / (d.length / 4));
        }
        return Math.max(...rows.slice(1).map((v, i) => Math.abs(v - rows[i])));
      },
      out = [];
    for (const h of [13, 19, 23]) {
      CFG.fixedHour = h;
      __t.sim(0.5);
      const soft = step2();
      SKY.U.mist.value = 0.05;
      out.push([soft, step2()]);
    }
    return out;
  });
  // (of 255: no row differs from the next by more than the eye takes for a slope)
  for (const [soft, bare] of r) {
    expect(soft).toBeLessThan(4);
    expect(soft).toBeLessThanOrEqual(bare + 0.5);
  }
  expect(Math.max(...r.map(([, bare]) => bare))).toBeGreaterThan(Math.max(...r.map(([soft]) => soft)) * 1.5);
});
