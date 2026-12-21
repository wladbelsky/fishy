'use strict';
/* ===== The world drawn round the camera: land, ice, lights, buoys, and the sea's map of depths =====
   js/world.js says what is where; this builds what is near and lets go of what is far.
   - **Islands and skerries** are meshes of the ground itself (`WORLD.ground`, the function the sea's depths and the helm
     ask too), a grid round each, only the squares that are its own (`out.id`: two islands near each other never draw
     the same ground twice) and above `KEEP` m. One material for all land (`mat`): the colour a vertex was given
     (sand, rock, grass, snow by the water's warmth, the height and the slope), a grain in the island's own frame
     (never the scene's: it would jump when the scene is moved back under the ship), strata on steep faces, the wet
     band and **the surf** — foam where the sea washes the shore.
   - **Icebergs**: a ball pushed about by noise, flat-topped or peaked; **floes**: one instanced slab, placed round the
     camera every step from js/world.js's floe cells, riding the waves; she pushes those in her way aside.
   - **Lighthouses** (the kit, three paints) with their light: one to three beams turning, so a flash is seen whenever
     a beam sweeps past the eye (`flash`) — the light's own rhythm without a table; at night the beams themselves,
     long cones of light (one instanced mesh). **Buoys**: the cardinal marks and the rest, riding the sea, each light
     flashing its own rhythm (`WORLD.MARKS`).
   - **The sea's map** (`dtex`): the depth, the water's warmth and the land in one small texture round the camera,
     worked out a few rows a step when the camera has gone `MAP.SNAP` m from its middle, swapped in whole. The sea
     reads it for its colour (js/water.js).
   Everything here has a place in the scene: `rebase` moves it. Nothing is made per frame; a mesh built when its
   island comes into range is disposed when it leaves. All the materials exist from the start (`protos`): nothing
   compiles later. */
const LAND = {
  BUILD: 8500, // m from the camera's target: built
  DROP: 10500, // … let go
  BUOYS: 6000, // buoys nearer than this (their lights are seen at night from far)
  KEEP: -7, // m: ground deeper than this is under the sea for good, not drawn
  MAP: { N: 192, SIZE: 12000, SNAP: 1500, DMAX: 600, BUDGET: 2 },
  FLOE_R: { horizon: 1300, iso: 340 }, // m round the target the floes are placed
  FLOE_MAX: 900,
  BEAM: { N: 24, LEN: 900, R: 42, SPREAD: 0.32 }, // the beams: how many at most, long, wide at the far end, apart
  mat: null,
  kitU: null,
  kitMat: null,
  U: null,
  dtex: null,
  items: new Map(), // id → { kind, f, mesh, w (its world place) }
  queue: [],
  scanT: 0,
  pushed: new Map(), // floe id → [dx, dz]: where she has shoved it
  floeMemo: new Map(), // a floe cell's floes, as js/world.js gives them
  // the floes near her as they are placed this step (what lies on them asks: js/wonders.js): { id, x, y, z, q, s, top, t }
  decks: Object.assign([], { n: 0 }),
  DECKS: 64,
  ring: [], // the floe cells round the camera's, nearest first
  lights: 0,
  geo: {},
  _p: new V3(),
  _q: new THREE.Quaternion(),
  _e: new THREE.Euler(),
  _s: new V3(),
  _m: new THREE.Matrix4(),
  _c: new THREE.Color(),
  _w: { y: 0, nx: 0, ny: 1, nz: 0 },

  init(scene) {
    this.scene = scene;
    const { uniform } = THREE.TSL;
    this.U = {
      rect: uniform(new V3(0, 0, this.MAP.SIZE)), // the map's corner in the scene and its size
      t: uniform(0),
      foam: uniform(new THREE.Color(1, 1, 1)),
      glow: uniform(new THREE.Color(0, 0, 0)), // ice's own light: the sky's, come through it and back out
    };
    this.mat = this.material();
    this.kitU = KIT.uniforms();
    this.kitU.lampA.value.set(0, -1e4, 0);
    this.kitU.lampB.value.set(0, -1e4, 0);
    this.kitMat = KIT.material(this.kitU);
    for (let k = 0; k < 3; k++) this.geo['light' + k] = this.buildLighthouse(k).geometry;
    for (const t in WORLD.MARKS) this.geo['buoy' + t] = this.buildBuoy(t).geometry;
    this.geo.floe = this.floeGeo();
    this.geo.rig = SHIPS.rig();
    this.geo.flame = SHIPS.flame().geometry;
    this.floes = new THREE.InstancedMesh(this.geo.floe, this.mat, this.FLOE_MAX);
    this.floes.count = 0;
    this.floes.frustumCulled = false;
    scene.add(this.floes);
    this.beams = this.beamMesh();
    scene.add(this.beams);
    // what every material is made for, hidden: compiled under the splash whatever is near the start
    this.protos = new THREE.Group();
    this.protos.visible = false;
    this.protos.add(
      new THREE.Mesh(this.whole(this.island({ kind: 'proto', id: -1, x: 0, z: 0, R: 1 }, true)), this.mat)
    );
    this.protos.add(this.kitMesh(this.geo.buoyN));
    this.burn = new THREE.Color(1, 0.46, 0.14);
    scene.add(this.protos);
    this.map = { cx: NaN, cz: NaN, row: -1, buf: null };
    const N = this.MAP.N;
    this.dtex = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat);
    this.dtex.magFilter = this.dtex.minFilter = THREE.LinearFilter;
    this.dtex.wrapS = this.dtex.wrapT = THREE.ClampToEdgeWrapping;
    this.dtex.colorSpace = THREE.NoColorSpace;
    this.dtex.generateMipmaps = false;
  },
  kitMesh(geo) {
    const m = new THREE.Mesh(geo, this.kitMat);
    m.castShadow = m.receiveShadow = false;
    return m;
  },
  /* the world's place of the camera's target */
  wx() {
    return ORIGIN.x + CAM.tgt.x;
  },
  wz() {
    return ORIGIN.z + CAM.tgt.z;
  },
  /* everything in range built at once, the map whole (the start, a jump) */
  refresh() {
    this.scan(this.wx(), this.wz());
    while (this.queue.length) this.build(this.queue.shift());
    this.jobs(Infinity);
    // (a map half made is begun again here: finished, it was of the place she had been)
    this.map.cx = NaN;
    this.map.row = -1;
    this.mapStep(this.wx(), this.wz(), Infinity);
  },

  /* ---- what is near ---- */
  scan(x, z) {
    this.sx = x;
    this.sz = z;
    const want = new Map();
    for (const f of WORLD.near(x, z, this.BUILD + 2000, 'sights')) want.set(f.id, f);
    for (const f of WORLD.near(x, z, this.BUILD, 'bergs')) want.set(f.id, f);
    for (const f of WORLD.near(x, z, this.BUOYS, 'buoys')) want.set(f.id, f);
    // (a harbour's own marks, on its fairway)
    for (const it of this.items.values())
      if (it.port) for (const m of it.port.marks) if (Math.hypot(m.x - x, m.z - z) < this.BUOYS) want.set(m.id, m);
    for (const [id, it] of this.items) {
      const f = it.f;
      if (Math.hypot(f.x - x, f.z - z) > (f.kind === 'buoy' ? this.BUOYS + 1500 : this.DROP + (f.R || 0)))
        this.drop(id);
    }
    this.queue = [...want.values()]
      .filter(f => !this.items.has(f.id))
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  },
  build(f) {
    if (this.items.has(f.id)) return;
    const it = { kind: f.kind, f, mesh: null, extra: [] };
    if (f.kind === 'island' || f.kind === 'skerries') {
      // (its ground is worked out a few rows a step: `jobs`; it is put in the scene when it is whole)
      it.job = this.raise(it);
      it.own = true;
      if (f.light) {
        const L = f.light,
          m = this.kitMesh(this.geo['light' + L.kind]);
        // (the keeper's cottage inland of the tower)
        m.rotation.y = Math.atan2(-Math.cos(L.a), -Math.sin(L.a));
        m.position.set(L.x - ORIGIN.x, L.y, L.z - ORIGIN.z);
        it.extra.push(m);
        it.light = L;
      }
    } else if (f.kind === 'berg') {
      it.mesh = new THREE.Mesh(this.berg(f), this.mat);
      it.own = true;
      it.mesh.position.set(f.x - ORIGIN.x, 0, f.z - ORIGIN.z);
      it.mesh.rotation.y = f.rot;
    } else if (f.kind === 'buoy') {
      it.mesh = this.kitMesh(this.geo['buoy' + f.type]);
      it.mesh.position.set(f.x - ORIGIN.x, 0, f.z - ORIGIN.z);
      it.p = new V3();
    } else if (f.kind === 'rig') {
      const g = this.geo.rig,
        m = (it.mesh = this.kitMesh(g.mesh.geometry)),
        fl = this.kitMesh(this.geo.flame);
      m.position.set(f.x - ORIGIN.x, 0, f.z - ORIGIN.z);
      m.rotation.y = f.rot;
      m.updateMatrixWorld();
      fl.position.copy(m.localToWorld(new V3(...SHIPS.FLARE)));
      it.extra.push(fl);
      it.lamps = g.lamps.map(l => ({ ...l }));
    }
    this.items.set(f.id, it);
    if (!it.job) this.show(it);
  },
  /* its ground, and the harbour on it if it has one */
  *raise(it) {
    const g = yield* this.island(it.f);
    if (it.f.harbour) yield* HARBOUR.raise(it, g.userData.grid);
    return g;
  },
  show(it) {
    it.mesh.castShadow = it.mesh.receiveShadow = false;
    this.scene.add(it.mesh);
    for (const m of it.extra) this.scene.add(m);
  },
  /* the height of the ground as an island's mesh draws it (its triangles, not the ground's formula: they part by some
     decimetres on a slope), at a place in the world; the formula's where the grid has none */
  height(grid, x, z) {
    if (!grid) return WORLD.ground(x, z);
    const { x0, z0, step, n, E } = grid,
      fx = (x - x0) / step,
      fz = (z - z0) / step;
    if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return WORLD.ground(x, z);
    const i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      v = fz - j,
      k = j * n + i;
    // (the squares are cut from (i + 1, j) to (i, j + 1), as `island` writes them)
    return u + v <= 1
      ? E[k] + u * (E[k + 1] - E[k]) + v * (E[k + n] - E[k])
      : E[k + n + 1] + (1 - u) * (E[k + n] - E[k + n + 1]) + (1 - v) * (E[k + 1] - E[k + n + 1]);
  },
  /* the islands' grids still being worked out: on with them for `budget` ms; Infinity: all of them now */
  jobs(budget) {
    const t0 = performance.now();
    for (const it of this.items.values()) {
      if (!it.job) continue;
      let r;
      do r = it.job.next();
      while (!r.done && performance.now() - t0 < budget);
      if (!r.done) return;
      it.job = null;
      const f = it.f;
      it.mesh = new THREE.Mesh(r.value, this.mat);
      it.mesh.position.set(f.x - ORIGIN.x, 0, f.z - ORIGIN.z);
      this.show(it);
    }
  },
  drop(id) {
    const it = this.items.get(id);
    if (!it) return;
    this.items.delete(id);
    if (!it.mesh) return;
    this.scene.remove(it.mesh);
    forget(it.mesh);
    for (const m of it.extra) {
      this.scene.remove(m);
      forget(m);
      if (m.userData.own) m.geometry.dispose();
    }
    // (a buoy's and a lighthouse's geometry are everybody's)
    if (it.own) it.mesh.geometry.dispose();
  },
  rebase(dx, dz) {
    for (const it of this.items.values()) {
      // (what stands on an island still being raised moves too: its lighthouse is placed as it is begun, and was
      // shown a rebase's step off it)
      for (const m of it.extra || []) {
        m.position.x -= dx;
        m.position.z -= dz;
      }
      if (!it.mesh) continue;
      it.mesh.position.x -= dx;
      it.mesh.position.z -= dz;
    }
    this.U.rect.value.x -= dx;
    this.U.rect.value.y -= dz;
    HARBOUR.rebase(dx, dz);
  },

  /* ---- the land's mesh: the ground on a grid round a feature, the squares that are its own ---- */
  /* the colours of land by the water's warmth: [cold, mild, warm] (sRGB) */
  COL: {
    sand: [0x77726a, 0xc9b88e, 0xf0e2ba],
    rock: [0x5f6267, 0x7f776b, 0x93826c],
    veg: [0x6f7553, 0x5f8040, 0x4a8f3a],
    veg2: [0x82705a, 0x93954f, 0x83ab48],
    tree: [0x3f5238, 0x2f5a34, 0x3f7f34],
    snow: 0xeef2f6,
    seabed: [0x3b4340, 0x5d5a4c, 0x9c9479],
  },
  col3(set, t, out) {
    const a = this._c.setHex(set[t < 0 ? 0 : 1]),
      ar = a.r,
      ag = a.g,
      ab = a.b,
      b = this._c.setHex(set[t < 0 ? 1 : 2]),
      k = t < 0 ? smoothstep(-0.7, 0, t) : smoothstep(0, 0.6, t);
    out[0] = lerp(ar, b.r, k);
    out[1] = lerp(ag, b.g, k);
    out[2] = lerp(ab, b.b, k);
    return out;
  },
  whole(job) {
    let r;
    do r = job.next();
    while (!r.done);
    return r.value;
  },
  /* a generator: a row of the grid a turn, the geometry at the end */
  *island(f, proto) {
    const own = new Set(f.kind === 'skerries' ? f.rocks.map(r => r.id) : [f.id]),
      Rm =
        f.kind === 'skerries' ? Math.max(...f.rocks.map(r => Math.hypot(r.x - f.x, r.z - f.z) + r.R * 1.6)) : f.R * 1.6,
      ext = proto ? 2 : Rm + 12,
      small = f.kind === 'skerries' ? Math.min(...f.rocks.map(r => r.R)) : f.R,
      step = proto ? 1 : clamp(small / (f.kind === 'skerries' ? 9 : 66), 2.2, 9) * (CFG.low ? 1.4 : 1),
      n = Math.ceil((2 * ext) / step) + 1,
      E = new Float32Array(n * n),
      O = new Uint8Array(n * n),
      out = { id: 0 },
      t = proto ? 0 : WORLD.temp(f.x, f.z),
      H = f.kind === 'skerries' ? 10 : f.H || 10;
    // (skerries: the ground is asked only near a rock — between them it is the sea floor, not drawn)
    const rocks = f.kind === 'skerries' ? f.rocks : null;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i,
          x = f.x - ext + i * step,
          z = f.z - ext + j * step;
        if (proto) {
          E[k] = 1;
          O[k] = 1;
          continue;
        }
        if (rocks && !rocks.some(r => Math.abs(x - r.x) < r.R * 1.7 + step && Math.abs(z - r.z) < r.R * 1.7 + step)) {
          E[k] = -100;
          continue;
        }
        E[k] = WORLD.ground(x, z, out);
        O[k] = own.has(out.id) ? 1 : 0;
      }
      yield;
    }
    const P = [],
      N = [],
      C = [],
      A = [],
      I = [],
      map = new Int32Array(n * n).fill(-1),
      c0 = [0, 0, 0],
      c1 = [0, 0, 0],
      cold = smoothstep(-0.25, -0.85, t);
    const vert = (i, j) => {
      const k = j * n + i;
      if (map[k] >= 0) return map[k];
      const e = E[k],
        x = -ext + i * step,
        z = -ext + j * step,
        gx = (E[j * n + Math.min(n - 1, i + 1)] - E[j * n + Math.max(0, i - 1)]) / (2 * step),
        gz = (E[Math.min(n - 1, j + 1) * n + i] - E[Math.max(0, j - 1) * n + i]) / (2 * step),
        l = Math.hypot(gx, 1, gz),
        ny = 1 / l,
        slope = 1 - ny,
        wx = f.x + x,
        wz = f.z + z,
        nz = WORLD.noise(wx / 23, wz / 23, 77),
        nb = WORLD.noise(wx / 71, wz / 71, 78);
      // the ground's colour: the seabed, a beach, grass and its second shade, rock where it is steep, snow up high
      // where it is cold
      this.col3(this.COL.veg, t, c0);
      this.col3(this.COL.veg2, t, c1);
      const v = smoothstep(0.35, 0.75, nb);
      for (let q = 0; q < 3; q++) c0[q] = lerp(c0[q], c1[q], v);
      // (a mountain is bare where it is steep at all, and the more so the higher)
      const bare = f.style === 'fjell' ? 0.16 * smoothstep(0.15, 0.8, e / H) + 0.04 : 0;
      const rocky = f.kind === 'skerries' ? 0.85 : smoothstep(0.24, 0.4, slope + bare + (nz - 0.5) * 0.2);
      this.col3(this.COL.rock, t, c1);
      for (let q = 0; q < 3; q++) c0[q] = lerp(c0[q], c1[q], rocky);
      const beachH = 1.9 + nz * 1.1,
        beach = (1 - smoothstep(beachH - 0.6, beachH + 0.6, e)) * (1 - smoothstep(0.25, 0.45, slope));
      this.col3(this.COL.sand, t, c1);
      for (let q = 0; q < 3; q++) c0[q] = lerp(c0[q], c1[q], beach);
      const snow =
        cold *
        smoothstep(H * (0.75 - 0.6 * cold) - 3, H * (0.75 - 0.6 * cold) + 3, e + nz * 6) *
        (1 - smoothstep(0.35, 0.55, slope));
      this._c.setHex(this.COL.snow);
      c0[0] = lerp(c0[0], this._c.r, snow);
      c0[1] = lerp(c0[1], this._c.g, snow);
      c0[2] = lerp(c0[2], this._c.b, snow);
      this.col3(this.COL.seabed, t, c1);
      const sub = smoothstep(0, -3, e);
      for (let q = 0; q < 3; q++) c0[q] = lerp(c0[q], c1[q], sub);
      P.push(x, e, z);
      N.push(-gx / l, ny, -gz / l);
      C.push(c0[0], c0[1], c0[2]);
      A.push(0, slope);
      return (map[k] = P.length / 3 - 1);
    };
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i,
          b = a + 1,
          c = a + n,
          d = c + 1;
        if (Math.max(E[a], E[b], E[c], E[d]) < this.KEEP) continue;
        // (the square is its own if most of its corners are)
        if (O[a] + O[b] + O[c] + O[d] < 2) continue;
        const va = vert(i, j),
          vb = vert(i + 1, j),
          vc = vert(i, j + 1),
          vd = vert(i + 1, j + 1);
        I.push(va, vc, vb, vb, vc, vd);
      }
      if (j % 4 === 3) yield;
    }
    const ground = P.length / 3;
    if (f.kind === 'island') {
      if (f.harbour) yield* WORLD.portJob(f);
      const at = (x, z) => {
        const fx = clamp((x + ext) / step, 0, n - 1.001),
          fz = clamp((z + ext) / step, 0, n - 1.001),
          i = Math.floor(fx),
          j = Math.floor(fz),
          u = fx - i,
          v = fz - j,
          k = j * n + i;
        _at.own = O[k];
        _at.e = lerp(lerp(E[k], E[k + 1], u), lerp(E[k + n], E[k + n + 1], u), v);
        _at.slope = Math.hypot(E[k + 1] - E[k], E[k + n] - E[k]) / step;
        return _at;
      };
      yield* this.plant(f, t, at, { P, N, C, A, I });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('land', new THREE.Float32BufferAttribute(A, 2));
    g.setIndex(I);
    g.userData.ground = ground; // the vertices that are the ground's own; the rest stand on it
    // (the grid's heights as they are drawn: what is laid on the ground — a harbour's streets — asks `height`)
    if (f.port) g.userData.grid = { x0: f.x - ext, z0: f.z - ext, step, n, E };
    g.computeBoundingSphere();
    return g;
  },
  /* what stands on an island, written into its own mesh (one draw, let go with it): groves of firs in the north, of
     round trees and firs in mild water, palms along the beaches in the south, boulders on every shore. Trees grow where
     a soft noise has a grove, on ground that is neither the beach nor steep, lower the colder it is. */
  *plant(f, t, at, { P, N, C, A, I }) {
    const r = WORLD.stream(f.id, 12, 88),
      R = f.R * 1.35,
      tree = this.col3(this.COL.tree, t, [0, 0, 0]),
      rock = this.col3(this.COL.rock, t, [0, 0, 0]),
      area = Math.min(1, (f.R / 600) ** 2),
      tries = Math.round((CFG.low ? 900 : 2200) * (0.35 + 0.65 * area) * smoothstep(-0.95, -0.45, t)),
      line = lerp(22, 75, smoothstep(-0.7, 0.1, t)), // m: no tree grows higher
      // (nor in a village, nor on its shore)
      port = f.port,
      built = (x, z) => {
        if (!port) return false;
        const dx = f.x + x - port.x,
          dz = f.z + z - port.z,
          u = dx * port.X[0] + dz * port.X[1],
          v = dx * port.Z[0] + dz * port.Z[1];
        return (
          Math.abs(u) < (port.reach ? port.reach.u : 138) && v > -20 && v < (port.reach ? port.reach.v : port.D + 145)
        );
      };
    // a ring of points round (x, z) and a point over it: a cone, its light soft — as foliage, not as a tent
    const cone = (x, y, z, rad, h, n, c, k0, k1, a0) => {
      const b = P.length / 3;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU,
          q = rad * (0.82 + 0.36 * r());
        P.push(x + Math.cos(a) * q, y, z + Math.sin(a) * q);
        N.push(Math.cos(a) * 0.75, 0.66, Math.sin(a) * 0.75);
        C.push(c[0] * k0, c[1] * k0, c[2] * k0);
        A.push(0, 0);
      }
      P.push(x, y + h, z);
      N.push(0, 1, 0);
      C.push(c[0] * k1, c[1] * k1, c[2] * k1);
      A.push(0, 0);
      for (let i = 0; i < n; i++) I.push(b + i, b + n, b + ((i + 1) % n));
    };
    // a round crown: three rings and a point above and below, darker underneath
    const crown = (x, y, z, rad, hh, c, a0) => {
      const b = P.length / 3,
        n = 6;
      for (const [u, w, k] of [
        [-0.6, 0.62, 0.55],
        [0, 1, 0.9],
        [0.6, 0.72, 1.15],
      ])
        for (let i = 0; i < n; i++) {
          const a = a0 + u + (i / n) * TAU,
            q = rad * w * (0.84 + 0.32 * r());
          P.push(x + Math.cos(a) * q, y + hh * u, z + Math.sin(a) * q);
          N.push(Math.cos(a) * 0.7, 0.45 + 0.4 * u, Math.sin(a) * 0.7);
          C.push(c[0] * k, c[1] * k, c[2] * k);
          A.push(0, 0);
        }
      for (const [u, k] of [
        [1, 1.25],
        [-1.1, 0.4],
      ]) {
        P.push(x, y + hh * u, z);
        N.push(0, u > 0 ? 1 : 0.2, 0);
        C.push(c[0] * k, c[1] * k, c[2] * k);
        A.push(0, 0);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        for (const o of [b, b + n]) I.push(o + i, o + n + i, o + j, o + j, o + n + i, o + n + j);
        I.push(b + 2 * n + i, b + 3 * n, b + 2 * n + j, b + i, b + j, b + 3 * n + 1);
      }
    };
    const leaf = (x, y, z, a, l, c) => {
      // a palm's frond: out and drooping, two faces
      const b = P.length / 3,
        dx = Math.cos(a),
        dz = Math.sin(a),
        w = l * 0.16;
      for (const [s, up, o, k] of [
        [0, 0, 0, 0.75],
        [0.5, 0.16, w, 1.15],
        [0.5, 0.16, -w, 1.0],
        [1, -0.28, 0, 0.9],
      ]) {
        P.push(x + dx * l * s - dz * o, y + l * up, z + dz * l * s + dx * o);
        N.push(dx * 0.3, 0.95, dz * 0.3);
        C.push(c[0] * k, c[1] * k, c[2] * k);
        A.push(0, 0);
      }
      I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b, b + 2, b + 1, b + 1, b + 2, b + 3);
    };
    for (let i = 0; i < tries; i++) {
      if (i % 60 === 59) yield;
      const a = r() * TAU,
        q = Math.sqrt(r()) * R,
        x = Math.cos(a) * q,
        z = Math.sin(a) * q,
        s = 0.75 + r() * 0.6,
        pick = r(),
        shade = 0.8 + r() * 0.45,
        a0 = r() * TAU,
        g = at(x, z),
        e = g.e;
      if (!g.own || g.slope > 0.5 || e > line || built(x, z)) continue;
      const grove = WORLD.noise((f.x + x) / 75, (f.z + z) / 75, 79),
        c = [tree[0] * shade, tree[1] * shade, tree[2] * shade];
      if (t > 0.3 && e > 1.5 && e < 7 && pick < 0.7) {
        // a palm leans the way the wind goes
        const h = 7.5 * s,
          b = P.length / 3,
          tx = x + h * 0.16,
          tz = z + h * 0.08;
        for (const [px, py, pz, w, k] of [
          [x, e - 0.4, z, 0.26, 0.8],
          [tx, e + h, tz, 0.15, 1],
        ])
          for (let j = 0; j < 3; j++) {
            const an = (j / 3) * TAU;
            P.push(px + Math.cos(an) * w, py, pz + Math.sin(an) * w);
            N.push(Math.cos(an), 0.3, Math.sin(an));
            C.push(0.23 * k, 0.16 * k, 0.1 * k);
            A.push(0, 0);
          }
        for (let j = 0; j < 3; j++) {
          const k = (j + 1) % 3;
          I.push(b + j, b + 3 + j, b + k, b + k, b + 3 + j, b + 3 + k);
        }
        for (let j = 0; j < 7; j++) leaf(tx, e + h, tz, a0 + (j / 7) * TAU, 3.4 * s, c);
      } else if (e > 3 && grove > 0.56) {
        if (t < 0.3 && pick < (t < -0.15 ? 0.95 : 0.55)) {
          // a fir: two skirts
          const h = lerp(5, 11, smoothstep(-0.6, 0, t)) * s;
          cone(x, e + h * 0.08, z, h * 0.24, h * 0.62, 6, c, 0.6, 1, a0);
          cone(x, e + h * 0.42, z, h * 0.17, h * 0.58, 6, c, 0.75, 1.25, a0 + 0.5);
        } else {
          // a round tree: a crown over its own shade
          const h = 6.5 * s,
            l = [c[0] * 1.35, c[1] * 1.2, c[2] * 1.05];
          crown(x, e + h * 0.6, z, h * 0.44, h * 0.42, l, a0);
        }
      }
    }
    // boulders, at the sea's edge and on the beach
    const stones = Math.round((t > 0.3 ? 25 : 90) * (0.4 + 0.6 * area));
    for (let i = 0, put = 0; i < stones * 30 && put < stones; i++) {
      if (i % 200 === 199) yield;
      const a = r() * TAU,
        q = (0.35 + 0.85 * r()) * R,
        x = Math.cos(a) * q,
        z = Math.sin(a) * q,
        w = 0.8 + 2.6 * r() ** 3,
        k = 0.75 + 0.4 * r(),
        a0 = r() * TAU,
        g = at(x, z);
      if (!g.own || g.e < -0.8 || g.e > 2.6 || built(x, z)) continue;
      put++;
      cone(x, g.e - w * 0.3, z, w, w * (0.7 + 0.5 * r()), 5, rock, k * 0.8, k * 1.1, a0);
    }
  },
  /* an iceberg: a ball pushed about by noise — a table with straight walls, or a peak — and its colour: white, blue in
     its hollows and at the sea's notch */
  berg(f) {
    const g = new THREE.IcosahedronGeometry(1, CFG.low ? 2 : 3),
      p = g.attributes.position,
      n = p.count,
      key = new Map(),
      nz3 = (x, y, z, s, k) =>
        (WORLD.noise(x * s + 11, y * s, f.seed + k) +
          WORLD.noise(y * s - 3, z * s, f.seed + k + 1) +
          WORLD.noise(z * s, x * s + 5, f.seed + k + 2)) /
        3;
    const C = new Float32Array(n * 3),
      A = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const big = nz3(x, y, z, 1.6, 1),
        fine = nz3(x, y, z, 5.5, 4),
        r = 0.72 + big * 0.55 + (fine - 0.5) * 0.18;
      x *= r;
      z *= r;
      if (f.tab) {
        // a table: straight walls, a flat top a little uneven, most of it under water
        const top = 0.55 + (fine - 0.5) * 0.06;
        y = y > 0 ? Math.min(y * 1.6, top) : y * 2.4;
        const w = 1 + 0.25 * Math.max(0, 0.4 - Math.abs(y - 0.25));
        x *= w;
        z *= w;
      } else y = y > 0 ? Math.pow(y, 0.8) * (0.7 + big * 0.9) : y * 2.2;
      p.setXYZ(i, x * f.r, y * f.h, z * f.r);
      const hollow = smoothstep(0.98, 0.78, r),
        notch = 1 - smoothstep(0.5, 2.2, Math.abs(y * f.h - 0.4)),
        b = Math.min(1, hollow * 0.8 + notch * 0.7 + (fine - 0.5) * 0.3);
      C[i * 3] = lerp(0.9, 0.42, b);
      C[i * 3 + 1] = lerp(0.95, 0.7, b);
      C[i * 3 + 2] = lerp(0.98, 0.86, b);
      A[i * 2] = 1;
    }
    // smooth normals: the sphere's vertices are written once a face, the same place several times
    g.computeVertexNormals();
    const nr = g.attributes.normal,
      sum = [];
    for (let i = 0; i < n; i++) {
      const k = p.getX(i).toFixed(2) + ',' + p.getY(i).toFixed(2) + ',' + p.getZ(i).toFixed(2);
      let s = key.get(k);
      if (s === undefined) {
        key.set(k, (s = sum.length));
        sum.push([0, 0, 0]);
      }
      sum[s][0] += nr.getX(i);
      sum[s][1] += nr.getY(i);
      sum[s][2] += nr.getZ(i);
      A[i * 2 + 1] = s;
    }
    for (let i = 0; i < n; i++) {
      const s = sum[A[i * 2 + 1]],
        l = Math.hypot(s[0], s[1], s[2]) || 1;
      nr.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
      A[i * 2 + 1] = 0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setAttribute('land', new THREE.BufferAttribute(A, 2));
    g.deleteAttribute('uv');
    g.computeBoundingSphere();
    return g;
  },
  /* a floe: a slab of one metre, its edge broken, its sides blue */
  floeGeo() {
    const r = seeded(4242),
      K = 14,
      ring = [];
    for (let i = 0; i < K; i++) {
      const a = (i / K) * TAU,
        d = 0.7 + r() * 0.3;
      ring.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    const P = [],
      N = [],
      C = [],
      A = [],
      top = 0.18,
      bot = -0.32,
      put = (p, nn, c) => {
        P.push(...p);
        N.push(...nn);
        C.push(...c);
        A.push(1, 0);
      },
      W = [0.92, 0.95, 0.97],
      B = [0.5, 0.72, 0.84];
    for (let i = 0; i < K; i++) {
      const a = ring[i],
        b = ring[(i + 1) % K];
      put([0, top + 0.03, 0], [0, 1, 0], W);
      put([b[0], top, b[1]], [0, 1, 0], W);
      put([a[0], top, a[1]], [0, 1, 0], W);
      const nx = b[1] - a[1],
        nz = a[0] - b[0],
        l = Math.hypot(nx, nz),
        nn = [nx / l, 0, nz / l];
      put([a[0], top, a[1]], nn, W);
      put([b[0], top, b[1]], nn, W);
      put([b[0], bot, b[1]], nn, B);
      put([a[0], top, a[1]], nn, W);
      put([b[0], bot, b[1]], nn, B);
      put([a[0], bot, a[1]], nn, B);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('land', new THREE.Float32BufferAttribute(A, 2));
    return g;
  },
  /* the one material of land and ice */
  material() {
    const {
      Fn,
      attribute,
      varying,
      vec2,
      vec3,
      float,
      mix,
      abs,
      sin,
      max,
      texture,
      positionLocal,
      positionWorld,
      normalWorld,
      smoothstep: ss,
    } = THREE.TSL;
    const U = this.U,
      m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }),
      VC = varying(attribute('color', 'vec3'), 'vLandCol'),
      LA = varying(attribute('land', 'vec2'), 'vLand'),
      L = varying(positionLocal, 'vLandLoc'),
      ice = ss(0.5, 0.6, LA.x),
      one = x => float(1).sub(x);
    const wet = Fn(() => one(ss(0.2, 1.0, positionWorld.y)))();
    m.colorNode = Fn(() => {
      const n1 = texture(TEX.noise, L.xz.div(41)).r,
        n2 = texture(TEX.noise, L.xz.div(9.7)).b,
        n3 = texture(TEX.noise, vec2(L.x.add(L.z).div(13), L.y.div(3.1))).g,
        c = VC.mul(mix(n1.mul(0.36).add(0.82).mul(n2.mul(0.2).add(0.9)), n2.mul(0.08).add(0.96), ice)).toVar();
      // strata on steep rock: bands along the height, broken
      const steep = ss(0.35, 0.6, one(normalWorld.y)).mul(one(ice)),
        band = ss(0.2, 0.9, sin(L.y.mul(2.1).add(n1.mul(7)))).mul(0.18);
      c.mulAssign(one(steep.mul(band.add(n3.sub(0.5).mul(0.2)))));
      // on what is green: darker scrub and paler dry grass in patches, seen from above
      const green = ss(0.0, 0.04, VC.g.sub(max(VC.r, VC.b))).mul(one(steep)),
        // (two scales turned against each other: one alone was seen to repeat from above)
        patch = texture(TEX.noise, L.xz.div(23))
          .g.mul(0.5)
          .add(
            texture(TEX.noise, vec2(L.x.mul(0.8).add(L.z.mul(0.6)), L.z.mul(0.8).sub(L.x.mul(0.6))).div(87)).r.mul(0.5)
          );
      c.mulAssign(one(ss(0.52, 0.64, patch).mul(green).mul(0.3)).add(ss(0.44, 0.3, patch).mul(green).mul(0.18)));
      // ice: the shadowed side blue, as light comes through it
      c.assign(mix(c, c.mul(vec3(0.72, 0.88, 1.0)), ice.mul(one(max(normalWorld.y, 0)).mul(0.6))));
      // wet just above the sea, and the surf: foam where the sea washes the shore, torn and moving
      c.mulAssign(one(wet.mul(0.38).mul(one(ice))));
      const y = positionWorld.y,
        reach = one(ss(0.05, 0.6, abs(y.sub(0.2)))),
        froth = texture(TEX.noise, L.xz.div(5.3).add(vec2(U.t.mul(0.021), U.t.mul(-0.017)))).a,
        churn = texture(TEX.noise, L.xz.div(2.1).add(vec2(U.t.mul(-0.033), U.t.mul(0.026)))).b,
        // (on a flat bar the sea runs up thin: wet sand, a line of froth; on a slope it breaks)
        flat = ss(0.0008, 0.02, one(normalWorld.y)).mul(0.55).add(0.45),
        surf = reach.mul(flat).mul(ss(0.5, 0.66, froth.mul(0.7).add(reach.mul(0.35)).add(churn.mul(0.25))));
      // (ice only washed: a floe rides the sea it would otherwise be drowned in)
      return mix(c, U.foam, surf.mul(mix(float(0.92), float(0.25), ice)));
    })();
    m.roughnessNode = mix(mix(float(0.94), float(0.45), wet), float(0.32), ice);
    m.emissiveNode = VC.mul(U.glow).mul(ice);
    return m;
  },

  /* ---- the sea's map of depths ---- */
  mapStep(x, z, budget) {
    const M = this.MAP,
      S = this.map,
      N = M.N;
    if (S.row < 0) {
      if (Math.abs(x - S.cx) < M.SNAP && Math.abs(z - S.cz) < M.SNAP) return;
      S.nx = Math.round(x / M.SNAP) * M.SNAP;
      S.nz = Math.round(z / M.SNAP) * M.SNAP;
      S.row = 0;
      S.buf = S.spare && S.spare.length === N * N * 4 ? S.spare : new Uint8Array(N * N * 4);
    }
    const t0 = performance.now(),
      x0 = S.nx - M.SIZE / 2,
      z0 = S.nz - M.SIZE / 2,
      d = M.SIZE / N,
      B = S.buf;
    while (S.row < N) {
      const j = S.row++,
        wz = z0 + (j + 0.5) * d;
      for (let i = 0; i < N; i++) {
        const wx = x0 + (i + 0.5) * d,
          e = WORLD.ground(wx, wz),
          k = (j * N + i) * 4;
        B[k] = Math.round(Math.sqrt(clamp(-e / M.DMAX, 0, 1)) * 255);
        B[k + 1] = Math.round((WORLD.temp(wx, wz) * 0.5 + 0.5) * 255);
        B[k + 2] = e > 0 ? 255 : 0;
        B[k + 3] = 255;
      }
      if (performance.now() - t0 > (budget ?? M.BUDGET)) break;
    }
    if (S.row < N) return;
    // done: swapped in whole
    S.row = -1;
    S.cx = S.nx;
    S.cz = S.nz;
    S.spare = this.dtex.image.data;
    this.dtex.image.data = B;
    this.dtex.needsUpdate = true;
    this.U.rect.value.set(x0 - ORIGIN.x, z0 - ORIGIN.z, M.SIZE);
  },

  /* ---- the kit's models: three lighthouses, the buoys ---- */
  /* a lighthouse, y = 0 its foot: a stone plinth, a tapering tower in bands, its gallery and lantern, the keeper's
     cottage beside it (along +X) */
  buildLighthouse(k) {
    const K = KIT,
      [a, b, roof] = [
        [0xf2efe6, 0xb73a2e, 0xb73a2e],
        [0xf2efe6, 0xf2efe6, 0x26292c],
        [0xf2efe6, 0x26292c, 0x26292c],
      ][k];
    K.open();
    K.ink(0x8a867d, KIND.paint).cyl([0, -4, 0], [0, 1.3, 0], 3.7, 3.4, 18);
    const R0 = 2.5,
      R1 = 1.55,
      Y0 = 1.3,
      Y1 = 19.2,
      bands = 6;
    for (let i = 0; i < bands; i++) {
      const y0 = lerp(Y0, Y1, i / bands),
        y1 = lerp(Y0, Y1, (i + 1) / bands);
      K.ink(i % 2 ? b : a, KIND.paint).cyl(
        [0, y0, 0],
        [0, y1, 0],
        lerp(R0, R1, i / bands),
        lerp(R0, R1, (i + 1) / bands),
        18,
        false
      );
    }
    // the door, small windows up the stair
    K.ink(0x2a2522, KIND.dark).box(-R0 + 0.02, 2.4, 0, 0.12, 2.1, 1.0);
    for (const [y, ang] of [
      [6, 0.4],
      [10.5, 2.6],
      [15, 4.6],
    ]) {
      const r = lerp(R0, R1, (y - Y0) / (Y1 - Y0)) + 0.02;
      K.ink(0x1a2430, KIND.glass, 0, 0.3).at([0, y, 0, ang], () => K.box(r, 0, 0, 0.1, 0.9, 0.5));
    }
    // the gallery and its rail
    K.ink(0x2b2e31, KIND.dark).cyl([0, Y1, 0], [0, Y1 + 0.35, 0], 2.35, 2.35, 18);
    K.torus([0, Y1 + 1.35, 0], 'y', 2.25, 0.045, 24, 4);
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * TAU;
      K.cyl(
        [Math.cos(t) * 2.25, Y1 + 0.35, Math.sin(t) * 2.25],
        [Math.cos(t) * 2.25, Y1 + 1.35, Math.sin(t) * 2.25],
        0.04,
        0.04,
        4,
        false
      );
    }
    // the lantern: its glass, the lamp inside, the roof
    K.ink(0x2b2e31, KIND.dark).cyl([0, Y1 + 0.35, 0], [0, Y1 + 0.95, 0], 1.25, 1.25, 16);
    K.ink(0x9bb4c4, KIND.glass, 0, 2).cyl([0, Y1 + 0.95, 0], [0, Y1 + 3.1, 0], 1.18, 1.18, 16, false);
    K.ink(0xfff1c8, KIND.lamp).cyl([0, Y1 + 1.4, 0], [0, Y1 + 2.5, 0], 0.55, 0.55, 10);
    K.ink(roof, KIND.paint).cyl([0, Y1 + 3.1, 0], [0, Y1 + 4.4, 0], 1.45, 0.12, 16);
    K.cyl([0, Y1 + 4.4, 0], [0, Y1 + 4.75, 0], 0.18, 0.18, 8);
    K.ink(0x2b2e31, KIND.dark).cyl([0, Y1 + 4.75, 0], [0, Y1 + 5.8, 0], 0.04, 0.02, 4);
    // the keeper's cottage: white walls, a red roof, a chimney, windows
    K.at([7.2, 0, 0], () => {
      K.ink(0xebe7dc, KIND.paint).box(0, -0.6, 0, 7.5, 4.6, 5.2);
      K.ink(roof === 0x26292c ? 0x3b3f44 : 0xa5402f, KIND.paint);
      K.quad([-4, 1.7, -2.9], [4, 1.7, -2.9], [4, 3.9, 0], [-4, 3.9, 0]);
      K.quad([-4, 3.9, 0], [4, 3.9, 0], [4, 1.7, 2.9], [-4, 1.7, 2.9]);
      K.ink(0xebe7dc, KIND.paint);
      K.tri([3.75, 1.7, -2.6], [3.75, 3.75, 0], [3.75, 1.7, 2.6]);
      K.tri([-3.75, 1.7, 2.6], [-3.75, 3.75, 0], [-3.75, 1.7, -2.6]);
      K.ink(0x8a867d, KIND.paint).box(2.4, 3.6, 0.9, 0.7, 1.8, 0.7);
      for (const x of [-2.4, 0, 2.4])
        for (const s of [-1, 1])
          K.ink(0x1a2430, KIND.glass, 0, x === 0 ? 0.15 : 0.55).box(x, 0.4, s * 2.62, 0.9, 1.0, 0.08);
      K.ink(0x4a3326, KIND.dark).box(-3.78, -0.1, 0, 0.08, 2, 1);
    });
    const m = K.mesh(this.kitMat);
    m.userData.lantern = Y1 + 1.95;
    return m;
  },
  /* a pillar buoy, y = 0 the water: a float, a body in its bands, a platform, the light, the topmark */
  buildBuoy(type) {
    const K = KIT,
      M = WORLD.MARKS[type],
      C = { yellow: 0xe3b51c, black: 0x1d1e20, red: 0xc12f28, white: 0xf0efe8, green: 0x1f8a4c },
      bands = M.bands.map(b => C[b]);
    K.open();
    K.ink(bands[0], KIND.paint).cyl([0, -1.0, 0], [0, 0.55, 0], 1.0, 1.0, 16);
    K.cyl([0, 0.55, 0], [0, 0.9, 0], 1.0, 0.62, 16);
    K.ink(0x2a2b2d, KIND.dark).torus([0, 0.5, 0], 'y', 1.0, 0.07, 18, 5);
    const n = bands.length,
      y0 = 0.9,
      y1 = 3.2;
    for (let i = 0; i < n; i++)
      K.ink(bands[i], KIND.paint).cyl(
        [0, lerp(y0, y1, i / n), 0],
        [0, lerp(y0, y1, (i + 1) / n), 0],
        lerp(0.55, 0.32, i / n),
        lerp(0.55, 0.32, (i + 1) / n),
        12,
        i === 0
      );
    K.ink(0x2a2b2d, KIND.dark).cyl([0, y1, 0], [0, y1 + 0.1, 0], 0.62, 0.62, 12);
    K.torus([0, y1 + 0.55, 0], 'y', 0.6, 0.025, 14, 4);
    K.ink(0xfff6dc, KIND.lamp).cyl([0, y1 + 0.12, 0], [0, y1 + 0.48, 0], 0.13, 0.11, 8);
    K.ink(0x2a2b2d, KIND.dark).cyl([0, y1 + 0.48, 0], [0, y1 + 1.0, 0], 0.035, 0.035, 5);
    const topC = type === 'safe' || type === 'port' ? C.red : type === 'starboard' ? C.green : C.black,
      cone = (y, up) => K.ink(topC, KIND.paint).cyl([0, y, 0], [0, y + 0.5, 0], up ? 0.32 : 0.02, up ? 0.02 : 0.32, 12),
      ball = (y, r) => {
        const g = [];
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI,
            row = [];
          for (let j = 0; j <= 10; j++) {
            const b = (j / 10) * TAU;
            row.push([Math.sin(a) * Math.cos(b) * r, y + Math.cos(a) * r, Math.sin(a) * Math.sin(b) * r]);
          }
          g.push(row);
        }
        K.ink(topC, KIND.paint).skin(g, null, [0, 1, 0]);
      },
      T0 = y1 + 1.0;
    if (M.top === 'can') K.ink(topC, KIND.paint).cyl([0, T0, 0], [0, T0 + 0.6, 0], 0.3, 0.3, 12);
    else if (M.top === 'cone') cone(T0, true);
    else if (M.top === 'up') {
      cone(T0, true);
      cone(T0 + 0.6, true);
    } else if (M.top === 'down') {
      cone(T0, false);
      cone(T0 + 0.6, false);
    } else if (M.top === 'apart') {
      cone(T0, false);
      cone(T0 + 0.55, true);
    } else if (M.top === 'together') {
      cone(T0, true);
      cone(T0 + 0.55, false);
    } else if (M.top === 'balls') {
      ball(T0 + 0.25, 0.27);
      ball(T0 + 0.85, 0.27);
    } else ball(T0 + 0.3, 0.3);
    const m = K.mesh(this.kitMat);
    return m;
  },
  /* the beams of the lighthouses: cones of light from the lantern, fading out along them and at their edges */
  beamMesh() {
    const B = this.BEAM,
      g = new THREE.CylinderGeometry(B.R, 0.5, B.LEN, 20, 1, true);
    g.translate(0, B.LEN / 2, 0);
    g.rotateZ(-Math.PI / 2);
    const { Fn, uv, float, abs, dot, normalize, normalView, positionView, vec4 } = THREE.TSL,
      m = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
    m.colorNode = Fn(() => {
      const v = uv().y,
        along = float(1).sub(v).pow(1.8).mul(v.mul(40).min(1)),
        face = abs(dot(normalize(normalView), normalize(positionView))).pow(2.4);
      return vec4(along.mul(face), along.mul(face), along.mul(face), 1);
    })();
    const mesh = new THREE.InstancedMesh(g, m, B.N);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(B.N * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    return mesh;
  },

  /* ---- every step ---- */
  update(dt) {
    const x = this.wx(),
      z = this.wz();
    this.U.t.value = T;
    this.U.foam.value.copy(WATER.U.foam.value);
    this.U.glow.value.copy(PAL.amb).multiplyScalar(0.55);
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 0.5;
      this.scan(x, z);
    }
    // one thing built a step, nearest first (a big island is a few milliseconds)
    if (this.queue.length) this.build(this.queue.shift());
    this.jobs(3);
    this.mapStep(x, z);
    this.lights = Math.max(smoothstep(0.3, 0.6, SKYB.night), 0.8 * smoothstep(0.5, 0.75, WEATHER.now.gloom));
    this.kitU.lights.value = this.lights;
    this.kitU.skyUp.value.copy(PAL.skyTop);
    this.kitU.skyLow.value.copy(PAL.skyHor);
    this.floeStep(dt, x, z);
    this.marks(dt);
    HARBOUR.update(dt);
  },
  /* a light seen from the camera: a glow that keeps its size on the screen as it goes off, never under a few metres */
  glow(p, col, base, k, far = 0.006) {
    const d = CAM.view.position.distanceTo(p),
      s = CFG.cam === 'iso' ? base : Math.max(base, d * far);
    FX.glow.add(p, col, s, k);
  },
  RIG_SEEN: 1900, // m
  /* an oil rig: its lamps, its flare, which burns day and night and leans with the wind */
  rig(it, on) {
    const m = it.mesh,
      f = it.extra[0],
      q = 0.82 + 0.13 * Math.sin(T * 7.3) + 0.09 * Math.sin(T * 12.7 + 1) + 0.06 * Math.sin(T * 23.1);
    TRAFFIC.lit(it.lamps, m, on * 1.3);
    f.scale.set(1 + 0.25 * q, 0.75 + 0.45 * q, 1 + 0.25 * q);
    f.rotation.set(0, -WIND.dir - 0.2 * Math.sin(T * 0.7), -0.25 - 0.6 * WIND.k, 'YZX');
    for (const [h, s, k] of [
      [5, 15, 0.75],
      [12, 10, 0.4],
    ]) {
      this._p.set(0, h, 0).applyEuler(f.rotation).add(f.position);
      this.glow(this._p, this.burn, s * (0.8 + 0.3 * q), k * q * lerp(0.7, 1.5, on), 0.02);
    }
    if (!it.met && !AWAY.on && Math.hypot(m.position.x - SHIP.x, m.position.z - SHIP.z) < this.RIG_SEEN) {
      it.met = true;
      TRAFFIC.met('rig');
    }
  },
  /* the buoys riding the sea, their lights; the lighthouses' flashes and beams */
  marks() {
    const cam = CAM.view.position,
      B = this.beams,
      on = this.lights;
    let nb = 0;
    for (const it of this.items.values()) {
      if (it.kind === 'buoy') {
        const f = it.f,
          m = it.mesh,
          w = waveAt(m.position.x, m.position.z, this._w);
        m.position.y = w.y - 0.15;
        m.rotation.set(
          w.nz * 0.5 + Math.sin(T * 1.1 + f.phase) * 0.06,
          0,
          -w.nx * 0.5 + Math.sin(T * 0.9 + f.phase) * 0.06
        );
        if (on > 0.02 && this.rhythm(f.mark.rhythm, T + f.phase)) {
          m.updateMatrixWorld();
          this.glow(
            m.localToWorld(it.p.set(0, 3.5, 0)),
            this._c.setRGB(...(f.mark.light || [1, 0.93, 0.78])),
            1.4,
            on * 1.3
          );
        }
      } else if (it.kind === 'rig') this.rig(it, on);
      else if (it.light && it.mesh) {
        const L = it.light,
          lp = this._p.set(L.x - ORIGIN.x, L.y + 21.15, L.z - ORIGIN.z),
          turn = L.phase + (T * TAU) / L.period,
          phi = Math.atan2(cam.x - lp.x, -(cam.z - lp.z));
        let flash = 0;
        for (let b = 0; b < L.beams; b++)
          flash += Math.pow(Math.max(0, Math.cos(turn + b * this.BEAM.SPREAD - phi)), 90);
        if (on > 0.02) {
          // (a lighthouse's light is meant to be seen from far: its halo grows with the distance)
          this.glow(lp, this._c.setRGB(1, 0.92, 0.74), 2.6, on * (0.9 + 3.2 * flash), 0.014);
          for (let b = 0; b < L.beams && nb < this.BEAM.N; b++, nb++) {
            const a = turn + b * this.BEAM.SPREAD;
            this._q.setFromEuler(this._e.set(0, Math.PI / 2 - a, -0.004));
            this._m.compose(lp, this._q, this._s.set(1, 1, 1));
            B.setMatrixAt(nb, this._m);
            B.setColorAt(nb, this._c.setRGB(0.15, 0.135, 0.1).multiplyScalar(on));
          }
        }
      }
    }
    B.count = nb;
    B.visible = nb > 0;
    if (nb) {
      B.instanceMatrix.needsUpdate = true;
      B.instanceColor.needsUpdate = true;
    }
  },
  /* is a light on at time t of a rhythm ([on, off, on, off …] seconds)? */
  rhythm(R, t) {
    let total = 0;
    for (const s of R) total += s;
    let u = ((t % total) + total) % total;
    for (let i = 0; i < R.length; i++) {
      if (u < R[i]) return i % 2 === 0;
      u -= R[i];
    }
    return false;
  },
  /* the floes round the camera: from the world's floe cells, where she shoved them, riding the waves */
  floeStep(dt, x, z) {
    const R = this.FLOE_R[CFG.cam === 'iso' ? 'iso' : 'horizon'],
      F = WORLD.FLOE,
      M = this.floes,
      S = SHIP,
      sx = ORIGIN.x + S.x,
      sz = ORIGIN.z + S.z;
    let n = 0;
    const temp = WORLD.temp(x, z),
      D = this.decks;
    D.n = 0;
    if (temp > -0.4) {
      M.count = 0;
      M.visible = false;
      if (this.pushed.size) this.pushed.clear();
      return;
    }
    // the floe cells nearest first: when there are more floes than the mesh holds, the far ones go
    const K = Math.ceil(R / F),
      ci = Math.floor(x / F),
      cj = Math.floor(z / F);
    if (this.ring.K !== K) {
      this.ring = [];
      for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) this.ring.push([i, j]);
      this.ring.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
      this.ring.K = K;
    }
    if (this.floeMemo.size > 2000) this.floeMemo.clear();
    for (const [di, dj] of this.ring) {
      if (n >= this.FLOE_MAX) break;
      const key = (ci + di + 32768) * 65536 + (cj + dj + 32768);
      let list = this.floeMemo.get(key);
      if (!list) this.floeMemo.set(key, (list = WORLD.floes(ci + di, cj + dj)));
      for (const f of list) {
        if (n >= this.FLOE_MAX) break;
        let p = this.pushed.get(f.id);
        const fx = f.x + (p ? p[0] : 0),
          fz = f.z + (p ? p[1] : 0);
        if (Math.abs(fx - x) > R || Math.abs(fz - z) > R) continue;
        // her hull (bow to stern, some 4 m each side) shoves it aside, and a little ahead
        const ax = fx - sx,
          az = fz - sz,
          along = clamp(ax * S.fwd.x + az * S.fwd.z, -13, 13),
          cx = ax - S.fwd.x * along,
          cz = az - S.fwd.z * along,
          d = Math.hypot(cx, cz),
          need = 4.3 + f.s * 0.62;
        if (d < need) {
          const k = need - d,
            ux = d > 0.01 ? cx / d : -S.fwd.z,
            uz = d > 0.01 ? cz / d : S.fwd.x;
          p = p || [0, 0];
          p[0] += ux * k + S.fwd.x * Math.min(k, S.v * dt * 0.5);
          p[1] += uz * k + S.fwd.z * Math.min(k, S.v * dt * 0.5);
          this.pushed.set(f.id, p);
        }
        const px = f.x + (p ? p[0] : 0) - ORIGIN.x,
          pz = f.z + (p ? p[1] : 0) - ORIGIN.z,
          near = Math.hypot(px - S.x, pz - S.z) < 260,
          w = near ? waveAt(px, pz, this._w) : null;
        this._e.set(w ? w.nz * 0.7 : 0, f.rot, w ? -w.nx * 0.7 : 0);
        this._q.setFromEuler(this._e);
        this._m.compose(
          this._p.set(px, (w ? w.y : waveH(px, pz)) * 0.85 - 0.04, pz),
          this._q,
          this._s.set(f.s, 1 + f.s * 0.02, f.s * (0.75 + (f.shape % 2) * 0.2))
        );
        if (near && D.n < this.DECKS) {
          const e = D[D.n] || (D[D.n] = { q: new THREE.Quaternion() });
          D.n++;
          Object.assign(e, { id: f.id, x: px, y: this._p.y, z: pz, s: f.s, top: 0.18 * (1 + f.s * 0.02), t: temp });
          e.q.copy(this._q);
        }
        M.setMatrixAt(n++, this._m);
      }
    }
    M.count = n;
    M.visible = n > 0;
    if (n) M.instanceMatrix.needsUpdate = true;
    if (this.pushed.size > 400)
      for (const [id] of this.pushed) {
        this.pushed.delete(id);
        if (this.pushed.size < 200) break;
      }
  },
  /* the nearest island or skerries with a name, within R m: { f, d (m), brg (degrees) } */
  sight(R) {
    const x = ORIGIN.x + SHIP.x,
      z = ORIGIN.z + SHIP.z;
    let best = null;
    for (const it of this.items.values()) {
      const f = it.f;
      if (!f.name) continue;
      const p = f.light || f,
        d = Math.hypot(p.x - x, p.z - z);
      if (d < R && (!best || d < best.d)) best = { f, d, brg: Math.atan2(p.x - x, -(p.z - z)) / DEG };
    }
    return best;
  },
};
const _at = { e: 0, slope: 0, own: 0 };
