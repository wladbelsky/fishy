// What is heard (js/sound.js, assets/audio): a browser's only, nothing asked for before it may sound, each sound from its
// cause in the picture, the music by the situation
const fs = require('fs'),
  path = require('path');
const { test, expect } = require('./support/harness');
const root = path.resolve(__dirname, '..'),
  dir = path.join(root, 'assets', 'audio'),
  // the list as the page has it
  files = () => new Function(fs.readFileSync(path.join(dir, 'tracks.js'), 'utf8') + '; return AUDIO_FILES;')(),
  asked = page => {
    const l = [];
    page.on('request', r => /assets\/audio/.test(r.url()) && l.push(r.url().replace(/^.*\/|\?.*$/g, '')));
    return l;
  },
  ready = wp => wp.page.waitForFunction(() => SOUND.state === 'ready' && SOUND.live, null, { polling: 50 });

test('what is listed is there, what is there is listed and credited', () => {
  const A = files(),
    all = [...A.music, ...Object.values(A.beds), ...Object.values(A.sheets)].map(x => x.f + '.js').sort(),
    have = fs
      .readdirSync(dir)
      .filter(f => f !== 'tracks.js')
      .sort();
  expect(have).toEqual(all);
  for (const f of have) {
    const fd = fs.openSync(path.join(dir, f)),
      b = Buffer.alloc(80);
    fs.readSync(fd, b, 0, 80, 0);
    fs.closeSync(fd);
    expect(b.toString('latin1')).toContain(`AUDIODATA('${f.slice(0, -3)}', 'audio/mpeg', '`);
  }
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8').replace(/\s+/g, ' ');
  for (const who of [
    'Luftrum',
    'ezwa',
    'earthcalling',
    'National Park Service',
    'ACE-Step',
    'XC707075',
    'Torsten Nilsson',
    'Dušan Oblak',
  ])
    expect(readme, 'README.md credits ' + who).toContain(who);
  // every situation has its music, and the long ones enough not to be tired of
  const n = {};
  for (const t of A.music) for (const k of t.on) n[k] = (n[k] || 0) + 1;
  for (const k of ['morning', 'day', 'evening', 'night', 'fog', 'storm', 'haul', 'harbour', 'quay'])
    expect(n[k], k).toBeGreaterThan(0);
  expect(Math.min(n.day, n.night)).toBeGreaterThan(5);
  expect(A.sheets.bell.slots.length).toBe(3);
  const B = A.sheets.bow;
  expect(B.slots.length).toBe(B.k.length * B.per);
  for (const s of Object.values(A.sheets))
    for (let i = 1; i < s.slots.length; i++)
      expect(s.slots[i][0]).toBeGreaterThan(s.slots[i - 1][0] + s.slots[i - 1][1] + 0.2);
});

test('Wallpaper Engine hears nothing of it and is asked for no file', async ({ wp }) => {
  const l = asked(wp.page);
  await wp.boot();
  await wp.page.mouse.click(300, 200);
  await wp.sim(5, 'bass');
  expect(await wp.run(() => [SOUND.allowed, SOUND.ctx, SOUND.state])).toEqual([false, null, 'idle']);
  expect(l).toEqual([]);
});

test('in a browser: silent until a click, then the sea and a shanty that moves the world', async ({ wp }) => {
  const l = asked(wp.page);
  await wp.boot({ we: false, query: '?sound=1&hour=13' });
  await wp.sim(8);
  await wp.page.waitForTimeout(300);
  expect(l, 'nothing is asked for before a click').toEqual([]);
  await wp.page.mouse.click(500, 150);
  await ready(wp);
  await wp.page.waitForFunction(
    () => SOUND.now && SOUND.now.el && SOUND.now.el.currentTime > 0.5 && SOUND.beds.sea.v > 0.2,
    null,
    { polling: 50 }
  );
  const r = await wp.run(() => ({
    mood: SOUND.mood,
    on: SOUND.now.f.on,
    title: document.querySelector('#playing span').textContent,
    name: SOUND.now.f.title,
    secs: SOUND.beds.sea.buf.duration,
    storm: !!SOUND.beds.storm.buf,
    level: AUD.lastPush,
  }));
  expect(r.mood).toBe('day');
  expect(r.on).toContain('day');
  expect(r.title).toBe('♪ ' + r.name);
  expect(r.secs).toBeGreaterThan(files().beds.sea.loop[1]);
  expect(r.storm, 'a storm is not loaded on a fair day').toBe(false);
  expect(r.level, 'the analyzer hears it').toBeGreaterThan(0);
  // one track at a time is loaded, not the whole shelf
  expect(l.filter(f => files().music.some(t => t.f + '.js' === f)).length).toBe(1);
  // a storm: the calm sea gives way, the track is cut short for the storm's
  await wp.run(() => {
    CFG.weather = 'storm';
    __t.sim(60);
  });
  await wp.page.waitForFunction(
    () => SOUND.now && SOUND.now.f.on.includes('storm') && SOUND.beds.storm.v > 0.5 && SOUND.beds.sea.v < 0.3,
    null,
    { polling: 50, timeout: 30000 }
  );
  expect(await wp.run(() => SOUND.beds.rain.v)).toBeGreaterThan(0.05);
  // her machinery has a volume of its own: the sea silenced, the engine goes on, and the other way about
  const gains = () => wp.run(() => [SOUND.bus.gain.value, SOUND.hers.gain.value, SOUND.beds.engine.v]);
  const set = o => wp.run(o => Object.entries(o).forEach(([k, v]) => SOUND.change(k, v)), o);
  await set({ sea: false, worksVol: 40 });
  await wp.page.waitForFunction(() => SOUND.bus.gain.value < 0.01 && Math.abs(SOUND.hers.gain.value - 0.4) < 0.01);
  expect((await gains())[2]).toBeGreaterThan(0.1);
  await set({ sea: true, works: false });
  await wp.page.waitForFunction(() => SOUND.bus.gain.value > 0.55 && SOUND.hers.gain.value < 0.01);
  await set({ works: true });
  // the user's own music silences ours, not the sea; a microphone hears nothing of us
  await wp.run(() => (SOUND.theirs = 'file'));
  await wp.page.waitForFunction(() => !SOUND.now && !SOUND.going.length, null, { polling: 50 });
  expect(await wp.run(() => SOUND.sounding)).toBe(true);
  await wp.run(() => (SOUND.theirs = 'mic'));
  expect(await wp.run(() => SOUND.sounding)).toBe(false);
});

test('a page opened from the disk can be heard too', async ({ wp }) => {
  await wp.boot({ we: false, url: 'file://' + path.join(root, 'index.html'), query: '?sound=1&hour=23' });
  await wp.sim(2);
  await wp.page.mouse.click(500, 150);
  await ready(wp);
  await wp.page.waitForFunction(
    () => SOUND.now && SOUND.now.el && SOUND.now.el.currentTime > 0.3 && SOUND.beds.sea.v > 0.1 && AUD.level > 0.002,
    null,
    { polling: 50 }
  );
  expect(await wp.run(() => SOUND.now.f.on)).toContain('night');
});

test('the bow is heard at the moment she comes down on a sea, as hard as that', async ({ wp }) => {
  await wp.boot({ query: '?weather=storm' });
  const r = await wp.run(() => {
    const at = [];
    let n = 0,
      hits = 0;
    const burst = SHIP.burst;
    SHIP.burst = (k, up) => {
      // (the feather at her stem is one drop at a time)
      if (up !== 1.3) hits++;
      burst.call(SHIP, k, up);
    };
    SOUND.bow = k => at.push({ n, k, slam: WAKE.slam });
    HELM.setCourse(SHIP.hdg);
    for (n = 0; n < 2400; n++) step(0.05);
    return { at, hits };
  });
  expect(r.at.length).toBeGreaterThan(8);
  expect(r.at.length).toBe(r.hits);
  for (const h of r.at) {
    expect(h.k).toBeGreaterThan(0);
    expect(h.k).toBeLessThanOrEqual(1);
    expect(h.slam).toBeGreaterThanOrEqual(h.k - 1e-9);
  }
  expect(new Set(r.at.map(h => h.k.toFixed(2))).size, 'not all alike').toBeGreaterThan(3);
});

test('thunder follows its own lightning, the later the further off', async ({ wp }) => {
  await wp.boot({ query: '?weather=storm' });
  const r = await wp.run(() => {
    const told = [],
      one = [];
    const thunder = SOUND.thunder;
    SOUND.thunder = (...a) => told.push(a);
    let flashes = 0;
    const strike = WEATHER.strike;
    WEATHER.strike = function () {
      flashes++;
      strike.call(this);
    };
    __t.sim(120);
    SOUND.thunder = thunder;
    // (what it would play, with nothing to play it on)
    Object.defineProperty(SOUND, 'sounding', { get: () => true });
    SOUND.sheet = () => ({ slots: [0, 1, 2] });
    SOUND.one = (k, i, o) => one.push(o);
    for (const far of [2300, 3400, 4600]) SOUND.thunder(far, CAM.az * DEG + 0.4, 1);
    return { told, flashes, one };
  });
  expect(r.flashes).toBeGreaterThan(3);
  expect(r.told.length).toBe(r.flashes);
  const [a, b, c] = r.one;
  expect(a.late).toBeGreaterThan(1);
  expect(b.late).toBeGreaterThan(a.late);
  expect(c.late).toBeGreaterThan(b.late);
  expect(c.late, 'before the next flash').toBeLessThan(5);
  expect(a.low).toBeGreaterThan(c.low);
  expect(a.gain).toBeGreaterThan(c.gain);
  expect(a.pan, 'it comes from where it struck').toBeGreaterThan(0);
});

test('the engine is heard by its revolutions, the winch only while it winds', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const at = thr => {
      SHIP.thr = thr;
      const g = SOUND.levels().engine;
      return [g, SOUND.pace.engine];
    };
    const out = { slow: at(0.2), full: at(1), idle: at(0), seen: {} };
    HELM.setEngine(0);
    out.stop = at(0);
    out.still = at(0.5)[0]; // (the order is given, she still turns)
    HELM.setEngine(null);
    PORT.phase = 'land';
    out.berth = at(0)[0];
    PORT.phase = null;
    // a whole round of the trawl: what is heard of the winch, and whether anything was wound
    TRAWL.begin(null);
    let net = 0,
      warp = 0,
      silent = 0;
    for (let i = 0; i < 12000 && !(TRAWL.phase === 'stowed'); i++) {
      const ph = TRAWL.phase;
      step(0.05);
      const on = SOUND.levels().winch,
        s = (out.seen[ph] = out.seen[ph] || [0, 0]);
      s[on > 0 ? 1 : 0]++;
      if (ph === TRAWL.phase && (TRAWL.net !== net || TRAWL.warp !== warp) && !on) silent++;
      net = TRAWL.net;
      warp = TRAWL.warp;
    }
    out.silent = silent;
    return out;
  });
  expect(r.full[0]).toBeGreaterThan(r.slow[0]);
  expect(r.slow[0]).toBeGreaterThan(r.idle[0]);
  expect(r.idle[0], 'it ticks over').toBeGreaterThan(0);
  expect(r.full[1]).toBeGreaterThan(r.idle[1]);
  expect(r.stop[0], 'rung to stop').toBe(0);
  expect(r.still).toBeGreaterThan(0);
  expect(r.berth, 'at her berth').toBe(0);
  expect(r.silent, 'wound in silence').toBe(0);
  const share = ph => r.seen[ph][1] / (r.seen[ph][0] + r.seen[ph][1]);
  for (const ph of ['shoot', 'haul', 'lift']) expect(share(ph), ph).toBeGreaterThan(0.75);
  expect(share('tow')).toBeLessThan(0.02);
});

test('her bell answers an order and her being handed back, a gong the telegraph; nothing rings by itself', async ({
  wp,
}) => {
  await wp.boot({ we: false, query: '?sound=1&camera=iso' });
  const r = await wp.run(() => {
    const rung = f => {
      SOUND.bellT = -1e9;
      f();
      return SOUND.bellT === SOUND.clock ? SOUND.bellN : null;
    };
    __t.sim(3);
    const s = TRAWL.shoals[0] || { id: 'x', x: 900, z: 0, k: 1 };
    return {
      course: rung(() => HELM.setCourse(1)),
      marker: rung(() => HELM.click(innerWidth / 2 + 60, innerHeight / 2 - 60)),
      shoal: rung(() => HELM.goFish(s)),
      harbour: rung(() => {
        PORT.near =
          PORT.near ||
          PORT.nearest() ||
          WORLD.near(0, 0, 60000, 'sights')
            .map(f => WORLD.port(f))
            .find(p => p);
        PORT.order();
      }),
      engine: rung(() => HELM.setEngine(0.5)),
      held: rung(() => HELM.setEngine(0.5)),
      handed: rung(() => HELM.setEngine(null)),
      back: rung(() => HUD.click(0, 0)),
      // (she is the skipper's already)
      again: rung(() => HUD.click(0, 0)),
      skipper: rung(() => __t.sim(20)),
    };
  });
  expect(r).toEqual({
    course: 0,
    marker: 0,
    shoal: 0,
    harbour: 0,
    engine: 2,
    held: null,
    handed: 2,
    back: 1,
    again: null,
    skipper: null,
  });
  // the very first click of a page may be the order: it is heard as soon as the file is there
  await wp.run(() => {
    document.querySelector('canvas').addEventListener('click', () => HELM.setCourse(2), { once: true });
  });
  await wp.page.mouse.click(500, 150);
  await wp.page.waitForFunction(() => SOUND.heard && SOUND.heard.k === 'bell', null, { polling: 50 });
});

test('the music goes by the situation', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const out = {},
      at = (hour, weather) => {
        CFG.fixedHour = hour;
        CFG.timeMode = 'fixed';
        CFG.weather = weather;
        __t.sim(70);
        SOUND.mood = null;
        return SOUND.situation();
      };
    out.morning = at(7.5, 'fair');
    out.day = at(13, 'rain');
    out.evening = at(17.5, 'fair');
    out.night = at(23, 'fair');
    out.fog = at(13, 'fog');
    out.storm = at(13, 'storm');
    CFG.weather = 'fair';
    __t.sim(90);
    TRAWL.phase = 'haul';
    out.haul = SOUND.situation();
    // not at every haul: there are but two tracks of it
    SOUND.haulT = SOUND.clock;
    out.soon = SOUND.situation();
    TRAWL.phase = 'stowed';
    PORT.phase = 'land';
    out.harbour = SOUND.situation();
    SKYB = skyBodies(23);
    out.quay = SOUND.situation();
    PORT.phase = null;
    return out;
  });
  expect(r.soon).toBe('day');
  delete r.soon;
  for (const k in r) expect(r[k], k).toBe(k);
});

test('every track of a situation is heard before any comes again', async ({ wp }) => {
  await wp.boot();
  await wp.page.addScriptTag({ url: '/assets/audio/tracks.js' });
  const r = await wp.run(() => {
    const row = (m, n) => Array.from({ length: n }, () => SOUND.pick(m).f);
    return { day: row('day', 30), storm: row('storm', 8), morning: row('morning', 8), fog: row('fog', 10) };
  });
  for (let i = 0; i < 30; i += 10) expect(new Set(r.day.slice(i, i + 10)).size).toBe(10);
  expect(new Set(r.storm.slice(0, 3)).size).toBe(3);
  expect(new Set(r.fog.slice(0, 5)).size).toBe(5);
  for (const k in r) for (let i = 1; i < r[k].length; i++) expect(r[k][i], k).not.toBe(r[k][i - 1]);
  // the morning's two are not all of a morning
  expect(new Set(r.morning).size).toBeGreaterThan(4);
});

test('what is set is kept; a copy without the files is silent and says so', async ({ wp }) => {
  await wp.boot({ we: false, query: '?sound=1' });
  await wp.run(() => {
    const v = document.querySelector('[data-s="musicVol"]'),
      s = document.querySelector('[data-s="sea"]');
    v.value = 25;
    v.dispatchEvent(new Event('input', { bubbles: true }));
    s.checked = false;
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await wp.run(() => JSON.parse(localStorage.getItem('fishy.sound')))).toEqual({ musicVol: 25, sea: false });
  await wp.page.route('**/assets/audio/**', r => r.abort());
  await wp.boot({ we: false, query: '?sound=1' });
  expect(await wp.run(() => [SOUND.set.musicVol, SOUND.set.sea, SOUND.set.seaVol])).toEqual([25, false, 60]);
  expect(await wp.run(() => document.querySelector('[data-s="musicVol"]').value)).toBe('25');
  await wp.page.mouse.click(500, 150);
  await wp.page.waitForFunction(() => SOUND.state === 'none', null, { polling: 50 });
  expect(await wp.run(() => document.querySelector('#playing span').textContent)).toContain('No sound files');
  expect(await wp.run(() => document.querySelector('[data-s="music"]').disabled)).toBe(true);
  // (a script that did not come is the browser's own line in the console, and nothing else)
  const rest = wp.errors.filter(e => !/Failed to load resource/.test(e));
  wp.errors.length = 0;
  expect(rest).toEqual([]);
});
