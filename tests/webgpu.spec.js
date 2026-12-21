// The WebGPU backend, which is what Wallpaper Engine draws with (the rest of the suite runs on the WebGL 2 fallback).
// Runs in the headed `webgpu` project, under xvfb.
const { test, expect } = require('./support/harness');

for (const cam of ['horizon', 'iso'])
  test('WebGPU draws the scene: ' + cam, async ({ wp }) => {
    await wp.boot({ gl: 'webgpu', query: `?hour=13&camera=${cam}` });
    expect(await wp.run(() => [GPU.webgpu, !!renderer.backend.device])).toEqual([true, true]);
    await wp.sim(1);
    const s = await wp.run(() => __t.stats());
    expect(s.spread).toBeGreaterThan(20);
    expect(s.mean[2]).toBeGreaterThan(60);
  });
/* on WebGPU a pipeline made after the warm-up is a blocking createRenderPipeline: everything is made under the splash */
test('WebGPU: no render pipeline is made after the start', async ({ wp }) => {
  await wp.boot({ gl: 'webgpu', query: '?hour=13' });
  const before = await wp.run(() => {
    __t.render();
    return window.__pipes;
  });
  expect(before).toBeGreaterThan(2);
  const after = await wp.run(() => {
    for (const h of [20, 1, 6]) {
      CFG.fixedHour = h;
      __t.sim(0.5);
      __t.render();
    }
    __t.props({ camera: 'iso' });
    __t.sim(0.5);
    __t.render();
    __t.props({ camera: 'horizon', zoom: 150 });
    __t.sim(0.5);
    __t.render();
    // the ship under way: spray, her wake; a marker dropped; her lamps at night; the scene moved under her
    CFG.fixedHour = 13;
    __t.props({ camera: 'iso' });
    HELM.click(innerWidth * 0.8, innerHeight * 0.7);
    for (let i = 0; i < 6; i++) {
      __t.sim(5);
      __t.render();
      if (i === 2) __t.props({ camera: 'horizon' });
    }
    // the trawl, every phase of it: the net, the doors, the bag, the catch, the crew, the gulls
    TRAWL.begin(null);
    for (let was = ''; TRAWL.phase !== 'stowed';) {
      if (TRAWL.phase === 'tow') {
        TRAWL.got = 0.9;
        TRAWL.go('haul');
      }
      __t.sim(2);
      if (TRAWL.phase !== was || TRAWL.phase === 'haul') __t.render();
      was = TRAWL.phase;
    }
    LIFE.leap(SHIP.x + 10, SHIP.z, FISH.KINDS[0]);
    __t.sim(0.2);
    __t.render();
    SHIP.burst(20, 4);
    CFG.fixedHour = 23;
    __t.sim(3);
    __t.render();
    SHIP.x += 2000;
    __t.sim(0.5);
    __t.render();
    // the world: an island built as it comes in range, the ice (bergs, floes), the beams at night, ships passing
    jumpTo(-14500, -12300);
    __t.sim(2);
    __t.render();
    __t.props({ camera: 'iso' });
    __t.sim(1);
    __t.render();
    __t.props({ camera: 'horizon' });
    jumpTo(-900, 1900);
    for (const s of TRAFFIC.ships) {
      TRAFFIC.launch(s);
      s.x += Math.sin(s.hdg) * 6500;
      s.z -= Math.cos(s.hdg) * 6500;
    }
    __t.sim(3);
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
    // a harbour: built with its island, the crane and the boxes, her lines, the boats, its lamps by night
    const P = WORLD.port(WORLD.near(0, 0, 6000, 'land').find(q => q.name === 'Gannet Rock'));
    jumpTo(P.berth.x, P.berth.z);
    TRAWL.hold = 900;
    PORT.begin(P, true);
    PORT.go('in');
    HARBOUR.stage(P);
    PORT.go('moor');
    __t.sim(60);
    __t.render();
    __t.props({ camera: 'iso' });
    __t.sim(1);
    __t.render();
    // the yard: every ornament, another name, the panel's view
    for (const a of AWARDS.LIST) LOG.d.awards[a.id] = 1;
    LOG.d.look.extras = AWARDS.EXTRAS.map(q => q.id);
    CFG.shipName = 'Kittiwake';
    RIG.dress();
    YARD.toggle(true);
    __t.props({ camera: 'horizon' });
    __t.sim(4);
    __t.render();
    YARD.toggle(false);
    __t.sim(1);
    // the weather: rain in both views, lightning, the lights of the north and the sea's glow
    delete URLP.weather;
    for (const camera of ['horizon', 'iso']) {
      __t.props({ camera, weather: 'storm', timemode: 'fixed', fixedhour: 23 });
      __t.sim(25);
      WEATHER.strike();
      __t.sim(0.1);
      __t.render();
      WEATHER.hold = { aurora: 1, glow: 1 };
      __t.props({ weather: 'clear' });
      __t.sim(25);
      __t.render();
      WEATHER.hold = null;
    }
    return window.__pipes;
  });
  expect(after).toBe(before);
});
/* the pixels come back the other way up than on WebGL, and a portrait's pipeline is made under the splash */
test('WebGPU: a portrait is drawn the right way up, with no pipeline of its own after the start', async ({ wp }) => {
  await wp.boot({ gl: 'webgpu', query: '?hour=13' });
  const r = await wp.run(async () => {
    __t.render();
    const before = window.__pipes,
      // (a lumpfish is blue above and red below)
      cv = STUDIO.picture(FISH.kind('lumpfish'));
    for (let i = 0; i < 200 && (STUDIO.queue.length || STUDIO.busy); i++) {
      renderer._nodes.nodeFrame.update();
      STUDIO.tick();
      await new Promise(q => setTimeout(q, 10));
    }
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data,
      red = [0, 0],
      n = [0, 0];
    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++) {
        const o = (y * cv.width + x) * 4,
          h = y < cv.height / 2 ? 0 : 1;
        if (d[o + 3] < 200) continue;
        red[h] += d[o] - d[o + 2];
        n[h]++;
      }
    return { top: red[0] / n[0], bottom: red[1] / n[1], pipes: window.__pipes - before };
  });
  expect(r.pipes).toBe(0);
  expect(r.bottom).toBeGreaterThan(r.top + 30);
});
test('WebGPU: no mesh has more vertex buffers than it takes', async ({ wp }) => {
  await wp.boot({ gl: 'webgpu' });
  expect((await wp.run(() => __t.buffers())).most).toBeLessThanOrEqual(8);
});
/* the depth of the near plane differs between the backends: the point under a click must not */
test('WebGPU: the sea under a pixel is picked truly in both views', async ({ wp }) => {
  for (const cam of ['horizon', 'iso']) {
    await wp.boot({ gl: 'webgpu', query: `?hour=13&camera=${cam}` });
    await wp.sim(0.5);
    const d = await wp.run(() => {
      const x = innerWidth * 0.7,
        y = innerHeight * 0.8,
        p = HELM.pick(x, y, new V3()),
        q = p.clone().project(CAM.view);
      return [p.onSea, Math.hypot(((q.x + 1) / 2) * innerWidth - x, ((1 - q.y) / 2) * innerHeight - y)];
    });
    expect(d[0]).toBe(true);
    expect(d[1]).toBeLessThan(0.5);
  }
});
