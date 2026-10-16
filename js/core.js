'use strict';
/* Utils, runtime config, and the day cycle: palettes + where the sun/moon sits.
 * Everything here is pure — no THREE objects are built, no state is mutated per frame. */

/* ---------------------------------------------------------------- utils */

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[(Math.random() * arr.length) | 0];
const wrap01 = t => t - Math.floor(t);
/* shortest-path interpolation on a 24 h clock */
const lerpHour = (a, b, t) => { let d = b - a; if (d > 12) d -= 24; if (d < -12) d += 24; return wrap01((a + d * t) / 24) * 24; };

/* Every image comes from the js/assets.js bundle (tools/gen_assets.py) as a data: URI.
 * Loading files instead breaks the wallpaper opened straight from disk: on file:// Chrome makes
 * each file its own origin, so the texture request is refused and WebGL would refuse the image
 * anyway. The bundle is cache-busted by its own ?v=N, so textures need no separate version. */
const asset = path => {
  const uri = typeof ASSETS !== 'undefined' && ASSETS[path];
  if (!uri) console.warn('asset not bundled, run tools/gen_assets.py:', path);
  return uri || path;
};

/* ---------------------------------------------------------------- config
 * Defaults mirror project.json. applyUserProperties() in main.js writes into this. */

const CFG = {
  pixelHeight: 270,       // internal render height; width follows the aspect ratio
  timeMode: 'real',       // real | fixed | cycle
  fixedHour: 18,
  cycleMinutes: 20,
  audioSensitivity: 1,
  audioReactivity: 1,
  bite: true,
  biteFrequency: 5,
  showCatchLog: true,
  saveCatch: true,
  fireflies: 1,
  clouds: 1,
  birds: true,
  train: true,
  reflections: true,
  mirror: true,           // reflections at screen resolution (pass C), not on the 270-row grid
  parallax: 1,
  fpsLimit: 30,
  scheme: [0.22, 0.35, 0.45],
};

/* ---------------------------------------------------------------- day cycle
 * Key frames round the clock; everything between them is interpolated, so the scene
 * never switches state, it drifts. Hours must stay sorted and wrap 0..24.
 *
 *   sky*  sky gradient      sun   the light's own colour (sun or moon)
 *   amb   ambient fill      fog   atmospheric haze layers fade towards with distance
 *   water surface base      star  star visibility 0..1      fly  firefly visibility 0..1 */

const DAY_KEYS = [
  { h: 0.0,  skyTop: 0x060a1e, skyHor: 0x16203f, sun: 0xaebee0, amb: 0x1b2444, fog: 0x1a2240, water: 0x0b1130, star: 1.00, fly: 1.00 },
  { h: 4.5,  skyTop: 0x0d1430, skyHor: 0x33304f, sun: 0x9fb0d8, amb: 0x252c4e, fog: 0x2b3050, water: 0x121a38, star: 0.65, fly: 0.70 },
  { h: 6.0,  skyTop: 0x2a3566, skyHor: 0xe08a62, sun: 0xffb27a, amb: 0x4a4668, fog: 0x6a5873, water: 0x2d3356, star: 0.15, fly: 0.20 },
  { h: 7.5,  skyTop: 0x5a86c4, skyHor: 0xf2c09a, sun: 0xffd9a8, amb: 0x7d87a6, fog: 0xa9b0c4, water: 0x4a6b9c, star: 0.00, fly: 0.00 },
  { h: 10.0, skyTop: 0x4e8ad6, skyHor: 0xbcdcf0, sun: 0xfff2d0, amb: 0x9fb2c8, fog: 0xc2d4e4, water: 0x3f6fa8, star: 0.00, fly: 0.00 },
  { h: 13.0, skyTop: 0x4a90e2, skyHor: 0xcfe6f5, sun: 0xffffee, amb: 0xaec0d4, fog: 0xcfe0ee, water: 0x3a74b4, star: 0.00, fly: 0.00 },
  { h: 16.5, skyTop: 0x5a92d2, skyHor: 0xe8d8bc, sun: 0xffe9bc, amb: 0xa8aec0, fog: 0xc8c4c8, water: 0x45709e, star: 0.00, fly: 0.00 },
  // golden hour: without it 16:30 -> 19:00 was one blend of noon blue into dusk, and at 17:30 only
  // the clouds were warm while the mountains and the lake still read as midday
  { h: 18.0, skyTop: 0x587cbc, skyHor: 0xf2c28c, sun: 0xffc278, amb: 0xae9a94, fog: 0xd2b29c, water: 0x4a6290, star: 0.00, fly: 0.05 },
  { h: 19.0, skyTop: 0x44497e, skyHor: 0xef8f63, sun: 0xff9e62, amb: 0x6a5a74, fog: 0x8c6e78, water: 0x3a3f70, star: 0.05, fly: 0.25 },
  { h: 20.5, skyTop: 0x20244c, skyHor: 0x8a5a76, sun: 0xd88a86, amb: 0x3c3a5e, fog: 0x4a3f60, water: 0x1c2244, star: 0.45, fly: 0.75 },
  { h: 22.0, skyTop: 0x0a0f26, skyHor: 0x1d2748, sun: 0xaebee0, amb: 0x202848, fog: 0x1e2644, water: 0x0d1332, star: 0.95, fly: 1.00 },
];

const _COL_KEYS = ['skyTop', 'skyHor', 'sun', 'amb', 'fog', 'water'];
const _NUM_KEYS = ['star', 'fly'];

/* Mixes two key frames into `out` (an object of THREE.Color + numbers), allocation-free. */
function _mixKeys(a, b, t, out) {
  for (const k of _COL_KEYS) out[k].setHex(a[k]).lerp(_tmpCol.setHex(b[k]), t);
  for (const k of _NUM_KEYS) out[k] = lerp(a[k], b[k], t);
  return out;
}

let _tmpCol = null;

function makePalette() {
  if (!_tmpCol) _tmpCol = new THREE.Color();
  const p = { star: 0, fly: 0 };
  for (const k of _COL_KEYS) p[k] = new THREE.Color();
  return p;
}

/* hour in [0,24) -> palette. Writes into `out` so the main loop allocates nothing. */
function dayPalette(hour, out) {
  hour = wrap01(hour / 24) * 24;
  let i = DAY_KEYS.length - 1;
  for (let k = 0; k < DAY_KEYS.length; k++) if (DAY_KEYS[k].h <= hour) i = k;
  const a = DAY_KEYS[i], b = DAY_KEYS[(i + 1) % DAY_KEYS.length];
  let span = b.h - a.h; if (span <= 0) span += 24;
  let into = hour - a.h; if (into < 0) into += 24;
  return _mixKeys(a, b, span > 0 ? clamp(into / span, 0, 1) : 0, out);
}

/* Where the light sits.
 *
 * Sun and moon each ride their own arc and are tracked independently, because around dawn and
 * dusk *both* are in the sky and neither is simply "the other one". An arc is parameterised so
 * that `up` = sin(angle): +1 at the zenith, 0 at the horizon, negative once it has set — so a
 * body is simply hidden while `up < 0`, and `up` doubles as the light's strength.
 *
 * `x` = -cos(angle): -1 where it rises (east, screen left) through +1 where it sets (screen right).
 *
 * A long summer day, 05:30 -> 20:00, chosen to match DAY_KEYS: 6:00 still reads as sunrise and
 * 19:00 as sunset, which a 6->18 arc got wrong (it had the sun already down at 19:00). */
const SUNRISE = 5.5, SUNSET = 20.0;

/* One body's elevation over the whole 24 h: a positive hump of length `len` while it is up,
 * then a negative one of length 24-len while it is under the world. Continuous at both crossings.
 * Feeding the whole day into one hump (the first attempt) lapped the short moon arc 2.5x and had
 * it rising and setting several times a night. */
function _arc(hour, rise, len) {
  const e = wrap01((hour - rise) / 24) * 24;          // hours since it rose
  const up = e <= len;
  const a = Math.PI * (up ? e / len : (e - len) / (24 - len));
  return up ? { up: Math.sin(a), x: -Math.cos(a) } : { up: -Math.sin(a), x: Math.cos(a) };
}

function skyBodies(hour) {
  const dayLen = SUNSET - SUNRISE;
  const sun = _arc(hour, SUNRISE, dayLen);
  const moon = _arc(hour, SUNSET, 24 - dayLen);
  // a body fades out as it touches the horizon instead of popping
  sun.vis = smoothstep(-0.06, 0.03, sun.up);
  moon.vis = smoothstep(-0.04, 0.04, moon.up) * (1 - smoothstep(0.02, 0.30, sun.up));
  // darkness follows the sun's elevation, not the clock — one source of truth for light
  const night = 1 - smoothstep(-0.10, 0.22, sun.up);
  return { sun, moon, night, day: sun.up > 0 };
}

/* The hour the scene should show, from CFG + wall clock. `rt` is seconds since start. */
function sceneHour(rt) {
  if (CFG.timeMode === 'fixed') return clamp(CFG.fixedHour, 0, 24) % 24;
  if (CFG.timeMode === 'cycle') return wrap01(rt / (Math.max(1, CFG.cycleMinutes) * 60)) * 24;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}
