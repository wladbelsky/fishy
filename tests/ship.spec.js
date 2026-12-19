// The trawler: her model, how she floats and sails, who steers her, her wake and lamps, the scene moved under her.
const { test, expect } = require('./support/harness');

test('the model: built whole, within its budget, the same at every start; the showroom shows it', async ({ wp }) => {
  await wp.boot({ url: '/models.html', query: '?m=trawler' });
  const r = await wp.run(() => {
    const m = SHOW.model,
      again = TRAWLER.build();
    let bad = 0,
      n = 0,
      same = true;
    const meshes = [],
      twin = [];
    m.group.traverse(o => o.isMesh && meshes.push(o));
    again.group.traverse(o => o.isMesh && twin.push(o));
    meshes.forEach((o, i) => {
      const a = o.geometry.attributes.position.array,
        b = twin[i].geometry.attributes.position.array;
      n += a.length / 3;
      for (let k = 0; k < a.length; k++) {
        if (!Number.isFinite(a[k])) bad++;
        if (a[k] !== b[k]) same = false;
      }
      for (const v of o.geometry.attributes.normal.array) if (!Number.isFinite(v)) bad++;
    });
    const box = new THREE.Box3().setFromObject(m.group),
      kinds = m.lamps.map(l => l.k);
    SHOW.night = true;
    SHOW.light();
    __t.render();
    const night = __t.stats();
    SHOW.night = false;
    SHOW.light();
    return {
      tris: m.tris,
      bad,
      same,
      len: box.max.x - box.min.x,
      beam: box.max.z - box.min.z,
      keel: box.min.y,
      top: box.max.y,
      kinds,
      meshes: meshes.length,
      night: night.spread,
      day: __t.stats().spread,
      attrs: Math.max(...meshes.map(o => Object.keys(o.geometry.attributes).length)),
    };
  });
  expect(r.bad).toBe(0);
  expect(r.same).toBe(true);
  expect(r.tris).toBeGreaterThan(5000);
  expect(r.tris).toBeLessThan(40000);
  expect(r.meshes).toBeLessThanOrEqual(10); // (the body, and what moves: js/trawl.js)
  expect(r.len).toBeGreaterThan(26);
  expect(r.len).toBeLessThan(31);
  expect(r.beam).toBeGreaterThan(7);
  expect(r.beam).toBeLessThan(9.5);
  expect(r.keel).toBeLessThan(-2.5);
  expect(r.top).toBeGreaterThan(9);
  for (const k of ['port', 'stbd', 'mast', 'stern', 'flood', 'work']) expect(r.kinds).toContain(k);
  expect(r.attrs).toBeLessThanOrEqual(8);
  expect(r.day).toBeGreaterThan(30);
  expect(r.night).toBeGreaterThan(30); // her lamps and windows against the dark
});

test('the hull is a closed shape: full amidships, a point at the stem, wider at the rail than at the water forward', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const T = TRAWLER,
      out = {
        neg: 0,
        wide: [],
        flare: T.z(0.9, T.rail(0.9)) - T.z(0.9, 0),
        stem: T.z(1, 0),
        keel: T.z(0.4, -T.draft(0.4)),
      };
    for (let u = 0; u <= 1.0001; u += 0.05) {
      for (let y = -T.draft(u); y <= T.rail(u); y += 0.25) if (!(T.z(u, y) >= 0)) out.neg++;
      out.wide.push(T.z(u, 0.5));
    }
    const n = T.nrm(0.4, 1, 1),
      o = T.outline(22);
    out.n = n;
    out.loop = o.length;
    out.sym = Math.max(...o.map((p, i) => Math.abs(p[1] + o[o.length - 1 - i][1])));
    return out;
  });
  expect(r.neg).toBe(0);
  expect(Math.max(...r.wide)).toBeGreaterThan(3.4);
  expect(r.stem).toBeLessThan(0.1);
  expect(r.keel).toBeLessThan(0.01);
  expect(r.flare).toBeGreaterThan(0.5);
  expect(r.n[2]).toBeGreaterThan(0.9); // amidships her side faces straight out
  expect(r.sym).toBeLessThan(1e-9);
});

for (const cam of ['horizon', 'iso'])
  test(`she floats (${cam}'s sea): on its height, trimmed and heeled by it but never far, her deck dry`, async ({
    wp,
  }) => {
    await wp.boot({ query: `?hour=13&camera=${cam}` });
    const r = await wp.run(() => {
      HELM.leg = { x: SHIP.x + 4000, z: SHIP.z - 2500, thr: 1 };
      const o = { off: [], pitch: 0, roll: 0, wet: 0, bad: 0, dry: 9, v: 0 },
        p = new V3();
      for (let i = 0; i < 1800; i++) {
        step(0.05);
        const S = SHIP;
        if (![S.x, S.z, S.heave, S.pitch, S.roll, S.v, S.hdg].every(Number.isFinite)) o.bad++;
        o.off.push(waveH(S.x, S.z) - S.heave);
        o.pitch = Math.max(o.pitch, Math.abs(S.pitch));
        o.roll = Math.max(o.roll, Math.abs(S.roll));
        // the working deck's edge, each side amidships and at the stern: how far over the sea
        for (const [x, z] of [
          [-2, 3.3],
          [-2, -3.3],
          [-12, 3],
          [-12, -3],
        ]) {
          S.local(p.set(x, TRAWLER.DECK, z), p);
          o.dry = Math.min(o.dry, p.y - waveH(p.x, p.z));
        }
        o.v = S.v;
      }
      const m = o.off.reduce((a, b) => a + b, 0) / o.off.length;
      return { ...o, off: null, kind: WAVE.kind, mean: m, worst: Math.max(...o.off.map(v => Math.abs(v - m))) };
    }, null);
    expect(r.bad).toBe(0);
    expect(Math.abs(r.mean)).toBeLessThan(0.1); // she rides the sea's own height
    // late and past it, but with it (the isometric sea's waves are of her own length: she bridges them, and the sea
    // under her middle is not the sea she lies on)
    expect(r.worst).toBeLessThan(cam === 'iso' ? 1.7 : 0.9);
    expect(r.pitch).toBeGreaterThan(0.01);
    expect(r.pitch).toBeLessThan(0.2);
    expect(r.roll).toBeGreaterThan(0.01);
    expect(r.roll).toBeLessThan(0.3);
    expect(r.dry).toBeGreaterThan(0.2);
    expect(r.v).toBeGreaterThan(4.3); // and she has got up to her speed
    expect(r.v).toBeLessThanOrEqual(5.21);
    expect(r.kind).toBe(cam);
  });

test('she handles like a ship: she gathers way and carries it, turns in a circle of her own, heels out of it', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const S = SHIP,
      run = (sec, fn) => {
        for (let i = 0; i < sec * 20; i++) {
          fn && fn();
          step(0.05);
        }
      };
    // (the helm is held by hand: the skipper is told to stand by)
    const hold = (hdg, thr) => () => {
      HELM.leg = { x: S.x + Math.sin(hdg) * 3000, z: S.z - Math.cos(hdg) * 3000, thr };
    };
    S.hdg = S.want.hdg = 0;
    const o = {};
    run(3, hold(0, 1));
    o.v3 = S.v;
    run(40, hold(0, 1));
    o.vFull = S.v;
    // hard to starboard: a quarter turn
    const h0 = S.hdg;
    let t = 0,
      rmax = 0,
      heel = 0;
    while (Math.abs(angleWrap(S.hdg - h0)) < Math.PI / 2 && t < 120) {
      hold(S.hdg + 1.5, 1)();
      step(0.05);
      t += 0.05;
      rmax = Math.max(rmax, S.r);
      heel = Math.min(heel, S.roll);
    }
    o.quarter = t;
    o.rmax = rmax;
    o.heel = heel;
    o.vTurn = S.v;
    // the engine eased: she carries her way
    run(4, hold(S.hdg, 0));
    o.v4 = S.v;
    run(60, hold(S.hdg, 0));
    o.vEnd = S.v;
    return o;
  });
  expect(r.v3).toBeLessThan(2.2); // no leaping off
  expect(r.vFull).toBeGreaterThan(4.9);
  expect(r.quarter).toBeGreaterThan(10); // a quarter turn takes her a while
  expect(r.quarter).toBeLessThan(40);
  expect(r.rmax).toBeLessThan(0.135);
  expect(r.heel).toBeLessThan(-0.01); // to port, out of a turn to starboard
  expect(r.vTurn).toBeLessThan(r.vFull); // and the turn costs her speed
  expect(r.v4).toBeGreaterThan(2.5);
  expect(r.vEnd).toBeLessThan(0.3);
});

test('the view held still, the cursor steers: she heads for the point under it, a near point stops her', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13&camerafollow=0' });
  const r = await wp.run(() => {
    const S = SHIP,
      o = {},
      at = (fx, fy) => HELM.point(innerWidth * fx, innerHeight * fy);
    // far to the right of her and a little nearer the camera
    at(0.9, 0.75);
    const p = HELM.pick(HELM.px, HELM.py, new V3());
    o.onSea = p.onSea;
    const az = CAM.az;
    let moved = 0;
    // (most of a half circle to come round, at the half speed a point that near asks for)
    for (let i = 0; i < 1500; i++) {
      // (a mouse that keeps still is still a mouse: it is the skipper's only after 20 s)
      if (i % 100 === 0) at(0.9, 0.75);
      const x = S.x,
        z = S.z;
      step(0.05);
      moved += Math.hypot(S.x - x, S.z - z);
    }
    o.mode = HELM.mode;
    // (the view goes with her, so a still cursor is a stick: the point under it now)
    HELM.pick(HELM.px, HELM.py, p);
    o.err = Math.abs(angleWrap(S.hdg - Math.atan2(p.x - S.x, -(p.z - S.z))));
    o.moved = moved;
    o.az = CAM.az - az;
    // the camera followed: she is still near the middle of the frame
    const q = new V3(S.x, 0, S.z).project(CAM.view);
    o.ndc = [q.x, q.y];
    // under the cursor (the middle of the frame is where the camera looks: a little ahead of her): she stops
    const c = new V3(S.x, 0, S.z).project(CAM.view);
    for (let i = 0; i < 1200; i++) {
      if (i % 100 === 0) HELM.point(((c.x + 1) / 2) * innerWidth, ((1 - c.y) / 2) * innerHeight);
      step(0.05);
    }
    o.stopped = S.v;
    o.mode2 = HELM.mode;
    return o;
  });
  expect(r.onSea).toBe(true);
  expect(r.mode).toBe('cursor');
  expect(r.err).toBeLessThan(0.15);
  expect(r.moved).toBeGreaterThan(60);
  expect(r.az).toBe(0);
  expect(Math.abs(r.ndc[0])).toBeLessThan(0.35);
  expect(r.mode2).toBe('cursor');
  expect(r.stopped).toBeLessThan(0.8);
});

test('the view held still, a cursor above the horizon is a bearing: full ahead that way', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&camerafollow=0' });
  const r = await wp.run(() => {
    const S = SHIP;
    HELM.point(innerWidth * 0.3, innerHeight * 0.1);
    const p = HELM.pick(HELM.px, HELM.py, new V3()),
      want = Math.atan2(p.x, -p.z);
    for (let i = 0; i < 900; i++) {
      if (i % 100 === 0) HELM.point(innerWidth * 0.3, innerHeight * 0.1);
      step(0.05);
    }
    return { onSea: p.onSea, err: Math.abs(angleWrap(S.hdg - want)), v: S.v, thr: S.want.thr };
  });
  expect(r.onSea).toBe(false);
  expect(r.err).toBeLessThan(0.1);
  expect(r.thr).toBe(1);
  expect(r.v).toBeGreaterThan(4.5);
});

test('a click in the isometric view drops a marker she goes to whatever the mouse does after; reached, it is taken up', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13&camera=iso' });
  const r = await wp.run(() => {
    const S = SHIP,
      o = {};
    HELM.click(innerWidth * 0.15, innerHeight * 0.8);
    o.set = !!HELM.mark;
    const m = HELM.mark.clone();
    o.far = Math.hypot(m.x - S.x, m.z - S.z);
    // the mouse wanders off to the other side: she does not follow it
    let t = 0,
      near = 1e9,
      seen = false,
      modes = new Set();
    while (HELM.mark && t < 400) {
      if (Math.round(t * 20) % 60 === 0) HELM.point(innerWidth * 0.9, innerHeight * 0.6);
      step(0.05);
      t += 0.05;
      if (HELM.mark) modes.add(HELM.mode);
      seen = seen || HELM.buoy.visible;
      // (the scene may be moved under her on the way: the marker's place is asked afresh)
      if (HELM.mark) near = Math.min(near, Math.hypot(HELM.mark.x - S.x, HELM.mark.z - S.z));
    }
    o.t = t;
    o.near = near;
    o.seen = seen;
    o.modes = [...modes];
    o.gone = !HELM.mark && !HELM.buoy.visible;
    step(0.05);
    o.after = HELM.mode;
    return o;
  });
  expect(r.set).toBe(true);
  expect(r.far).toBeGreaterThan(40);
  expect(r.seen).toBe(true);
  expect(r.modes).toEqual(['mark']);
  expect(r.near).toBeLessThan(17);
  expect(r.t).toBeLessThan(399);
  expect(r.gone).toBe(true);
  expect(r.after).toBe('skipper'); // the mouse does not steer in this view: he has her again
});

test('the skipper: he has her when the mouse has been still 20 s or steering is off, and he keeps her sailing', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const S = SHIP,
      o = {};
    step(0.05);
    o.start = HELM.mode; // no mouse yet
    // (the view held still: the cursor steers)
    __t.props({ camerafollow: false });
    HELM.point(innerWidth * 0.8, innerHeight * 0.7);
    __t.sim(5);
    o.cursor = HELM.mode;
    __t.sim(HELM.IDLE);
    o.idle = HELM.mode;
    // steering by the mouse off: neither the cursor nor a click
    __t.props({ mousesteer: false });
    HELM.click(innerWidth * 0.2, innerHeight * 0.8);
    __t.sim(1);
    o.off = [HELM.mode, !!HELM.mark];
    // ten minutes of his watch
    let way = 0,
      bad = 0,
      far = 0;
    const world = () => [S.x + ORIGIN.x, S.z + ORIGIN.z],
      a = world();
    for (let i = 0; i < 12000; i++) {
      const x = S.x + ORIGIN.x,
        z = S.z + ORIGIN.z;
      step(0.05);
      way += Math.hypot(S.x + ORIGIN.x - x, S.z + ORIGIN.z - z);
      if (![S.x, S.z, S.heave, S.pitch, S.roll].every(Number.isFinite)) bad++;
      far = Math.max(far, Math.abs(S.x), Math.abs(S.z));
    }
    const b = world();
    o.way = way;
    o.bad = bad;
    o.far = far;
    o.made = Math.hypot(b[0] - a[0], b[1] - a[1]);
    o.track = WAKE.track.length;
    return o;
  });
  expect(r.start).toBe('skipper');
  expect(r.cursor).toBe('cursor');
  expect(r.idle).toBe('skipper');
  expect(r.off).toEqual(['skipper', false]);
  expect(r.bad).toBe(0);
  expect(r.way).toBeGreaterThan(1200); // she sails
  expect(r.way).toBeLessThan(5.3 * 600);
  expect(r.far).toBeLessThan(1536 + 96); // the scene never lets her far from its middle
  expect(r.track).toBeLessThanOrEqual(180);
});

test('the scene moved back under her: nothing of the picture changes, the sea keeps its waves and its grain', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=10' });
  const r = await wp.run(() => {
    const px = () => {
      __t.render();
      const cv = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }),
        g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(renderer.domElement, 0, 0, 320, 180);
      return g.getImageData(0, 0, 320, 180).data;
    };
    const diff = (a, b) => {
      let s = 0,
        worst = 0;
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        s += d;
        worst = Math.max(worst, d);
      }
      return [s / (a.length / 4) / 3, worst / 3];
    };
    const S = SHIP,
      o = {};
    HELM.leg = { x: S.x + 5000, z: S.z - 3000, thr: 1 };
    __t.sim(30);
    step(0);
    const A = px(),
      A2 = px();
    o.noise = diff(A, A2); // the same frame twice
    const h = waveH(S.x + 20, S.z - 9),
      w = [S.x + ORIGIN.x, S.z + ORIGIN.z],
      tr = WAKE.track[5],
      trw = [tr.sx + ORIGIN.x, tr.sz + ORIGIN.z],
      lg = [HELM.leg.x + ORIGIN.x, HELM.leg.z + ORIGIN.z];
    // the scene is moved as if she had sailed far: by hand, a long way and not a round number of anything
    S.x += 96 * 371;
    S.z -= 96 * 1203;
    HELM.leg.x += 96 * 371;
    HELM.leg.z -= 96 * 1203;
    LIFE.rebase(-96 * 371, 96 * 1203);
    for (const p of WAKE.track) {
      p.sx += 96 * 371;
      p.bx += 96 * 371;
      p.sz -= 96 * 1203;
      p.bz -= 96 * 1203;
    }
    CAM.tgt.x += 96 * 371;
    CAM.tgt.z -= 96 * 1203;
    ORIGIN.x -= 96 * 371;
    ORIGIN.z += 96 * 1203;
    WAVE.rebase(-96 * 371, 96 * 1203);
    WATER.rebase(0, 0);
    // … which leaves her far from the scene's middle: the next step brings the scene back under her
    step(0);
    o.at = [S.x, S.z];
    o.origin = [ORIGIN.x, ORIGIN.z];
    o.world = Math.hypot(S.x + ORIGIN.x - w[0], S.z + ORIGIN.z - w[1]);
    o.h = Math.abs(waveH(S.x + 20, S.z - 9) - h);
    o.track = Math.hypot(tr.sx + ORIGIN.x - trw[0], tr.sz + ORIGIN.z - trw[1]);
    o.leg = Math.hypot(HELM.leg.x + ORIGIN.x - lg[0], HELM.leg.z + ORIGIN.z - lg[1]);
    o.pic = diff(A, px());
    return o;
  });
  expect(Math.abs(r.at[0])).toBeLessThanOrEqual(48);
  expect(Math.abs(r.at[1])).toBeLessThanOrEqual(48);
  expect(r.origin[0] % 96).toBe(0);
  expect(r.world).toBeLessThan(1e-6);
  expect(r.track).toBeLessThan(1e-6);
  expect(r.leg).toBeLessThan(1e-6);
  expect(r.h).toBeLessThan(1e-3);
  // the picture: the same to the eye (a float's last bits move a pixel's lace here and there)
  expect(r.pic[0]).toBeLessThan(r.noise[0] + 1.2);
});

test('her wake: a track kept behind her, foam astern in the picture, nothing where she has not been', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=10&camera=iso&zoom=60' });
  const r = await wp.run(() => {
    const S = SHIP,
      o = {};
    HELM.leg = { x: S.x + 5000, z: S.z, thr: 1 };
    __t.sim(60);
    const tr = WAKE.track;
    o.n = tr.length;
    o.gap = Math.max(...tr.slice(2).map((p, i) => Math.hypot(p.sx - tr[i + 1].sx, p.sz - tr[i + 1].sz)));
    o.astern = tr[tr.length - 1].sx < S.x - 100;
    // the picture: how white the sea is at a place (the mean of a few pixels round it)
    __t.render();
    const cv = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }),
      g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(renderer.domElement, 0, 0, innerWidth, innerHeight);
    const white = (x, z) => {
      const q = new V3(x, 0, z).project(CAM.view),
        d = g.getImageData(((q.x + 1) / 2) * innerWidth - 4, ((1 - q.y) / 2) * innerHeight - 4, 9, 9).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += Math.min(d[i], d[i + 1], d[i + 2]);
      return s / (d.length / 4);
    };
    // astern, in her track, against the same distances off to the side of it
    const f = S.fwd;
    o.wake = [22, 30, 38].map(d => white(S.x - f.x * d, S.z - f.z * d));
    o.side = [22, 30, 38].flatMap(d => [-60, 60].map(k => white(S.x - f.x * d - f.z * k, S.z - f.z * d + f.x * k)));
    return o;
  });
  expect(r.n).toBeGreaterThan(60);
  expect(r.n).toBeLessThanOrEqual(180);
  expect(r.gap).toBeLessThan(4);
  expect(r.astern).toBe(true);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  expect(mean(r.wake)).toBeGreaterThan(mean(r.side) + 25);
});

test('her lamps: dark by day, lit from dusk — glows, windows, the deck and the water round her', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&zoom=200' });
  const r = await wp.run(() => {
    const o = {},
      bright = () => {
        __t.render();
        const cv = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }),
          g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(renderer.domElement, 0, 0, 320, 180);
        const d = g.getImageData(110, 60, 100, 80).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150) n++;
        return n;
      };
    HELM.leg = { x: SHIP.x, z: SHIP.z, thr: 0, until: 1e9 };
    __t.sim(3);
    o.day = [SHIP.lights, FX.glow.mesh.visible];
    CFG.fixedHour = 23;
    __t.sim(6);
    o.night = [SHIP.lights, FX.glow.mesh.visible, FX.glow.k];
    o.lit = bright();
    o.water = WATER.U.shipLight.value.r;
    SHIP.model.U.lights.value = 0;
    FX.glow.mesh.visible = false;
    WATER.U.shipLight.value.setScalar(0);
    o.unlit = bright();
    return o;
  });
  expect(r.day[0]).toBeLessThan(0.01);
  expect(r.day[1]).toBe(false);
  expect(r.night[0]).toBeGreaterThan(0.98);
  expect(r.night[1]).toBe(true);
  expect(r.night[2]).toBeGreaterThanOrEqual(8);
  expect(r.water).toBeGreaterThan(0.5);
  expect(r.lit).toBeGreaterThan(r.unlit + 20);
});

test('a bow coming down into a sea throws spray; none while she lies stopped; the pool never grows', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const o = {};
    HELM.leg = { x: SHIP.x, z: SHIP.z, thr: 0, until: 1e9 };
    __t.sim(20);
    o.still = FX.spray.live;
    HELM.leg = { x: SHIP.x + 9000, z: SHIP.z + 9000, thr: 1 };
    let most = 0,
      slams = 0,
      was = 0;
    for (let i = 0; i < 3600; i++) {
      step(0.05);
      most = Math.max(most, FX.spray.live);
      if (SHIP.slamT > was) slams++;
      was = SHIP.slamT;
    }
    o.most = most;
    o.slams = slams;
    o.cap = FX.spray.n;
    return o;
  });
  expect(r.still).toBe(0);
  expect(r.most).toBeGreaterThan(3);
  expect(r.most).toBeLessThanOrEqual(r.cap);
  expect(r.slams).toBeGreaterThan(0); // in three minutes of steaming into it she comes down hard at least once
  expect(r.slams).toBeLessThan(120);
});

test('the mouse itself: it steers in the view from astern, a click drops the marker in the isometric one; a point is picked truly', async ({
  wp,
}) => {
  for (const cam of ['horizon', 'iso']) {
    await wp.boot({ query: `?hour=13&camera=${cam}&camerafollow=0` });
    await wp.sim(0.5);
    const vp = wp.page.viewportSize();
    await wp.page.mouse.move(vp.width * 0.7, vp.height * 0.8);
    await wp.sim(0.5);
    const a = await wp.run(() => {
      // the point picked under a pixel is that pixel's (both cameras: the isometric one is orthographic by its matrix)
      const p = HELM.pick(HELM.px, HELM.py, new V3()),
        q = p.clone().project(CAM.view);
      return {
        mode: HELM.mode,
        at: [HELM.px, HELM.py],
        onSea: p.onSea,
        back: [((q.x + 1) / 2) * innerWidth - HELM.px, ((1 - q.y) / 2) * innerHeight - HELM.py],
        want: [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight],
      };
    });
    expect(a.mode).toBe(cam === 'iso' ? 'skipper' : 'cursor');
    expect(a.at).toEqual([vp.width * 0.7, vp.height * 0.8]);
    expect(a.onSea).toBe(true);
    expect(Math.hypot(...a.back)).toBeLessThan(0.5);
    await wp.page.mouse.click(vp.width * 0.3, vp.height * 0.75);
    await wp.sim(0.5);
    const b = await wp.run(() => {
      const q = HELM.mark && HELM.mark.clone().project(CAM.view);
      return {
        mode: HELM.mode,
        seen: HELM.buoy.visible,
        px: q && [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight],
      };
    });
    expect(b.mode).toBe(cam === 'iso' ? 'mark' : 'cursor');
    expect(b.seen).toBe(cam === 'iso');
    if (cam !== 'iso') continue;
    // (half a second on the camera has followed her a little: the marker is still about where the click was)
    expect(Math.hypot(b.px[0] - vp.width * 0.3, b.px[1] - vp.height * 0.75)).toBeLessThan(40);
  }
});

test('the view follows her: it swings after her heading from off her quarter, late; the mouse is a wheel', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const S = SHIP,
      o = {},
      off = () => angleWrap(CAM.az * DEG - S.hdg);
    o.follows = [CAM.follows(), CAM.turns()];
    o.start = off();
    // the mouse over the sea, right of the middle: it steers
    for (let i = 0; i < 100; i++) {
      HELM.point(innerWidth * (0.6 + 0.002 * i), innerHeight * 0.7);
      step(0.05);
    }
    o.mode = HELM.mode;
    // a course well round to starboard: the view comes after her, behind her in the turn
    HUD.click(0.3, 0.1);
    step(0.05);
    o.ordered = HELM.mode;
    let lag = 0,
      rate = 0,
      was = CAM.az;
    for (let i = 0; i < 1600; i++) {
      step(0.05);
      if (Math.abs(S.r) > 0.05) lag = Math.max(lag, CAM.QUARTER * DEG - off());
      rate = Math.max(rate, Math.abs(angleWrap((CAM.az - was) * DEG)) / 0.05);
      was = CAM.az;
    }
    o.lag = lag;
    o.rate = rate;
    o.settled = off();
    o.onCourse = Math.abs(angleWrap(S.hdg - HELM.crs.hdg));
    // she is in the frame all the while, and the sea ahead of her
    const q = new V3(S.x, 0, S.z).project(CAM.view);
    o.ndc = [q.x, q.y];
    // the property off: the view goes back to the south and stays, and the cursor steers
    __t.props({ camerafollow: false });
    HELM.release();
    __t.sim(30);
    o.south = Math.abs(angleWrap((CAM.az - 180) * DEG));
    o.turns = CAM.turns();
    HELM.point(innerWidth * 0.8, innerHeight * 0.7);
    __t.sim(1);
    o.cursor = HELM.mode;
    // the isometric view never turns, and the cursor does not steer there
    __t.props({ camerafollow: true, camera: 'iso' });
    HELM.point(innerWidth * 0.8, innerHeight * 0.7);
    __t.sim(1);
    o.iso = [CAM.turns(), HELM.mode];
    return o;
  });
  expect(r.follows).toEqual([true, true]);
  expect(Math.abs(r.start - 24 * (Math.PI / 180))).toBeLessThan(0.02);
  expect(r.mode).toBe('cursor');
  expect(r.ordered).toBe('course');
  expect(r.lag).toBeGreaterThan(0.1); // behind her in the turn
  expect(r.lag).toBeLessThan(0.9);
  expect(r.rate).toBeLessThan(0.2); // rad/s: it never whips round
  expect(Math.abs(r.settled - 24 * (Math.PI / 180))).toBeLessThan(0.05);
  expect(r.onCourse).toBeLessThan(0.05);
  expect(Math.abs(r.ndc[0])).toBeLessThan(0.3);
  expect(r.south).toBeLessThan(0.03);
  expect(r.turns).toBe(false);
  expect(r.cursor).toBe('cursor');
  expect(r.iso).toEqual([false, 'skipper']);
});

test('the mouse as a wheel: the middle keeps her heading, a side turns her that way, the harder the further', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=13' });
  const r = await wp.run(() => {
    const S = SHIP,
      o = {},
      // (a hand on a mouse: it never keeps quite still)
      hold = (x, sec) => {
        const h = S.hdg;
        let way = 0,
          was = S.hdg;
        for (let i = 0; i < sec * 20; i++) {
          if (i % 100 === 0) HELM.point(innerWidth * x, innerHeight * 0.6);
          step(0.05);
          way += angleWrap(S.hdg - was);
          was = S.hdg;
        }
        return way;
      };
    hold(0.5, 30);
    o.middle = hold(0.52, 60);
    o.mode = [HELM.mode, HUD.l2.textContent];
    o.right = hold(0.95, 30);
    hold(0.5, 25);
    o.after = hold(0.5, 40);
    o.little = hold(0.64, 30);
    hold(0.5, 25);
    o.left = hold(0.05, 30);
    // the mouse left alone: the skipper's again
    __t.sim(HELM.IDLE + 1);
    o.idle = HELM.mode;
    // a marker belongs to the isometric view: gone with it
    __t.props({ camera: 'iso' });
    HELM.click(innerWidth * 0.8, innerHeight * 0.4);
    __t.sim(0.5);
    o.iso = [HELM.mode, HELM.buoy.visible];
    __t.props({ camera: 'horizon' });
    __t.sim(0.5);
    o.back = [!!HELM.mark, HELM.buoy.visible];
    return o;
  });
  expect(Math.abs(r.middle)).toBeLessThan(0.05);
  expect(r.mode).toEqual(['cursor', 'STEERED BY THE MOUSE']);
  expect(r.right).toBeGreaterThan(1.5);
  expect(r.left).toBeLessThan(-1.5);
  expect(Math.abs(r.after)).toBeLessThan(0.05); // she steadies on the heading she has come to
  expect(r.little).toBeGreaterThan(0.1);
  expect(r.little).toBeLessThan(r.right * 0.6);
  expect(r.idle).toBe('skipper');
  expect(r.iso).toEqual(['mark', true]);
  expect(r.back).toEqual([false, false]);
});

test('in a browser the view always follows: the switch is Wallpaper Engine’s, and the drawer does not show it', async ({
  wp,
}) => {
  await wp.boot({ we: false, query: '?hour=13&camerafollow=0' });
  const r = await wp.run(() => ({
    we: CFG.we,
    cfg: CFG.camFollow,
    follows: CAM.follows(),
    row: !!document.querySelector('#drawer [data-key="camerafollow"]'),
    other: !!document.querySelector('#drawer [data-key="compass"]'),
  }));
  expect(r.we).toBe(false);
  expect(r.cfg).toBe(false); // even asked for
  expect(r.follows).toBe(true);
  expect(r.row).toBe(false);
  expect(r.other).toBe(true);
});

test('the compass: the view from above — a click on the card is a course, on the ship in its middle a release', async ({
  wp,
}) => {
  for (const cam of ['horizon', 'iso']) {
    await wp.boot({ query: `?hour=13&camera=${cam}` });
    await wp.sim(1);
    const box = await wp.page.locator('#compass svg').boundingBox();
    // straight to the right of its middle: a quarter turn to the right of where the view looks
    await wp.page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.5);
    const a = await wp.run(() => {
      step(0.05);
      return {
        mode: HELM.mode,
        off: angleWrap(HELM.crs.hdg - HUD.viewAz() * DEG),
        bug: HUD.bug.getAttribute('visibility'),
        text: HUD.l2.textContent,
        want: SHIP.want.thr,
      };
    });
    expect(a.mode).toBe('course');
    expect(Math.abs(a.off - Math.PI / 2)).toBeLessThan(0.06);
    expect(a.bug).toBe('visible');
    expect(a.text).toMatch(/^COURSE \d{3}°$/);
    expect(a.want).toBe(1);
    // a marker (the isometric view's) outranks nothing but replaces it: a click on the sea, and the course is gone; the
    // other view has none, and a course is held whatever the mouse does
    const vp = wp.page.viewportSize();
    await wp.page.mouse.click(vp.width * 0.6, vp.height * 0.7);
    const b = await wp.run(() => {
      step(0.05);
      return [HELM.mode, !!HELM.crs, HUD.flag.getAttribute('visibility'), HUD.l2.textContent];
    });
    if (cam === 'iso') {
      expect(b.slice(0, 3)).toEqual(['mark', false, 'visible']);
      expect(b[3]).toMatch(/^TO THE MARKER · \d+ m$/);
    } else expect(b.slice(0, 3)).toEqual(['course', true, 'hidden']);
    // the ship in the middle: nothing is ordered any more
    await wp.page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    const c = await wp.run(() => {
      step(0.05);
      return [HELM.mode, !!HELM.mark, !!HELM.crs, HUD.l2.textContent, HUD.l1.textContent];
    });
    expect(c.slice(0, 4)).toEqual(['skipper', false, false, 'THE SKIPPER HAS HER']);
    expect(c[4]).toMatch(/^\d{3}° [NESW]{1,3}  ·  \d+\.\d kn$/);
  }
  // a course is not held for ever, and the property hides the compass
  const d = await wp.run(() => {
    HELM.setCourse(1);
    __t.sim(HELM.COURSE_HOLD + 1);
    const o = [HELM.mode];
    __t.props({ compass: false });
    step(0.05);
    o.push(getComputedStyle(document.getElementById('compass')).display);
    __t.props({ mousesteer: false });
    HELM.setCourse(1);
    step(0.05);
    o.push(HELM.mode);
    return o;
  });
  expect(d).toEqual(['skipper', 'none', 'skipper']);
});
