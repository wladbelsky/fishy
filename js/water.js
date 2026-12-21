'use strict';
/* ===== The sea =====
   `WAVE`: the waves as one table for JavaScript and for the shader — what floats (`waveH`, `waveAt`) rides the same sea
   the picture shows. Trochoidal (Gerstner) waves: each component lifts the water by A·sin θ and pulls it towards its
   crest by Q·A·cos θ, so crests are sharp and troughs wide. θ = k·(d·p) − phase; the phases are advanced here and
   handed to the shader, wrapped, so nothing loses precision over days.
   `WATER`: the mesh and its material.
   - **The mesh** is one grid of squares that grow with the distance: 2 m near the middle, then each step a little wider,
     out to 7 km. It follows the camera's target in whole steps of its finest square, so the vertices near the camera
     always sample the same places and the surface does not swim. A component is let go of in the *geometry* where the
     squares get too wide to carry it; in the *shading* every component stays for as long as a pixel can show it.
   - **The material** does its own lighting (no light of the scene touches it): Fresnel between the water's own colour
     and the sky it mirrors (`SKY.at`), the path of the sun or the moon, light through the crests, and **foam** where
     crests pile up — white caps with a lace of older foam trailing behind them — so that the waves read as waves from
     any height, by day and by night.
   Everything keyed to "how big is a pixel here" asks the screen (the derivative of the place), never the distance to
   the camera: the isometric view's camera stands 3 km off and its pixels are 14 cm. */
const WAVE = {
  G: 9.81,
  Q: 0.8, // how sharp the crests are, 0 (sines) … 1 (as sharp as they go without looping)
  DIR: -1.05, // where the sea runs to, radians from +X (east) round to +Z (south): north-north-east
  /* A table of waves: rows of [length m, height's half m, its bearing off DIR rad, its phase at the start]; the first
     `geo` of them move the mesh and carry what floats, all of them shade it.
     **A table a view** (the user, 2026-12-19: other waves for the isometric camera): from the horizon view's height a
     long swell reads by its foreshortened crests; from straight above, some 190 m of sea in the frame, a wave of
     90 m is a slow change of shade and the short ones a corduroy — there the sea is shorter and steeper, waves of
     the ship's own size. The sea that is drawn is the sea she floats on: `use` picks the table for both.
     **The isometric table is drawn from a seed** (the user, the same day: with three waves carrying the relief the
     same shapes came again and again — more of them, or a seed in the generator): `gen`, many waves whose lengths
     stand in no simple ratio and whose bearings spread, so they run in groups that never come twice the same. */
  TABLES: {
    horizon: {
      geo: 3,
      rows: [
        [90, 0.9, 0.0, 0],
        [55, 0.5, 0.42, 0],
        [28, 0.32, -0.5, 0],
        [15, 0.18, 0.8, 0],
        [9.5, 0.1, -0.22, 0],
        [6, 0.065, 0.55, 0],
        [4.3, 0.045, -0.9, 0],
      ],
    },
    iso: null,
  },
  /* the isometric table's making. n waves from L[0] m down to L[1], evenly spaced by ratio and each nudged; the
     steepness k·A of the longest and of the shortest (each ± a quarter); how far off DIR the longest bear and the
     shortest; the first `geo` of them in the mesh */
  ISO: { seed: 0x15ea, n: 14, geo: 8, L: [48, 3.4], steep: [0.056, 0.042], spread: [0.4, 1.1] },
  MAXN: 16, // phases the shader takes
  GEO: 3, // of the table in use
  sets: {}, // a table worked out: [{ L, A, k, w, dx, dz, kA, r0, r1 }] — r0…r1: where the mesh lets the component go
  phs: {}, // and its phases: every table's run on, so a change of view finds its sea where it would have been
  kind: 'horizon',
  comps: [], // the table in use
  ph: [],
  amp: 1, // the sea's state: 1 a moderate sea
  cx: 0, // the mesh's middle (the fades are measured from it)
  cz: 0,

  gen(o) {
    const r = seeded(o.seed),
      rows = [];
    for (let i = 0; i < o.n; i++) {
      const t = i / (o.n - 1),
        len = o.L[0] * Math.pow(o.L[1] / o.L[0], t) * (0.93 + 0.14 * r()),
        kA = lerp(o.steep[0], o.steep[1], t) * (0.75 + 0.5 * r()),
        // (to one side and the other in turn: the sea as a whole runs along DIR)
        off = (i % 2 ? -1 : 1) * lerp(o.spread[0], o.spread[1], t) * (0.35 + 0.65 * r());
      rows.push([len, (kA * len) / TAU, off, r() * TAU]);
    }
    return { geo: o.geo, rows };
  },
  init(grid) {
    this.TABLES.iso = this.gen(this.ISO);
    for (const kind in this.TABLES) {
      const T = this.TABLES[kind];
      this.sets[kind] = this.table(T.rows, T.geo, grid);
      this.phs[kind] = T.rows.map(r => r[3]);
    }
    this.use(this.kind);
  },
  use(kind) {
    this.kind = kind;
    this.comps = this.sets[kind];
    this.ph = this.phs[kind];
    this.GEO = this.TABLES[kind].geo;
  },
  table(rows, geo, grid) {
    return rows.map(([L, A, off], i) => {
      const k = TAU / L,
        a = this.DIR + off,
        // the squares are L / 4 wide at r1
        r1 = grid.R0 + Math.max(0, L / 4 - grid.S0) / grid.GROW;
      return {
        L,
        A,
        k,
        w: Math.sqrt(this.G * k),
        dx: Math.cos(a),
        dz: Math.sin(a),
        kA: k * A,
        r0: r1 * 0.6,
        r1: i < geo ? r1 : 0,
      };
    });
  },
  advance(dt) {
    for (const kind in this.sets) {
      const C = this.sets[kind],
        ph = this.phs[kind];
      for (let i = 0; i < C.length; i++) ph[i] = (ph[i] + C[i].w * dt) % TAU;
    }
  },
  /* the world moved by (dx, dz) under everything (the floating origin, stage 2): the sea keeps its shape */
  rebase(dx, dz) {
    for (const kind in this.sets) {
      const C = this.sets[kind],
        ph = this.phs[kind];
      for (let i = 0; i < C.length; i++) {
        const c = C[i];
        ph[i] = (((ph[i] - c.k * (c.dx * dx + c.dz * dz)) % TAU) + TAU) % TAU;
      }
    }
  },
  /* where the water that rests at (x, z) is now: out = [x shift, height, z shift] */
  /* behind a harbour's pier the sea is quiet (js/harbour.js): calm within r0 of (x, z), as outside beyond r1 */
  lee: { x: 0, z: 0, r0: 1, r1: 2, k: 0 },
  calm(x, z) {
    const L = this.lee;
    return L.k ? 1 - L.k * (1 - smoothstep(L.r0, L.r1, Math.hypot(x - L.x, z - L.z))) : 1;
  },
  shift(x, z, out) {
    const far = Math.max(Math.abs(x - this.cx), Math.abs(z - this.cz));
    let sx = 0,
      sy = 0,
      sz = 0;
    for (let i = 0; i < this.GEO; i++) {
      const c = this.comps[i],
        f = 1 - smoothstep(c.r0, c.r1, far);
      if (f <= 0) continue;
      const th = c.k * (c.dx * x + c.dz * z) - this.ph[i],
        co = Math.cos(th) * c.A * f * this.Q;
      sx += c.dx * co;
      sz += c.dz * co;
      sy += Math.sin(th) * c.A * f;
    }
    const amp = this.amp * this.calm(x, z);
    out[0] = sx * amp;
    out[1] = sy * amp;
    out[2] = sz * amp;
    return out;
  },
};
const _wv = [0, 0, 0];
/* the sea's height at (x, z). The water there came from a little way off (crests pull it in): step back once to
   where it rests — within a few centimetres of the mesh. */
function waveH(x, z) {
  WAVE.shift(x, z, _wv);
  return WAVE.shift(x - _wv[0], z - _wv[2], _wv)[1];
}
/* height and the surface's normal at (x, z), for what floats: out.y the height, out.nx / ny / nz */
function waveAt(x, z, out) {
  const e = 0.6,
    h = waveH(x, z),
    hx = waveH(x + e, z) - waveH(x - e, z),
    hz = waveH(x, z + e) - waveH(x, z - e),
    l = Math.hypot(hx, 2 * e, hz);
  out.y = h;
  out.nx = -hx / l;
  out.ny = (2 * e) / l;
  out.nz = -hz / l;
  return out;
}

const WATER = {
  /* the grid: R0 m each way at S0 m a square, then each square GROW wider than the last, out to RMAX */
  GRID: CFG.low ? { R0: 96, S0: 3, GROW: 0.12, RMAX: 7000 } : { R0: 128, S0: 2, GROW: 0.09, RMAX: 7000 },
  EDGE: [4200, 6800], // where the sheet fades into the sky at the horizon, m from the camera
  FOAM: 0.16, // how much the crests must pile up before they break, at a moderate sea
  SWELL: [0.9, 1.5], // the sea's state in silence and under the heaviest bass
  MOST: 2.15, // … and at most, a storm and the bass together: over it the crests would loop
  CARRY: 0.72, // how much of a higher sea's piling the water carries before it breaks (1: the foam never grows)
  // the lowest a mirrored ray points, as its y before it is made a unit again: [the horizon view, the isometric one].
  // From above only the steepest faces would catch the horizon's band — at dusk a rust of orange specks on a blue sea.
  SKY_MIN: [0.03, 0.45],
  /* what differs in the shading by the view. rip: the small ripples' strength; relief: how hard the light models the
     waves; foamAt: × the piling at which the sea breaks; patch: how much of a breaking patch is foam off the crest
     lines; wake: how much of the ship's own waves the relief takes; (iso) lean: how far towards the light the faces
     that glitter are turned, glint: [how narrow, how bright]; ridge: the slope within which the sea is at a crest;
     old: how much of the lace of older foam behind a crest shows */
  LOOK: {
    horizon: { rip: 1, relief: 3.4, foamAt: 1, patch: 0.22, wake: 1, old: 1 },
    iso: {
      rip: 0.7,
      relief: 4.4,
      foamAt: 0.95,
      patch: 0.1,
      lean: 0.42,
      glint: [320, 0.9],
      wake: 0.45,
      ridge: 0.11,
      old: 1.3,
    },
  },
  U: null,
  meshes: {}, // a mesh a view
  mesh: null, // the one in use
  tiles: [],
  scroll: new THREE.Vector2(),
  SCROLL: 20, // where `scroll` wraps: a whole number of tiles at every rate the shader reads it at
  amp: 1,

  /* the grid's lines along one axis, symmetric about 0 */
  lines() {
    const g = this.GRID,
      a = [];
    for (let x = 0; x <= g.R0 + 1e-6; x += g.S0) a.push(x);
    let s = g.S0,
      x = g.R0;
    while (x < g.RMAX) {
      s *= 1 + g.GROW;
      x += s;
      a.push(x);
    }
    return [
      ...a
        .slice(1)
        .reverse()
        .map(v => -v),
      ...a,
    ];
  },
  geometry() {
    const L = this.lines(),
      n = L.length,
      pos = new Float32Array(n * n * 3),
      idx = new Uint32Array((n - 1) * (n - 1) * 6);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const o = (j * n + i) * 3;
        pos[o] = L[i];
        pos[o + 2] = L[j];
      }
    let q = 0;
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i,
          b = a + 1,
          c = a + n,
          d = c + 1;
        idx[q++] = a;
        idx[q++] = c;
        idx[q++] = b;
        idx[q++] = b;
        idx[q++] = c;
        idx[q++] = d;
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  },

  init(scene) {
    WAVE.init(this.GRID);
    const { uniform } = THREE.TSL;
    const col = () => uniform(new THREE.Color());
    this.U = {
      off: uniform(new THREE.Vector2()), // the mesh's middle in the world
      ph: [0, 1, 2, 3].map(() => uniform(new THREE.Vector4())), // the components' phases, four to each
      amp: uniform(1),
      lee: uniform(new THREE.Vector4(0, 0, 1, 2)), // the quiet water of a harbour: x, z, r0, r1
      leeK: uniform(0), // … and how quiet
      rain: uniform(0), // drops beating on it
      glow: uniform(0), // the light of a warm sea at night, in what is stirred up
      glint: uniform(0.4),
      deep: col(), // the water's own colour
      through: col(), // the light that comes through a crest
      foam: col(), // foam as the hour lights it
      light: col(), // the sun's or the moon's light on the water
      lightDir: uniform(new V3(0, 1, 0)), // and where it comes from
      reliefK: uniform(1), // how strongly that light models the waves
      specK: uniform(1), // how bright that light's path on the water is
      foamAt: uniform(0.2),
      scroll: uniform(new THREE.Vector2()), // the small ripples' drift
      shipAt: uniform(new V3(0, 6, 0)), // the ship's floodlights, as one lamp over her deck
      shipLight: col(), // … and its light (none by day)
      // her searchlight's pool on the sea (js/rig.js): where its beam meets the water, which way it runs, the lamp, its
      // light (none while it is off), the pool's half-length and half-breadth
      spotAt: uniform(new V3()),
      spotDir: uniform(new V3(1, 0, 0)),
      spotFrom: uniform(new V3(0, 6, 0)),
      spotLight: col(),
      spotSize: uniform(new THREE.Vector2(20, 4)),
      // the water by the world's map (js/land.js): deep water's tint in cold and in warm seas, shallow water's colour
      cold: uniform(new V3(0.84, 1.0, 0.82)),
      warm: uniform(new V3(0.62, 1.08, 1.12)),
      shallowC: col(),
      shallowW: col(),
      // the shoals near her (js/life.js): (x, z, how wide, how much of it shows) — a dark, uneasy patch of water
      shoals: [0, 1, 2].map(() => uniform(new THREE.Vector4(0, 0, 1, 0))),
    };
    // a mesh a view on one geometry, the one in use shown (`look`); both are compiled under the splash
    const geo = this.geometry();
    for (const kind in WAVE.TABLES) {
      const mesh = (this.meshes[kind] = new THREE.Mesh(geo, this.material(kind)));
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    this.look();
  },
  /* the view's own sea: its table of waves for what floats and for the mesh that is drawn, its phases to the shader.
     First in a step and before a frame is drawn — a change of camera is whole at once. */
  look() {
    const kind = CFG.cam === 'iso' ? 'iso' : 'horizon',
      ph = WAVE.phs[kind];
    if (WAVE.kind !== kind) WAVE.use(kind);
    // (`all`: the warm-up shows and draws both)
    if (!this.all) for (const k in this.meshes) this.meshes[k].visible = k === kind;
    this.mesh = this.meshes[kind];
    for (let i = 0; i < 4; i++)
      this.U.ph[i].value.set(ph[i * 4] || 0, ph[i * 4 + 1] || 0, ph[i * 4 + 2] || 0, ph[i * 4 + 3] || 0);
  },
  /* a noise is read at the place in the *world*: the scene's place plus where the scene is (ORIGIN) — as a
     fraction of the texture's tile, worked out in doubles (`rebase`), so the sea's grain does not jump when the
     scene is moved back under the ship. m = [a, b, c, d]: uv = (a·x + b·z, c·x + d·z). */
  tile(m) {
    const u = THREE.TSL.uniform(new THREE.Vector2());
    this.tiles.push({ m, u });
    return u;
  },
  /* the sea's material for a view: 'horizon' or 'iso' (its table of waves, and what differs in how it is shaded) */
  material(kind) {
    const {
      Fn,
      varying,
      positionGeometry,
      positionWorld,
      cameraPosition,
      texture,
      vec2,
      vec3,
      float,
      mix,
      dot,
      pow,
      max,
      abs,
      sin,
      cos,
      exp,
      length,
      normalize,
      reflect,
      dFdx,
      dFdy,
      smoothstep: ss,
    } = THREE.TSL;
    const U = this.U,
      iso = kind === 'iso',
      L = this.LOOK[kind],
      tile = m => this.tile(m),
      sq = k => tile([1 / k, 0, 0, 1 / k]);
    const one = x => float(1).sub(x),
      C = WAVE.sets[kind],
      GEO = WAVE.TABLES[kind].geo,
      PH = U.ph.flatMap(u => [u.x, u.y, u.z, u.w]),
      theta = (c, i, p) =>
        p.x
          .mul(c.k * c.dx)
          .add(p.y.mul(c.k * c.dz))
          .sub(PH[i]);

    const m = new THREE.MeshBasicNodeMaterial({ fog: false });
    // how high the sea runs at a place: as everywhere, or the quiet of a harbour
    const high = q => U.amp.mul(one(one(ss(U.lee.z, U.lee.w, length(q.sub(U.lee.xy)))).mul(U.leeK)));
    // where each vertex rests, in the world: the waves are a function of this, not of where they push it
    const rest = positionGeometry.xz.add(U.off),
      vRest = varying(rest, 'vRest');
    m.positionNode = Fn(() => {
      const far = max(abs(positionGeometry.x), abs(positionGeometry.z)),
        d = vec3(0, 0, 0).toVar();
      for (let i = 0; i < GEO; i++) {
        const c = C[i],
          f = one(ss(c.r0, c.r1, far)),
          th = theta(c, i, rest),
          co = cos(th)
            .mul(f)
            .mul(c.A * WAVE.Q);
        d.addAssign(vec3(co.mul(c.dx), sin(th).mul(f).mul(c.A), co.mul(c.dz)));
      }
      return positionGeometry.add(d.mul(high(rest)));
    })();

    m.colorNode = Fn(() => {
      const p = vRest,
        amp = high(p),
        // how much water a pixel covers here: a wave shorter than a few pixels is not drawn, it only roughens
        px = max(length(dFdx(p)), length(dFdy(p))),
        /* The sea is not a lattice: the short waves run in groups (stronger here, weaker there) and their crests
           wander — one soft noise bends where they are, another how high. Only the shading's own components: the
           ones the mesh carries stay true to it. */
        // (two scales that never line up: one alone repeats where the frame is wider than its tile)
        bend0 = texture(TEX.noise, p.mul(1 / 977).add(sq(977)))
          .rg.sub(0.5)
          .mul(30),
        bend = CFG.low
          ? bend0
          : bend0.add(
              texture(
                TEX.noise,
                p
                  .mul(1 / 163)
                  .add(0.4)
                  .add(sq(163))
              )
                .rg.sub(0.5)
                .mul(10)
            ),
        group0 = texture(TEX.noise, p.mul(1 / 731).add(sq(731))).r,
        group = CFG.low
          ? group0.mul(1.1).add(0.45)
          : group0
              .mul(0.75)
              .add(
                texture(
                  TEX.noise,
                  p
                    .mul(1 / 277)
                    .add(U.scroll.mul(0.15))
                    .add(sq(277))
                ).g.mul(0.55)
              )
              .add(0.3),
        pb = p.add(bend),
        sx = float(0).toVar(), // the slope
        sz = float(0).toVar(),
        pile = float(0).toVar(), // crests on crests: where the water breaks
        wake = float(0).toVar(), // the same, a little behind the crest
        line = float(0).toVar(), // the short waves' crest lines: where in a breaking patch the foam lies
        hgt = float(0).toVar(), // the height, m (the isometric view's shade)
        lx = float(0).toVar(), // the long waves' slope alone (its relief)
        lz = float(0).toVar();
      const LAG = 0.95,
        // (the low preset goes without the shortest)
        n = CFG.low ? Math.ceil(C.length * 0.86) : C.length,
        // which components' crests foam lies along, how narrow a band of each; (iso) how much of each the relief takes
        LINE = [2, 4, 7],
        REL = C.map(c => 0.1 + 0.9 * smoothstep(5, 16, c.L));
      for (let i = 0; i < n; i++) {
        const c = C[i],
          geo = i < GEO,
          f = one(ss(c.L / 5, c.L / 2, px)),
          fb = one(ss(c.L / 2.5, c.L / 1.2, px)), // foam is seen further than a slope is
          th = theta(c, i, geo ? p : pb),
          s = sin(th),
          k = cos(th),
          a = geo ? float(c.kA) : group.mul(c.kA);
        sx.addAssign(k.mul(f).mul(a).mul(c.dx));
        sz.addAssign(k.mul(f).mul(a).mul(c.dz));
        pile.addAssign(s.mul(fb).mul(a));
        wake.addAssign(
          s
            .mul(Math.cos(LAG))
            .add(k.mul(Math.sin(LAG)))
            .mul(fb)
            .mul(a)
        );
        if (!iso && i >= LINE[0] && i <= LINE[1]) line.assign(max(line, pow(s.mul(0.5).add(0.5), LINE[2]).mul(fb)));
        if (iso) {
          hgt.addAssign(s.mul(fb).mul(c.A));
          lx.addAssign(
            k
              .mul(f)
              .mul(a)
              .mul(c.dx * REL[i])
          );
          lz.addAssign(
            k
              .mul(f)
              .mul(a)
              .mul(c.dz * REL[i])
          );
        }
      }
      /* from above, crest lines of single components cross each other as an X wherever two meet. There the foam lies
         along the ridges of the sea as it stands — all its longer waves together: where the surface is level along
         the way the sea runs (a trough is too; the piling tells them apart). */
      if (iso)
        line.assign(
          one(
            ss(
              0,
              L.ridge,
              abs(
                lx
                  .mul(Math.cos(WAVE.DIR))
                  .add(lz.mul(Math.sin(WAVE.DIR)))
                  .mul(amp)
              )
            )
          )
        );
      // small ripples from a texture, two layers crossing; their mipmaps let them go by themselves far off
      const r1 = texture(
          TEX.ripple,
          p
            .mul(1 / 13)
            .add(U.scroll)
            .add(sq(13))
        ),
        r2 = texture(
          TEX.ripple,
          p
            .mul(1 / 5.3)
            .sub(U.scroll.mul(1.7))
            .add(0.31)
            .add(sq(5.3))
        ),
        /* what the ship does to the sea here (js/wake.js): foam, the slick she leaves — the small ripples ironed
           out — and the slope of the waves she makes */
        wk = WAKE.node(positionWorld.xz),
        calm = wk.g.clamp(0, 1),
        // fish under the surface: the patch's edge wanders, the water over it is ruffled
        mass = texture(
          TEX.noise,
          p
            .mul(1 / 47)
            .add(U.scroll.mul(0.5))
            .add(sq(47))
        ),
        fish = Fn(() => {
          const s = float(0).toVar();
          for (const u of U.shoals) {
            const d = length(p.sub(u.xy)).div(u.z);
            s.assign(max(s, one(ss(0.45, 1, d.add(mass.r.sub(0.5).mul(0.7)))).mul(u.w)));
          }
          return s;
        })(),
        rip = r1.rg
          .sub(0.5)
          .mul(0.5)
          .add(r2.rg.sub(0.5).mul(0.3))
          .mul(one(calm.mul(0.8)))
          .mul(fish.mul(1.1).add(1).add(U.rain.mul(1.3)))
          .mul(L.rip);
      const slope = vec2(sx.mul(amp).add(rip.x).add(wk.b), sz.mul(amp).add(rip.y).add(wk.a)),
        N = normalize(vec3(slope.x.negate(), one(pile.mul(amp).mul(WAVE.Q)).max(0.3), slope.y.negate())),
        toEye = cameraPosition.sub(positionWorld),
        dist = length(toEye),
        V = toEye.div(dist),
        R0 = reflect(V.negate(), N),
        // a mirror never shows what is under the horizon: such a ray is one that met another wave
        R = normalize(vec3(R0.x, abs(R0.y).add(this.SKY_MIN[iso ? 1 : 0]), R0.z)),
        fres = pow(one(max(dot(N, V), 0)), 5)
          .mul(0.98)
          .add(0.02);

      /* the water's own colour by the world under it (js/land.js's map): darker and greener in cold seas, bluer in
         warm ones, and over shallows the light comes back off the bottom — greenish in the north, turquoise in the
         south */
      const dm = texture(LAND.dtex, p.sub(LAND.U.rect.xy).div(LAND.U.rect.z)),
        depth = dm.r.mul(dm.r).mul(LAND.MAP.DMAX),
        warmth = dm.g,
        tint = mix(mix(U.cold, vec3(1), ss(0.1, 0.5, warmth)), U.warm, ss(0.5, 0.9, warmth)),
        shoal = one(ss(1.5, 30, depth)).mul(0.9),
        // (the bottom is not one colour: sand, weed and rock in patches)
        bed = texture(TEX.noise, p.mul(1 / 61).add(sq(61))).g,
        deep = mix(
          U.deep.mul(tint),
          mix(U.shallowC, U.shallowW, ss(0.62, 0.92, warmth)).mul(ss(0.3, 0.75, bed).mul(-0.45).add(1.12)),
          shoal
        );
      /* the water itself. Relief: a face turned to the light is brighter, one turned away darker — measured against
         level water, with the light taken lower than it is, so that the waves read from straight above too. The
         light comes through where crests stand up. */
      const low = normalize(vec3(U.lightDir.x, 0.3, U.lightDir.z)),
        // (the waves' own slope: the ripples would turn the relief into grain)
        // (from above, the long waves' above all: the short ones' would be a corduroy)
        Nw = normalize(
          vec3(
            (iso ? lx : sx).mul(amp).add(rip.x.mul(0.25)).add(wk.b.mul(L.wake)).negate(),
            1,
            (iso ? lz : sz).mul(amp).add(rip.y.mul(0.25)).add(wk.a.mul(L.wake)).negate()
          )
        ),
        relief = dot(Nw, low).sub(low.y).mul(L.relief).clamp(-0.55, 0.9),
        up = ss(0.06, 0.26, pile.mul(amp)),
        // (from above the water's own colour is most of the picture: deeper in the troughs, greener up the crests)
        tone = iso ? ss(-1.0, 1.3, hgt.mul(amp)) : null,
        // (churned water is full of air: paler and greener, like the crests)
        green = max(iso ? up.mul(0.3).add(tone.mul(0.22)) : up.mul(0.5), wk.r.clamp(0, 1).mul(0.6)),
        body = mix(iso ? deep.mul(tone.mul(0.25).add(0.8)) : deep, U.through, green)
          .mul(relief.mul(U.reliefK).add(1))
          // (so many backs: darker, and here and there a flank turns and flashes)
          .mul(one(fish.mul(mass.g.mul(0.35).add(0.5))))
          .add(
            U.light
              .mul(ss(0.8, 0.93, r1.b.mul(0.5).add(r2.b.mul(0.5)).add(mass.b.mul(0.18))))
              .mul(fish)
              .mul(0.5)
          )
          .toVar();
      // what it mirrors, and the path of the light that is up: narrow near, wider where the sea blurs into the distance
      const sky = SKY.at(R, 'soft'),
        rough = ss(0.4, 6, px),
        gl = max(dot(R, U.lightDir), 0),
        path = pow(gl, mix(float(900), float(90), rough))
          .mul(mix(float(7), float(0.9), rough))
          .add(pow(gl, 24).mul(0.06).mul(rough));
      // (ruffled water mirrors less of the sky: the patch is seen from the side too)
      const c = mix(body, sky, fres.mul(one(fish.mul(0.5))))
        .add(U.light.mul(path).mul(U.specK))
        .toVar();
      if (iso) {
        /* glitter. From up here the light's own mirror image is never in the frame (it rides low in the south, the
           view looks down from the south-west), and a sea with no glint on it is paint. So the faces turned a little
           towards the light flash as if it stood where they would mirror it: the eye's own ray mirrored in level
           water, leant towards the light. */
        const F = normalize(
            vec3(V.x.negate().add(U.lightDir.x.mul(L.lean)), V.y, V.z.negate().add(U.lightDir.z.mul(L.lean)))
          ),
          // (a light near the horizon glitters only for an eye that looks towards it: from here, a rust on every crest)
          glint = pow(max(dot(R0, F), 0), L.glint[0])
            .mul(L.glint[1])
            .mul(ss(0.1, 0.36, U.lightDir.y));
        c.addAssign(U.light.mul(glint).mul(U.specK));
      }

      /* foam. Where crests pile up past what the sea can carry, it breaks; in such a patch the foam lies along the
         short waves' crests, torn by a lace of holes — streaks, not blobs. Behind the crest older foam trails as
         lace alone. */
      // (the lace's holes are long the way the crests lie: the foam tears into streaks along them)
      const along = vec2(
          p.x.mul(Math.cos(WAVE.DIR)).add(p.y.mul(Math.sin(WAVE.DIR))),
          p.y.mul(Math.cos(WAVE.DIR)).sub(p.x.mul(Math.sin(WAVE.DIR)))
        ),
        lace = texture(
          TEX.noise,
          along
            .mul(vec2(1 / 11, 1 / 42))
            .add(U.scroll.mul(0.4))
            .add(
              tile([
                Math.cos(WAVE.DIR) / 11,
                Math.sin(WAVE.DIR) / 11,
                -Math.sin(WAVE.DIR) / 42,
                Math.cos(WAVE.DIR) / 42,
              ])
            )
        ).a,
        grain = texture(
          TEX.noise,
          p
            .mul(1 / 6.1)
            .sub(U.scroll)
            .add(sq(6.1))
        ).b,
        at = U.foamAt.mul(L.foamAt),
        breaking = ss(at, at.add(0.09), pile.mul(amp).add(grain.sub(0.5).mul(0.08)).sub(calm.mul(0.07))),
        // (crisp edges: foam is there or it is not; only its thickness is soft)
        cap = breaking.mul(ss(0.36, 0.46, line.mul(lace.mul(0.8).add(0.5)).add(breaking.mul(L.patch)))),
        old = ss(at.mul(0.6), at.mul(0.6).add(0.12), wake.mul(amp)).mul(
          ss(0.42, 0.58, lace.mul(r1.a.mul(0.5).add(0.6)).mul(L.old))
        ),
        // the ship's foam: solid where it is fresh, torn into a lace of its own as it thins
        churn = texture(
          TEX.noise,
          p
            .mul(1 / 4.3)
            .add(U.scroll.mul(0.6))
            .add(sq(4.3))
        ).a,
        wash = ss(0.3, 0.72, wk.r.mul(churn.mul(1.1).add(0.42))).mul(grain.mul(0.25).add(0.8)),
        // seen from near, a whitecap is solid only along its crests: between them the same fine lace tears it
        torn = mix(
          ss(0.46, 0.54, breaking.mul(churn.mul(1.0).add(0.38)).add(line.mul(0.12))),
          float(1),
          ss(0.5, 2.2, px)
        ),
        sea = max(cap.mul(torn).mul(grain.mul(0.3).add(0.8)), old.mul(grain.mul(0.4).add(0.3))).mul(one(ss(4, 16, px))),
        white = max(sea, wash).clamp(0, 1);
      c.assign(mix(c, U.foam.mul(relief.mul(0.25).add(1)), white));
      /* a glowing sea: what stirs it lights it — its own breaking crests, her wash and the whole of her wake, fish going
         through it; and single sparks by themselves everywhere, more of them under the highs */
      const spark2 = ss(0.8, 0.96, grain.mul(churn.mul(0.5).add(0.62))),
        stir = white
          .mul(0.55)
          .add(old.mul(0.35))
          // (torn as the foam is: a smooth band of it would be a beam of light on the water)
          .add(
            wk.r
              .clamp(0, 1)
              .mul(wk.r.clamp(0, 1))
              .mul(ss(0.12, 0.6, churn))
              .mul(1.25)
          )
          .add(fish.mul(0.35).mul(one(ss(1.5, 8, px))))
          .add(
            spark2
              .mul(U.glint)
              .mul(0.5)
              .mul(one(ss(0.4, 5, px)))
          );
      c.addAssign(vec3(0.04, 0.62, 0.95).mul(stir).mul(U.glow));
      // her floodlights on the water round her: a pool of light, and their glitter coming towards the eye
      const Ld = U.shipAt.sub(positionWorld),
        d2 = dot(Ld, Ld),
        Ln = Ld.div(length(Ld)),
        pool = max(dot(N, Ln), 0).div(d2.mul(0.004).add(1)),
        spark = pow(max(dot(R0, Ln), 0), 140)
          .mul(2.2)
          .div(d2.mul(0.004).add(1));
      c.addAssign(
        U.shipLight.mul(
          mix(vec3(0.05, 0.1, 0.11), vec3(0.75), white)
            .mul(pool)
            .add(spark)
        )
      );
      // her searchlight's pool: an oval along its beam, and the glitter in it of the lamp it comes from
      const sd = positionWorld.xz.sub(U.spotAt.xz),
        sa = dot(sd, U.spotDir.xz).div(U.spotSize.x),
        sc = sd.x.mul(U.spotDir.z).sub(sd.y.mul(U.spotDir.x)).div(U.spotSize.y),
        spot = exp(sa.mul(sa).add(sc.mul(sc)).mul(-2)),
        sL = normalize(U.spotFrom.sub(positionWorld)),
        sglint = pow(max(dot(R0, sL), 0), 90).mul(2.5);
      c.addAssign(U.spotLight.mul(mix(vec3(0.2, 0.3, 0.32), vec3(0.85), white).add(sglint)).mul(spot));

      // (the isometric view has no distance)
      if (iso) return c;
      // the mist on the sea (js/sky.js): the same colour the dome has at the horizon; far off the sheet ends in it
      const air = SKY.mist(V.negate()),
        haze = SKY.mistAt(dist),
        edge = ss(this.EDGE[0], this.EDGE[1], dist);
      return mix(c, air, max(haze, edge));
    })();

    return m;
  },

  /* the sea's state and the waves' phases: first in a step, before anything that floats asks `waveH` */
  swell(dt) {
    // the bass lifts the swell, the wind a little more — from a floor that is a sea already
    const s = (MOOD.swell - MOOD.FLOOR.swell) / (1 - MOOD.FLOOR.swell),
      want = lerp(this.SWELL[0], this.SWELL[1], s) * (0.9 + 0.3 * WIND.k) + WEATHER.now.sea;
    this.amp += (Math.min(want, this.MOST) - this.amp) * (1 - Math.exp(-dt * 0.8));
    WAVE.amp = this.amp;
    WAVE.advance(dt);
    this.look();
  },
  update(dt, pal) {
    const U = this.U,
      g = this.GRID,
      t = CAM.tgt;
    WAVE.cx = Math.round(t.x / g.S0) * g.S0;
    WAVE.cz = Math.round(t.z / g.S0) * g.S0;
    for (const k in this.meshes) this.meshes[k].position.set(WAVE.cx, 0, WAVE.cz);
    U.off.value.set(WAVE.cx, WAVE.cz);
    U.amp.value = this.amp;
    const L = WAVE.lee;
    U.lee.value.set(L.x, L.z, L.r0, L.r1);
    U.leeK.value = L.k;
    // more of the sea breaks the higher it runs and the harder it blows
    // — but not in step with it: a sea twice as high is not twice as white. Part of the rise is carried.
    U.foamAt.value = this.FOAM * (1.08 - 0.16 * WIND.k) * (1 + this.CARRY * (this.amp / this.SWELL[0] - 1));
    // (a storm's seas break sooner)
    U.foamAt.value *= 1 - 0.24 * WEATHER.now.storm - 0.05 * WEATHER.now.rain;
    U.rain.value = WEATHER.now.rain;
    U.glow.value = WEATHER.glow;
    U.glint.value = WEATHER.shimmer;
    // the ripples drift downwind, wrapped — at `SCROLL`, not 1: the shader reads it times 0.15, 0.4, 0.5, 0.6 and 1.7
    // too, and wrapped at 1 those jumped a part of a tile every minute or two (the lace, the shoals' edges, the groups)
    const v = (0.012 + 0.02 * WIND.k) * dt;
    this.scroll.x = wrap01((this.scroll.x + Math.cos(WAVE.DIR) * v) / this.SCROLL) * this.SCROLL;
    this.scroll.y = wrap01((this.scroll.y + Math.sin(WAVE.DIR) * v) / this.SCROLL) * this.SCROLL;
    U.scroll.value.copy(this.scroll);

    // the hour's light on it. The palette's water is the sea as the hour shows it: it is never multiplied dark twice.
    const day = 1 - SKYB.night,
      k = SKY.lightK * (SKY.moonlit ? 0.22 : 1),
      hi = (MOOD.sparkle - MOOD.FLOOR.sparkle) / (1 - MOOD.FLOOR.sparkle);
    U.light.value.copy(SKY.moonlit ? SKY.U.moonCol.value : pal.sun).multiplyScalar(k);
    U.lightDir.value.copy(SKY.light);
    // (by night the sky's own glow still models the sea a little, whatever the moon does)
    U.reliefK.value = SKY.moonlit ? 0.45 + 0.4 * SKY.lightK : Math.max(0.45, SKY.lightK);
    U.deep.value.copy(pal.water).multiplyScalar(lerp(1.15, 0.6, day));
    // shallow water: the bottom's light, as much as the hour gives it
    const lit = Math.max(0.05, Math.pow(day, 1.5)) * (SKY.moonlit ? 0.6 : 1);
    U.shallowW.value.copy(U.deep.value).lerp(_waterCol.setRGB(0.05, 0.42, 0.42).multiplyScalar(lit), 0.85);
    U.shallowC.value
      .copy(U.deep.value)
      .multiply(_waterCol.setRGB(0.9, 1.12, 0.96))
      .add(_waterCol.setRGB(0.02, 0.07, 0.05).multiplyScalar(lit));
    // (the green of light through a crest is the sun's doing: by the moon there is next to none)
    U.through.value
      .copy(pal.water)
      .multiplyScalar(lerp(1.5, 0.75, day))
      .add(
        _waterCol
          .setRGB(0.1, 0.62, 0.6)
          .multiply(SKY.moonlit ? SKY.U.moonCol.value : pal.sun)
          .multiplyScalar(SKY.lightK * (SKY.moonlit ? 0.03 : 0.06 + 0.64 * day * day))
      );
    U.foam.value
      .copy(pal.amb)
      .multiplyScalar(lerp(2.3, 0.95, day))
      .add(_waterCol.copy(U.light.value).multiplyScalar(0.55));
    // the highs put a little more glitter on the light's path
    U.specK.value = (SKY.moonlit ? 2.2 : 1) * lerp(0.9, 1.5, hi);
    U.shipAt.value.set(SHIP.x - SHIP.fwd.x * 4, SHIP.heave + 6, SHIP.z - SHIP.fwd.z * 4);
    U.shipLight.value.setRGB(1, 0.85, 0.62).multiplyScalar(SHIP.lights * 1.1);
  },
};
const _waterCol = new THREE.Color();
/* the scene was moved (the floating origin): the waves keep their shape (WAVE.rebase), and every noise is read where
   it was */
WATER.rebase = function (dx, dz) {
  WAVE.rebase(dx, dz);
  WAVE.cx -= dx;
  WAVE.cz -= dz;
  const f = v => v - Math.floor(v);
  for (const { m, u } of this.tiles)
    u.value.set(f(m[0] * ORIGIN.x + m[1] * ORIGIN.z), f(m[2] * ORIGIN.x + m[3] * ORIGIN.z));
};
