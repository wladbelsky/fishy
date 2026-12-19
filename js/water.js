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
  /* [length m, height's half m, its bearing off DIR rad]; the first GEO of them move the mesh, all of them shade it */
  COMPS: [
    [90, 0.9, 0.0],
    [55, 0.5, 0.42],
    [28, 0.32, -0.5],
    [15, 0.18, 0.8],
    [9.5, 0.1, -0.22],
    [6, 0.065, 0.55],
    [4.3, 0.045, -0.9],
  ],
  GEO: 3,
  comps: [], // { L, A, k, w, dx, dz, kA, r0, r1 } — r0…r1: where the mesh lets the component go, m from its middle
  ph: [0, 0, 0, 0, 0, 0, 0],
  amp: 1, // the sea's state: 1 a moderate sea
  cx: 0, // the mesh's middle (the fades are measured from it)
  cz: 0,

  init(grid) {
    this.comps = this.COMPS.map(([L, A, off], i) => {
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
        r1: i < this.GEO ? r1 : 0,
      };
    });
  },
  advance(dt) {
    for (let i = 0; i < this.comps.length; i++) this.ph[i] = (this.ph[i] + this.comps[i].w * dt) % TAU;
  },
  /* the world moved by (dx, dz) under everything (the floating origin, stage 2): the sea keeps its shape */
  rebase(dx, dz) {
    for (let i = 0; i < this.comps.length; i++) {
      const c = this.comps[i];
      this.ph[i] = (((this.ph[i] - c.k * (c.dx * dx + c.dz * dz)) % TAU) + TAU) % TAU;
    }
  },
  /* where the water that rests at (x, z) is now: out = [x shift, height, z shift] */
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
    out[0] = sx * this.amp;
    out[1] = sy * this.amp;
    out[2] = sz * this.amp;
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
  HAZE: 9000, // the clear air's reach, m (the distance fades by 1 − exp(−(d / HAZE)²))
  FOAM: 0.16, // how much the crests must pile up before they break, at a moderate sea
  SWELL: [0.9, 1.5], // the sea's state in silence and under the heaviest bass
  CARRY: 0.72, // how much of a higher sea's piling the water carries before it breaks (1: the foam never grows)
  // the lowest a mirrored ray points, as its y before it is made a unit again: [the horizon view, the isometric one].
  // From above only the steepest faces would catch the horizon's band — at dusk a rust of orange specks on a blue sea.
  SKY_MIN: [0.03, 0.45],
  U: null,
  mesh: null,
  scroll: new THREE.Vector2(),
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
    const {
      Fn,
      uniform,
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
    const col = () => uniform(new THREE.Color());
    const U = (this.U = {
      off: uniform(new THREE.Vector2()), // the mesh's middle in the world
      phA: uniform(new THREE.Vector4()), // the components' phases
      phB: uniform(new THREE.Vector4()),
      amp: uniform(1),
      deep: col(), // the water's own colour
      through: col(), // the light that comes through a crest
      foam: col(), // foam as the hour lights it
      light: col(), // the sun's or the moon's light on the water
      lightDir: uniform(new V3(0, 1, 0)), // and where it comes from
      reliefK: uniform(1), // how strongly that light models the waves
      specK: uniform(1), // how bright that light's path on the water is
      foamAt: uniform(0.2),
      scroll: uniform(new THREE.Vector2()), // the small ripples' drift
      edgeK: uniform(1), // 1: the sheet fades into the sky far off (the horizon view), 0: it does not (isometric)
      skyMin: uniform(0.03), // the lowest the mirrored ray may point: from above, the high sky and not the horizon's band
      hazeK: uniform(1),
      shipAt: uniform(new V3(0, 6, 0)), // the ship's floodlights, as one lamp over her deck
      shipLight: col(), // … and its light (none by day)
    });
    /* a noise is read at the place in the *world*: the scene's place plus where the scene is (ORIGIN) — as a
       fraction of the texture's tile, worked out in doubles (`rebase`), so the sea's grain does not jump when the
       scene is moved back under the ship. m = [a, b, c, d]: uv = (a·x + b·z, c·x + d·z). */
    this.tiles = [];
    const tile = m => {
      const u = uniform(new THREE.Vector2());
      this.tiles.push({ m, u });
      return u;
    };
    const sq = k => tile([1 / k, 0, 0, 1 / k]);
    const one = x => float(1).sub(x),
      C = WAVE.comps,
      PH = [U.phA.x, U.phA.y, U.phA.z, U.phA.w, U.phB.x, U.phB.y, U.phB.z, U.phB.w],
      theta = (c, i, p) =>
        p.x
          .mul(c.k * c.dx)
          .add(p.y.mul(c.k * c.dz))
          .sub(PH[i]);

    const m = new THREE.MeshBasicNodeMaterial({ fog: false });
    // where each vertex rests, in the world: the waves are a function of this, not of where they push it
    const rest = positionGeometry.xz.add(U.off),
      vRest = varying(rest, 'vRest');
    m.positionNode = Fn(() => {
      const far = max(abs(positionGeometry.x), abs(positionGeometry.z)),
        d = vec3(0, 0, 0).toVar();
      for (let i = 0; i < WAVE.GEO; i++) {
        const c = C[i],
          f = one(ss(c.r0, c.r1, far)),
          th = theta(c, i, rest),
          co = cos(th)
            .mul(f)
            .mul(c.A * WAVE.Q);
        d.addAssign(vec3(co.mul(c.dx), sin(th).mul(f).mul(c.A), co.mul(c.dz)));
      }
      return positionGeometry.add(d.mul(U.amp));
    })();

    m.colorNode = Fn(() => {
      const p = vRest,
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
        line = float(0).toVar(); // the short waves' crest lines: where in a breaking patch the foam lies
      const LAG = 0.95,
        n = CFG.low ? C.length - 1 : C.length;
      for (let i = 0; i < n; i++) {
        const c = C[i],
          geo = i < WAVE.GEO,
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
        if (i >= 2 && i <= 4) line.assign(max(line, pow(s.mul(0.5).add(0.5), 7).mul(fb)));
      }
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
        rip = r1.rg
          .sub(0.5)
          .mul(0.5)
          .add(r2.rg.sub(0.5).mul(0.3))
          .mul(one(calm.mul(0.8)));
      const slope = vec2(sx.mul(U.amp).add(rip.x).add(wk.b), sz.mul(U.amp).add(rip.y).add(wk.a)),
        N = normalize(vec3(slope.x.negate(), one(pile.mul(U.amp).mul(WAVE.Q)).max(0.3), slope.y.negate())),
        toEye = cameraPosition.sub(positionWorld),
        dist = length(toEye),
        V = toEye.div(dist),
        R0 = reflect(V.negate(), N),
        // a mirror never shows what is under the horizon: such a ray is one that met another wave
        R = normalize(vec3(R0.x, abs(R0.y).add(U.skyMin), R0.z)),
        fres = pow(one(max(dot(N, V), 0)), 5)
          .mul(0.98)
          .add(0.02);

      /* the water itself. Relief: a face turned to the light is brighter, one turned away darker — measured against
         level water, with the light taken lower than it is, so that the waves read from straight above too. The
         light comes through where crests stand up. */
      const low = normalize(vec3(U.lightDir.x, 0.3, U.lightDir.z)),
        // (the waves' own slope: the ripples would turn the relief into grain)
        Nw = normalize(
          vec3(
            sx.mul(U.amp).add(rip.x.mul(0.25)).add(wk.b).negate(),
            1,
            sz.mul(U.amp).add(rip.y.mul(0.25)).add(wk.a).negate()
          )
        ),
        relief = dot(Nw, low).sub(low.y).mul(3.4).clamp(-0.55, 0.9),
        up = ss(0.06, 0.26, pile.mul(U.amp)),
        // (churned water is full of air: paler and greener, like the crests)
        body = mix(U.deep, U.through, max(up.mul(0.5), wk.r.clamp(0, 1).mul(0.6)))
          .mul(relief.mul(U.reliefK).add(1))
          .toVar();
      // what it mirrors, and the path of the light that is up: narrow near, wider where the sea blurs into the distance
      const sky = SKY.at(R, 'soft'),
        rough = ss(0.4, 6, px),
        gl = max(dot(R, U.lightDir), 0),
        path = pow(gl, mix(float(900), float(90), rough))
          .mul(mix(float(7), float(0.9), rough))
          .add(pow(gl, 24).mul(0.06).mul(rough));
      const c = mix(body, sky, fres).add(U.light.mul(path).mul(U.specK)).toVar();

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
        breaking = ss(U.foamAt, U.foamAt.add(0.09), pile.mul(U.amp).add(grain.sub(0.5).mul(0.08)).sub(calm.mul(0.07))),
        // (crisp edges: foam is there or it is not; only its thickness is soft)
        cap = breaking.mul(ss(0.36, 0.46, line.mul(lace.mul(0.8).add(0.5)).add(breaking.mul(0.22)))),
        old = ss(U.foamAt.mul(0.6), U.foamAt.mul(0.6).add(0.12), wake.mul(U.amp)).mul(
          ss(0.42, 0.58, lace.mul(r1.a.mul(0.5).add(0.6)))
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

      // the air: the distance takes the sky's colour; and far off the sheet itself ends in the sky
      const flat = normalize(vec3(V.x.negate(), 0.02, V.z.negate())),
        air = SKY.at(flat, 'air'),
        hz = dist.div(this.HAZE),
        haze = one(exp(hz.mul(hz).negate())).mul(U.hazeK),
        edge = ss(this.EDGE[0], this.EDGE[1], dist).mul(U.edgeK);
      return mix(c, air, max(haze, edge));
    })();

    this.mesh = new THREE.Mesh(this.geometry(), m);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  },

  /* the sea's state and the waves' phases: first in a step, before anything that floats asks `waveH` */
  swell(dt) {
    // the bass lifts the swell, the wind a little more — from a floor that is a sea already
    const s = (MOOD.swell - MOOD.FLOOR.swell) / (1 - MOOD.FLOOR.swell),
      want = lerp(this.SWELL[0], this.SWELL[1], s) * (0.9 + 0.3 * WIND.k);
    this.amp += (want - this.amp) * (1 - Math.exp(-dt * 0.8));
    WAVE.amp = this.amp;
    WAVE.advance(dt);
  },
  update(dt, pal) {
    const U = this.U,
      g = this.GRID,
      t = CAM.tgt;
    WAVE.cx = Math.round(t.x / g.S0) * g.S0;
    WAVE.cz = Math.round(t.z / g.S0) * g.S0;
    this.mesh.position.set(WAVE.cx, 0, WAVE.cz);
    U.off.value.set(WAVE.cx, WAVE.cz);
    U.phA.value.set(WAVE.ph[0], WAVE.ph[1], WAVE.ph[2], WAVE.ph[3]);
    U.phB.value.set(WAVE.ph[4], WAVE.ph[5], WAVE.ph[6], 0);
    U.amp.value = this.amp;
    // more of the sea breaks the higher it runs and the harder it blows
    // — but not in step with it: a sea twice as high is not twice as white. Part of the rise is carried.
    U.foamAt.value = this.FOAM * (1.08 - 0.16 * WIND.k) * (1 + this.CARRY * (this.amp / this.SWELL[0] - 1));
    // the ripples drift downwind, wrapped (the texture tiles)
    const v = (0.012 + 0.02 * WIND.k) * dt;
    this.scroll.x = wrap01(this.scroll.x + Math.cos(WAVE.DIR) * v);
    this.scroll.y = wrap01(this.scroll.y + Math.sin(WAVE.DIR) * v);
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
    const iso = CFG.cam === 'iso';
    U.edgeK.value = iso ? 0 : 1;
    U.skyMin.value = iso ? this.SKY_MIN[1] : this.SKY_MIN[0];
    U.hazeK.value = iso ? 0 : 1;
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
