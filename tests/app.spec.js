// The page as an app, and her log moved by a code (stage 15): the manifest and its icons, named on the web only; the
// code copied, read back the same, put in by the drawer or by Wallpaper Engine's property — once — and kept
const fs = require('fs'),
  path = require('path');
const { test, expect } = require('./support/harness');
const root = path.resolve(__dirname, '..');

/* a PNG's width and height, from its header */
const size = f => {
  const b = fs.readFileSync(path.join(root, f));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
const settle = async wp => {
  await wp.page.waitForFunction(() => typeof ready !== 'undefined' && ready && shadersReady, null, { timeout: 120000 });
};

test('the manifest: a name, a start, its icons there and of their sizes; the service worker is there', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  expect(m.name).toBe('Fishy');
  expect(m.start_url).toBe('./');
  expect(m.display).toBe('standalone');
  const sizes = m.icons.map(i => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  for (const i of m.icons) expect(size(i.src).join('x'), i.src).toBe(i.sizes);
  expect(m.icons.some(i => i.purpose === 'maskable')).toBe(true);
  expect(size('assets/app/icon-180.png')).toEqual([180, 180]);
  expect(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')).toMatch(/addEventListener\('fetch'/);
});

test('on the web the page names its manifest (under automation only with ?app)', async ({ wp }) => {
  await wp.boot({ we: false });
  expect(await wp.page.evaluate(() => APP.web)).toBe(false);
  await wp.boot({ we: false, query: '?app' });
  expect(await wp.page.evaluate(() => [APP.web, !!document.querySelector('link[rel="manifest"]')])).toEqual([
    true,
    true,
  ]);
  const ok = await wp.page.evaluate(() => fetch('manifest.webmanifest').then(r => r.ok));
  expect(ok).toBe(true);
});

test('the service worker keeps the page from the first visit: it opens again with no network', async ({
  wp,
  context,
}) => {
  await wp.boot({ we: false, query: '?app' });
  // (what was loaded before the worker was there is handed to it: the page and its scripts, by their ?v; polled from
  // here — `waitForFunction` takes a promise for a truthy answer)
  const kept = () =>
    wp.page.evaluate(async () => {
      const k = new Set((await (await caches.open('fishy')).keys()).map(r => r.url)),
        files = [...document.querySelectorAll('script[src*="?v="], link[href*="?v="]')].map(e => e.src || e.href);
      return files.length > 40 && files.every(u => k.has(u)) && k.has(location.origin + '/');
    });
  await expect.poll(kept, { timeout: 60000, intervals: [500] }).toBe(true);
  const audio = await wp.page.evaluate(async () =>
    (await (await caches.open('fishy')).keys()).filter(r => /\/assets\/audio\/(?!tracks\.js)/.test(r.url))
  );
  expect(audio).toEqual([]);
  // no network: every request that would leave the page is refused (Playwright's `setOffline` refuses a script even
  // when the worker answers it, which a browser offline does not)
  // (and a file kept with its ?v is not even asked of the network: given as it is)
  const asked = [];
  await context.route('**/*', r => (asked.push(r.request().url()), r.abort('internetdisconnected')));
  await wp.boot({ we: false, query: '?app&hour=22' });
  expect(await wp.page.evaluate(() => [ready, !!navigator.serviceWorker.controller, CFG.fixedHour])).toEqual([
    true,
    true,
    22,
  ]);
  expect(asked.filter(u => /[?&]v=\d+/.test(u))).toEqual([]);
  await context.unroute('**/*');
});

test("the drawer's Install: shown while the browser offers it, asks once, then gone", async ({ wp }) => {
  await wp.boot({ we: false, query: '?app' });
  await wp.page.click('#gear');
  expect(await wp.page.locator('#appRow').isHidden()).toBe(true);
  await wp.page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    window.__asked = 0;
    e.prompt = () => (window.__asked++, Promise.resolve());
    e.userChoice = Promise.resolve({ outcome: 'dismissed' });
    dispatchEvent(e);
  });
  await expect(wp.page.locator('#appRow')).toBeVisible();
  await wp.page.click('#appGo');
  await expect(wp.page.locator('#appRow')).toBeHidden();
  await wp.page.evaluate(() => APP.install());
  expect(await wp.page.evaluate(() => window.__asked)).toBe(1);
});

test('in Wallpaper Engine the page names no manifest', async ({ wp }) => {
  await wp.boot();
  expect(await wp.page.evaluate(() => [APP.web, !!document.querySelector('link[rel="manifest"]')])).toEqual([
    false,
    false,
  ]);
});

test('her log as a code: read back the same; nonsense is no code; Wallpaper Engine puts one in once', async ({
  wp,
}) => {
  await wp.boot();
  const r = await wp.page.evaluate(async () => {
    LOG.d.hauls = 42;
    LOG.d.awards.haul1 = 5;
    LOG.d.kinds.cod = { n: 3, kg: 12, best: 7, first: 1, water: 'Cold waters' };
    const code = await SAVE.code(),
      back = await SAVE.read(code);
    return {
      code,
      same: [back.hauls, back.awards.haul1, back.kinds.cod.n],
      bad: [await SAVE.read('nonsense'), await SAVE.read('FISHY1-AAAA'), await SAVE.read(code.slice(0, -9))],
    };
  });
  expect(r.code).toMatch(/^FISHY1-[A-Za-z0-9_-]+$/);
  expect(r.code.length).toBeLessThan(6000);
  expect(r.same).toEqual([42, 5, 3]);
  expect(r.bad).toEqual([null, null, null]);
  // another log here, and the code given as Wallpaper Engine gives a property: the page starts again with it
  await wp.page.evaluate(() => {
    LOG.d.hauls = 1;
    LOG.save();
  });
  await Promise.all([
    wp.page.waitForEvent('load', { timeout: 120000 }),
    wp.page.evaluate(c => window.wallpaperPropertyListener.applyUserProperties({ savecode: { value: c } }), r.code),
  ]);
  await settle(wp);
  expect(await wp.page.evaluate(() => [LOG.d.hauls, LOG.d.kinds.cod && LOG.d.kinds.cod.n])).toEqual([42, 3]);
  // given again (Wallpaper Engine gives its properties again at every start): nothing more
  const again = await wp.page.evaluate(
    c =>
      new Promise(done => {
        let went = false;
        addEventListener('beforeunload', () => (went = true));
        window.wallpaperPropertyListener.applyUserProperties({ savecode: { value: c } });
        setTimeout(() => done(went), 700);
      }),
    r.code
  );
  expect(again).toBe(false);
});

test('in a browser the drawer has the code and the app: a code pasted in is loaded, nonsense is said to be none', async ({
  wp,
}) => {
  await wp.boot({ we: false });
  const code = await wp.page.evaluate(async () => {
    LOG.d.hauls = 17;
    const c = await SAVE.code();
    LOG.d.hauls = 2;
    LOG.save();
    return c;
  });
  await wp.page.click('#gear');
  expect(await wp.page.locator('#appRow').isHidden()).toBe(true);
  await wp.page.fill('#codeIn', 'not a code');
  await wp.page.click('#codeLoad');
  await expect(wp.page.locator('#codeSay')).toHaveText('That is no code of a log');
  await wp.page.fill('#codeIn', code);
  await Promise.all([wp.page.waitForEvent('load', { timeout: 120000 }), wp.page.click('#codeLoad')]);
  await settle(wp);
  expect(await wp.page.evaluate(() => LOG.d.hauls)).toBe(17);
});
