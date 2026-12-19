'use strict';
/* ===== What a ship does to the sea =====
   `WAKE` is a map drawn from straight above, every frame, into one texture round the ship (`HALF` m each way); the
   water's shader reads it at each pixel's place (`WAKE.node`). Its four numbers:
     r  foam          the churned water astern, the bow wave's white, the wash along the hull
     g  calm          the slick a hull leaves: small ripples and whitecaps are ironed out there, long after the foam
     b, a  slope      the waves she makes (the arms of the V from her bow and her stern), as a slope along x and z
   Nothing of it is kept from frame to frame: what is kept is the ship's **track** (where she was, how fast, a couple
   of seconds apart), and the map is drawn anew from it as ribbons — so it is the same picture at any frame rate, and
   moving the world (the floating origin) only moves the track's points.
   - the middle ribbon follows her stern's track, widening as it ages: foam for some seconds, the slick for a minute;
   - an arm starts at her bow (and a weaker one at her stern) on each side and moves out sideways at a third of the
     speed she had there — which draws the V at its angle whatever she does, a curve where she turned. An arm is no
     one long wave but a row of short ones, each slanting across it (`CREST` m from one to the next, by how far she had
     run: `run`): drawn as one smooth band it mirrored the sky along its whole length, and looked a searchlight's beam
     on the water (the user, 2026-12-19);
   - a skirt round her waterline: the wash against the hull, more at the bow and the faster she goes.
   - `extra`: the white water the trawl's net and its bag make astern (js/trawl.js writes its places every step).
   Anything else that disturbs the sea later (a boat alongside, a quay) is one more ribbon here. */
const WAKE = {
  HALF: 192,
  SIZE: CFG.low ? 512 : 1024,
  N: 180, // points of the track kept
  STEP: 2.2, // m between two of them
  LIFE: 75, // s a point lives: the slick's length
  OUT: 0.34, // an arm moves out at this share of the ship's speed (tan of the wake's half angle)
  CREST: 4.6, // m between the crests of an arm, along it
  SLANT: 2.6, // rad: how much of a crest's phase is gone from an arm's middle to its edge
  STEEP: 1.0, // how steep they are by the bow
  run: 0, // m she has run
  rt: null,
  scene: null,
  cam: null,
  at: null, // uniform: the map's middle (x, z) and its half size
  track: [],
  hull: [], // the waterline's outline, in the ship's frame: [x, z, nx, nz, how far forward 0…1]
  extra: {
    N: 14,
    on: false,
    x: new Float32Array(14),
    z: new Float32Array(14),
    w: new Float32Array(14),
    f: new Float32Array(14),
  },
  slam: 0, // a bow that has just come down: the skirt flares white for a moment

  init() {
    const { uniform, attribute, varying, vec2, vec4, float, sin, Fn } = THREE.TSL;
    this.at = uniform(new V3(0, 0, this.HALF));
    this.rt = new THREE.RenderTarget(this.SIZE, this.SIZE, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: false,
    });
    const o = TRAWLER.outline(22);
    this.hull = o.map((p, i) => {
      const a = o[(i + o.length - 1) % o.length],
        b = o[(i + 1) % o.length],
        tx = b[0] - a[0],
        tz = b[1] - a[1],
        l = Math.hypot(tx, tz) || 1;
      // (square to the outline, on the side away from her middle)
      let nx = -tz / l,
        nz = tx / l;
      if (nx * (p[0] + 0.5) + nz * p[1] < 0) {
        nx = -nx;
        nz = -nz;
      }
      return [p[0], p[1], nx, nz, smoothstep(TRAWLER.X0, TRAWLER.X1, p[0])];
    });
    // five ribbons of N cross-sections of two points, the skirt, and the trawl's ribbon
    const N = this.N,
      M = this.hull.length,
      nv = 5 * N * 2 + (M + 1) * 2 + this.extra.N * 2,
      g = (this.g = new THREE.BufferGeometry()),
      idx = [];
    this.pos = new Float32Array(nv * 3);
    this.dat = new Float32Array(nv * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('wk', new THREE.BufferAttribute(this.dat, 4));
    this.way = new Float32Array(nv);
    g.setAttribute('way', new THREE.BufferAttribute(this.way, 1));
    const strip = (v0, n) => {
      for (let i = 0; i < n - 1; i++) {
        const a = v0 + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    };
    for (let r = 0; r < 5; r++) strip(r * N * 2, N);
    strip(5 * N * 2, M + 1);
    strip(5 * N * 2 + (M + 1) * 2, this.extra.N);
    g.setIndex(idx);
    const m = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    const P = attribute('position', 'vec3'),
      A = this.at,
      vu = varying(P.z, 'vWu'),
      vd = varying(attribute('wk', 'vec4'), 'vWk'),
      vw = varying(attribute('way', 'float'), 'vWay');
    m.vertexNode = vec4(P.x.sub(A.x).div(A.z), P.y.sub(A.y).div(A.z).negate(), 0.5, 1);
    m.fragmentNode = Fn(() => {
      // across a ribbon (u −1 … 1): foam and calm full in the middle, nothing at the edges
      const e = float(1).sub(vu.mul(vu)).max(0),
        // an arm's crests: short waves one behind another, slanting back from its inner edge to its outer
        w = sin(vw.mul(TAU).add(vu.mul(this.SLANT))).mul(e);
      return vec4(vd.x.mul(e), vd.y.mul(e), vec2(vd.z, vd.w).mul(w));
    })();
    const me = new THREE.Mesh(g, m);
    me.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(me);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.reset();
  },
  reset() {
    this.track.length = 0;
    this.extra.on = false;
  },
  /* the map at a place in the world (a vec2 node of x and z) → vec4, nothing outside it */
  node(p) {
    const { texture, max, smoothstep: ss } = THREE.TSL,
      A = this.at,
      uv = p.sub(A.xy).div(A.z).mul(0.5).add(0.5),
      q = uv.sub(0.5).abs();
    return texture(this.rt.texture, uv).mul(ss(0.5, 0.42, max(q.x, q.y)));
  },
  /* the ship as she is now: the head of the track is always her; a new point is left behind every STEP m */
  update(dt, s) {
    const f = s.fwd,
      h = this.track[0],
      cur = {
        bx: s.x + f.x * 10.5,
        bz: s.z + f.z * 10.5,
        sx: s.x - f.x * 12.4,
        sz: s.z - f.z * 12.4,
        nx: -f.z,
        nz: f.x,
        v: Math.max(0, s.v),
        t: T,
        run: 0,
      };
    if (h) this.run += Math.hypot(cur.sx - h.sx, cur.sz - h.sz);
    cur.run = this.run;
    if (!h) this.track.unshift(cur, { ...cur });
    else {
      const p = this.track[1];
      if (Math.hypot(cur.sx - p.sx, cur.sz - p.sz) > this.STEP) this.track.unshift(cur);
      else this.track[0] = cur;
    }
    while (this.track.length > this.N || (this.track.length > 2 && T - this.track[this.track.length - 1].t > this.LIFE))
      this.track.pop();
    this.slam = Math.max(0, this.slam - dt / 1.6);
  },
  rebase(dx, dz) {
    for (const p of this.track) {
      p.bx -= dx;
      p.bz -= dz;
      p.sx -= dx;
      p.sz -= dz;
    }
    for (let i = 0; i < this.extra.N; i++) {
      this.extra.x[i] -= dx;
      this.extra.z[i] -= dz;
    }
  },
  /* write the ribbons from the track and draw the map; `s`: the ship (her place, her heading's matrix, her speed) */
  draw(s) {
    const N = this.N,
      P = this.pos,
      D = this.dat,
      tr = this.track,
      n = tr.length,
      vmax = SHIP.VMAX,
      put = (i, x, z, u, a, b, c, d) => {
        P[i * 3] = x;
        P[i * 3 + 1] = z;
        P[i * 3 + 2] = u;
        D[i * 4] = a;
        D[i * 4 + 1] = b;
        D[i * 4 + 2] = c;
        D[i * 4 + 3] = d;
      };
    // (by whole crests, so the numbers the shader gets stay small however long she has run)
    const base = n ? Math.floor(tr[0].run / this.CREST) * this.CREST : 0;
    for (let i = 0; i < N; i++) {
      const p = tr[Math.min(i, n - 1)],
        dead = i >= n || !n,
        a = dead ? 0 : T - p.t,
        sf = dead ? 0 : clamp(p.v / vmax, 0, 1),
        end = dead ? 0 : 1 - smoothstep(this.LIFE * 0.7, this.LIFE, a);
      if (!p) {
        for (let r = 0; r < 5; r++) for (let j = 0; j < 2; j++) put((r * N + i) * 2 + j, 0, 0, 0, 0, 0, 0, 0);
        continue;
      }
      // the churned water astern
      {
        const w = Math.min(13, 1.7 + 1.7 * Math.sqrt(a)),
          foam = sf * Math.exp(-a / 6.5) * 1.15,
          calm = sf * Math.exp(-a / 34) * end;
        for (let j = 0; j < 2; j++) {
          const u = j ? 1 : -1;
          put(i * 2 + j, p.sx + p.nx * w * u, p.sz + p.nz * w * u, u, foam, calm, 0, 0);
        }
      }
      // the arms: from the bow, and weaker from the stern, each side
      let r = 1;
      for (const [ox, oz, k, off] of [
        [p.bx, p.bz, 1, 1.2],
        [p.sx, p.sz, 0.55, 3.2],
      ])
        for (const sd of [1, -1]) {
          const w = Math.min(9, 1.1 + 0.5 * Math.pow(a, 0.8)),
            c = off + this.OUT * p.v * a,
            amp = ((k * sf * this.STEEP) / (1 + 0.1 * a)) * Math.exp(-a / 22) * end * smoothstep(0, 1.2, a),
            foam = k * k * sf * sf * (Math.exp(-a / 1.7) * 0.9 + Math.exp(-a / 5) * 0.42),
            dx = p.nx * sd,
            dz = p.nz * sd;
          for (let j = 0; j < 2; j++) {
            const u = j ? 1 : -1,
              q = c + w * u;
            put(
              (r * N + i) * 2 + j,
              ox + dx * q,
              oz + dz * q,
              u,
              foam,
              0,
              (dx * amp) / Math.sqrt(w),
              (dz * amp) / Math.sqrt(w)
            );
            this.way[(r * N + i) * 2 + j] = (p.run - base) / this.CREST;
          }
          r++;
        }
    }
    // the skirt round her waterline
    const R = this.hull,
      M = R.length,
      v0 = 5 * N * 2,
      sf = clamp(s.v / vmax, 0, 1),
      f = s.fwd,
      W = 0.9 + 1.5 * sf;
    for (let k = 0; k <= M; k++) {
      const q = R[k % M],
        // (her frame: x along `fwd`, z to starboard)
        wx = s.x + f.x * q[0] - f.z * q[1],
        wz = s.z + f.z * q[0] + f.x * q[1],
        nx = f.x * q[2] - f.z * q[3],
        nz = f.z * q[2] + f.x * q[3],
        foam = 0.2 + sf * (0.25 + 0.75 * q[4] * q[4]) + this.slam * (0.3 + 0.9 * q[4]);
      put(v0 + k * 2, wx - nx * 0.5, wz - nz * 0.5, 0, foam, 0, 0, 0);
      put(v0 + k * 2 + 1, wx + nx * W, wz + nz * W, 1, foam, 0, 0, 0);
    }
    // the trawl's: its edges square to its way
    const E = this.extra,
      v1 = v0 + (M + 1) * 2;
    for (let i = 0; i < E.N; i++) {
      const a = Math.max(0, i - 1),
        b = Math.min(E.N - 1, i + 1),
        tx = E.x[b] - E.x[a],
        tz = E.z[b] - E.z[a],
        l = Math.hypot(tx, tz) || 1,
        w = E.on ? E.w[i] : 0,
        f1 = E.on ? E.f[i] : 0;
      for (let j = 0; j < 2; j++) {
        const u = j ? 1 : -1;
        put(v1 + i * 2 + j, E.x[i] - (tz / l) * w * u, E.z[i] + (tx / l) * w * u, u, f1, f1 * 0.5, 0, 0);
      }
    }
    this.g.attributes.position.needsUpdate =
      this.g.attributes.wk.needsUpdate =
      this.g.attributes.way.needsUpdate =
        true;
    // the map's middle on a whole texel, so what is still does not shimmer as she moves
    const px = (this.HALF * 2) / this.SIZE;
    this.at.value.set(Math.round(s.x / px) * px, Math.round(s.z / px) * px, this.HALF);
    const t = renderer.getRenderTarget(),
      al = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.rt);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(t);
    renderer.setClearAlpha(al);
  },
};
