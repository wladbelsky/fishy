// The WebGPU backend, which is what Wallpaper Engine draws with (the rest of the suite runs on the WebGL 2 fallback).
// Runs in the headed `webgpu` project, under xvfb.
const { test, expect } = require('./support/harness');

for (const cam of ['horizon', 'iso'])
  test('WebGPU draws the scene: ' + cam, async ({ wp }) => {
    await wp.boot({ gl: 'webgpu', query: `?hour=13&camera=${cam}` });
    expect(await wp.run(() => [GPU.webgpu, !!renderer.backend.device])).toEqual([true, true]);
    await wp.sim(1);
    const s = await wp.run(() => __t.stats());
    expect(s.spread).toBeGreaterThan(20);
    expect(s.mean[2]).toBeGreaterThan(60);
  });
/* on WebGPU a pipeline made after the warm-up is a blocking createRenderPipeline: everything is made under the splash */
test('WebGPU: no render pipeline is made after the start', async ({ wp }) => {
  await wp.boot({ gl: 'webgpu', query: '?hour=13' });
  const before = await wp.run(() => {
    __t.render();
    return window.__pipes;
  });
  expect(before).toBeGreaterThan(2);
  const after = await wp.run(() => {
    for (const h of [20, 1, 6]) {
      CFG.fixedHour = h;
      __t.sim(0.5);
      __t.render();
    }
    __t.props({ camera: 'iso' });
    __t.sim(0.5);
    __t.render();
    __t.props({ camera: 'horizon', zoom: 150 });
    __t.sim(0.5);
    __t.render();
    return window.__pipes;
  });
  expect(after).toBe(before);
});
test('WebGPU: no mesh has more vertex buffers than it takes', async ({ wp }) => {
  await wp.boot({ gl: 'webgpu' });
  expect((await wp.run(() => __t.buffers())).most).toBeLessThanOrEqual(8);
});
