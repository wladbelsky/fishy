'use strict';
/* ===== The service worker (stage 15): what lets the page be installed as an app and open with no network =====
   Only on the web (js/app.js registers it there; a page opened from the disk, as Wallpaper Engine opens it, has none).
   Earth Fleet's way: a file asked for with ?v=N never changes under that name, so once kept it is given from here (one
   start never mixes two versions of the scripts); everything else — the page above all — comes from the network first,
   and from the kept copy when there is no network or none answers in WAIT ms. One copy a file: a new ?v=N puts the old
   one out. The page is one copy whatever its address says (`key`: ?hour=22 and index.html are the same page). The
   music is not kept (some 110 MB): only its list. What the page had before this worker was there it hands over at the
   first start (`warm`), so the page opens with no network after one visit. */
const CACHE = 'fishy',
  WAIT = 4000;
/* what a request is kept under: a page by its folder, a file by its whole address */
const key = r => {
  const u = new URL(r.url);
  if (r.mode !== 'navigate') return r;
  u.search = '';
  u.pathname = u.pathname.replace(/index\.html$/, '');
  return u.href;
};
/* not kept: another site's, anything but a GET, the music and the sounds (the list of them is) */
const skip = r => {
  const u = new URL(r.url);
  return (
    r.method !== 'GET' ||
    u.origin !== location.origin ||
    (/\/assets\/audio\//.test(u.pathname) && !/\/tracks\.js$/.test(u.pathname))
  );
};
/* keep a response, and drop every other copy of the same file (the same path under another ?v) */
async function keep(c, k, res) {
  await c.put(k, res);
  const u = new URL(typeof k === 'string' ? k : k.url);
  for (const q of await c.keys()) {
    const v = new URL(q.url);
    if (v.pathname === u.pathname && v.search !== u.search) await c.delete(q);
  }
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (skip(r)) return;
  e.respondWith(
    (async () => {
      const c = await caches.open(CACHE),
        k = key(r),
        hit = await c.match(k);
      // (a file with its ?v kept is given as it is, and not fetched again behind it)
      if (hit && /[?&]v=\d+/.test(new URL(r.url).search)) return hit;
      const net = fetch(r).then(res => {
        if (res.ok && !res.redirected) e.waitUntil(keep(c, k, res.clone()).catch(() => {}));
        return res;
      });
      if (!hit) return net.catch(() => Response.error());
      // (it may lose the race below and fail later: nobody's error)
      net.catch(() => {});
      return Promise.race([net, new Promise(ok => setTimeout(() => ok(hit), WAIT))]).catch(() => hit);
    })()
  );
});
/* the page's own files, loaded before this worker was there: fetched again (the browser's cache has them) and kept */
self.addEventListener('message', e => {
  const urls = e.data && e.data.warm;
  if (!Array.isArray(urls)) return;
  e.waitUntil(
    caches.open(CACHE).then(c =>
      Promise.all(
        urls.map(async ([url, page]) => {
          const r = new Request(url, page ? { mode: 'same-origin' } : {});
          if (skip(r)) return;
          const res = await fetch(r).catch(() => null);
          if (res && res.ok && !res.redirected) await keep(c, page ? key({ url, mode: 'navigate' }) : r, res);
        })
      ).catch(() => {})
    )
  );
});
