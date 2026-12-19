'use strict';
/* ===== Is there a picture at all? =====
   On a telephone of the user's (2026-12-19) the ship sailed, the compass turned and the canvas stayed black: in Chrome
   for Android, with WebGPU; with WebGL 2 (Firefox, or ?gl=webgl2) all was drawn. Its driver refused one shader,
   the kit's, for the floodlights' light as it was first written (js/kit.js, `flood`), and WebGPU drops a whole pass for
   one bad pipeline in it. So a
   refusal is told under the splash (`refused`, `checked`) and the page starts again with WebGL 2. But for that, a page
   cannot ask a graphics driver what is the matter with it, but it can look at what came out: `look` reads a frame back,
   very small, a few times after the start (`AT`), and if all of it is black goes one step down —
     no bloom      one pixel that is not a number is spread by the glow's blur over the whole frame (js/main.js keeps
                   such pixels out of it, `sound`; this is for a driver that gets the blur itself wrong);
     WebGL 2       in place of WebGPU: the page is loaded again;
     a note        on the screen, with what is known (`report`): there is nothing else to try.
   A graphics device that is lost (a driver restarted, a telephone's page long in the background) leaves the last frame
   or none for ever: the page is loaded again, and if it is lost at the start or twice in `OFTEN` ms, with WebGL 2.
   What helped is kept for `KEEP` ms for this browser and this version of the page (`fishy.gl`), then WebGPU is tried
   afresh.
   `?gl=webgpu|webgl2` is an order: nothing is changed of it.
   (How the one shader was found — every part of the scene drawn by itself, then the shader with its parts left out one by
   one until the fewest it was still refused for were left — is in git: commit 69f1410, `trial`, `least`, `probes`.) */
const WATCH = {
  KEY: 'fishy.gl',
  AT: [2, 40, 240], // the frames that are looked at
  KEEP: 3 * 864e5,
  OFTEN: 10 * 6e4,
  START: 3e4, // ms from the start: a device lost sooner did not bear the start
  SIZE: 24,
  V: (/[?&]v=(\d+)/.exec((document.currentScript && document.currentScript.src) || '') || [])[1] || '',
  refused: [], // the pipelines a driver would not make
  noBloom: false,
  webgl: false,
  n: 0,
  seen: null, // what the last look found: { black, mean }
  errors: [],
  el: null,
  state: {},
  cnv: null,

  init() {
    let s = null;
    try {
      s = JSON.parse(localStorage.getItem(this.KEY) || 'null');
    } catch (e) {
      s = null;
    }
    // (another browser, or a new version of it, may do better)
    this.state = s && s.ua === navigator.userAgent && s.v === this.V && Date.now() - s.at < this.KEEP ? s : {};
    this.noBloom = !!this.state.noBloom;
    this.webgl = QS.get('gl') === 'webgl2' || (!QS.has('gl') && !!this.state.webgl);
    addEventListener('error', e => this.note(e.message));
    addEventListener('unhandledrejection', e => this.note((e.reason && e.reason.message) || e.reason));
  },
  keep(o) {
    Object.assign(this.state, o, { ua: navigator.userAgent, v: this.V, at: Date.now() });
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.state));
      return true;
    } catch (e) {
      // (nothing is kept: a page loaded again would come to the same, and again)
      return false;
    }
  },
  note(m) {
    m = String(m);
    const bad = /(?:CreateGraphicsPipelines|pipeline creation) failed[^]*?(renderPipeline_\w+)/i.exec(m);
    if (bad && !this.refused.includes(bad[1])) this.refused.push(bad[1]);
    // (all that follows from one refusal is that one over again)
    if (/Invalid (RenderPipeline|CommandBuffer)/.test(m) && this.refused.length) return;
    m = m.slice(0, 260);
    if (this.errors.length < 12 && !this.errors.includes(m)) this.errors.push(m);
    if (this.el) this.report();
  },
  /* the renderer is there: what it has to say of itself */
  attach(r) {
    const said = r.onError;
    r.onError = e => {
      this.note(`${e.api || ''} ${e.type || ''} ${e.message || ''}`);
      said.call(r, e);
    };
    const lost = r.onDeviceLost;
    r.onDeviceLost = e => {
      lost.call(r, e);
      this.lost(e);
    };
  },
  /* the end of the warm-up: every pipeline was asked for. → the page is being loaded again */
  async checked() {
    const d = renderer.backend.device;
    if (!d || QS.has('gl')) return false;
    // (a refusal is told a little after the work it belongs to)
    await d.queue.onSubmittedWorkDone();
    if (!this.refused.length || !this.keep({ webgl: true })) return false;
    this.reload();
    return true;
  },
  lost(e) {
    this.note(`device lost: ${e.reason || ''} ${e.message || ''}`);
    if (e.reason === 'destroyed') return;
    const now = Date.now(),
      often = performance.now() < this.START || now - (this.state.lost || 0) < this.OFTEN,
      go = () => this.reload();
    if (often && (this.webgl || QS.has('gl'))) return this.report();
    if (!this.keep(often ? { lost: now, webgl: true } : { lost: now })) return this.report();
    // (a page that is not looked at would lose the next one as well)
    if (document.hidden) addEventListener('visibilitychange', go, { once: true });
    else go();
  },
  reload() {
    location.reload();
  },
  /* after a frame was drawn, in the same task: the canvas still has it */
  look() {
    const N = this.SIZE;
    if (!this.cnv) {
      const c = document.createElement('canvas');
      c.width = c.height = N;
      this.cnv = c.getContext('2d', { willReadFrequently: true });
    }
    this.cnv.clearRect(0, 0, N, N);
    this.cnv.drawImage(renderer.domElement, 0, 0, N, N);
    const d = this.cnv.getImageData(0, 0, N, N).data;
    let sum = 0,
      top = 0;
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i] + d[i + 1] + d[i + 2];
      sum += v;
      top = Math.max(top, v);
    }
    // (the darkest night has a sky of some colour)
    return (this.seen = { black: top < 4, mean: +(sum / (N * N * 3)).toFixed(1) });
  },
  tick() {
    if (this.n > this.AT.at(-1) || document.hidden) return;
    if (!this.AT.includes(++this.n)) return;
    if (this.look().black) this.down();
  },
  /* one step down */
  down() {
    this.note('black picture');
    if (CFG.bloom && !this.noBloom) {
      this.noBloom = true;
      this.keep({ noBloom: true });
      updatePipeline();
      this.n = 0;
    } else if (!this.webgl && !QS.has('gl') && this.keep({ webgl: true, noBloom: false })) this.reload();
    else this.report();
  },
  /* what is known, on the screen: for a telephone, which has no console */
  report() {
    if (!this.el) {
      this.el = document.createElement('pre');
      this.el.id = 'diag';
      document.body.appendChild(this.el);
    }
    const b = typeof renderer !== 'undefined' && renderer ? renderer.backend : null,
      l = b && b.device ? b.device.limits : null,
      i = b && b.device && b.device.adapterInfo;
    this.el.textContent = [
      `${b && b.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'} · ${gpuName() || (i ? `${i.vendor} ${i.architecture}` : '?')}`,
      `quality ${CFG.low ? 'low' : 'high'} · phone ${CFG.phone} · bloom ${CFG.bloom && !this.noBloom}`,
      `frame ${this.n} · ${this.seen ? `mean ${this.seen.mean}${this.seen.black ? ' BLACK' : ''}` : 'not looked at yet'}`,
      l
        ? `varyings ${l.maxInterStageShaderVariables} · textures ${l.maxSampledTexturesPerShaderStage} · uniforms ${l.maxUniformBufferBindingSize}`
        : '',
      this.refused.length
        ? `REFUSED ${this.refused.map(q => q.replace(/^renderPipeline_|NodeMaterial/g, '')).join(', ')}`
        : 'no shader refused',
      ...this.errors.slice(0, 4),
    ]
      .filter(Boolean)
      .join('\n');
  },
};
WATCH.init();
