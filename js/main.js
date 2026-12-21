'use strict';
/* ===== Renderer, the scene, the render pipeline, the main loop, Wallpaper Engine properties =====
   The machinery round the frame is Pit Wall's, by way of Earth Fleet: the canvas has no multisampling and no depth
   (the scene pass multisamples itself, CFG.samples), colour management with the tone mapping at the end, the frame
   limit (VSYNC), the resolution that follows the frame rate on the low preset (RES), the quality measured on an unknown
   card (AUTOQ), every shader made under the splash and a few frames waited for (warm, settle), perfReport.
   Sim time is T (advances only in step); real time is RT(). */
let renderer, scene, sunLight, fillLight, hemi;
let T = 0,
  paused = false,
  fpsLimit = CFG.low ? 30 : 60,
  lastMs = 0,
  ready = false,
  shadersReady = false;
/* ?simclock: real time is the sim's (the tests: the audio analyzer and everything timed by RT() go by the steps) */
const SIMCLOCK = QS.has('simclock');
const RT = () => (SIMCLOCK ? T : performance.now() / 1000);
if (QS.has('fps')) fpsLimit = parseFloat(QS.get('fps')) || 0; // 0: no limit (to measure)
const TIME_SCALE = Math.max(1, Math.round(parseFloat(QS.get('ts') || '1')));

const PAL = makePalette();
let SKYB = skyBodies(12);
const AUD = new AudioAnalyzer();
let AUDIO_SRC = null;
/* WE hands over 128 floats ~30 times a second; registered at the end of <body>, as its docs ask */
window.onAudio = arr => AUD.push(arr, RT());

/* ---- URL parameters: every property by its key (?camera=iso&bloom=0), and ?hour=22 for a fixed hour, ?cam= for
   short. What the address names wins over the properties and the browser's settings. ---- */
const URLP = (() => {
  const p = {};
  for (const [k, v] of QS) p[k.toLowerCase()] = { value: v === '' || isNaN(+v) ? v : +v };
  if (p.hour) {
    p.timemode = { value: 'fixed' };
    p.fixedhour = p.hour;
  }
  if (p.cam) p.camera = p.cam;
  return p;
})();
/* ?wseed=N another world; ?at=x,z a place in it to start at (metres: +X east, +Z south) */
if (QS.has('wseed')) WORLD.reseed(parseInt(QS.get('wseed'), 10) || 1);
const START = (QS.get('at') || '0,0').split(',').map(Number);

/* ---- Wallpaper Engine properties. `src`: undefined — Wallpaper Engine's own call; 'web' — the browser's settings
   (js/settings.js); 'cache' — what Wallpaper Engine gave before the page was loaded again (WECACHE); 'url'. WE sends
   only the keys that changed, so every read is guarded. ---- */
function applyUserProperties(p, src) {
  if (!p) return;
  if (src === undefined) {
    CFG.we = true;
    WECACHE.keep('fishy.we', p, ['quality']);
  }
  const val = k =>
    p[k] === undefined || p[k] === null || (src !== 'url' && URLP[k] !== undefined)
      ? undefined
      : p[k].value !== undefined
        ? p[k].value
        : p[k];
  const num = (cfg, k, f = 1) => {
    const v = val(k);
    if (v !== undefined && Number.isFinite(+v)) CFG[cfg] = +v * f;
  };
  const bool = (cfg, k) => {
    const v = val(k);
    if (v !== undefined) CFG[cfg] = v === true || v === 1 || v === '1' || v === 'true';
  };
  const str = (cfg, k, ok) => {
    const v = val(k);
    if (v !== undefined && (!ok || ok.includes(String(v)))) CFG[cfg] = String(v);
  };
  str('cam', 'camera', ['horizon', 'iso']);
  bool('camFollow', 'camerafollow');
  num('zoom', 'zoom');
  CFG.zoom = clamp(CFG.zoom, 40, 300);
  str('timeMode', 'timemode', ['real', 'fixed', 'cycle']);
  num('fixedHour', 'fixedhour');
  num('cycleMinutes', 'cycleminutes');
  num('audioSensitivity', 'audiosensitivity', 0.01);
  num('audioReactivity', 'audioreactivity', 0.01);
  num('clouds', 'clouds', 0.01);
  str('weather', 'weather', ['auto', ...Object.keys(FRONT.HELD)]);
  bool('steer', 'mousesteer');
  bool('compass', 'compass');
  bool('instruments', 'instruments');
  bool('card', 'catchcard');
  bool('atlas', 'atlas');
  bool('awards', 'awards');
  str('shipName', 'shipname');
  // (a log brought by a code, js/log.js: loaded once, and only once the log is read; only from Wallpaper Engine — a
  // code in an address shared would put a stranger's log over the visitor's)
  if (src === undefined || src === 'cache') str('saveCode', 'savecode');
  if (LOG.d) SAVE.offer(CFG.saveCode);
  bool('bloom', 'bloom');
  if (CFG.perf.bloom === false) CFG.bloom = false;
  const sc = val('schemecolor');
  if (sc !== undefined) CFG.scheme = String(sc).split(' ').map(Number);
  const q = val('quality');
  if (q !== undefined && src !== 'url') {
    // the presets set the passes' samples and the pixel ratio: a change starts the page again (kept, since WE gives
    // its properties once)
    const want = ['auto', 'low', 'high'].includes(q) ? q : 'auto';
    let was = null,
      kept = false;
    try {
      was = localStorage.getItem('fishy.quality');
      localStorage.setItem('fishy.quality', want);
      kept = true;
    } catch (e) {
      /* no storage: the quality stays as it is (and the page is not started again for nothing) */
    }
    if (kept && !QS.has('q') && want !== (was || 'auto') && want !== CFG.quality) {
      location.reload();
      return;
    }
  }
  applySettings();
}
window.wallpaperPropertyListener = {
  applyUserProperties,
  applyGeneralProperties(p, cached) {
    if (!cached) WECACHE.keep('fishy.weg', p);
    if (p && p.fps !== undefined) fpsLimit = p.fps;
  },
  setPaused(v) {
    paused = !!v;
  },
};
function applySettings() {
  if (!ready) return;
  CAM.setMode(CFG.cam);
  updatePipeline();
  resize();
}
/* Wallpaper Engine gives its properties once, when the wallpaper starts: a page loaded again (a change of quality, F5 in
   its devtools) gets none. So the last ones it gave are kept and given again as the page starts; what it sends later
   wins. Only Wallpaper Engine's own calls are written, so a browser never has them; under automation only with
   ?wecache. (Pit Wall's: there the taskbar's room and the frame limit were lost after a reload.) */
const WECACHE = {
  keep(key, p, skip = []) {
    if (!p) return;
    try {
      const o = JSON.parse(localStorage.getItem(key) || '{}') || {};
      for (const k of Object.keys(p)) if (p[k] !== undefined && p[k] !== null && !skip.includes(k)) o[k] = p[k];
      localStorage.setItem(key, JSON.stringify(o));
    } catch (e) {
      /* no storage: lost on a reload, as before */
    }
  },
  get(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch (e) {
      return null;
    }
  },
  apply() {
    if (navigator.webdriver && !QS.has('wecache')) return;
    const u = this.get('fishy.we'),
      g = this.get('fishy.weg');
    if (u) applyUserProperties(u, 'cache');
    if (g) window.wallpaperPropertyListener.applyGeneralProperties(g, true);
  },
};

/* ---- init: the scene is built at once (everything is procedural: nothing is loaded), then the renderer, then the
   shaders; the loop starts when they are all made ---- */
function init() {
  WECACHE.apply();
  applyUserProperties(URLP, 'url');
  const canvas = document.getElementById('c');
  // the scene is drawn in a pass of its own (PIPE.scene), multisampled there: the canvas only takes the finished picture
  renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
    forceWebGL: WATCH.webgl,
    trackTimestamp: GPU.timing,
  });
  WATCH.attach(renderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, CFG.dpr));
  RES.init();
  /* Neutral: colours under ~0.8 come out as they were written (the palettes are authored for the screen), bright ones
     roll off; ?tm=aces|agx to compare, ?exp= the exposure */
  renderer.toneMapping = {
    agx: THREE.AgXToneMapping,
    aces: THREE.ACESFilmicToneMapping,
    neutral: THREE.NeutralToneMapping,
  }[QS.get('tm') || 'neutral'];
  renderer.toneMappingExposure = EXPOSURE;
  scene = new THREE.Scene();
  scene.background = new THREE.Color();
  sunLight = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sunLight, sunLight.target);
  hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  scene.add(hemi);
  /* the sky behind the camera: the horizon view looks towards the sun, so everything in it shows its shadowed side —
     lit, in the world, by the whole bright sky at the camera's back. A second light with no shadows, from there. */
  fillLight = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(fillLight, fillLight.target);
  // the ship's own shadows: one map fitted round her (the sea takes none: it does its own lighting)
  renderer.shadowMap.enabled = true;
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(SHADOW.size, SHADOW.size);
  Object.assign(sunLight.shadow.camera, {
    left: -SHADOW.box,
    right: SHADOW.box,
    top: SHADOW.box,
    bottom: -SHADOW.box,
    near: SHADOW.far - SHADOW.box * 2,
    far: SHADOW.far + SHADOW.box * 2,
  });
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.03;
  CAM.init();
  SKY.init(scene);
  WAKE.init();
  LOG.init();
  SAVE.offer(CFG.saveCode);
  // where she starts: where the address says, else where the log left her; the scene's zero at the
  // nearest whole step of the floating origin
  const kept = QS.has('at') ? null : LOG.place();
  if (kept) {
    START[0] = kept[0];
    START[1] = kept[1];
    SHIP.hdg = SHIP.want.hdg = kept[2];
  }
  ORIGIN.x = Math.round((START[0] || 0) / ORIGIN.STEP) * ORIGIN.STEP;
  ORIGIN.z = Math.round((START[1] || 0) / ORIGIN.STEP) * ORIGIN.STEP;
  SHIP.x = (START[0] || 0) - ORIGIN.x;
  SHIP.z = (START[1] || 0) - ORIGIN.z;
  LAND.init(scene);
  WATER.init(scene);
  WATER.rebase(0, 0);
  initAir();
  FX.init(scene);
  SHIP.init(scene);
  TRAWL.init();
  CREW.init();
  LIFE.init(scene);
  HELM.init(scene, canvas);
  HARBOUR.init(scene);
  RIG.init();
  WEATHER.init(scene);
  TRAFFIC.init(scene);
  BEASTS.init(scene);
  WONDERS.init(scene);
  HUD.init();
  BRIDGE.init();
  STUDIO.init();
  ATLAS.init();
  CARD.init();
  BOARD.init();
  YARD.init();
  HELLO.init();
  SOUND.init();
  AWAY.init();
  CAM.follow(0, true);
  LAND.refresh();
  initPipeline();
  updatePipeline();
  ready = true;
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 250));
  resize();
  step(0);
  if (!CFG.we && (!navigator.webdriver || QS.has('demo'))) {
    // no WE: a synthetic track feeds the analyzer, so the preview is not silent (the settings swap it for a file or the microphone)
    AUDIO_SRC = new DemoSource(arr => SOUND.demo(arr));
  }
  renderer
    .init()
    .then(() => {
      GPU.webgpu = !!renderer.backend.isWebGPUBackend;
      // (a telephone's card may be given up for hung while everything there is is drawn at once for the first time:
      // under the splash a small picture will do)
      if (CFG.phone) renderer.setPixelRatio(RES.base * RES.k * WARM_K);
      return warm();
    })
    .then(settle)
    .then(() => WATCH.checked())
    .then(
      again => {
        // (the splash stays: the page is on its way to WebGL 2)
        if (again) return;
        if (CFG.phone) renderer.setPixelRatio(RES.base * RES.k);
        shadersReady = true;
        renderer.setAnimationLoop(frame);
        PERF.show();
      },
      e => {
        console.error('renderer could not start', e);
        const s = document.querySelector('#splash .s');
        if (s) s.textContent = 'NO WEBGPU / WEBGL 2 — CANNOT RENDER';
      }
    );
}
function resize() {
  if (!ready) return;
  // the canvas is sized by CSS; its buffer by the document's box (innerWidth bit a sibling on a telephone's rotation)
  const de = document.documentElement,
    w = de.clientWidth || innerWidth,
    h = de.clientHeight || innerHeight;
  if (!(w > 0 && h > 0)) return; // a window of no size: the last good one is kept
  renderer.setSize(w, h, false);
  CAM.resize();
}
/* Every shader before the splash goes (Pit Wall's): what is hidden is shown while it compiles, an instanced mesh with
   none drawn shows one, frustum culling is off (the compile skips what the first view does not see) — and all of it
   put back only once the compile is done. Then one whole frame is drawn: the bloom and the output are only made by
   drawing. **Anything that appears later must exist, hidden, at this point**: a shader made mid-run is a hitch. */
async function warm() {
  const H = [],
    C = [],
    F = [];
  scene.traverse(o => {
    if (!o.visible) {
      H.push(o);
      o.visible = true;
    }
    if (o.isInstancedMesh && o.count === 0) {
      C.push(o);
      o.count = 1;
    }
    if (o.frustumCulled) {
      F.push(o);
      o.frustumCulled = false;
    }
  });
  // (both seas: a frame drawn shows only its view's own otherwise)
  WATER.all = true;
  try {
    await PIPE.scene.compileAsync(renderer);
    STUDIO.warm();
    renderFrame();
  } catch (e) {
    console.warn('shader warm-up failed', e);
  } finally {
    WATER.all = false;
    for (const o of H) o.visible = false;
    for (const o of C) o.count = 0;
    for (const o of F) o.frustumCulled = true;
  }
}
/* a few frames more under the splash, each waited for until the card has done it (Pit Wall: the card was still at the
   first frame's work when the picture came up) — WebGPU only */
const SETTLE = 4,
  WARM_K = 0.3;
async function settle() {
  const d = renderer.backend.device;
  if (!d) return;
  for (let i = 0; i < SETTLE; i++) {
    renderFrame();
    await d.queue.onSubmittedWorkDone();
  }
}

/* The scene is moved back under the ship (the floating origin, js/ship.js): by whole steps, and everything that has a
   place in it is told — the ship, the helm's marks, the wake's track, what flies, the camera's target; the sea keeps
   its waves and its grain where they were. Nothing is seen of it. */
function rebase() {
  const s = ORIGIN.STEP,
    dx = Math.round(SHIP.x / s) * s,
    dz = Math.round(SHIP.z / s) * s;
  if (!dx && !dz) return;
  ORIGIN.x += dx;
  ORIGIN.z += dz;
  SHIP.rebase(dx, dz);
  HELM.rebase(dx, dz);
  WAKE.rebase(dx, dz);
  FX.rebase(dx, dz);
  CAM.rebase(dx, dz);
  WATER.rebase(dx, dz);
  LAND.rebase(dx, dz);
  WEATHER.rebase(dx, dz);
  TRAFFIC.rebase(dx, dz);
  BEASTS.rebase(dx, dz);
  WONDERS.rebase(dx, dz);
  LIFE.rebase(dx, dz);
}
/* she is put somewhere else in the world (a test, a review sheet): the scene moved under her, what was near let go,
   what is near now built at once */
function jumpTo(x, z) {
  SHIP.x = x - ORIGIN.x;
  SHIP.z = z - ORIGIN.z;
  rebase();
  HELM.release();
  WAKE.reset();
  TRAFFIC.reset();
  BEASTS.reset();
  WONDERS.reset();
  SHIP.v = 0;
  SHIP.settle();
  PORT.reset();
  TRAWL.reset();
  CREW.reset();
  LIFE.reset();
  CAM.follow(0, true);
  CAM.update(0);
  LAND.refresh();
}
/* the sun's (or the moon's) shadow map: a box of `box` m each way round the ship, the light `far` m off */
const SHADOW = { size: CFG.low ? 1024 : 2048, box: 20, far: 200 };

/* ---- the render pipeline: the scene pass, bloom of what is brighter than white; then three's own output transform
   (tone mapping, sRGB) ---- */
// (`veilGo`: how far the isometric veil's banks have blown, summed a step at a time — as the time times the wind they
// lurched with every gust)
const PIPE = { rp: null, scene: null, bloom: null, key: null, veilGo: new THREE.Vector2() };
function initPipeline() {
  PIPE.scene = THREE.TSL.pass(scene, CAM.view, { samples: CFG.samples });
  PIPE.rp = new THREE.RenderPipeline(renderer);
}
/* the scene's picture with every pixel a colour: one that is not a number (a driver's own idea of a power of nought, a
   length of nothing) would be spread by the bloom's blur over the whole frame and leave it black. Told by its bits — a
   compiler may take it that there are none and drop any comparison. It takes the horizon's colour. */
function sound(pass) {
  const { Fn, vec4, uint, floatBitsToUint, select, min, max } = THREE.TSL,
    INF = 0x7f800000;
  return Fn(() => {
    const c = pass.rgb.toVar(),
      bad = floatBitsToUint(c.r.add(c.g).add(c.b)).bitAnd(uint(INF)).equal(uint(INF));
    return vec4(select(bad, SKY.U.hor, min(max(c, 0), 1000)), 1);
  })();
}
function updatePipeline() {
  PIPE.scene.camera = CAM.view;
  const bloom = CFG.bloom && !WATCH.noBloom,
    key = bloom ? 'b' : '-';
  if (key === PIPE.key) return;
  PIPE.key = key;
  const { vec4 } = THREE.TSL,
    s = sound(PIPE.scene);
  if (PIPE.bloom) {
    PIPE.bloom.dispose();
    PIPE.bloom = null;
  }
  let out = s;
  if (bloom) {
    PIPE.bloom = THREE.bloom(s, 0.5, 0.4, 1.0);
    PIPE.bloom.smoothWidth.value = 0.5;
    out = s.add(PIPE.bloom);
  }
  /* the isometric view has no distance for a mist to be in, but it may be looked at through fog, or a curtain of rain:
     a veil over the picture, in banks that drift */
  const { texture, screenUV, vec2, mix, uniform, smoothstep: ss } = THREE.TSL;
  if (!PIPE.veil)
    Object.assign(PIPE, {
      veil: uniform(0),
      veilCol: uniform(new THREE.Color()),
      veilAt: uniform(new THREE.Vector2()),
    });
  const bank = texture(TEX.noise, screenUV.mul(vec2(0.62, 0.35)).add(PIPE.veilAt)).r;
  PIPE.rp.outputNode = vec4(mix(out.rgb, PIPE.veilCol, ss(0.25, 0.7, bank).mul(0.6).add(0.4).mul(PIPE.veil)), 1);
  PIPE.rp.needsUpdate = true;
}
/* a mesh that is gone for good. three keeps a record of every object it has ever drawn, with the object and its geometry
   in it, until the *material* is disposed — and the land's and the kit's are everybody's and never are: every island
   ever sailed past stayed in memory (5 MB an hour under way; found by a long run, 2026-12-19). It is told here. */
function forget(mesh) {
  const all = renderer._objects && renderer._objects._renderObjects;
  if (all) for (const r of all) if (r.object === mesh) r.dispose();
}
/* the only place a frame is drawn (the tests' harness uses it too) */
function renderFrame() {
  PIPE.scene.camera = CAM.view;
  WATER.look();
  WAKE.draw(SHIP);
  if (shadersReady) STUDIO.tick();
  PIPE.rp.render();
}

/* ---- the air between the camera and what it looks at: the distance takes the colour the sky has that way. One fog
   for every material of the scene (the water and the dome do their own); `AIR.k` 0 in the isometric view, which has no
   distance. At the sea's level it is the mist the sea and the dome have (js/sky.js, `MIST`), so an island's foot melts
   into the water before it; higher up the mist thins (`SKY.MIST.TOP`) and only the clear air is left (`AIR.FAR`). ---- */
const AIR = { k: null, FAR: 6500 };
function initAir() {
  const { Fn, uniform, float, exp, length, normalize, max, positionWorld, cameraPosition } = THREE.TSL;
  AIR.k = uniform(1);
  // (how high the mist stands: a fog goes over the hills)
  AIR.top = uniform(SKY.MIST.TOP);
  const to = positionWorld.sub(cameraPosition),
    far = Fn(() => {
      const l = length(to),
        d = l.div(AIR.FAR),
        clear = float(1).sub(exp(d.mul(d.sqrt()).negate())),
        mist = SKY.mistAt(l).mul(exp(max(positionWorld.y, 0).div(AIR.top).negate()));
      return max(clear, mist).mul(AIR.k);
    })(),
    air = Fn(() => SKY.mist(normalize(to)))();
  scene.fogNode = THREE.TSL.fog(air, far);
}

/* ---- the light on the scene: whichever of the sun and the moon is up, and the sky's fill. Both are low all day
   (js/sky.js), so the fill is strong: a deck faces the sky, not the sun. ---- */
const EXPOSURE = parseFloat(QS.get('exp') || '1');
const LIGHT = { SUN: 3.2, MOON: 0.5, SKY: [1.9, 1.5], FILL: [0.35, 1.5] };
function updateLights() {
  const day = 1 - SKYB.night;
  sunLight.target.position.set(SHIP.x, 2, SHIP.z);
  sunLight.position.copy(SKY.light).multiplyScalar(SHADOW.far).add(sunLight.target.position);
  sunLight.color.copy(SKY.moonlit ? SKY.U.moonCol.value : PAL.sun);
  sunLight.intensity = SKY.lightK * (SKY.moonlit ? LIGHT.MOON : LIGHT.SUN);
  hemi.color.copy(PAL.amb);
  // (what comes up from the sea is the sky it mirrors as much as its own colour)
  hemi.groundColor.copy(PAL.water).lerp(PAL.skyHor, 0.45);
  fillLight.target.position.copy(sunLight.target.position);
  // (from behind the camera, a little to its right and well up)
  const fa = (CFG.cam === 'iso' ? CAM.ISO_AZ : CAM.az) * DEG + 2.85;
  fillLight.position
    .set(Math.sin(fa) * 0.86, 0.5, -Math.cos(fa) * 0.86)
    .multiplyScalar(100)
    .add(fillLight.target.position);
  fillLight.color.copy(PAL.amb).lerp(PAL.skyHor, 0.5);
  fillLight.intensity = lerp(LIGHT.FILL[0], LIGHT.FILL[1], day);
  // (lightning: all of the sky at once; the whole picture a little, for what does its own lighting)
  const fl = WEATHER.flash;
  hemi.intensity = lerp(LIGHT.SKY[0], LIGHT.SKY[1], day) * (1 + 2.4 * fl);
  renderer.toneMappingExposure = EXPOSURE * (1 + 0.45 * fl);
  AIR.k.value = CFG.cam === 'iso' ? 0 : 1;
  const w = WEATHER.now;
  AIR.top.value = SKY.MIST.TOP * (1 + 9 * w.fog + 1.2 * w.gloom);
  PIPE.veil.value = CFG.cam === 'iso' ? Math.min(0.56, 0.5 * w.fog + 0.1 * w.rain + 0.22 * w.snow + 0.05 * w.storm) : 0;
  PIPE.veilCol.value.copy(PAL.skyHor);
  // (it blows over the sea, so it goes with the sea across the frame)
  PIPE.veilAt.value.set(
    wrap01((ORIGIN.x + CAM.tgt.x) / 340 - PIPE.veilGo.x),
    wrap01((ORIGIN.z + CAM.tgt.z) / 340 - PIPE.veilGo.y)
  );
  scene.background.copy(CFG.cam === 'iso' ? PAL.water : PAL.skyHor);
}

/* ---- main loop ---- */
let splash = document.getElementById('splash');
/* ===== While nobody looks (the user, 2026-12-20: she sails on a pause too) =====
   A page that is hidden, or that Wallpaper Engine has paused, draws nothing, but the sea goes on as long as the page is
   there: the time is counted (`from`, `owed`) and worked off — a little every second if the page is let run, and what is
   left as it is seen again (a page that is frozen, as Wallpaper Engine may). A browser does not always say that a page
   is out of sight: one that is asked for no frame (`seen`) is. **With the wallpaper closed nothing is counted**, nor
   when the machine slept with the page in sight (its timer stood too: `SLEPT`).
   `sail`: only what has a say in where she is and what she has caught, in longer steps; `TAIL`: the last of it goes
   through the whole of the sea but the land (`step(dt, true)`), so that her wake, the crew and the gulls are there. */
const AWAY = {
  STEP: 0.2, // s
  TAIL: 20, // s
  // s of one pause: more is let go (the user, 2026-12-21: half an hour; an hour is half a second of work, and she
  // stands still for it)
  MOST: 30 * 60,
  FAR: 250, // m: come further than this, and the land about her is built before she is seen
  SLEPT: 90, // s between two of the timer's beats (a hidden page's are up to 60 apart)
  LATE: 1.5, // s without a frame, and the page is out of sight
  from: null, // when it was last counted, s; null: the page is in sight
  seen: null, // the last frame, s
  at: 0, // the timer's last beat, s
  owed: 0,
  on: false, // being worked off: nothing of it is heard
  init() {
    // (a test's time goes by its own steps)
    if (SIMCLOCK) return;
    document.addEventListener('visibilitychange', () => this.look());
    setInterval(() => this.tick(), 1000);
  },
  get hid() {
    return paused || document.hidden;
  },
  look() {
    const t = performance.now() / 1000,
      slept = t - this.at > this.SLEPT;
    if (this.from !== null || this.seen === null) return;
    if (this.hid) this.from = t;
    else if (slept) this.seen = t;
    else if (t - this.seen > this.LATE) this.from = this.seen;
  },
  count() {
    const t = performance.now() / 1000;
    this.owed = Math.min(this.MOST, this.owed + t - this.from);
    this.from = t;
  },
  tick() {
    this.look();
    this.at = performance.now() / 1000;
    if (this.from === null) return;
    this.count();
    this.sail();
  },
  /* in sight again */
  back() {
    this.count();
    this.from = null;
    this.pay();
  },
  sail() {
    if (this.owed <= this.TAIL) return;
    const dt = this.STEP;
    this.on = true;
    MOOD.turn();
    for (; this.owed > this.TAIL; this.owed -= dt) {
      T += dt;
      BEHIND = this.owed;
      const hour = sceneHour(T);
      SKYB = skyBodies(hour);
      WEATHER.update(dt, hour);
      WATER.swell(dt);
      FX.glow.begin();
      HELM.update(dt);
      SHIP.sail(dt);
      SHIP.pose();
      PORT.update(dt);
      TRAWL.update(dt);
      // (they clear the deck: without them the next haul would wait for ever)
      CREW.update(dt);
      if (Math.abs(SHIP.x) > ORIGIN.R || Math.abs(SHIP.z) > ORIGIN.R) rebase();
      TRAFFIC.update(dt);
      WAKE.update(dt, SHIP);
      LOG.tick(dt);
    }
    BEHIND = 0;
    this.on = false;
    this.far = true;
  },
  pay() {
    this.sail();
    if (this.far) {
      this.far = false;
      // (whoever was with her was left behind long ago)
      BEASTS.hide();
      WONDERS.hide();
      GHOST.reset();
      // (her gulls too: left kilometres astern they took her own flock's places, and flew back for tens of minutes)
      LIFE.reset();
      SHIP.settle();
      CAM.follow(0, true);
    }
    this.on = true;
    for (; this.owed > 0.05; this.owed -= 0.05) step(0.05, true);
    this.on = false;
    this.owed = 0;
    if (Math.hypot(LAND.wx() - LAND.sx, LAND.wz() - LAND.sz) > this.FAR) LAND.refresh();
  },
};
function frame(ms) {
  if (paused) return;
  if (AWAY.from !== null) {
    AWAY.back();
    lastMs = ms - 50;
    AUTOQ.reset();
  }
  AWAY.seen = performance.now() / 1000;
  if (lastMs && ms - lastMs > 3000) {
    // the page stood in sight (the machine asleep): no catching up, and nothing measured across the gap
    lastMs = ms - 250;
    AUTOQ.reset();
  }
  VSYNC.tick(ms);
  if (VSYNC.skip(ms)) return;
  const raw = (ms - lastMs) / 1000,
    el = clamp(raw, 0, 0.25),
    n = Math.max(1, Math.ceil(el / 0.05)),
    t0 = performance.now();
  lastMs = ms;
  for (let i = 0; i < n * TIME_SCALE; i++) step(el / n);
  const t1 = performance.now();
  RES.tick(el);
  AUTOQ.tick(raw);
  renderFrame();
  WATCH.tick();
  AUTOQ.probe(performance.now() - t0);
  if (PERF.recs.length) PERF.sample(ms, t1 - t0, performance.now() - t1);
  GPU.read(ms);
}
const _spray = new THREE.Color(),
  _smoke = new THREE.Color(),
  GLOW_COL = new THREE.Color(0.06, 0.75, 1.1);
/* `away`: nobody sees it (AWAY) */
function step(dt, away) {
  T += dt;
  if (splash && shadersReady && T > 0.6) {
    const s = splash;
    splash = null;
    s.classList.add('off');
    setTimeout(() => s.remove(), 700);
  }
  AUD.gain = clamp(CFG.audioSensitivity, 0.2, 3);
  AUD.tick(RT());
  MOOD.update(dt, AUD);
  MOOD.turn();
  const hour = sceneHour(T);
  dayPalette(hour, PAL);
  SKYB = skyBodies(hour);
  WEATHER.update(dt, hour);
  WEATHER.tint(PAL);
  WIND.update(dt);
  PIPE.veilGo.set(wrap01(PIPE.veilGo.x + dt * 0.004 * (0.5 + WIND.k)), wrap01(PIPE.veilGo.y + dt * 0.002));
  WATER.swell(dt);
  // (moved before her lamps' glows and floodlights are written for the frame: after them, they were drawn at the old
  // origin, a kilometre and a half off, for the frame of the move)
  if (Math.abs(SHIP.x) > ORIGIN.R || Math.abs(SHIP.z) > ORIGIN.R) rebase();
  FX.glow.begin();
  HELM.update(dt);
  SHIP.update(dt);
  PORT.update(dt);
  RIG.update(dt);
  TRAWL.update(dt);
  CREW.update(dt);
  CAM.follow(dt);
  CAM.update(dt);
  SKY.update(dt, PAL, SKYB, Date.now());
  WATER.update(dt, PAL);
  if (!away) LAND.update(dt);
  TRAFFIC.update(dt);
  BEASTS.update(dt);
  WONDERS.update(dt);
  LIFE.update(dt);
  WEATHER.falling(dt);
  WAKE.update(dt, SHIP);
  FX.spray.update(dt, _spray.copy(WATER.U.foam.value).lerp(GLOW_COL, 0.7 * WEATHER.glow));
  FX.smoke.update(dt, _smoke.setRGB(0.6, 0.6, 0.59).multiplyScalar(lerp(1, 0.22, SKYB.night)));
  FX.glow.end();
  LOG.tick(dt);
  // (what is told on a slip waits until there is somebody to read it)
  if (away) return;
  LUME.night(SKYB.night);
  HUD.update();
  BRIDGE.update(dt);
  CARD.update();
  ATLAS.update();
  YARD.update(dt);
  HELLO.update(dt);
  updateLights();
}

/* The frame limit (Pit Wall's): Wallpaper Engine's own (applyGeneralProperties), else 60 — 30 on the low preset — and
   ?fps= to measure (0: none). In a browser a step of n of the screen's frames when that is within 5 % over the limit
   and 25 % under it (the frames stay even); in Wallpaper Engine its limit exactly. A late frame is drawn at once. */
const VSYNC = {
  last: 0,
  d: [],
  hz: 60,
  due: 0,
  tick(ms) {
    const d = ms - this.last;
    this.last = ms;
    if (d > 2 && d < 50) {
      this.d.push(d);
      if (this.d.length >= 90) {
        // the mean of the usual ones, not their median: the browser gives tenths of a millisecond, and a frame of
        // 16.67 measured as 16.7
        const m = [...this.d].sort((a, b) => a - b)[this.d.length >> 1],
          u = this.d.filter(x => Math.abs(x - m) < m * 0.25);
        this.hz = 1000 / (u.reduce((a, x) => a + x, 0) / u.length);
        this.d = [];
      }
    }
  },
  skip(ms) {
    if (!(fpsLimit > 0)) return false;
    const vs = 1000 / this.hz,
      want = 1000 / fpsLimit,
      snap = Math.max(1, Math.round(want / vs)) * vs,
      whole = !CFG.we && snap >= want * 0.95 && snap <= want * 1.25,
      step = whole ? snap : want;
    if (ms < this.due - vs * 0.5) return true;
    // whole frames of the screen are counted from the one just shown: added up, the least error in `hz` came to a
    // frame left out every eight seconds
    if (whole) {
      this.due = ms + step;
      return false;
    }
    this.due += step;
    if (this.due <= ms) this.due = ms + step;
    return false;
  },
};
/* The picture's resolution follows the frame rate, on the low preset only (Pit Wall: a frame is spent on pixels): when
   the median frame of a second runs long the picture is drawn smaller and stretched, and grows back when there is time
   to spare; a step up that does not hold makes the next one wait longer. The high preset is drawn whole — a card too
   slow for it is put on low by AUTOQ. ?res=0.7 fixes it. */
const RES = {
  k: 1,
  base: 1,
  min: 0.5,
  d: [],
  t: 0,
  age: 0,
  wait: 6,
  calm: 0,
  up: -1e9,
  hz: 60,
  auto: !QS.has('res'),
  init() {
    this.base = renderer.getPixelRatio();
    if (!this.auto) this.set(clamp(parseFloat(QS.get('res')) || 1, 0.3, 1));
  },
  set(k) {
    k = Math.round(k * 20) / 20;
    if (k === this.k) return;
    this.k = k;
    renderer.setPixelRatio(this.base * k);
    if (ready) resize();
  },
  tick(dt) {
    if (!this.auto || !CFG.low || !(dt > 0)) return;
    dt = Math.min(dt, 0.25);
    this.age += dt;
    if (this.age < 4) return;
    this.d.push(dt);
    if ((this.t += dt) < 1) return;
    this.t = 0;
    const D = this.d.sort((a, b) => a - b),
      med = D[D.length >> 1],
      best = 1 / D[Math.floor(D.length * 0.1)];
    this.d = [];
    if (this.k === 1 && best > 40 && best < 58) this.hz = lerp(this.hz, best, 0.3);
    else if (best >= 58) this.hz = 60;
    const want = Math.min(this.hz, fpsLimit > 0 ? fpsLimit : 60),
      fps = 1 / med;
    if (fps < want * 0.8 && this.k > this.min) {
      if (this.age - this.up < 5) this.wait = Math.min(120, this.wait * 2);
      this.set(Math.max(this.min, this.k - (fps < want * 0.55 ? 0.2 : 0.1)));
      this.calm = 0;
    } else if (fps > want * 0.93 && this.k < 1) {
      if (++this.calm >= this.wait) {
        this.set(Math.min(1, this.k + 0.1));
        this.up = this.age;
        this.calm = 0;
      }
    } else this.calm = 0;
  },
};
/* `auto` measured (Pit Wall's): a card `weakGPU` does not know starts on the full picture; `AFTER` s in, the frames of
   `WIN` s are looked at, `WARM` s on (the page hidden, paused or a frame over `STALL` s start them again). Over `LATE`
   of them longer than 1.5 of the limit's step, or RES at 0.8 or less all that time → slow. On time: the full picture
   kept for that card in fishy.autoq.
   **Slow is not yet low**: late frames are laid to this page only if the card needs over `OWN` of the step for a frame
   (`probe`: from the order to its end, WebGPU) or the page's own work does — else the PC is busy with something else,
   and it is looked at again `AGAIN` s later. Slow `TIMES` windows running → low, the page starts again; and that is
   tried afresh after three days (js/core.js). Not under the tests but ?autoq. */
const AUTOQ = {
  d: [],
  k: [],
  age: 0,
  WARM: 5,
  WIN: 20,
  STALL: 0.5,
  LATE: 0.15,
  AFTER: 60,
  OWN: 0.6,
  TIMES: 3,
  AGAIN: 60,
  bad: 0, // slow windows running
  card: [], // ms the card took for a frame, now and then
  work: [], // ms the page did
  n: 0,
  done: false,
  on() {
    return (
      CFG.quality === 'auto' && !CFG.low && !CFG.autoq && (!navigator.webdriver || QS.has('autoq')) && T > this.AFTER
    );
  },
  reset() {
    this.age = 0;
    this.d.length = this.k.length = this.card.length = this.work.length = 0;
  },
  /* a frame drawn: what it cost here, and every tenth time what it takes the card */
  probe(ms) {
    if (this.done || this.age < this.WARM || !this.on()) return;
    this.work.push(ms);
    const d = renderer.backend.device;
    if (!d || this.n++ % 10) return;
    const t = performance.now();
    d.queue.onSubmittedWorkDone().then(() => this.card.push(performance.now() - t));
  },
  tick(dt) {
    if (this.done || !this.on()) return;
    if (paused || document.hidden || !(dt > 0) || dt > this.STALL) {
      this.reset();
      return;
    }
    this.age += dt;
    if (this.age < this.WARM) return;
    this.d.push(dt);
    this.k.push(RES.k);
    if (this.age < this.WARM + this.WIN) return;
    // (late against what the screen can give: 60 on a 75 Hz one comes as 13.3 / 26.7 ms, and every card's frames were
    // late by the step alone; the card's own time not known — WebGL 2 — the lateness is taken as its)
    const step = 1 / (fpsLimit > 0 ? fpsLimit : 60),
      hz = VSYNC.hz > 0 ? VSYNC.hz : 60,
      beat = Math.max(step, Math.ceil(step * hz - 0.05) / hz),
      late = this.d.filter(x => x > beat * 1.5).length / this.d.length,
      // the fifth of the least of the card's: a busy processor stretches the rest
      part = (a, k) => [...a].sort((x, y) => x - y)[Math.floor(a.length * k)] || 0,
      card = part(this.card, 0.2),
      work = part(this.work, 0.5),
      own = !this.card.length || Math.max(card, work) > step * 1000 * this.OWN,
      slow = (late > this.LATE && own) || (RES.auto && Math.max(...this.k) <= 0.8);
    if (slow ? ++this.bad < this.TIMES : late > this.LATE) {
      if (!slow) this.bad = 0;
      this.reset();
      this.age = -this.AGAIN;
      return;
    }
    this.done = true;
    const rec = {
      gpu: CFG.gpu,
      q: slow ? 'low' : 'high',
      late: +late.toFixed(3),
      card: +card.toFixed(1),
      work: +work.toFixed(1),
      res: RES.k,
      at: Date.now(),
    };
    console.log('auto quality: ' + JSON.stringify(rec));
    try {
      localStorage.setItem('fishy.autoq', JSON.stringify(rec));
    } catch (e) {
      return;
    }
    if (slow) location.reload();
  },
};

/* ---- How fast it runs (the siblings'): in Wallpaper Engine, Settings → General → "CEF devtools port", open it in
   Chrome, pick the wallpaper, then perfReport(60); perfFlags({ gputime: true }) once (+ reload) for the card's own
   time, perfFlags({ bloom: false }) to measure without it, perfFlags({}) back to normal. ---- */
const PERF = {
  recs: [],
  flags: CFG.perf,
  // ?perf=N (the address only): measured for N s where there is no console — a telephone — after `WAIT` s of the sea
  // settling, and the report put on the screen to be copied
  SHOW: { WAIT: 12, SEC: 60 },
  show() {
    if (!QS.has('perf')) return;
    const S = this.SHOW,
      sec = parseFloat(QS.get('perf')) || S.SEC,
      el = document.createElement('div');
    el.style.cssText =
      'position:fixed;left:8px;right:8px;top:8px;z-index:99;padding:10px;border-radius:8px;background:rgba(0,0,0,0.8);' +
      'color:#e8f0f2;font:12px/1.4 monospace;white-space:pre-wrap;word-break:break-all;user-select:text;' +
      '-webkit-user-select:text';
    document.body.appendChild(el);
    let left = S.WAIT + sec;
    const say = () => (el.textContent = `perf: measuring, ${Math.max(0, left--)} s left (keep the page in front)`),
      tick = setInterval(say, 1000);
    say();
    setTimeout(
      () =>
        perfReport(sec).then(out => {
          clearInterval(tick);
          const text = JSON.stringify({
            ...out,
            phone: CFG.phone,
            dpr: devicePixelRatio,
            screen: `${screen.width}x${screen.height}`,
            ua: navigator.userAgent,
          });
          el.textContent = text;
          const b = document.createElement('button');
          b.textContent = 'Copy';
          b.style.cssText = 'display:block;margin-top:8px;padding:6px 14px;font:13px monospace';
          b.onclick = () => {
            // (the clipboard, else the text selected for the telephone's own copy)
            const pick = () => {
              const r = document.createRange();
              r.selectNodeContents(el.firstChild);
              getSelection().removeAllRanges();
              getSelection().addRange(r);
            };
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => (b.textContent = 'Copied'), pick);
            else pick();
          };
          el.appendChild(b);
        }),
      S.WAIT * 1000
    );
  },
  sample(ms, sim, draw) {
    const I = renderer.info.render;
    for (const r of this.recs) {
      if (r.last) r.frame.push(ms - r.last);
      r.last = ms;
      r.sim.push(sim);
      r.draw.push(draw);
      r.calls.push(I.drawCalls || 0);
      r.tris.push(I.triangles || 0);
      r.res.push(RES.k);
      if (GPU.timing) r.gpu.push(GPU.ms);
    }
  },
};
const GPU = {
  webgpu: false,
  timing: QS.get('gputime') === '1' || CFG.perf.gputime === true,
  ms: 0,
  tsT: 0,
  read(ms) {
    if (!this.timing || ms - this.tsT < 500 || !renderer.backend.isWebGPUBackend) return;
    this.tsT = ms;
    renderer
      .resolveTimestampsAsync(THREE.TimestampQuery.RENDER)
      .then(v => {
        if (v > 0) this.ms = v;
      })
      .catch(() => {});
  },
};
function perfFlags(f) {
  try {
    localStorage.setItem('fishy.perf', JSON.stringify(f || {}));
  } catch (e) {
    return 'localStorage unavailable';
  }
  return 'saved — reload to apply: ' + JSON.stringify(f || {});
}
function perfReport(sec = 30) {
  const r = { frame: [], sim: [], draw: [], calls: [], tris: [], res: [], gpu: [], last: 0 };
  PERF.recs.push(r);
  console.log(`perfReport: measuring ${sec} s…`);
  return new Promise(done =>
    setTimeout(() => {
      PERF.recs.splice(PERF.recs.indexOf(r), 1);
      const avg = a => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null),
        p95 = a => (a.length ? +[...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)].toFixed(2) : null),
        top = a => (a.length ? +Math.max(...a).toFixed(1) : null);
      const out = {
        backend: GPU.webgpu ? 'WebGPU' : 'WebGL 2',
        preset: CFG.low ? 'low' : 'high',
        quality: CFG.quality,
        samples: CFG.samples,
        bloom: CFG.bloom,
        size: `${renderer.domElement.width}x${renderer.domElement.height}`,
        resolution: avg(r.res),
        fpsLimit,
        cam: CFG.cam,
        frames: r.frame.length,
        fps: r.frame.length ? +(1000 / avg(r.frame)).toFixed(1) : 0,
        frameMs: avg(r.frame),
        frameMsP95: p95(r.frame),
        frameMsMax: top(r.frame),
        hitches: r.frame.filter(t => t > (1.5 * 1000) / (fpsLimit > 0 ? fpsLimit : 60)).length,
        simMs: avg(r.sim),
        simMsMax: top(r.sim),
        drawMs: avg(r.draw),
        drawMsP95: p95(r.draw),
        drawMsMax: top(r.draw),
        gpuMs: GPU.timing ? avg(r.gpu) : 'perfFlags({ gputime: true }) + reload',
        gpuMsP95: GPU.timing ? p95(r.gpu) : null,
        drawCalls: avg(r.calls),
        triangles: avg(r.tris),
        programs: renderer.info.memory.programs,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        gpu: CFG.gpu,
      };
      console.log('perfReport ' + JSON.stringify(out));
      done(out);
    }, sec * 1000)
  );
}

/* once every script has run: a browser's settings (js/settings.js, after this file) are the page's before it starts */
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init, { once: true });
else init();
