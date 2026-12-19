// The page comes up, draws something and logs no error (WebGPURenderer's WebGL 2 backend on SwiftShader)
const path = require('path');
const { test, expect } = require('./support/harness');

for (const cam of ['horizon', 'iso'])
  test('the scene is drawn: ' + cam, async ({ wp }) => {
    await wp.boot({ query: `?hour=13&camera=${cam}` });
    await wp.sim(1);
    const s = await wp.run(() => __t.stats());
    expect(s.spread).toBeGreaterThan(20); // the buoy against the sea
    expect(s.mean[2]).toBeGreaterThan(60); // a blue day
    expect(await wp.run(() => [CFG.cam, CAM.view === (CFG.cam === 'iso' ? CAM.ortho : CAM.persp)])).toEqual([
      cam,
      true,
    ]);
  });
test('the horizon view has the sky above the sea, the isometric one is all sea', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const a = await wp.run(() => __t.stats());
  // (the sky at the horizon is paler than the water under it)
  expect(a.top[0] + a.top[1] + a.top[2]).toBeGreaterThan(a.bottom[0] + a.bottom[1] + a.bottom[2] + 60);
  await wp.run(() => __t.props({ camera: 'iso' }));
  await wp.sim(0.1);
  const b = await wp.run(() => __t.stats());
  expect(Math.abs(b.top[2] - b.bottom[2])).toBeLessThan(12);
});
test('night is darker than day, and the hours between drift without a jump', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const day = await wp.run(() => __t.stats());
  await wp.run(() => {
    CFG.fixedHour = 1;
  });
  await wp.sim(0.1);
  const night = await wp.run(() => __t.stats());
  expect(night.mean[0] + night.mean[1] + night.mean[2]).toBeLessThan((day.mean[0] + day.mean[1] + day.mean[2]) * 0.35);
  // the palette a minute on is nearly the palette now, all round the clock; the lights never both go out at once
  const r = await wp.run(() => {
    const a = makePalette(),
      b = makePalette();
    let worst = 0,
      dark = 0;
    for (let m = 0; m < 1440; m++) {
      dayPalette(m / 60, a);
      dayPalette((m + 1) / 60, b);
      for (const k of PAL_COLS)
        worst = Math.max(worst, Math.abs(a[k].r - b[k].r), Math.abs(a[k].g - b[k].g), Math.abs(a[k].b - b[k].b));
      const s = skyBodies(m / 60);
      if (s.sun.vis < 0.02 && s.moon.vis < 0.02) dark++;
    }
    const noon = skyBodies(13),
      late = skyBodies(1);
    return { worst, dark, noon: [noon.sun.up, noon.night], late: [late.sun.up, late.moon.up, late.night] };
  });
  expect(r.worst).toBeLessThan(0.02);
  expect(r.dark).toBeLessThan(25); // (minutes at the two horizons)
  expect(r.noon[0]).toBeGreaterThan(0.9);
  expect(r.noon[1]).toBe(0);
  expect(r.late[0]).toBeLessThan(0);
  expect(r.late[1]).toBeGreaterThan(0.5);
  expect(r.late[2]).toBe(1);
});
/* a shader made mid-run is a hitch of tens of milliseconds and more: everything is made under the splash (warm, js/main.js) */
test('no shader is made after the start: an hour change, a change of camera', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const before = await wp.run(() => {
    __t.render();
    return renderer.info.memory.programs;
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
    return renderer.info.memory.programs;
  });
  expect(after).toBe(before);
});
test('no mesh has more vertex buffers than WebGPU takes', async ({ wp }) => {
  await wp.boot();
  const b = await wp.run(() => __t.buffers());
  expect(b.most, b.who).toBeLessThanOrEqual(8);
  expect(b.most).toBeGreaterThan(1);
});
/* Wallpaper Engine has no web server: the page is opened from the disk, where a browser refuses fetch(), image files for
   textures and modules. Everything is procedural and every script classic, and this holds it so. */
test('the wallpaper opened from the disk (file://) draws and logs nothing', async ({ wp }) => {
  await wp.boot({ url: 'file://' + path.resolve(__dirname, '..', 'index.html'), query: '?hour=13' });
  await wp.sim(0.5);
  expect((await wp.run(() => __t.stats())).spread).toBeGreaterThan(20);
});

test('properties: Wallpaper Engine sets them, the address wins, a zoom is taken', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&zoom=120' });
  const r = await wp.run(() => {
    const h0 = CAM.ortho.top;
    __t.props({
      camera: 'iso',
      zoom: 200,
      timemode: 'cycle',
      fixedhour: 3,
      audiosensitivity: 250,
      audioreactivity: 50,
      bloom: false,
    });
    __t.sim(0.1);
    return {
      cam: CFG.cam,
      zoom: CFG.zoom,
      mode: CFG.timeMode,
      hour: CFG.fixedHour,
      sens: CFG.audioSensitivity,
      react: CFG.audioReactivity,
      bloom: CFG.bloom,
      pipe: PIPE.key,
      we: CFG.we,
      same: CAM.ortho.top === h0,
    };
  });
  // zoom, timemode and fixedhour are the address's (?hour= names the last two)
  expect(r).toEqual({
    cam: 'iso',
    zoom: 120,
    mode: 'fixed',
    hour: 13,
    sens: 2.5,
    react: 0.5,
    bloom: false,
    pipe: '-',
    we: true,
    same: true,
  });
  const z = await wp.run(() => {
    const before = CAM.ortho.top;
    CFG.zoom = 200;
    __t.sim(0.1);
    return CAM.ortho.top / before;
  });
  expect(z).toBeCloseTo(0.6, 5);
});
test('a browser: the settings drawer mirrors the properties and keeps only what differs from the default', async ({
  wp,
}) => {
  await wp.boot({ we: false, query: '?hour=13' });
  const page = wp.page;
  await expect(page.locator('#gear')).toBeVisible();
  await page.click('#gear');
  await expect(page.locator('#drawer')).toBeVisible();
  await page.selectOption('#drawer select[data-k=camera]', 'iso');
  await page.locator('#drawer input[data-k=audioreactivity]').fill('150');
  expect(await wp.run(() => [CFG.cam, CFG.audioReactivity, CFG.we, localStorage.getItem('fishy.settings.v2')])).toEqual(
    ['iso', 1.5, false, '{"camera":"iso","audioreactivity":150}']
  );
  await page.selectOption('#drawer select[data-k=camera]', 'horizon'); // back at the default: forgotten
  expect(await wp.run(() => localStorage.getItem('fishy.settings.v2'))).toBe('{"audioreactivity":150}');
  // the fixed hour's row shows only while the time of day is fixed
  await expect(page.locator('#drawer .row[data-key=cycleminutes]')).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => typeof shadersReady !== 'undefined' && shadersReady);
  expect(await wp.run(() => [CFG.cam, CFG.audioReactivity])).toEqual(['horizon', 1.5]);
});
test('in Wallpaper Engine there is no settings button, and its properties are given again after a reload', async ({
  wp,
}) => {
  await wp.boot({ query: '?wecache' });
  await expect(wp.page.locator('#gear')).toBeHidden();
  await wp.run(() => {
    __t.props({ camera: 'iso', zoom: 140 });
    window.wallpaperPropertyListener.applyGeneralProperties({ fps: 24 });
  });
  await wp.page.reload(); // (Wallpaper Engine gives nothing to a page loaded again)
  await wp.page.waitForFunction(() => typeof shadersReady !== 'undefined' && shadersReady);
  expect(await wp.run(() => [CFG.cam, CFG.zoom, fpsLimit])).toEqual(['iso', 140, 24]);
});

test('music moves the world by degrees: floors in silence, more with sound, never from nothing', async ({ wp }) => {
  await wp.boot();
  await wp.sim(6);
  const quiet = await wp.run(() => ({
    swell: MOOD.swell,
    gear: MOOD.gear,
    sparkle: MOOD.sparkle,
    energy: MOOD.energy,
    wind: WIND.k,
  }));
  expect(quiet.swell).toBeCloseTo(0.4, 2);
  expect(quiet.gear).toBeCloseTo(0.25, 2);
  expect(quiet.sparkle).toBeCloseTo(0.18, 2);
  expect(quiet.wind).toBeGreaterThan(0.15);
  await wp.sim(8, 'bass');
  const loud = await wp.run(() => ({ swell: MOOD.swell, gear: MOOD.gear, energy: MOOD.energy }));
  expect(loud.swell).toBeGreaterThan(quiet.swell + 0.15);
  expect(loud.swell).toBeLessThanOrEqual(1);
  expect(loud.energy).toBeGreaterThan(quiet.energy);
  await wp.run(() => __t.props({ audioreactivity: 0 })); // none of it
  await wp.sim(3, 'bass');
  expect(await wp.run(() => MOOD.swell)).toBeCloseTo(0.4, 2);
});

/* the frame limit keeps an even cadence on any screen: whole frames of the screen in a browser, the limit itself in
   Wallpaper Engine (Pit Wall's, measured there on seven screens) */
test('the frame limit: even frames on a 60, 120 and 165 Hz screen, 30 on the low preset', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const run = (hz, limit, we) => {
      Object.assign(VSYNC, { last: 0, d: [], hz: 60, due: 0 });
      fpsLimit = limit;
      CFG.we = we;
      let drawn = 0;
      const gaps = [];
      let lastDrawn = 0;
      for (let i = 1; i <= hz * 12; i++) {
        const ms = (i * 1000) / hz;
        VSYNC.tick(ms);
        if (VSYNC.skip(ms)) continue;
        if (i > hz * 4) {
          drawn++;
          gaps.push(ms - lastDrawn);
        }
        lastDrawn = ms;
      }
      return [+(drawn / 8).toFixed(1), +(Math.max(...gaps.slice(1)) - Math.min(...gaps.slice(1))).toFixed(1)];
    };
    return {
      b60: run(60, 60, false),
      b120: run(120, 60, false),
      b144: run(144, 60, false),
      b165: run(165, 60, false),
      low: run(60, 30, false),
      we165: run(165, 60, true),
      none: run(144, 0, false),
    };
  });
  expect(r.b60).toEqual([60, 0]);
  expect(r.b120).toEqual([60, 0]);
  expect(r.b144[0]).toBeCloseTo(60, 0); // no whole number of its frames is near enough: the limit itself, 2 and 3 apart
  expect(r.b144[1]).toBeGreaterThan(5);
  expect(r.b165[0]).toBeCloseTo(55, 0);
  expect(r.b165[1]).toBe(0);
  expect(r.low).toEqual([30, 0]);
  expect(r.we165[0]).toBeGreaterThan(58); // Wallpaper Engine's limit exactly, frames two and three of the screen's apart
  expect(r.none[0]).toBe(144);
});

test('a word at the first start: once, for somebody new; a click or a while takes it away', async ({ wp }) => {
  await wp.boot({ we: false, query: '?hour=13&hello=1' });
  const r = await wp.page.evaluate(async () => {
    const o = { none: !HELLO.el };
    __t.sim(3);
    const E = document.getElementById('hello'),
      C = E.querySelector('.card').getBoundingClientRect();
    o.rows = E.querySelectorAll('.row').length;
    o.in = C.top >= 0 && C.bottom <= innerHeight && C.left >= 0 && C.right <= innerWidth;
    o.kept = localStorage.getItem('fishy.hello');
    o.first = HELLO.first();
    E.querySelector('.go').click();
    o.gone = HELLO.el === null;
    // again, and nobody there to click
    HELLO.show();
    __t.sim(HELLO.STAY + 1);
    o.alone = HELLO.el === null;
    // new, and one who has fished already
    localStorage.removeItem('fishy.hello');
    o.fresh = HELLO.first();
    LOG.d.hauls = 9;
    o.old = HELLO.first();
    return o;
  });
  expect(r).toEqual({
    none: true,
    rows: 6,
    in: true,
    kept: 'shown',
    first: false,
    gone: true,
    alone: true,
    fresh: true,
    old: false,
  });
});

for (const size of [
  { width: 375, height: 740 },
  { width: 800, height: 360 },
])
  test(`the first word fits a telephone, ${size.width} × ${size.height}`, async ({ wp }) => {
    await wp.page.setViewportSize(size);
    await wp.boot({ we: false, query: '?hour=13&hello=1' });
    const r = await wp.page.evaluate(() => {
      __t.sim(3);
      const C = document.querySelector('#hello .card'),
        b = C.getBoundingClientRect();
      return [b.top >= 0, b.bottom <= innerHeight, C.scrollHeight <= C.clientHeight + 1, b.right <= innerWidth];
    });
    expect(r).toEqual([true, true, true, true]);
  });
