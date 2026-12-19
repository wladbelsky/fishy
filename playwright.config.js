// Playwright Test config — run in the Playwright Docker image (tools/test.ps1 locally, GitHub Actions in CI)
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 5 * 60 * 1000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 2 : 4, // SwiftShader browsers are heavy: many at once run a container out of memory
  // in CI a failure is an annotation too: readable without the repository's rights (its log is not)
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:8775',
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    timezoneId: 'UTC',
    locale: 'en-GB',
    trace: 'retain-on-failure',
    browserName: 'chromium',
    // WebGL without a GPU: SwiftShader (the suite runs on WebGPURenderer's WebGL 2 backend)
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  /* Wallpaper Engine draws with WebGPU, so tests/webgpu.spec.js runs on it (SwiftShader through Vulkan): a *headed*
     Chromium — a headless one drops its WebGPU instance — so the suite runs under `xvfb-run -a` (tools/test.ps1, CI). */
  projects: [
    { name: 'webgl2', testIgnore: /webgpu\.spec\.js/ },
    {
      name: 'webgpu',
      testMatch: /webgpu\.spec\.js/,
      use: {
        headless: false,
        launchOptions: {
          args: [
            '--enable-unsafe-webgpu',
            '--enable-features=Vulkan',
            '--use-vulkan=swiftshader',
            '--use-webgpu-adapter=swiftshader',
            '--disable-vulkan-surface',
          ],
        },
      },
    },
  ],
  webServer: {
    command: 'node tests/support/serve.js 8775',
    url: 'http://127.0.0.1:8775/index.html',
    reuseExistingServer: !process.env.CI,
  },
});
