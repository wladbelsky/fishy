'use strict';
/* ===== Is there a picture at all? =====
   On a telephone of the user's (2026-12-19) the ship sailed, the compass turned and the canvas stayed black: in Chrome
   for Android, with WebGPU; with WebGL 2 (Firefox, or ?gl=webgl2) all was drawn. Its driver refuses one shader,
   the kit's, for the floodlights' light as it was first written (js/kit.js, `FLOODS`), and WebGPU drops a whole pass for one bad pipeline in it. So a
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
   `?gl=webgpu|webgl2` is an order: nothing is changed of it. `?diag=1` is for finding out: WebGPU whatever the device,
   the report, a trial of every part of the scene by itself (`trial`) and of the kit's shader (`probes`) — one that a driver refuses takes the whole
   frame with it (WebGPU drops all of a pass that holds one bad pipeline), so a black frame says nothing of which. */
const WATCH = {
  KEY: 'fishy.gl',
  AT: [2, 40, 240], // the frames that are looked at
  KEEP: 3 * 864e5,
  OFTEN: 10 * 6e4,
  START: 3e4, // ms from the start: a device lost sooner did not bear the start
  SIZE: 24,
  V: (/[?&]v=(\d+)/.exec((document.currentScript && document.currentScript.src) || '') || [])[1] || '',
  refused: [], // the pipelines a driver would not make
  diag: QS.has('diag'),
  kit: '', // … of the kit's material
  tried: [], // what the trial found, a line a part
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
    this.webgl = QS.get('gl') === 'webgl2' || (!QS.has('gl') && !this.diag && !!this.state.webgl);
    if (this.diag)
      // (the renderer tells the console what a driver refused, and nobody else)
      for (const k of ['error', 'warn']) {
        const said = console[k];
        console[k] = (...a) => {
          this.note(a.map(q => (q && q.message) || q).join(' '));
          said.apply(console, a);
        };
      }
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
    if (this.diag) this.report();
  },
  /* the end of the warm-up: every pipeline was asked for. → the page is being loaded again */
  async checked() {
    const d = renderer.backend.device;
    if (!d || this.diag || QS.has('gl')) return false;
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
    const s = this.look();
    if (this.el) this.report();
    if (this.diag) {
      if (this.n === this.AT[1]) this.trial();
    } else if (s.black) this.down();
  },
  /* what an object of the scene is called: where it is kept */
  name(o, i) {
    const own = { SKY, WATER, SHIP, HELM, LAND, HARBOUR, TRAFFIC, TRAWL, GEAR, CATCH, CREW, LIFE, FX };
    for (const k in own)
      for (const p in own[k]) {
        const v = own[k][p];
        if (!v || typeof v !== 'object') continue;
        if (v === o || v.mesh === o || v.group === o) return `${k}.${p}`;
        if (Object.values(v).includes(o)) return `${k}.${p}.${Object.keys(v).find(q => v[q] === o)}`;
      }
    for (const it of LAND.items.values())
      if (it.mesh === o || it.extra.includes(o)) return `LAND ${it.f.kind} ${it.f.type || it.f.name || ''}`;
    return `${o.type} ${i}`;
  },
  /* each part of the scene drawn by itself, everything else hidden: which of them leave the frame black */
  async trial() {
    const was = paused,
      wake = WAKE.draw,
      look = WATER.look,
      wait = ms => new Promise(r => setTimeout(r, ms)),
      see = async name => {
        // (a pass is drawn once a frame, and the renderer counts frames by the loop: this is one more)
        renderer._nodes.nodeFrame.update();
        renderFrame();
        const s = this.look();
        this.tried.push(`${s.black ? 'BLACK' : 'ok   '} ${name} ${s.mean}`);
        this.report();
        // (what a driver has to say comes after the frame)
        await wait(60);
        return s.black;
      },
      only = async (list, names) => {
        const kept = list.map(o => o.visible),
          bad = [];
        for (const o of list) o.visible = false;
        for (let i = 0; i < list.length; i++) {
          if (!kept[i]) continue;
          list[i].visible = true;
          if (await see(names[i])) bad.push(i);
          list[i].visible = false;
        }
        list.forEach((o, i) => (o.visible = kept[i]));
        return bad;
      };
    paused = true;
    this.tried = [];
    const parts = scene.children.filter(o => !o.isLight && (o.isMesh || o.isSprite || o.isGroup)),
      names = parts.map((o, i) => this.name(o, i)),
      shown = parts.map(o => o.visible);
    await see('everything');
    this.noBloom = true;
    updatePipeline();
    await see('no bloom');
    // (the frame with nothing in it has the background's colour: black, and it is none of the parts)
    // (the sea shows its own sheet before every frame: not now)
    for (const o of parts) o.visible = false;
    WATER.look = WAKE.draw = () => {};
    await see('nothing');
    WAKE.draw = wake;
    await see('the wake map');
    WAKE.draw = () => {};
    parts.forEach((o, i) => (o.visible = shown[i]));
    const bad = await only(parts, names);
    for (const i of bad) {
      const o = parts[i],
        kids = o.children.filter(q => q.isMesh || q.isSprite);
      if (kids.length < 2) continue;
      for (const p of parts) p.visible = p === o;
      await only(
        kids,
        kids.map((q, k) => `  ${names[i]} / ${k}`)
      );
      parts.forEach((p, k) => (p.visible = shown[k]));
    }
    await this.probes();
    WAKE.draw = wake;
    WATER.look = look;
    parts.forEach((o, i) => (o.visible = shown[i]));
    this.noBloom = false;
    updatePipeline();
    this.tried.push('— done —');
    this.report();
    paused = was;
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
  /* of the parts of a shader the fewest a driver still refuses, and the parts it takes the shader without.
     `refuses(off)`: is it refused with these left out */
  async least(parts, refuses) {
    if (!(await refuses(new Set()))) return null;
    const without = [],
      off = new Set();
    for (const p of parts) if (!(await refuses(new Set([p])))) without.push(p);
    for (const p of parts) {
      off.add(p);
      if (!(await refuses(off))) off.delete(p);
    }
    return { need: parts.filter(p => !off.has(p)), without };
  },
  /* the kit's material, which the Adreno 750's driver refuses: in which of the ways it is drawn, and what of it?
     (Every try is salted: the renderer keeps the pipelines it has made, the refused ones too, and says nothing the
     second time — the first such search took that for a yes.) */
  async probes() {
    const hid = scene.children.filter(o => !o.isLight && o.visible),
      d = renderer.backend.device,
      geo = HARBOUR.boxes.geometry,
      was = this.refused.slice();
    for (const o of hid) o.visible = false;
    let n = 0;
    const WAYS = {
        one: mat => new THREE.Mesh(geo, mat),
        many: mat => new THREE.InstancedMesh(geo, mat, 1),
      },
      refuses = async (way, shadow, off, how) => {
        const mat = KIT.material(KIT.uniforms(), false, off, ++n * 1e-4, how),
          m = WAYS[way](mat);
        if (m.isInstancedMesh) m.setMatrixAt(0, new THREE.Matrix4());
        m.frustumCulled = false;
        m.receiveShadow = shadow;
        m.position.set(SHIP.x, SHIP.heave + 4, SHIP.z);
        scene.add(m);
        this.refused = [];
        renderer._nodes.nodeFrame.update();
        renderFrame();
        // (a pass with a refused pipeline in it is dropped whole)
        const black = this.look().black;
        if (d) {
          // (the driver's word on a pipeline comes before the answer to anything asked after it)
          d.pushErrorScope('internal');
          await d.popErrorScope();
          await d.queue.onSubmittedWorkDone();
        }
        await new Promise(r => setTimeout(r, 30));
        scene.remove(m);
        if (m.isInstancedMesh) m.dispose();
        mat.dispose();
        const bad = black || this.refused.length > 0;
        this.refused = was;
        this.say(`looking for the part refused · ${n}`);
        return bad;
      };
    const ways = [];
    for (const way in WAYS)
      for (const shadow of [false, true]) ways.push([way, shadow, await refuses(way, shadow, new Set())]);
    // (the floodlights' light in each way it can be written: it is what the Adreno 750 refused the first of)
    const floods = [];
    for (const how in KIT.FLOODS)
      floods.push(`${how} ${(await refuses('one', false, new Set(), how)) ? 'REFUSED' : 'taken'}`);
    const bad = ways.find(q => q[2]),
      all =
        `KIT: ${ways.map(q => `${q[0]}${q[1] ? ' shadowed' : ''} ${q[2] ? 'REFUSED' : 'taken'}`).join(', ')}` +
        `\nFLOODS: ${floods.join(', ')}`;
    if (bad) {
      const r = await this.least(KIT.PARTS, off => refuses(bad[0], bad[1], off));
      this.say(
        r
          ? `${all}\nREFUSED FOR: ${r.need.join(' + ') || 'nothing of its own'}\nTAKEN WITHOUT: ${r.without.join(' | ') || 'no single part'}\n(${n} tried)`
          : `${all}\nrefused once, then taken`
      );
    } else this.say(all);
    for (const o of hid) o.visible = true;
  },
  say(t) {
    this.kit = t;
    this.report();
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
      this.kit,
      this.refused.length
        ? `REFUSED ${this.refused.map(q => q.replace(/^renderPipeline_|NodeMaterial/g, '')).join(', ')}`
        : 'no shader refused',
      ...this.errors.slice(0, 2).map(q => q.slice(0, 160)),
      ...this.tried.filter(q => q.startsWith('BLACK')),
      ...this.tried.filter(q => !q.startsWith('BLACK')),
    ]
      .filter(Boolean)
      .join('\n');
  },
};
WATCH.init();
