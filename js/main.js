'use strict';
/* Scene init, the WE property listener, and the main loop.
 * Sim time is T (advances only in step); real time is RT(). */

let T = 0, paused = false, _raf = 0, _last = 0, _due = 0;
const RT = () => performance.now() / 1000;

const PAL = makePalette();
let SKYB = skyBodies(12);
const CAM = { x: 0, y: 0 };

/* The cursor, -1..1 across the window, eased. WE forwards mouse movement to wallpapers; when the
 * cursor leaves (or never arrives — a wallpaper under other windows) it settles back to centre. */
const MOUSE = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('mousemove', e => {
  const de = document.documentElement;
  MOUSE.tx = clamp(e.clientX / de.clientWidth * 2 - 1, -1, 1);
  MOUSE.ty = clamp(e.clientY / de.clientHeight * 2 - 1, -1, 1);
});
document.addEventListener('mouseleave', () => { MOUSE.tx = MOUSE.ty = 0; });
const AUD = new AudioAnalyzer();
let AUDIO_SRC = null;

/* WE hands us 128 floats ~30x a second. Registered at the end of <body>, per the WE docs. */
window.onAudio = arr => AUD.push(arr, RT());

/* ---------------------------------------------------------------- properties */

/* WE sends only the keys that changed, so every read is guarded. */
function applyUserProperties(p) {
  if (!p) return;
  const num = (k, f = 1) => p[k] !== undefined ? (p[k].value !== undefined ? p[k].value : p[k]) * f : undefined;
  const set = (cfgKey, key, f = 1) => { const v = num(key, f); if (v !== undefined) CFG[cfgKey] = v; };

  set('fixedHour', 'fixedhour');
  set('cycleMinutes', 'cycleminutes');
  set('audioSensitivity', 'audiosensitivity', 0.01);
  set('audioReactivity', 'audioreactivity', 0.01);
  set('biteFrequency', 'bitefrequency');
  set('fireflies', 'fireflies', 0.01);
  set('clouds', 'clouds', 0.01);
  set('parallax', 'parallax', 0.01);
  set('fpsLimit', 'fpslimit');

  const str = k => p[k] !== undefined ? String(p[k].value !== undefined ? p[k].value : p[k]) : undefined;
  const bool = k => p[k] !== undefined ? !!(p[k].value !== undefined ? p[k].value : p[k]) : undefined;
  const tm = str('timemode'); if (tm !== undefined) CFG.timeMode = tm;
  const ph = str('pixelheight'); if (ph !== undefined) CFG.pixelHeight = parseInt(ph, 10) || 270;
  for (const [c, k] of [['bite', 'bite'], ['showCatchLog', 'showcatchlog'], ['saveCatch', 'savecatch'],
                        ['birds', 'birds'], ['train', 'train'], ['reflections', 'reflections'], ['mirror', 'mirror']]) {
    const v = bool(k); if (v !== undefined) CFG[c] = v;
  }
  const sc = str('schemecolor');
  if (sc !== undefined) CFG.scheme = sc.split(' ').map(Number);
  relayout();
}

/* Everything sized in render-target pixels has to be laid out again whenever the target changes —
 * a window resize *or* a pixel-size change. Resizing only the target (as this once did) left every
 * layer at its old size inside a bigger target: the scene shrank and slid apart. One function, so
 * no caller can do half of it. */
function relayout() {
  if (!RENDER.renderer) return;           // properties can arrive before init
  RENDER.resize();
  LAYERS.layout();
  FISHER.layout();
  if (CLOUDS.items.length) CLOUDS.layout();
  VILLAGE.layout();
  TRAIN.layout();
}

window.wallpaperPropertyListener = {
  applyUserProperties,
  setPaused: v => { paused = !!v; if (paused) CATCH.save(true); },
};

// the only moments a wallpaper reliably gets to persist anything
addEventListener('pagehide', () => CATCH.save(true));
addEventListener('visibilitychange', () => { if (document.hidden) CATCH.save(true); });

/* ---------------------------------------------------------------- init */

function init() {
  const canvas = document.getElementById('c');
  RENDER.init(canvas);
  SKY.init(RENDER.bgScene);
  WATER.init(RENDER.fgScene, RENDER.rtBG.texture);
  FX.init(RENDER.fgScene);

  addEventListener('resize', relayout);
  addEventListener('orientationchange', () => setTimeout(relayout, 250));

  // the splash covers both loaders; the scene is built only once *both* have finished, or the
  // sprites silently miss their build and never appear
  let waiting = 4;
  const ready = () => {
    if (--waiting) return;
    LAYERS.build(RENDER.bgScene, RENDER.nearScene);
    CLOUDS.build(RENDER.cloudScene);
    BIRDS.build(RENDER.bgScene);
    VILLAGE.build(RENDER.bgScene);
    TRAIN.build(RENDER.bgScene, RENDER.trainScene);
    FISHER.build(RENDER.boatScene);
    UI.init();
    step(0);
    RENDER.draw();
    splash(1);
    startLoop();
    window.__ready = true;     // tools/snap.py and the harness wait on this, not on a timer
  };
  FISHER.load(ready);
  TRAIN.load(ready);
  CATCH.load(ready);
  LAYERS.load(p => splash(p * 0.85), ready);

  if (!window.wallpaperRegisterAudioListener) {
    // no WE: feed the analyzer a synthetic track so the preview is not silent
    AUDIO_SRC = new DemoSource(arr => window.onAudio(arr));
  }
}

let _splashGone = false;
function splash(p) {
  const bar = document.getElementById('splashbar');
  if (bar) bar.style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
  if (p >= 1 && !_splashGone) {
    _splashGone = true;
    const el = document.getElementById('splash');
    if (el) { el.classList.add('gone'); setTimeout(() => el.remove(), 600); }
  }
}

/* ---------------------------------------------------------------- loop */

/* Discrete peaks break the surface. Bass lands out on the open water, mid lands near the float
 * (so the rod and the splash read as the same event); highs drive sparkle, not splashes. */
function answerBeats() {
  for (const b of WORLD.takeBeats()) {
    CATCH.onBeat(b.strength);
    if (b.band === 'high' || b.strength < 0.15) continue;
    if (b.band === 'mid' && FISHER.floatPos) {
      const x = FISHER.floatPos.x + rand(-6, 6), y = FISHER.floatPos.y - 2;
      WATER.splash(x, y, b.strength * 0.8);
      FX.splash(x, y, b.strength * 0.5);
    } else {
      const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;
      const x = rand(-W * 0.45, W * 0.45), y = rand(-H * 0.46, horizonY - 6);
      WATER.splash(x, y, b.strength);
      FX.splash(x, y, b.strength * 0.7);
    }
  }
}

/* The bite's own splashes: the strike, and the fish coming out of the water. */
let _lastCatchState = 'idle';
function catchSplashes() {
  const st = CATCH.state;
  if (st !== _lastCatchState && FISHER.floatPos) {
    const { x, y } = FISHER.floatPos;
    if (st === 'hooked') { WATER.splash(x, y, 0.7); FX.splash(x, y, 0.6); }
    if (st === 'show') { WATER.splash(x, y, 1.0); FX.splash(x, y, 1.0); }
  }
  _lastCatchState = st;
}

function step(dt) {
  T += dt;
  AUD.gain = clamp(CFG.audioSensitivity, 0.2, 3);
  AUD.tick(RT());
  WORLD.update(dt, AUD);
  WIND.update(dt);
  const hour = sceneHour(RT());
  dayPalette(hour, PAL);
  SKYB = skyBodies(hour);
  SKY.update(PAL, SKYB, RENDER.W / RENDER.H);
  // the camera follows the cursor with a little lag, plus a slow drift underneath so the layers are
  // never quite still. Offsets are in px at depth 1 (the nearest layer); each layer scales them by its
  // depth, so the far shore barely moves and the reeds in front move most. The drift alone was all
  // there used to be — ~9 px over 90 s, under a pixel on the far shore — and read as no parallax.
  const ease = 1 - Math.exp(-dt * 3);
  MOUSE.x += (MOUSE.tx - MOUSE.x) * ease; MOUSE.y += (MOUSE.ty - MOUSE.y) * ease;
  // 16 px moved the near layers ~5 % of the frame edge to edge — too much for a background
  CAM.x = (Math.sin(T * 0.07) * 4 + MOUSE.x * 10) * CFG.parallax;
  CAM.y = (Math.sin(T * 0.045 + 1.3) * 1.5 - MOUSE.y * 4) * CFG.parallax;
  LAYERS.update(CAM.x, CAM.y, PAL, T);
  // the far shore, village and train move in whole pixels; pass C slides their band by the rest
  const fx = -CAM.x * VILLAGE.depth, fy = -CAM.y * VILLAGE.depth * 0.4;
  RENDER.bgShift.x = fx - Math.round(fx); RENDER.bgShift.y = fy - Math.round(fy);
  CLOUDS.update(dt, PAL, SKYB);
  BIRDS.update(dt, PAL, SKYB);
  VILLAGE.update(dt, PAL, clamp(SKYB.night, 0, 1), hour);
  TRAIN.update(dt, PAL, clamp(SKYB.night, 0, 1));
  WATER.update(T, dt, PAL, SKYB, WORLD.swell * (0.88 + 0.3 * WIND.k));   // wind roughens the lake a little
  FISHER.update(T, PAL, WORLD.swell, WORLD.rodLife, clamp(SKYB.night, 0, 1));
  FX.update(dt, PAL, SKYB, clamp(SKYB.night, 0, 1));
  CATCH.update(dt, clamp(SKYB.night, 0, 1));
  catchSplashes();
  answerBeats();
  RENDER.setGrade(PAL, clamp(SKYB.night, 0, 1));
}

/* One rAF chain only — stacking loops was a real bug in music-engine. */
function startLoop() {
  if (_raf) return;
  _last = RT(); _due = 0;
  _raf = requestAnimationFrame(frame);
}

function frame() {
  _raf = requestAnimationFrame(frame);
  const now = RT();
  let dt = now - _last; _last = now;
  if (dt > 0.25) dt = 0.25;              // a WE pause or a sleeping monitor must not integrate at once

  _due -= dt;
  if (_due > 0) return;
  _due += 1 / Math.max(10, CFG.fpsLimit);

  if (!paused) {
    for (let left = dt; left > 0; left -= 0.05) step(Math.min(0.05, left));
  }
  RENDER.draw();
}

/* URL params mirror the WE properties, for browser testing: ?hour=22&pixelheight=180 */
(function fromUrl() {
  const q = new URLSearchParams(location.search);
  if (!q.toString()) return;
  const p = {};
  for (const [k, v] of q) p[k.toLowerCase()] = { value: isNaN(+v) ? v : +v };
  if (p.hour) { p.timemode = { value: 'fixed' }; p.fixedhour = p.hour; }
  window.__urlProps = p;
})();

addEventListener('DOMContentLoaded', () => {
  if (window.__urlProps) applyUserProperties(window.__urlProps);
  init();
});
