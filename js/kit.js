'use strict';
/* ===== The kit: one writer of geometry and one material for everything built (the trawler, buoys, later harbours) =====
   A builder opens the writer (`KIT.open`), writes parts into it — in whatever frame is on top of the stack (`KIT.at`)
   — and closes it into one mesh (`KIT.mesh`). Every vertex carries its colour and `kit` = (kind, slot, par, par2):
   - **kind** (`KIND`): what the face is made of — the material's one shader does each;
   - **slot**: which of the ship's paints it wears (0: its own vertex colour; 1 hull, 2 house, 3 trim, 4 funnel band).
     Paint is a uniform, so repainting (stage 7) compiles nothing;
   - **par**: a number for the kind (a window's own chance of being lit, how far under the rail a hull's point is…).
   No textures of its own (`TEX.noise` for grime): sharp at any distance. No `Math.random`: a model is the same at
   every start. Model frame: **+X the bow, +Y up, +Z starboard**, metres, y = 0 the waterline. */
const KIND = { paint: 0, hull: 1, glass: 2, lamp: 3, deck: 4, dark: 5, net: 6, rope: 7 };
const KIT = {
  P: null,
  N: null,
  C: null,
  K: null,
  m: new THREE.Matrix4(),
  stack: [],
  c: [1, 1, 1],
  k: [0, 0, 0, 0],
  _c: new THREE.Color(),
  _a: new V3(),
  _b: new V3(),
  _n: new V3(),
  _nm: new THREE.Matrix3(),

  open() {
    this.P = [];
    this.N = [];
    this.C = [];
    this.K = [];
    this.m.identity();
    this.stack.length = 0;
    return this;
  },
  /* the colour (sRGB hex) and the kind of what is written next */
  ink(hex, kind = 0, slot = 0, par = 0, par2 = 0) {
    this._c.setHex(hex);
    this.c = [this._c.r, this._c.g, this._c.b];
    this.k = [kind, slot, par, par2];
    return this;
  },
  par(par, par2 = 0) {
    this.k = [this.k[0], this.k[1], par, par2];
    return this;
  },
  /* write `fn`'s parts in a frame of their own: a Matrix4, or a place [x, y, z] and turns about y, z, x (radians) */
  at(m, fn) {
    this.stack.push(this.m.clone());
    this.m.multiply(m.isMatrix4 ? m : this.frame(...m));
    fn();
    this.m.copy(this.stack.pop());
    return this;
  },
  frame(x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0, s = 1) {
    return new THREE.Matrix4().compose(
      new V3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YZX')),
      new V3(s, s, s)
    );
  },
  /* one vertex: a place and a normal in the frame on top */
  v(p, n) {
    const a = this._a.set(p[0], p[1], p[2]).applyMatrix4(this.m),
      b = this._n.set(n[0], n[1], n[2]).applyMatrix3(this._nm.getNormalMatrix(this.m)).normalize();
    this.P.push(a.x, a.y, a.z);
    this.N.push(b.x, b.y, b.z);
    this.C.push(this.c[0], this.c[1], this.c[2]);
    this.K.push(this.k[0], this.k[1], this.k[2], this.k[3]);
  },
  /* a triangle of points with normals of their own ({ p, n }): wound to agree with them, whatever order they come
     in — the material is two-sided, and a face wound against its normals would be lit from the inside */
  sm(a, b, c) {
    const f = this.face(a.p, b.p, c.p),
      d = f[0] * (a.n[0] + b.n[0] + c.n[0]) + f[1] * (a.n[1] + b.n[1] + c.n[1]) + f[2] * (a.n[2] + b.n[2] + c.n[2]);
    this.v(a.p, a.n);
    if (d < 0) {
      this.v(c.p, c.n);
      this.v(b.p, b.n);
    } else {
      this.v(b.p, b.n);
      this.v(c.p, c.n);
    }
    return this;
  },
  /* a flat triangle, a flat quad (a b c d round its edge) */
  tri(a, b, c) {
    const n = this.face(a, b, c);
    this.v(a, n);
    this.v(b, n);
    this.v(c, n);
    return this;
  },
  quad(a, b, c, d) {
    const n = this.face(a, b, c);
    this.v(a, n);
    this.v(b, n);
    this.v(c, n);
    this.v(a, n);
    this.v(c, n);
    this.v(d, n);
    return this;
  },
  face(a, b, c) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  },
  /* a box by its middle and its size; `t`: its top drawn in by that much each way along x and z ([tx, tz]: a taper) */
  box(x, y, z, w, h, d, t) {
    const [tx, tz] = t || [0, 0],
      X = w / 2,
      Y = h / 2,
      Z = d / 2,
      p = (sx, sy, sz) => [x + sx * (X - (sy > 0 ? tx : 0)), y + sy * Y, z + sz * (Z - (sy > 0 ? tz : 0))];
    this.quad(p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1));
    this.quad(p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), p(-1, -1, -1));
    this.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1));
    this.quad(p(-1, -1, 1), p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1));
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1));
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1));
    return this;
  },
  /* a round bar from a to b: radii r0, r1, n sides, smooth; `caps` closes its ends */
  cyl(a, b, r0, r1 = r0, n = 10, caps = true) {
    const ax = this._a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      L = ax.length() || 1;
    ax.divideScalar(L);
    const u = this._b.set(0, 1, 0);
    if (Math.abs(ax.y) > 0.9) u.set(1, 0, 0);
    const e1 = new V3().crossVectors(ax, u).normalize(),
      e2 = new V3().crossVectors(ax, e1),
      A = [ax.x, ax.y, ax.z],
      sl = (r0 - r1) / L,
      ring = (c, r, i) => {
        const t = (i / n) * TAU,
          co = Math.cos(t),
          si = Math.sin(t),
          d = [e1.x * co + e2.x * si, e1.y * co + e2.y * si, e1.z * co + e2.z * si];
        return {
          p: [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r],
          n: [d[0] + A[0] * sl, d[1] + A[1] * sl, d[2] + A[2] * sl],
        };
      };
    for (let i = 0; i < n; i++) {
      const p0 = ring(a, r0, i),
        p1 = ring(a, r0, i + 1),
        q0 = ring(b, r1, i),
        q1 = ring(b, r1, i + 1);
      this.sm(p0, q0, q1);
      this.sm(p0, q1, p1);
      if (caps) {
        const B = [-A[0], -A[1], -A[2]];
        if (r0 > 0) this.sm({ p: a, n: B }, { p: p1.p, n: B }, { p: p0.p, n: B });
        if (r1 > 0) this.sm({ p: b, n: A }, { p: q0.p, n: A }, { p: q1.p, n: A });
      }
    }
    return this;
  },
  /* a bar bent through points (a rail, a stay, a pipe) */
  tube(pts, r, n = 6) {
    for (let i = 0; i < pts.length - 1; i++) this.cyl(pts[i], pts[i + 1], r, r, n, i === 0 || i === pts.length - 2);
    return this;
  },
  /* a ring (a tyre, a life ring) round `c`, its axis `ax` ('x' | 'y' | 'z'), radius R, the bar's radius r */
  torus(c, ax, R, r, n = 14, m = 8) {
    const pt = (i, j) => {
      const a = (i / n) * TAU,
        b = (j / m) * TAU,
        q = R + r * Math.cos(b),
        l = [Math.cos(a) * q, Math.sin(a) * q, r * Math.sin(b)],
        nn = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)],
        sw = v => (ax === 'z' ? v : ax === 'x' ? [v[2], v[0], v[1]] : [v[0], v[2], v[1]]),
        p = sw(l);
      return { p: [c[0] + p[0], c[1] + p[1], c[2] + p[2]], n: sw(nn) };
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = pt(i, j),
          b = pt(i + 1, j),
          cc = pt(i + 1, j + 1),
          d = pt(i, j + 1);
        this.sm(a, b, cc);
        this.sm(a, cc, d);
      }
    return this;
  },
  /* a skin over a grid of points g[i][j] (i along, j across), smooth: each point's normal from its neighbours.
     `par(i, j)`: a number for each point (→ kit's par); `out`: a direction its outside faces, roughly */
  skin(g, par, out) {
    const ni = g.length,
      nj = g[0].length,
      N = [];
    for (let i = 0; i < ni; i++) {
      N.push([]);
      for (let j = 0; j < nj; j++) {
        const a = g[Math.min(ni - 1, i + 1)][j],
          b = g[Math.max(0, i - 1)][j],
          c = g[i][Math.min(nj - 1, j + 1)],
          d = g[i][Math.max(0, j - 1)],
          u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
          w = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        // (where the grid closes to a point the cross product is nothing: take the neighbour's)
        n = l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : null;
        N[i].push(n);
      }
    }
    for (let i = 0; i < ni; i++)
      for (let j = 0; j < nj; j++)
        if (!N[i][j]) N[i][j] = N[Math.max(0, i - 1)][j] || N[Math.min(ni - 1, i + 1)][j] || [0, 1, 0];
    let dot = 0;
    if (out) for (const r of N) for (const n of r) dot += n[0] * out[0] + n[1] * out[1] + n[2] * out[2];
    const s = dot < 0 ? -1 : 1,
      k0 = this.k,
      at = (i, j) => ({ p: g[i][j], n: [N[i][j][0] * s, N[i][j][1] * s, N[i][j][2] * s], k: par ? par(i, j) : k0[2] }),
      tri = (a, b, c) => {
        // (one par a face would do, but a hull's stripe wants it to run smoothly: each vertex its own)
        const f = this.face(a.p, b.p, c.p),
          d = f[0] * (a.n[0] + b.n[0] + c.n[0]) + f[1] * (a.n[1] + b.n[1] + c.n[1]) + f[2] * (a.n[2] + b.n[2] + c.n[2]);
        for (const q of d < 0 ? [a, c, b] : [a, b, c]) {
          this.k = [k0[0], k0[1], q.k, k0[3]];
          this.v(q.p, q.n);
        }
      };
    for (let i = 0; i < ni - 1; i++)
      for (let j = 0; j < nj - 1; j++) {
        tri(at(i, j), at(i + 1, j), at(i + 1, j + 1));
        tri(at(i, j), at(i + 1, j + 1), at(i, j + 1));
      }
    this.k = k0;
    return this;
  },
  /* a flat wall A B (its foot) C D (its top, C over B), written, and returned for `pane` with the normal that faces
     `out` (a direction, roughly) */
  wall(A, B, C, D, out) {
    this.quad(A, B, C, D);
    const q = [A, B, C, D],
      n = this.face(A, B, C),
      s = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1;
    q.n = [n[0] * s, n[1] * s, n[2] * s];
    return q;
  },
  /* a part of a wall q (from `wall`): from s0 to s1 along it, t0 to t1 up it, stood `off` m out of it — a window, a
     door, a board */
  pane(q, s0, s1, t0, t1, off = 0.02) {
    const [A, B, C, D] = q,
      n = q.n || this.face(A, B, C),
      at = (s, t) => {
        const o = [];
        for (let i = 0; i < 3; i++) o.push(lerp(lerp(A[i], B[i], s), lerp(D[i], C[i], s), t) + n[i] * off);
        return o;
      };
    return this.quad(at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1));
  },
  /* a flat shape: a fan round the first point */
  fan(pts) {
    for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1]);
    return this;
  },
  /* close the writer into a mesh of `mat` */
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('kit', new THREE.Float32BufferAttribute(this.K, 4));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    m.userData.tris = this.P.length / 9;
    this.P = this.N = this.C = this.K = null;
    return m;
  },

  /* what a ship's material reads: her paints, how much her lamps are on, her deck lamps (in the world), the sky her
     glass mirrors */
  uniforms(paint) {
    const { uniform } = THREE.TSL,
      col = hex => uniform(new THREE.Color(hex)),
      p = paint || {};
    return {
      c1: col(p.hull ?? 0xb23a2c),
      c2: col(p.house ?? 0xe9e5d8),
      c3: col(p.trim ?? 0xe0a526),
      c4: col(p.band ?? 0x1f4e79),
      anti: col(p.anti ?? 0x6e2a24), // the bottom's paint
      boot: col(p.boot ?? 0xe6e2d6), // the line between the two
      lights: uniform(0), // 0 by day … 1 at night: windows, lamps, the deck's floodlights
      lampA: uniform(new V3(0, 5, 0)), // the deck's two floodlights, in the world
      lampB: uniform(new V3(0, 5, 0)),
      lampCol: col(0xffd9a0),
      skyUp: col(0x6f9fd0),
      skyLow: col(0xc9d8e6),
    };
  },
  /* the one material. `U` from KIT.uniforms: a ship has her own, the program is everybody's. */
  /* so many of one geometry, each in a colour of its own (`tint`): the colour goes with the vertex. three's own way
     (`setColorAt`) takes it to every pixel beside the vertex's, one varying and one kind of shader more. */
  many(geo, mat, n) {
    const g = new THREE.BufferGeometry();
    g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.boundingSphere = geo.boundingSphere;
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const own = mat.userData;
    return new THREE.InstancedMesh(g, (own.tinted ??= this.material(own.U, true)), n);
  },
  tint(mesh, i, c) {
    const a = mesh.geometry.attributes.tint;
    a.setXYZ(i, c.r, c.g, c.b);
    a.needsUpdate = true;
  },
  /* what the material does, part by part: `off` (a Set of these) leaves some out — only for js/watch.js, which looks for
     the one a driver cannot make (`least`). `salt`: a trace of light that is in no other, so that the shader is made
     anew and not taken from those the renderer keeps */
  PARTS: [
    'fog',
    'flood',
    'lamps',
    'windows',
    'rough',
    'wet',
    'fresnel',
    'mirror',
    'net',
    'seams',
    'planks',
    'worn',
    'rust',
    'weed',
    'trim',
    'hull',
    'slots',
    'two sides',
    'standard',
  ],
  /* the floodlights' light on a face, as a number: n its normal, p its place, a and b the lamps' places. All of these
     say the same (but for 'flat', 'near' and 'one lamp', which leave something out); they are written differently for
     the driver of the Adreno 750, which refuses the whole shader for 'first' (found by js/watch.js, 2026-12-19). */
  FLOODS: {
    /* what is drawn: numbers only, the length by way of its square */
    scalar(n, p, a, b) {
      const { dot, max, inverseSqrt } = THREE.TSL,
        of = P => {
          const d = P.sub(p),
            r2 = max(dot(d, d), 0.01);
          return max(dot(n, d).mul(inverseSqrt(r2)), 0)
            .mul(0.85)
            .add(0.15)
            .div(r2.mul(0.022).add(1));
        };
      return of(a).add(of(b));
    },
    first(n, p, a, b, guard) {
      const { dot, max, length, vec3 } = THREE.TSL,
        flood = vec3(0).toVar();
      for (const P of b ? [a, b] : [a]) {
        const d = P.sub(p),
          l = length(d);
        flood.addAssign(
          max(dot(n, d.div(guard ? l.max(0.01) : l)), 0)
            .mul(0.85)
            .add(0.15)
            .div(dot(d, d).mul(0.022).add(1))
        );
      }
      return flood;
    },
    guarded: (n, p, a, b) => KIT.FLOODS.first(n, p, a, b, true),
    'one lamp': (n, p, a) => KIT.FLOODS.first(n, p, a, null),
    normalized(n, p, a, b) {
      const { dot, max, normalize } = THREE.TSL,
        of = P => {
          const d = P.sub(p);
          return max(dot(n, normalize(d)), 0)
            .mul(0.85)
            .add(0.15)
            .div(dot(d, d).mul(0.022).add(1));
        };
      return of(a).add(of(b));
    },
    flat(n, p, a, b) {
      const { dot, float } = THREE.TSL,
        of = P => {
          const d = P.sub(p);
          return float(0.5).div(dot(d, d).mul(0.022).add(1));
        };
      return of(a).add(of(b));
    },
    near(n, p, a, b) {
      const { dot, max, normalize } = THREE.TSL,
        of = P => max(dot(n, normalize(P.sub(p))), 0).mul(0.2);
      return of(a).add(of(b));
    },
    /* … and 'scalar' on the colour of the vertex alone, not on what the paint makes of it */
    'plain base': (n, p, a, b) => KIT.FLOODS.scalar(n, p, a, b),
  },
  material(U, tinted, off = new Set(), salt = 0, how = 'scalar') {
    const {
      Fn,
      attribute,
      varying,
      vec2,
      vec3,
      float,
      mix,
      max,
      abs,
      dot,
      fract,
      floor,
      step,
      normalize,
      reflect,
      texture,
      positionLocal,
      positionWorld,
      normalWorld,
      cameraPosition,
      smoothstep: ss,
    } = THREE.TSL;
    const on = p => !off.has(p),
      m = on('standard') ? new THREE.MeshStandardNodeMaterial({ metalness: 0 }) : new THREE.MeshBasicNodeMaterial();
    m.side = on('two sides') ? THREE.DoubleSide : THREE.FrontSide;
    m.fog = on('fog');
    m.userData.U = U;
    const K = varying(attribute('kit', 'vec4'), 'vKit'),
      own = attribute('color', 'vec3'),
      VC = varying(tinted ? own.mul(attribute('tint', 'vec3')) : own, 'vCol'),
      L = varying(positionLocal, 'vLoc'),
      // (a number a face reaches the pixels interpolated: 2.9999 here, 3.0001 there — round it, never floor it)
      kind = floor(K.x.add(0.5)),
      slot = floor(K.y.add(0.5)),
      is = n => float(1).sub(step(0.5, abs(kind.sub(n)))),
      sl = n => float(1).sub(step(0.5, abs(slot.sub(n)))),
      one = x => float(1).sub(x);
    const grime = texture(TEX.noise, vec2(L.x.mul(0.11).add(L.z.mul(0.07)), L.y.mul(0.13).add(L.z.mul(0.05)))),
      // long streaks down the plating: rust and salt
      streak = texture(TEX.noise, vec2(L.x.mul(0.55).add(L.z.mul(0.31)), L.y.mul(0.035))).b;

    const paint = Fn(() => {
      const c = vec3(VC).toVar();
      if (!on('slots')) return c;
      c.assign(mix(c, U.c1, sl(1)));
      c.assign(mix(c, U.c2, sl(2)));
      c.assign(mix(c, U.c3, sl(3)));
      c.assign(mix(c, U.c4, sl(4)));
      return c;
    })();
    const isHull = is(KIND.hull),
      isGlass = is(KIND.glass),
      isLamp = is(KIND.lamp),
      isDeck = is(KIND.deck),
      isNet = is(KIND.net);
    // how wet: the hull just above the water is dark and shines
    const wet = one(ss(0.3, 1.1, L.y)).mul(isHull);

    m.colorNode = Fn(() => {
      const c = vec3(paint).toVar();
      /* the hull: the bottom's paint under the waterline, a white boot-topping over it, her own colour above, a band
         of trim under the rail (K.z: metres under the rail) */
      const y = L.y,
        hullC = mix(
          mix(U.anti, U.boot, ss(0.3, 0.33, y)),
          on('trim') ? mix(U.c1, U.c3, one(ss(0.26, 0.29, K.z)).mul(ss(0.02, 0.04, K.z))) : U.c1,
          ss(0.56, 0.59, y)
        ).toVar();
      // weed and slime at the waterline, rust weeping down from the rail and the scuppers
      if (on('weed'))
        hullC.assign(
          mix(
            hullC,
            vec3(0.16, 0.2, 0.12),
            one(ss(-0.4, 0.5, y))
              .mul(grime.g)
              .mul(0.55)
          )
        );
      const rust = ss(0.62, 0.9, streak)
        .mul(ss(0.5, 1.4, y))
        .mul(0.5);
      if (on('rust')) hullC.assign(mix(hullC, vec3(0.3, 0.13, 0.06), rust));
      if (on('hull')) c.assign(mix(c, hullC, isHull));
      // every painted face: a little uneven, grimier low down
      const worn = grime.r.sub(0.5).mul(0.16).add(1);
      if (on('worn')) c.mulAssign(mix(float(1), worn, one(isGlass).mul(one(isLamp))));
      // the deck: planks along her, each its own tone, dark seams
      const pz = L.z.div(0.17),
        plank = texture(
          TEX.noise,
          vec2(floor(pz).mul(0.137), floor(L.x.div(2.6).add(floor(pz).mul(0.37))).mul(0.071))
        ).r,
        seam = ss(0.42, 0.5, abs(fract(pz).sub(0.5)));
      const tone = on('planks') ? plank.mul(0.5).add(0.72) : float(1);
      if (on('planks') || on('seams'))
        c.assign(mix(c, c.mul(on('seams') ? tone.mul(one(seam.mul(0.45))) : tone), isDeck));
      // the net: a mesh of twine
      const nu = fract(L.x.mul(4.1).add(L.y.mul(4.1))),
        nv = fract(L.x.mul(4.1).sub(L.y.mul(4.1)).add(L.z.mul(5.3))),
        twine = max(ss(0.36, 0.5, abs(nu.sub(0.5))), ss(0.36, 0.5, abs(nv.sub(0.5))));
      if (on('net')) c.assign(mix(c, c.mul(twine.mul(0.75).add(0.4)), isNet));
      // glass by day mirrors the sky
      const V = normalize(cameraPosition.sub(positionWorld)),
        R = reflect(V.negate(), normalWorld),
        sky = mix(U.skyLow, U.skyUp, ss(-0.1, 0.6, R.y)),
        fr = one(max(dot(normalWorld, V), 0))
          .pow(3)
          .mul(0.7)
          .add(0.25);
      if (on('mirror') || on('fresnel'))
        c.assign(mix(c, mix(vec3(0.03, 0.05, 0.07), on('mirror') ? sky : U.skyUp, on('fresnel') ? fr : 0.4), isGlass));
      if (on('wet')) c.assign(mix(c, c.mul(0.62), wet));
      if (salt) c.addAssign(salt);
      return c;
    })();
    if (!on('standard')) return m;
    if (on('rough'))
      m.roughnessNode = mix(mix(float(0.72), float(0.12), isGlass), float(0.3), wet).add(is(KIND.rope).mul(0.2));
    m.emissiveNode = Fn(() => {
      // lit windows (each its own chance, K.z), the lamps themselves, and the floodlights' light on whatever faces them
      const lit = step(K.z, U.lights.mul(1.4).sub(0.2)).mul(isGlass),
        win = vec3(1.0, 0.72, 0.38).mul(lit).mul(1.6),
        lamp = VC.mul(isLamp).mul(U.lights.mul(7).add(0.25));
      const base = how === 'plain base' ? VC : mix(paint, U.c1, isHull),
        sum = vec3(0).toVar();
      if (on('windows')) sum.addAssign(win);
      if (on('lamps')) sum.addAssign(lamp);
      if (on('flood'))
        sum.addAssign(
          base
            .mul(U.lampCol)
            .mul(
              this.FLOODS[how](normalWorld, positionWorld, U.lampA, U.lampB)
                .mul(U.lights)
                .mul(one(isGlass))
                .mul(one(isLamp))
                .mul(0.9)
            )
        );
      return sum;
    })();
    return m;
  },
};
