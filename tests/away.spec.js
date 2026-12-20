// While nobody looks (AWAY, js/main.js): a page that is hidden or paused draws nothing, and she sails on
const { test, expect } = require('./support/harness');

test('an hour out of sight: she has sailed, fished and kept off the land, and is afloat when she is seen', async ({
  wp,
}) => {
  await wp.boot({ query: '?weather=auto' });
  const r = await wp.run(() => {
    __t.sim(5);
    const o = { T, hauls: TRAWL.hauls, sailed: LOG.d.sailed, track: 0, shoal: 1e9 },
      upd = HELM.update;
    HELM.update = function (dt) {
      upd.call(this, dt);
      o.shoal = Math.min(o.shoal, WORLD.depth(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z));
    };
    AWAY.owed = 3600;
    AWAY.pay();
    HELM.update = upd;
    const b = SHIP.afloat(),
      // (the marks of a harbour come half a second after it, as ever)
      isles = WORLD.near(LAND.wx(), LAND.wz(), LAND.BUILD - AWAY.FAR, 'sights');
    return {
      dT: T - o.T,
      hauls: TRAWL.hauls - o.hauls,
      km: (LOG.d.sailed - o.sailed) / 1000,
      shoal: o.shoal,
      off: Math.abs(SHIP.heave - b.h),
      view: Math.hypot(CAM.tgt.x - SHIP.x, CAM.tgt.z - SHIP.z),
      near: Math.hypot(SHIP.x, SHIP.z) < ORIGIN.R * 2,
      built: isles.every(f => LAND.items.has(f.id)),
      left: [AWAY.owed, AWAY.on, BEHIND],
    };
  });
  expect(r.dT).toBeGreaterThan(3595);
  expect(r.dT).toBeLessThan(3605);
  expect(r.hauls).toBeGreaterThan(0);
  expect(r.km).toBeGreaterThan(5);
  expect(r.shoal, 'never aground').toBeGreaterThan(3);
  expect(r.off).toBeLessThan(1.5);
  expect(r.view).toBeLessThan(60);
  expect(r.near).toBe(true);
  expect(r.built, 'the land about her is there').toBe(true);
  expect(r.left).toEqual([0, false, 0]);
});

test('what is counted: a pause, a page asked for no frame; not a machine asleep; no more than the most', async ({
  wp,
}) => {
  await wp.boot();
  const r = await wp.run(() => {
    const o = {},
      real = performance.now.bind(performance);
    let t = 1e6;
    performance.now = () => t * 1000;
    const back = () => {
        // (as the next frame does)
        const T0 = T;
        if (AWAY.from !== null) AWAY.back();
        AWAY.seen = t;
        return Math.round(T - T0);
      },
      beat = (n, dt = 1) => {
        for (let i = 0; i < n; i++) {
          t += dt;
          AWAY.tick();
        }
      };
    AWAY.seen = AWAY.at = t;
    // drawn every second or so: nothing is owed
    for (let i = 0; i < 5; i++) {
      beat(1);
      back();
    }
    o.seen = AWAY.owed;
    // Wallpaper Engine's pause, the page let run, then frozen
    window.wallpaperPropertyListener.setPaused(true);
    const T0 = T;
    beat(120);
    o.run = Math.round(T - T0 + AWAY.owed);
    t += 300;
    window.wallpaperPropertyListener.setPaused(false);
    back();
    o.frozen = Math.round(T - T0);
    // no frame is asked for, the timer goes on
    const T1 = T;
    beat(60);
    back();
    o.covered = Math.round(T - T1);
    // the machine asleep with the page in sight
    t += 5000;
    AWAY.tick();
    o.slept = back();
    // a very long one
    AWAY.owed = 0;
    AWAY.from = t;
    t += 1e6;
    AWAY.count();
    o.most = AWAY.owed === AWAY.MOST;
    AWAY.owed = 0;
    AWAY.from = null;
    performance.now = real;
    return o;
  });
  expect(r.seen).toBe(0);
  expect(Math.abs(r.run - 120)).toBeLessThan(3);
  expect(Math.abs(r.frozen - 420)).toBeLessThan(3);
  expect(Math.abs(r.covered - 60)).toBeLessThan(3);
  expect(r.slept).toBe(0);
  expect(r.most).toBe(true);
});
