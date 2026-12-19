// A telephone (the user, 2026-12-19: "a black screen", "the dials take half of it"): a pixel that is not a number does
// not blacken the frame, a black picture and a lost device are told and a way out is tried, the instruments in a band
// along the top
const { test, expect } = require('./support/harness');

const PHONE = { width: 375, height: 780 },
  FLAT = { width: 800, height: 360 };

test('a pixel that is not a number stays one pixel: the glow does not spread it', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&bloom=1' });
  const r = await wp.page.evaluate(async () => {
    __t.sim(1);
    const ok = await __t.stats();
    // the whole sky not a number, where the sea is sound
    SKY.U.cloud.value = NaN;
    await __t.render();
    const bad = await __t.stats();
    return { ok, bad, look: (renderFrame(), WATCH.look()) };
  });
  expect(r.look.black).toBe(false);
  expect(Math.max(...r.bad.mean)).toBeGreaterThan(Math.max(...r.ok.mean) * 0.4);
});

test('a black picture: first without the glow, then WebGL 2 at a fresh start, then a note', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(() => {
    const o = { loads: 0, steps: [] };
    WATCH.reload = () => o.loads++;
    renderFrame();
    o.real = WATCH.look();
    WATCH.look = () => (WATCH.seen = { black: true, mean: 0 });
    // (the tests' page is told its backend by the address; a telephone's is not)
    const has = QS.has.bind(QS);
    QS.has = k => k !== 'gl' && has(k);
    WATCH.webgl = false;
    const frames = () => {
      for (let i = 0; i < 2; i++) WATCH.tick();
      o.steps.push([WATCH.noBloom, o.loads, !!WATCH.el, JSON.parse(localStorage.getItem('fishy.gl') || '{}').webgl]);
    };
    frames();
    o.key = PIPE.key;
    frames();
    WATCH.webgl = true;
    WATCH.n = 0;
    frames();
    o.note = WATCH.el && WATCH.el.textContent;
    return o;
  });
  expect(r.real.black).toBe(false);
  expect(r.real.mean).toBeGreaterThan(20);
  expect(r.steps[0]).toEqual([true, 0, false, undefined]);
  expect(r.key).toBe('-');
  expect(r.steps[1]).toEqual([true, 1, false, true]);
  expect(r.steps[2][2]).toBe(true);
  expect(r.note).toContain('BLACK');
});

test('a lost device: the page again, with WebGL 2 if it was lost at the start; never for ever', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(() => {
    const o = { loads: 0 };
    WATCH.reload = () => o.loads++;
    const has = QS.has.bind(QS);
    QS.has = k => k !== 'gl' && has(k);
    WATCH.webgl = false;
    WATCH.START = 0;
    WATCH.lost({ reason: 'destroyed' });
    o.none = o.loads;
    WATCH.lost({ reason: 'unknown', message: 'a' });
    o.first = [o.loads, !!WATCH.state.webgl];
    WATCH.lost({ reason: 'unknown', message: 'b' });
    o.again = [o.loads, WATCH.state.webgl];
    WATCH.webgl = true;
    WATCH.lost({ reason: 'unknown', message: 'c' });
    o.last = [o.loads, !!WATCH.el];
    return o;
  });
  expect(r).toMatchObject({ none: 0, first: [1, false], again: [2, true], last: [2, true] });
});

for (const [name, size, most] of [
  ['upright', PHONE, 0.24],
  ['on its side', FLAT, 0.32],
])
  test(
    'the instruments on a telephone ' + name + ': a band along the top, every part in the window',
    async ({ wp }) => {
      await wp.page.setViewportSize(size);
      await wp.boot({ query: '?hour=12&camera=horizon' });
      const r = await wp.page.evaluate(() => {
        __t.sim(1);
        const box = q => {
            const b = document.querySelector(q).getBoundingClientRect();
            return [b.left, b.top, b.right, b.bottom].map(Math.round);
          },
          o = {
            bridge: getComputedStyle(document.getElementById('bridge')).display,
            compass: box('#compass'),
            svg: box('#compass svg'),
            lines: [...document.querySelectorAll('#compass > div')].map(e => Math.round(e.getBoundingClientRect().top)),
            high: [...document.querySelectorAll('#compass > div')].map(e => e.offsetHeight),
            strip: box('#strip'),
            keys: [...document.querySelectorAll('#strip .key')].map(e => [
              e.scrollWidth - e.clientWidth,
              e.offsetHeight,
            ]),
            atlas: box('#atlasbtn'),
            size: [innerWidth, innerHeight],
          };
        // an order by a finger, and given back by the same one
        const keys = document.querySelectorAll('#strip .key');
        keys[2].click();
        __t.sim(0.2);
        o.order = [HELM.eng && HELM.eng.k, keys[2].classList.contains('mine')];
        keys[2].click();
        __t.sim(0.2);
        o.back = HELM.eng;
        TRAWL.hold = TRAWL.CAP / 2;
        __t.sim(0.1);
        o.bar = BRIDGE.bar.style.width;
        return o;
      });
      const [w, h] = r.size;
      expect(r.bridge).toBe('none');
      expect(Math.max(r.compass[3], r.strip[3])).toBeLessThan(h * most);
      for (const b of [r.compass, r.svg, r.strip, r.atlas]) {
        expect(b[0]).toBeGreaterThanOrEqual(0);
        expect(b[2]).toBeLessThanOrEqual(w);
        expect(b[3]).toBeLessThanOrEqual(h);
      }
      expect([...r.lines].sort((a, b) => a - b)).toEqual(r.lines);
      expect(new Set(r.lines).size).toBe(4);
      expect(Math.min(...r.high)).toBeGreaterThanOrEqual(16);
      for (const [over, high] of r.keys) {
        expect(over).toBeLessThanOrEqual(0);
        expect(high).toBeGreaterThanOrEqual(34);
      }
      expect(r.order).toEqual([0.5, true]);
      expect(r.back).toBe(null);
      expect(r.bar).toBe('50%');
    }
  );

test('a shader refused: the page again with WebGL 2, kept for this version; ?diag=1 tries every part and puts all back', async ({
  wp,
}) => {
  await wp.boot({ query: '?hour=12&diag=1' });
  const r = await wp.page.evaluate(async () => {
    const o = {};
    __t.sim(1);
    const seen = () => scene.children.map(q => q.visible).join(),
      key = PIPE.key,
      draw = WAKE.draw;
    o.was = seen();
    await WATCH.trial();
    o.same = o.was === seen() && PIPE.key === key && WAKE.draw === draw;
    o.tried = WATCH.tried;
    o.kit = WATCH.kit;
    // (a driver that cannot do two of the parts together, and one that is content)
    o.least = await WATCH.least(KIT.PARTS, async off => !off.has('mirror') && !off.has('rust'));
    o.any = await WATCH.least(KIT.PARTS, async off => !off.has('net') || !off.has('wet'));
    o.shown = WATCH.el.textContent.includes('everything');
    // a driver refuses a shader: told by the renderer, the page is loaded again, and the next start is WebGL 2
    const has = QS.has.bind(QS);
    QS.has = k => k !== 'gl' && k !== 'diag' && has(k);
    QS.get = k => null;
    WATCH.diag = WATCH.webgl = false;
    WATCH.refused = [];
    let loads = 0;
    WATCH.reload = () => loads++;
    const real = renderer.backend.device;
    renderer.backend.device = { queue: { onSubmittedWorkDone: async () => {} } };
    o.fine = [await WATCH.checked(), loads];
    WATCH.note(
      'WebGPU GPUInternalError CreateGraphicsPipelines failed with VK_ERROR_UNKNOWN\n - While initializing [RenderPipeline "renderPipeline_MeshStandardNodeMaterial_21"]'
    );
    o.refused = [await WATCH.checked(), loads, WATCH.refused.join()];
    renderer.backend.device = real;
    WATCH.init();
    o.next = WATCH.webgl;
    WATCH.V += '9';
    WATCH.init();
    o.newer = WATCH.webgl;
    return o;
  });
  expect(r.same).toBe(true);
  expect(r.shown).toBe(true);
  expect(r.tried.length).toBeGreaterThan(8);
  expect(r.tried.filter(l => l.startsWith('BLACK'))).toEqual([]);
  // (each was drawn anew: an empty frame is unlike the sky, and both unlike the sea)
  const mean = p =>
    +r.tried
      .find(l => l.includes(p))
      .split(' ')
      .at(-1);
  expect(new Set(['nothing', 'SKY.mesh', 'WATER'].map(mean)).size).toBe(3);
  for (const part of ['everything', 'no bloom', 'nothing', 'the wake map', 'SKY.mesh', 'WATER'])
    expect(r.tried.some(l => l.includes(part))).toBe(true);
  expect(r.kit).toContain('KIT: one taken, one shadowed taken, many taken, many shadowed taken\nFLOODS: scalar taken');
  expect(r.kit).not.toContain('REFUSED');
  expect(r.least).toEqual({ need: ['mirror', 'rust'], without: ['mirror', 'rust'] });
  expect(r.any.without).toEqual([]);
  expect(r.any.need).toEqual(['net']);
  expect(r.fine).toEqual([false, 0]);
  expect(r.refused).toEqual([true, 1, 'renderPipeline_MeshStandardNodeMaterial_21']);
  expect([r.next, r.newer]).toEqual([true, false]);
});

test('no instance of the kit takes its colour to the pixels by itself: one kind of shader, not two', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(() => {
    const kit = [],
      bad = [];
    scene.traverse(o => {
      if (!o.isInstancedMesh || !o.geometry.attributes.kit) return;
      if (o.instanceColor) bad.push(WATCH.name(o));
      if (o.geometry.attributes.tint)
        kit.push([o.geometry.attributes.tint.count >= o.instanceMatrix.count, o.material.userData.U !== undefined]);
    });
    // what is tinted is tinted: the coats are of four colours
    const t = CREW.coat.geometry.attributes.tint;
    return { kit, bad, coats: new Set([0, 1, 2, 3].map(i => [t.getX(i), t.getY(i), t.getZ(i)].join())).size };
  });
  expect(r.bad).toEqual([]);
  expect(r.kit.length).toBeGreaterThan(6);
  expect(r.kit.every(k => k[0] && k[1])).toBe(true);
  expect(r.coats).toBeGreaterThan(2);
});

test('every part of the kit’s shader can be left out, alone and with all the others', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const r = await wp.page.evaluate(async () => {
    const all = KIT.PARTS,
      code = [];
    for (const off of [[], ...all.map(p => [p]), all]) {
      const mat = KIT.material(KIT.uniforms(), false, new Set(off)),
        m = new THREE.Mesh(HARBOUR.boxes.geometry, mat);
      scene.add(m);
      const s = await renderer.debug.getShaderAsync(scene, CAM.view, m);
      scene.remove(m);
      code.push(s.fragmentShader.length);
    }
    return code;
  });
  const full = r[0];
  // (each takes something away, but the sides a face has; all of them leave next to nothing)
  for (let i = 1; i < r.length - 1; i++) expect(r[i], `part ${i}`).toBeLessThanOrEqual(full);
  expect(r.slice(1, -1).filter(n => n < full).length).toBeGreaterThan(13);
  expect(r.at(-1)).toBeLessThan(full * 0.3);
});

test('the floodlights light her as they did, however the shader says it', async ({ wp }) => {
  await wp.boot({ query: '?hour=23&zoom=250' });
  const r = await wp.page.evaluate(async () => {
    __t.sim(3);
    const body = SHIP.model.parts.body,
      mat = body.material,
      out = {};
    for (const how of ['scalar', 'first', 'normalized', null]) {
      const m = KIT.material(mat.userData.U, false, new Set(how ? [] : ['flood']), 0, how || 'scalar');
      body.material = m;
      await __t.render();
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      c.canvas.width = 160;
      c.canvas.height = 90;
      renderFrame();
      c.drawImage(renderer.domElement, 0, 0, 160, 90);
      out[how] = [...c.getImageData(0, 0, 160, 90).data];
    }
    body.material = mat;
    const off = (a, b) => out[a].reduce((s, v, i) => Math.max(s, Math.abs(v - out[b][i])), 0);
    return { same: off('scalar', 'first'), norm: off('scalar', 'normalized'), none: off('scalar', null) };
  });
  // (and without them she is another picture: they are there to be compared)
  expect(r.none).toBeGreaterThan(20);
  expect(r.same).toBeLessThanOrEqual(2);
  expect(r.norm).toBeLessThanOrEqual(2);
});
