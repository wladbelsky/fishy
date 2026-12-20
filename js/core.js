'use strict';
/* ===== Shared utils, settings, the quality presets and the day cycle =====
   three.js r187, WebGPURenderer (WebGL 2 as its fallback). **Colour management is on**: hex colours are sRGB, lit in
   linear light, tone-mapped at the end of the render pipeline; light intensities are physical (no ×π).
   1 unit = 1 m; +X east, +Y up, +Z south. */
const V3 = THREE.Vector3;
const DEG = Math.PI / 180,
  TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[(Math.random() * arr.length) | 0];
const wrap01 = t => t - Math.floor(t);
function angleWrap(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
/* a small seeded stream (mulberry32) for what must be the same at every start: the world, the stars, a model's detail.
   Generation never draws from Math.random. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Settings. Defaults mirror project.json; applyUserProperties (js/main.js) writes into this, ?url parameters win. */
const CFG = {
  cam: 'horizon', // 'horizon' (perspective, the sky in the frame) | 'iso' (orthographic, as the sibling wallpapers')
  camFollow: true, // the horizon view swings after the ship (Wallpaper Engine's switch; a browser's always does)
  zoom: 100, // %
  timeMode: 'real', // real | fixed | cycle
  fixedHour: 18,
  cycleMinutes: 20,
  audioSensitivity: 1,
  audioReactivity: 1,
  quality: 'auto', // 'auto' | 'low' | 'high' — see the presets below
  low: false,
  samples: 4, // multisampling of the scene pass (the canvas itself has none)
  dpr: 1.5, // the most the device's pixel ratio is taken as
  weather: 'auto', // or held: a name of FRONT.HELD (js/front.js)
  clouds: 1, // how much of the sky they take, × the usual
  steer: true, // clicks steer the ship (off: the skipper always has her)
  compass: true, // the compass is shown
  instruments: true, // the engine telegraph and the gauges are
  card: true, // a haul's card is
  atlas: true, // the atlas' button is
  awards: true, // the yard's button and the slips (js/yard.js)
  shipName: '', // her name, if the user gives her one of their own
  bloom: true,
  scheme: [0.22, 0.35, 0.45],
  we: typeof window.wallpaperRegisterAudioListener === 'function',
};

/* ===== Quality (Pit Wall's scheme, by way of Earth Fleet) =====
   low: no multisampling (in Pit Wall it was more than half of every frame), fewer pixels, 30 frames a second.
   auto: the graphics card's name, where the browser tells it, decides first (Intel UHD / HD / Iris, AMD's built-in
   Radeon Graphics / Vega, a telephone's, drawing without a card: low); a card it does not know starts on high and is
   measured a minute in (AUTOQ, js/main.js) — too slow, and it gets low from then on, kept by the card's name in
   fishy.autoq. ?q=low|high|auto; the WE property `quality`, kept in fishy.quality (WE gives its properties once, and a
   change of preset loads the page again). */
const QS = new URLSearchParams(location.search);
if (QS.has('q')) CFG.quality = QS.get('q');
else
  try {
    CFG.quality = localStorage.getItem('fishy.quality') || 'auto';
  } catch (e) {
    /* no storage: auto */
  }
/* the card's name, asked as the renderer asks (high-performance: a PC with a card and Intel graphics is judged by the
   card); the probe context is let go at once */
function gpuName() {
  try {
    const g = document.createElement('canvas').getContext('webgl', { powerPreference: 'high-performance' }),
      e = g && g.getExtension('WEBGL_debug_renderer_info'),
      n = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : g ? String(g.getParameter(g.RENDERER)) : '';
    const lose = g && g.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return n;
  } catch (q) {
    return '';
  }
}
function weakGPU(n) {
  return (
    (/Intel/i.test(n) && /(UHD|HD Graphics|Iris)/i.test(n) && !/Arc/i.test(n)) ||
    (/AMD|ATI/i.test(n) &&
      /Radeon/i.test(n) &&
      /(Radeon\(TM\) (R\d |Vega \d+ )?Graphics|Vega \d+|\b\d{3}M\b)/i.test(n) &&
      !/\bRX\b|\bPro\b/i.test(n)) ||
    /Mali|Adreno|PowerVR/i.test(n) ||
    (!navigator.webdriver && /SwiftShader|llvmpipe|softpipe|Basic Render/i.test(n))
  );
}
CFG.gpu = CFG.quality === 'auto' ? gpuName() : '';
CFG.autoq = (() => {
  try {
    const a = JSON.parse(localStorage.getItem('fishy.autoq') || 'null');
    // low is tried afresh after three days: it may have been a busy PC's verdict, not the card's (AUTOQ, js/main.js)
    const old = a && a.q === 'low' && Date.now() - a.at > 3 * 864e5;
    return a && a.gpu === CFG.gpu && !old ? a : null;
  } catch (e) {
    return null;
  }
})();
CFG.phone =
  typeof matchMedia === 'function' &&
  matchMedia('(pointer: coarse)').matches &&
  Math.min(screen.width, screen.height) < 900;
CFG.low =
  CFG.quality === 'low' ||
  (CFG.quality === 'auto' && (CFG.autoq ? CFG.autoq.q === 'low' : CFG.phone || weakGPU(CFG.gpu)));
// a telephone's screen is dense: at 1.25 it would be drawn at a third of its pixels; RES takes it down where it cannot keep up
if (CFG.low) Object.assign(CFG, { samples: 0, dpr: CFG.phone ? 2 : 1.25 });
if (QS.has('aa')) CFG.samples = +QS.get('aa') || 0;
// one thing off for a measurement (perfFlags, js/main.js: Wallpaper Engine passes no address)
CFG.perf = {};
try {
  const f = (CFG.perf = JSON.parse(localStorage.getItem('fishy.perf') || '{}') || {});
  if (f.bloom === false) CFG.bloom = false;
} catch (e) {
  /* no storage */
}

/* ===== The day cycle =====
   Key frames round the clock; everything between them is interpolated, so the scene never switches state, it drifts.
   Hours must stay sorted and wrap 0..24. Colours are sRGB hex, mixed in linear light.
     skyTop / skyHor  the sky's gradient      sun   the light's own colour (the sun's or the moon's)
     amb   the ambient fill                   fog   what the distance fades towards
     water the sea's base colour              star  how visible the stars are, 0..1 */
const DAY_KEYS = [
  {
    h: 0.0,
    skyTop: 0x060a1e,
    skyHor: 0x16203f,
    sun: 0xaebee0,
    amb: 0x1b2444,
    fog: 0x1a2240,
    water: 0x0b1130,
    star: 1.0,
  },
  {
    h: 4.5,
    skyTop: 0x0d1430,
    skyHor: 0x33304f,
    sun: 0x9fb0d8,
    amb: 0x252c4e,
    fog: 0x2b3050,
    water: 0x121a38,
    star: 0.65,
  },
  {
    h: 6.0,
    skyTop: 0x2a3566,
    skyHor: 0xe08a62,
    sun: 0xffb27a,
    amb: 0x4a4668,
    fog: 0x6a5873,
    water: 0x2d3356,
    star: 0.15,
  },
  { h: 7.5, skyTop: 0x5a86c4, skyHor: 0xf2c09a, sun: 0xffd9a8, amb: 0x7d87a6, fog: 0xa9b0c4, water: 0x4a6b9c, star: 0 },
  {
    h: 10.0,
    skyTop: 0x4e8ad6,
    skyHor: 0xbcdcf0,
    sun: 0xfff2d0,
    amb: 0x9fb2c8,
    fog: 0xc2d4e4,
    water: 0x3f6fa8,
    star: 0,
  },
  {
    h: 13.0,
    skyTop: 0x4a90e2,
    skyHor: 0xcfe6f5,
    sun: 0xffffee,
    amb: 0xaec0d4,
    fog: 0xcfe0ee,
    water: 0x3a74b4,
    star: 0,
  },
  {
    h: 16.5,
    skyTop: 0x5a92d2,
    skyHor: 0xe8d8bc,
    sun: 0xffe9bc,
    amb: 0xa8aec0,
    fog: 0xc8c4c8,
    water: 0x45709e,
    star: 0,
  },
  {
    h: 19.0,
    skyTop: 0x44497e,
    skyHor: 0xef8f63,
    sun: 0xff9e62,
    amb: 0x6a5a74,
    fog: 0x8c6e78,
    water: 0x3a3f70,
    star: 0.05,
  },
  {
    h: 20.5,
    skyTop: 0x20244c,
    skyHor: 0x8a5a76,
    sun: 0xd88a86,
    amb: 0x3c3a5e,
    fog: 0x4a3f60,
    water: 0x1c2244,
    star: 0.45,
  },
  {
    h: 22.0,
    skyTop: 0x0a0f26,
    skyHor: 0x1d2748,
    sun: 0xaebee0,
    amb: 0x202848,
    fog: 0x1e2644,
    water: 0x0d1332,
    star: 0.95,
  },
];
const PAL_COLS = ['skyTop', 'skyHor', 'sun', 'amb', 'fog', 'water'];
const _palTmp = new THREE.Color();
function makePalette() {
  const p = { star: 0 };
  for (const k of PAL_COLS) p[k] = new THREE.Color();
  return p;
}
/* hour in [0, 24) → palette, written into `out` so the main loop allocates nothing */
function dayPalette(hour, out) {
  hour = wrap01(hour / 24) * 24;
  let i = DAY_KEYS.length - 1;
  for (let k = 0; k < DAY_KEYS.length; k++) if (DAY_KEYS[k].h <= hour) i = k;
  const a = DAY_KEYS[i],
    b = DAY_KEYS[(i + 1) % DAY_KEYS.length];
  let span = b.h - a.h;
  if (span <= 0) span += 24;
  let into = hour - a.h;
  if (into < 0) into += 24;
  const t = span > 0 ? clamp(into / span, 0, 1) : 0;
  for (const k of PAL_COLS) out[k].setHex(a[k]).lerp(_palTmp.setHex(b[k]), t);
  out.star = lerp(a.star, b.star, t);
  return out;
}

/* Where the light sits. The sun and the moon each ride their own arc and are tracked apart, because around dawn and
   dusk both are in the sky. An arc is parameterised so that `up` = sin(angle): +1 at the zenith, 0 at the horizon,
   negative once it has set — a body is hidden while `up` < 0, and `up` doubles as the light's strength.
   `x` = −cos(angle): −1 where it rises through +1 where it sets.
   A long summer day, 05:30 → 20:00, chosen to match DAY_KEYS: 6:00 still reads as sunrise and 19:00 as sunset. */
const SUNRISE = 5.5,
  SUNSET = 20.0;
/* one body's elevation over the whole 24 h: a positive hump of `len` hours while it is up, then a negative one of
   24 − len while it is under the world; continuous at both crossings */
function skyArc(hour, rise, len) {
  const e = wrap01((hour - rise) / 24) * 24,
    up = e <= len,
    a = Math.PI * (up ? e / len : (e - len) / (24 - len));
  return up ? { up: Math.sin(a), x: -Math.cos(a) } : { up: -Math.sin(a), x: Math.cos(a) };
}
function skyBodies(hour) {
  const dayLen = SUNSET - SUNRISE,
    sun = skyArc(hour, SUNRISE, dayLen),
    moon = skyArc(hour, SUNSET, 24 - dayLen);
  // a body fades out as it touches the horizon instead of popping
  sun.vis = smoothstep(-0.06, 0.03, sun.up);
  moon.vis = smoothstep(-0.04, 0.04, moon.up) * (1 - smoothstep(0.02, 0.3, sun.up));
  // darkness follows the sun's elevation, not the clock: one source of truth for the light
  const night = 1 - smoothstep(-0.1, 0.22, sun.up);
  return { sun, moon, night, day: sun.up > 0 };
}
/* the hour the scene shows, from CFG and the wall clock; `t` is the sim's seconds (the cycle stops with a pause) */
/* s the scene is behind the clock: while what a pause held up is worked off (AWAY, js/main.js) */
let BEHIND = 0;
function sceneHour(t) {
  if (CFG.timeMode === 'fixed') return clamp(CFG.fixedHour, 0, 24) % 24;
  if (CFG.timeMode === 'cycle') return wrap01(t / (Math.max(1, CFG.cycleMinutes) * 60)) * 24;
  const d = new Date(Date.now() - BEHIND * 1000);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

/* The moon's phase from the date: 0 new, 0.5 full, 1 new again (the synodic month from the new moon of 6 January 2000,
   18:14 UTC; good to a few hours, which is far finer than the disc shows) */
const MOON_MONTH = 29.530588853,
  MOON_NEW = Date.UTC(2000, 0, 6, 18, 14);
function moonPhase(ms) {
  return wrap01((ms - MOON_NEW) / 864e5 / MOON_MONTH);
}

/* ===== Generated textures =====
   Nothing is loaded from a file (see CLAUDE.md): these are made at the start from a seeded stream, the same at every
   start. Both tile, with mipmaps, as data (no colour space).
     TEX.noise   r: large soft fbm (clouds)   g: a second, another seed (clouds' detail, the moon's seas)
                 b: fine grain (foam's breakup)   a: lace — thin bright lines round dark cells (foam)
     TEX.ripple  rg: the slope of a small-wave height field (0.5 = level)   b: that height   a: a coarser lace */
function tileNoise(N, seed, base, octaves) {
  const out = new Float32Array(N * N),
    r = seeded(seed);
  let amp = 1,
    sum = 0;
  for (let o = 0; o < octaves; o++) {
    const P = base << o,
      lat = new Float32Array(P * P);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    const cell = N / P;
    for (let y = 0; y < N; y++) {
      const fy = y / cell,
        y0 = Math.floor(fy),
        ty = fy - y0,
        sy = ty * ty * (3 - 2 * ty),
        ya = (y0 % P) * P,
        yb = ((y0 + 1) % P) * P;
      for (let x = 0; x < N; x++) {
        const fx = x / cell,
          x0 = Math.floor(fx),
          tx = fx - x0,
          sx = tx * tx * (3 - 2 * tx),
          xa = x0 % P,
          xb = (x0 + 1) % P;
        const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx,
          b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
        out[y * N + x] += (a + (b - a) * sy) * amp;
      }
    }
    sum += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
function dataTex(N, chan) {
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++)
    for (let c = 0; c < 4; c++) d[i * 4 + c] = clamp(Math.round(chan[c][i] * 255), 0, 255);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
const TEX = (() => {
  const N = 256,
    stretch = (a, lo, hi) => a.map(v => clamp((v - lo) / (hi - lo), 0, 1)),
    lace = (a, p) => a.map(v => Math.pow(1 - Math.abs(2 * clamp((v - 0.5) * 2.4 + 0.5, 0, 1) - 1), p));
  const big = tileNoise(N, 11, 4, 6),
    alt = tileNoise(N, 23, 4, 6),
    fine = tileNoise(N, 37, 32, 3),
    cells = tileNoise(N, 41, 16, 3),
    h = tileNoise(N, 53, 8, 5),
    cells2 = tileNoise(N, 67, 6, 3);
  // the slope of the small waves' height field, by central differences across the wrap
  const sx = new Float32Array(N * N),
    sy = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      sx[i] = 0.5 + (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * 9;
      sy[i] = 0.5 + (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 9;
    }
  return {
    noise: dataTex(N, [stretch(big, 0.2, 0.8), stretch(alt, 0.2, 0.8), stretch(fine, 0.15, 0.85), lace(cells, 2.2)]),
    ripple: dataTex(N, [sx, sy, stretch(h, 0.2, 0.8), lace(cells2, 1.6)]),
  };
})();
