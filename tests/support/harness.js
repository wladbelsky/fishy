/* Test harness: a `wp` fixture that boots the wallpaper deterministically and drives it.
   - Math.random is a seeded PRNG (SEED env, default 1), installed before the wallpaper's scripts run;
   - Date is fixed (21 June 2026, 12:00 UTC by default; the browser runs in UTC — see playwright.config.js);
   - requestAnimationFrame never fires: time only advances through wp.sim(sec) (step(0.05) per tick), and real time is
     the sim's (?simclock);
   - Wallpaper Engine mode by default (wallpaperRegisterAudioListener is defined; audio is fed by wp.sim(sec, 'bass'));
     { we: false } boots a plain browser;
   - localStorage is cleared on the first load of a page (a reload keeps it — persistence tests);
   - the WebGL 2 backend of WebGPURenderer (?gl=webgl2); { gl: 'webgpu' } leaves it out (tests/webgpu.spec.js, in the
     headed `webgpu` project: a headless Chromium drops its WebGPU instance).
   Every test using `wp` fails if the page logged an error or threw. */
const base = require('@playwright/test');
const fs = require('fs');

const SEED = Number(process.env.SEED || 1);
if (!Number.isInteger(SEED)) throw new Error(`SEED must be an integer, got '${process.env.SEED}'`);

function initScript({ seed, we, keep }) {
  let s = seed >>> 0; // mulberry32
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    if (!keep && !sessionStorage.getItem('__t_boot')) {
      localStorage.clear();
      sessionStorage.setItem('__t_boot', '1');
    }
  } catch (e) {
    /* no storage (a page opened from a file may have none) */
  }
  // no frame loop: tests step the simulation themselves. (But for three's own wait for pixels read back on WebGL, which
  // asks its fence again in the next frame: without one a picture never comes)
  window.requestAnimationFrame = f => (/clientWaitSync/.test(String(f)) ? setTimeout(f, 1) : 0);
  // WebGPU: every render pipeline made is counted (one made after the start is a blocking compile: a hitch)
  window.__pipes = 0;
  if (window.GPUDevice)
    for (const k of ['createRenderPipeline', 'createRenderPipelineAsync']) {
      const make = GPUDevice.prototype[k];
      GPUDevice.prototype[k] = function (...a) {
        window.__pipes++;
        return make.apply(this, a);
      };
    }
  if (we)
    window.wallpaperRegisterAudioListener = cb => {
      window.__audio = cb;
    };
  // in the page: __t.sim(sec) steps the world, __t.render() draws one frame as three's animation loop would
  window.__t = {
    /* what Wallpaper Engine would hand over thirty times a second: 64 bands a channel, bass first */
    SPECTRA: {
      bass: i => (i % 64 < 6 ? 0.9 : 0.02),
      mid: i => (i % 64 >= 10 && i % 64 < 28 ? 0.8 : 0.02),
      high: i => (i % 64 >= 40 ? 0.8 : 0.02),
      silence: () => 0,
    },
    sim(sec, audio) {
      const n = Math.round(sec / 0.05),
        f = audio && this.SPECTRA[audio],
        arr = f && Array.from({ length: 128 }, (_, i) => f(i));
      for (let i = 0; i < n; i++) {
        // a beat every half second: the level drops for one step, so the analyzer sees an onset
        if (arr && window.__audio) window.__audio(i % 10 === 9 ? arr.map(x => x * 0.2) : arr);
        step(0.05);
      }
      return { steps: n, t: T };
    },
    /* properties as Wallpaper Engine gives them: { camera: 'iso' } */
    props(o) {
      const p = {};
      for (const k in o) p[k] = { value: o[k] };
      window.wallpaperPropertyListener.applyUserProperties(p);
    },
    render() {
      renderer._nodes.nodeFrame.update();
      renderFrame();
      this.finish();
    },
    /* wait for the frame to be drawn: a test's frames must not pile up in the GPU process behind it (Pit Wall: SwiftShader
       drew them on after their test, and the next one could not get a browser context for minutes). A pixel read back is
       a wait the browser cannot skip. */
    finish() {
      const g =
        this._g ||
        (this._g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', {
          willReadFrequently: true,
        }));
      g.drawImage(renderer.domElement, 0, 0, 1, 1);
      g.getImageData(0, 0, 1, 1);
    },
    jpeg(q) {
      this.render();
      return renderer.domElement.toDataURL('image/jpeg', q || 0.92).split(',')[1];
    },
    /* the canvas sampled 320 × 180: its mean colour (0–255), how much it varies (a blank frame has spread 0), and the
       mean of its top and bottom thirds */
    stats() {
      this.render();
      const cv = document.createElement('canvas');
      cv.width = 320;
      cv.height = 180;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(renderer.domElement, 0, 0, 320, 180);
      const b = g.getImageData(0, 0, 320, 180).data,
        m = [0, 0, 0],
        top = [0, 0, 0],
        bot = [0, 0, 0];
      let lo = 255,
        hi = 0;
      for (let i = 0; i < b.length; i += 4) {
        const row = Math.floor(i / 4 / 320),
          part = row < 60 ? top : row >= 120 ? bot : null;
        for (let c = 0; c < 3; c++) {
          m[c] += b[i + c];
          if (part) part[c] += b[i + c];
        }
        const l = (b[i] + b[i + 1] + b[i + 2]) / 3;
        lo = Math.min(lo, l);
        hi = Math.max(hi, l);
      }
      const n = b.length / 4;
      return {
        mean: m.map(x => x / n),
        top: top.map(x => x / (n / 3)),
        bottom: bot.map(x => x / (n / 3)),
        spread: hi - lo,
      };
    },
    /* every mesh's vertex buffers: WebGPU takes 8 a pipeline, the tests' WebGL 2 would let more pass */
    buffers() {
      let most = 0,
        who = '';
      scene.traverse(o => {
        if (!o.geometry) return;
        const n = Object.keys(o.geometry.attributes).length + (o.isInstancedMesh ? 1 + (o.instanceColor ? 1 : 0) : 0);
        if (n > most) {
          most = n;
          who = o.name || o.type;
        }
      });
      return { most, who };
    },
  };
}

class Wallpaper {
  constructor(page, errors) {
    this.page = page;
    this.errors = errors;
    this.installed = false;
  }
  /* load the wallpaper; query e.g. '?hour=0'; url: another address altogether (a page opened from the disk) */
  async boot({
    seed = SEED,
    we = true,
    query = '',
    time = '2026-06-21T12:00:00Z',
    splash = false,
    keep = false,
    url,
    gl = 'webgl2',
  } = {}) {
    if (!this.installed) {
      await this.page.clock.setFixedTime(new Date(time));
      await this.page.addInitScript(initScript, { seed, we, keep });
      this.installed = true;
    }
    if (gl === 'webgl2' && !/[?&]gl=/.test(query)) query += (query ? '&' : '?') + 'gl=webgl2';
    // (the weather is the clock's: a test that does not ask for any has a fair day)
    if (!/[?&]weather=/.test(query)) query += (query ? '&' : '?') + 'weather=fair';
    if (!/[?&]simclock/.test(query)) query += (query ? '&' : '?') + 'simclock';
    await this.page.goto((url || '/index.html') + query, { timeout: 120000 });
    if (!(await this.page.evaluate(() => typeof ready !== 'undefined' && ready)))
      throw new Error('wallpaper did not initialise');
    await this.page.waitForFunction(() => shadersReady, null, { timeout: 120000, polling: 50 }); // the shader warm-up
    if (!splash)
      await this.page.evaluate(() => {
        const s = document.getElementById('splash');
        if (s) s.style.display = 'none';
      });
    return this;
  }
  run(fn, arg) {
    return this.page.evaluate(fn, arg);
  }
  sim(sec, audio) {
    return this.page.evaluate(([s, a]) => __t.sim(s, a), [sec, audio]);
  }
  /* one frame of the canvas into a JPEG file */
  async shot(file, q) {
    fs.writeFileSync(file, Buffer.from(await this.page.evaluate(q => __t.jpeg(q), q), 'base64'));
  }
}

const test = base.test.extend({
  errors: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push('console.error: ' + m.text());
    });
    await use(errors);
  },
  wp: async ({ page, errors }, use) => {
    await use(new Wallpaper(page, errors));
    base.expect(errors, 'the page logged errors').toEqual([]);
  },
});

module.exports = { test, expect: base.expect, SEED, Wallpaper };
