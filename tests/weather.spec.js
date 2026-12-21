// Weather and the whole of the music (stage 8): js/front.js on its own — pure: the front, its keys, how often each weather
// comes — and at work: light, sea, rain and snow, lightning, the aurora, the glow; the beat where it may be heard
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('./support/harness');
const read = f => fs.readFileSync(path.resolve(__dirname, '..', 'js', f), 'utf8'),
  SRC = read('front.js');

/* js/world.js and js/front.js alone: no THREE, no DOM, no Date; Math.random throws */
function pure() {
  const M = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k];
  M.random = () => {
    throw new Error('Math.random in a pure file');
  };
  const ctx = vm.createContext({ Math: M, Map, Set, Number, Infinity, NaN, Object, Array, String, Error });
  vm.runInContext(read('world.js') + SRC + '\nthis.F = FRONT;', ctx);
  return ctx.F;
}
const T0 = 1782043200; // s: 21 June 2026, 12:00 UTC

test('the front: the same for a seed and a time, never a jump, every weather in its share', () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  expect(code).not.toMatch(/\bTHREE\b|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|performance|MOOD|CFG/);
  const A = pure(),
    B = pure(),
    n = {};
  expect(B.at(T0 + 5000, 0, 12)).toEqual(A.at(T0 + 5000, 0, 12));
  let was = null,
    jump = 0,
    storms = 0,
    bad = 0,
    inside = false;
  const DAYS = 30;
  for (let t = 0; t < DAYS * 86400; t += 30) {
    const w = A.at(T0 + t, 0, (t / 3600) % 24);
    n[A.name(w)] = (n[A.name(w)] || 0) + 1;
    for (const k in w) if (!Number.isFinite(w[k])) bad++;
    if (was)
      for (const k of ['cloud', 'wind', 'sea', 'gloom', 'rain', 'storm'])
        jump = Math.max(jump, Math.abs(w[k] - was[k]));
    if (w.storm > 0.5 !== inside) {
      inside = !inside;
      if (inside) {
        storms++;
        // (it has clouded over and rained first)
        const before = A.at(T0 + t - 90, 0, 12);
        expect(before.cloud).toBeGreaterThan(0.8);
      }
    }
    was = w;
  }
  const all = (DAYS * 86400) / 30,
    share = k => (n[k] || 0) / all;
  expect(bad).toBe(0);
  // (at its worst a change takes a minute to come in; what is seen of it is eased besides)
  expect(jump).toBeLessThan(0.55);
  expect(share('fair')).toBeGreaterThan(0.3);
  expect(share('clear')).toBeGreaterThan(0.08);
  expect(share('overcast')).toBeGreaterThan(0.1);
  expect(share('rain')).toBeGreaterThan(0.05);
  expect(share('rain')).toBeLessThan(0.2);
  expect(share('storm')).toBeGreaterThan(0.02);
  expect(share('storm')).toBeLessThan(0.09);
  expect(share('fog')).toBeGreaterThan(0.015);
  expect(share('fog')).toBeLessThan(0.12);
  expect(storms / DAYS).toBeGreaterThan(4);
});

test('held weathers are what they are called; the cold makes snow of rain; north and south have their nights', () => {
  const F = pure();
  for (const k in F.HELD) expect(F.name(F.at(T0, 0, 12, k)), k).toBe(k);
  expect(F.at(T0, -0.8, 12, 'rain').snow).toBeGreaterThan(0.4);
  expect(F.at(T0, -0.8, 12, 'rain').rain).toBeCloseTo(0, 5);
  expect(F.at(T0, 0.8, 12, 'storm').snow).toBe(0);
  let a = 0,
    g = 0,
    wrong = 0;
  for (let t = 0; t < 400; t++) {
    const c = F.at(T0 + t * 900, -0.8, 23),
      w = F.at(T0 + t * 900, 0.8, 23),
      m = F.at(T0 + t * 900, 0, 23);
    a += c.aurora > 0.5;
    g += w.glow > 0.5;
    wrong += c.glow + w.aurora + m.glow + m.aurora;
  }
  for (const n of [a, g]) {
    expect(n).toBeGreaterThan(120);
    expect(n).toBeLessThan(320);
  }
  expect(wrong).toBe(0);
});

/* the state after `sec` s of a held weather */
const under = (wp, weather, hour, cam = 'horizon', sec = 30) =>
  wp.page.evaluate(
    async ([weather, hour, cam, sec]) => {
      CFG.timeMode = 'fixed';
      CFG.fixedHour = hour;
      CFG.weather = weather;
      CAM.setMode(cam);
      TRAWL.rest = 1e9;
      WEATHER.next = 1e9;
      __t.sim(sec);
      await __t.render();
      const s = await __t.stats();
      return {
        ...WEATHER.now,
        mean: s.mean,
        top: s.top,
        amp: WATER.amp,
        sun: SKY.U.sunK.value,
        mist: SKY.mistK,
        k: WIND.k,
        drops: WEATHER.drops.visible ? WEATHER.drops.geometry.instanceCount : 0,
        snow: WEATHER.U.snow.value,
        veil: PIPE.veil.value,
        high: AIR.top.value,
        lamps: SHIP.lights,
        roll: Math.abs(SHIP.roll) / DEG,
      };
    },
    [weather, hour, cam, sec]
  );
const lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

test('a storm is darker, higher and wetter than a fair day, and not a night; her lamps are lit', async ({ wp }) => {
  test.setTimeout(120000);
  await wp.boot({ query: '?hour=13' });
  const fair = await under(wp, 'fair', 13),
    storm = await under(wp, 'storm', 13, 'horizon', 40),
    night = await under(wp, 'fair', 0);
  expect(lum(storm.mean)).toBeLessThan(lum(fair.mean) * 0.82);
  expect(lum(storm.mean)).toBeGreaterThan(lum(night.mean) * 1.6);
  expect(storm.amp).toBeGreaterThan(fair.amp + 0.4);
  expect(storm.amp).toBeLessThanOrEqual(2.16);
  // (the weather's wind: the moment's, `WIND.k`, has its lulls and gusts by chance, and a fair day's gust once outblew a
  // storm's lull)
  expect(storm.wind).toBeGreaterThan(fair.wind * 1.6);
  expect(fair.sun).toBeGreaterThan(0.9);
  expect(storm.sun).toBeLessThan(0.05);
  expect([fair.drops, storm.drops > 1000]).toEqual([0, true]);
  expect(fair.lamps).toBeLessThan(0.05);
  expect(storm.lamps).toBeGreaterThan(0.8);
});

test('a storm and the heaviest bass: the crests do not loop, she keeps her deck out of it', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&weather=storm' });
  const r = await wp.page.evaluate(() => {
    __t.sim(20, 'bass');
    const o = { amp: 0, roll: 0, pitch: 0, wet: 0 };
    for (let i = 0; i < 30; i++) {
      __t.sim(1, 'bass');
      o.amp = Math.max(o.amp, WATER.amp);
      o.roll = Math.max(o.roll, Math.abs(SHIP.roll) / DEG);
      o.pitch = Math.max(o.pitch, Math.abs(SHIP.pitch) / DEG);
      o.wet = Math.max(o.wet, SHIP.awash());
    }
    // the crests' horizontal pull, all of them at once: under 1 a wave does not loop over itself
    o.pull = WAVE.comps.slice(0, WAVE.GEO).reduce((s, c) => s + c.A * c.k, 0) * WAVE.Q * WATER.MOST;
    return o;
  });
  expect(r.amp).toBeLessThanOrEqual(2.16);
  expect(r.roll).toBeLessThan(26);
  expect(r.pitch).toBeLessThan(24);
  expect(r.wet).toBeLessThan(0.05);
  expect(r.pull).toBeLessThan(1);
});

test('fog closes the distance in both views; rain falls in both, and in the north it is snow', async ({ wp }) => {
  test.setTimeout(150000);
  await wp.boot({ query: '?hour=13' });
  const fair = await under(wp, 'fair', 13, 'horizon', 5),
    fog = await under(wp, 'fog', 13),
    iso = await under(wp, 'fog', 13, 'iso', 2),
    rain = await under(wp, 'rain', 13, 'iso');
  expect(fog.mist).toBeGreaterThan(fair.mist * 6);
  // (it goes over an island's hills)
  expect(fog.high).toBeGreaterThan(fair.high * 6);
  expect(fair.veil).toBe(0);
  expect(fog.veil).toBe(0);
  expect(iso.veil).toBeGreaterThan(0.3);
  expect(iso.veil).toBeLessThan(0.65);
  expect(rain.drops).toBeGreaterThan(500);
  expect(rain.snow).toBeLessThan(0.05);
  await wp.page.evaluate(() => jumpTo(-15000, -16000));
  const snow = await under(wp, 'rain', 13);
  expect(snow.drops).toBeGreaterThan(500);
  expect(snow.snow).toBeGreaterThan(0.9);
});

test('lightning: by itself in a storm only, never twice in a few seconds, sooner on a heavy beat', async ({ wp }) => {
  await wp.boot({ query: '?hour=22&weather=storm' });
  const r = await wp.page.evaluate(() => {
    const o = { flashes: [], most: 0, seen: 0 },
      strike = WEATHER.strike;
    let t = 0;
    WEATHER.strike = function () {
      o.flashes.push(t);
      strike.call(this);
      if (this.bolt) o.seen++;
    };
    const run = (s, beat) => {
      const n = o.flashes.length;
      for (let i = 0; i < s * 20; i++) {
        if (beat && i % 12 === 0) MOOD.beats.push({ strength: 0.9, band: 'bass' });
        step(0.05);
        t += 0.05;
        o.most = Math.max(o.most, WEATHER.flash);
      }
      return o.flashes.length - n;
    };
    run(30);
    o.alone = run(240);
    o.beats = run(240, true);
    // (it is out again, the bolt and the exposure with it)
    WEATHER.next = 1e9;
    run(3);
    o.out = [WEATHER.flash, WEATHER.bolts.some(b => b.visible), renderer.toneMappingExposure];
    CFG.weather = 'fair';
    run(60);
    WEATHER.next = 0;
    o.fair = run(60, true);
    return o;
  });
  expect(r.alone).toBeGreaterThan(9);
  expect(r.alone).toBeLessThan(32);
  expect(r.beats).toBeGreaterThan(r.alone);
  for (let i = 1; i < r.flashes.length; i++) expect(r.flashes[i] - r.flashes[i - 1]).toBeGreaterThan(4.9);
  expect(r.most).toBeLessThanOrEqual(1);
  expect(r.most).toBeGreaterThan(0.6);
  expect(r.seen).toBeGreaterThan(5);
  expect(r.out).toEqual([0, false, 1]);
  expect(r.fair).toBe(0);
});

test('the aurora over a cold sea, the glow of a warm one: by night, under a clear sky; the highs stir them', async ({
  wp,
}) => {
  test.setTimeout(150000);
  await wp.boot({ query: '?hour=23&camera=horizon&weather=clear' });
  const r = await wp.page.evaluate(async () => {
    const o = {},
      look = async (hold, sec = 12) => {
        WEATHER.hold = hold;
        __t.sim(sec);
        await __t.render();
        return __t.stats();
      };
    CAM.held = true;
    CAM.az = 20;
    // (she steams away from the view: the skipper's legs go where they like, a rig is a reason too)
    HELM.leg = { x: SHIP.x + Math.sin(0.35) * 5000, z: SHIP.z - Math.cos(0.35) * 5000, thr: 1, until: 1e9 };
    // (a ship passing through the picture between two of them would be a difference too)
    TRAFFIC.reset();
    TRAFFIC.next = BEASTS.next = 1e9;
    const dark = await look({ aurora: 0, glow: 0 }),
      lights = await look({ aurora: 1, glow: 0 });
    o.sky = lights.top[1] - dark.top[1];
    o.sea = lights.bottom[1] - dark.bottom[1];
    o.aurora = WEATHER.aurora;
    CFG.weather = 'storm';
    __t.sim(60);
    o.hidden = WEATHER.aurora;
    CFG.weather = 'clear';
    __t.sim(60);
    CFG.timeMode = 'fixed';
    CFG.fixedHour = 13;
    __t.sim(1);
    o.day = [WEATHER.aurora, WEATHER.glow];
    CFG.fixedHour = 23;
    const still = await look({ aurora: 0, glow: 0 }),
      lit = await look({ aurora: 0, glow: 1 });
    o.glow = lit.bottom[2] - still.bottom[2];
    const quiet = WEATHER.shimmer;
    __t.sim(4, 'high');
    o.shimmer = [quiet, WEATHER.shimmer];
    return o;
  });
  expect(r.aurora).toBeGreaterThan(0.9);
  expect(r.sky).toBeGreaterThan(4);
  expect(r.sea).toBeGreaterThan(1);
  expect(r.hidden).toBeLessThan(0.3);
  expect(r.day).toEqual([0, 0]);
  expect(r.glow).toBeGreaterThan(2);
  // (a floor, not nothing)
  expect(r.shimmer[0]).toBeCloseTo(0.4, 1);
  expect(r.shimmer[1]).toBeGreaterThan(0.6);
});

test('the beat: the cod end waits for one, the bow comes down on one, everybody hears the same', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(() => {
    const o = {},
      till = (f, max, each) => {
        let t = 0;
        while (!f() && t < max) {
          if (each) each(t);
          step(0.05);
          t += 0.05;
        }
        return t;
      },
      lift = each => {
        TRAWL.fishing = true;
        TRAWL.last = { kg: 100, rows: [], top: null };
        TRAWL.net = TRAWL.ALONG;
        TRAWL.go('lift');
        return till(() => TRAWL.phase !== 'lift', 60, each);
      };
    __t.sim(5);
    // silence: it is opened when it is up
    o.quiet = lift();
    const tm = TRAWL.TIME.lift;
    o.tm = tm;
    // music without a beat: no longer than BEAT more; with one: on it
    Object.defineProperty(MOOD, 'energy', { get: () => 0.6, set() {}, configurable: true });
    o.none = lift();
    o.on = lift(t => Math.abs(t - tm - 1) < 0.02 && MOOD.beats.push({ strength: 0.8, band: 'mid' }));
    o.max = TRAWL.BEAT;
    // one step's beats are gone in the next
    MOOD.beats.push({ strength: 0.5, band: 'bass' });
    step(0.05);
    o.hit = [MOOD.hit(0.4), MOOD.hit(0.4, 'bass'), MOOD.hit(0.4, 'high'), MOOD.hit(0.6)];
    step(0.05);
    o.gone = MOOD.hit(0);
    return o;
  });
  expect(r.quiet).toBeCloseTo(r.tm, 0);
  expect(r.none).toBeGreaterThan(r.tm + r.max - 0.2);
  expect(r.none).toBeLessThan(r.tm + r.max + 0.3);
  expect(r.on).toBeGreaterThan(r.tm + 0.8);
  expect(r.on).toBeLessThan(r.tm + 1.3);
  expect(r.hit).toEqual([true, true, false, false]);
  expect(r.gone).toBe(false);
});

test('the property holds a weather; she rides a storm out with her gear aboard; nothing new is made', async ({
  wp,
}) => {
  test.setTimeout(150000);
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(async () => {
    await __t.render();
    const before = [renderer.info.memory.programs, renderer.info.memory.geometries],
      o = {};
    // (the harness' address asks for a fair day, and what the address names wins)
    delete URLP.weather;
    __t.props({ weather: 'storm' });
    o.cfg = CFG.weather;
    __t.sim(40);
    const s = FISH.near(0, 0, 9000, TRAWL.now())[0];
    jumpTo(s.x - 200, s.z);
    TRAWL.rest = TRAWL.choiceT = 0;
    o.choice = TRAWL.choice();
    o.words = BRIDGE.words()[0];
    o.log = LOG.d.stormy > 10;
    for (const w of ['rain', 'fog', 'clear'])
      for (const cam of ['iso', 'horizon']) {
        __t.props({ weather: w, camera: cam });
        __t.sim(15);
        await __t.render();
      }
    WEATHER.strike();
    __t.sim(0.1);
    await __t.render();
    __t.props({ weather: 'nonsense' });
    o.still = CFG.weather;
    o.made = renderer.info.memory.programs - before[0];
    // the world moved under her: a bolt goes with it
    const b = WEATHER.bolts[0],
      x = b.position.x;
    WEATHER.rebase(100, 0);
    o.moved = b.position.x - x;
    return o;
  });
  expect(r.cfg).toBe('storm');
  expect(r.choice).toBe(null);
  expect(r.words).toContain('STORM');
  expect(r.log).toBe(true);
  expect(r.still).toBe('clear');
  expect(r.made).toBe(0);
  expect(r.moved).toBe(-100);
});
