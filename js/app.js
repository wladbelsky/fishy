'use strict';
/* ===== The page as an app (stage 15; the user, 2026-12-20: before the release) =====
   On the web only — opened from the disk (Wallpaper Engine) there is nothing of this, and a file it would ask for would
   be refused there: the manifest, the icons and the service worker (sw.js) are named only on http(s). Not under
   automation nor on this machine's own server (a worker there would give the old page when the server is down), unless
   the address says ?app; ?app=0: never. The browser's own offer to install is kept (`prompt`) and made by the drawer's
   button (js/settings.js); `told` is how it hears. */
const APP = {
  prompt: null,
  told: null,
  web:
    !window.wallpaperRegisterAudioListener &&
    /^https?:$/.test(location.protocol) &&
    QS.get('app') !== '0' &&
    (QS.has('app') || (!navigator.webdriver && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))),
  init() {
    if (!this.web) return;
    const add = (tag, a) => document.head.appendChild(Object.assign(document.createElement(tag), a));
    add('link', { rel: 'manifest', href: 'manifest.webmanifest' });
    add('meta', { name: 'theme-color', content: '#0b1130' });
    add('link', { rel: 'apple-touch-icon', href: 'assets/app/icon-180.png' });
    if ('serviceWorker' in navigator) {
      const first = !navigator.serviceWorker.controller;
      navigator.serviceWorker
        .register('sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(w => {
          // (the first start: what was loaded before the worker was there is handed to it to keep — the page's own
          // scripts and links, and whatever else the browser timed; its list of timings may be empty)
          if (!first || !w.active) return;
          const urls = new Set(
            [
              ...[...document.querySelectorAll('script[src], link[href]')].map(e => e.src || e.href),
              ...performance.getEntriesByType('resource').map(e => e.name),
            ].filter(u => u.startsWith(location.origin + '/'))
          );
          w.active.postMessage({ warm: [[location.href, true], ...[...urls].map(u => [u, false])] });
        })
        .catch(() => {
          /* no worker: the page is as it was, not installable everywhere */
        });
    }
    addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.prompt = e;
      if (this.told) this.told();
    });
    addEventListener('appinstalled', () => {
      this.prompt = null;
      if (this.told) this.told();
    });
  },
  /* the browser's question, asked when the drawer's button is pressed (once: a second press finds none) */
  install() {
    const p = this.prompt;
    if (!p) return;
    this.prompt = null;
    if (this.told) this.told();
    Promise.resolve()
      .then(() => p.prompt())
      .catch(() => {});
    if (p.userChoice) p.userChoice.catch(() => {});
  },
};
APP.init();
