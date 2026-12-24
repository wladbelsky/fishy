'use strict';
/* ===== Fish, drawn from their numbers =====
   A species is a row of js/fish.js and nothing else: its family of shape (`FAM`: nine of them), what differs from the
   family's (`g`), its colours and its pattern. `build(kind)` makes the mesh, the one material (`material`) paints it.
   - **A body** is a profile: the half-height along it (blunt or pointed before `hx`, tapering after it to the tail's
     stalk `ped`), an oval across (`w`: how broad for its height). Cod, herring, tuna, perch, flatfish, eel and shark are
     that one formula; a ray is a disc seen from above, a squid a mantle with arms.
   - **Fins** are strips that stand on the body's edge (`fin`), fans from a root (`fan`), the tail a fan by its fork.
   - Every vertex carries `fish` = (how far from the snout 0 … 1, how high on the flank −1 … 1, which part — PART —, a
     number for the part: across an eye, up a fin). The pattern is worked out from the place on the fish in the shader:
     a new one is a line in `PATS` and a line in `material`.
   The model: its head towards +X, its back up (+Y), about as long as 1. A low one for each family (`low`) lies on the
   deck, in the kit's material. Nothing of chance: a fish is the same every time. */
const PART = { body: 0, fin: 1, eye: 2, dark: 3, light: 4, accent: 5 };
const FISHGEN = {
  PATS: [
    'plain',
    'spots',
    'waves',
    'bars',
    'thumb',
    'line',
    'silver',
    'specks',
    'dots',
    'marble',
    'blotch',
    'eyespot',
    'band',
    'brow',
    'bellylines',
    'scutes',
    'knobs',
    'sidebars',
    'scales',
    'facelines',
    'rings',
    'lights',
  ],
  FAM: {
    cod: { h: 0.235, w: 0.62, hx: 0.34, blunt: 0.72, ped: 0.16, tail: 0.13, span: 0.2, eye: 0.026, barb: 1, fork: 0.1 },
    herring: { h: 0.2, w: 0.42, hx: 0.42, blunt: 0.78, ped: 0.17, tail: 0.17, span: 0.23, eye: 0.028, fork: 0.85 },
    tuna: { h: 0.25, w: 0.72, hx: 0.4, blunt: 0.86, ped: 0.09, tail: 0.13, span: 0.34, eye: 0.02, fork: 0.95, moon: 1 },
    perch: { h: 0.35, w: 0.42, hx: 0.36, blunt: 0.7, ped: 0.22, tail: 0.17, span: 0.25, eye: 0.034, fork: 0.15 },
    flat: {
      h: 0.48,
      w: 0.14,
      hx: 0.42,
      blunt: 0.62,
      ped: 0.15,
      tail: 0.15,
      span: 0.2,
      eye: 0.02,
      eyes: 0.105,
      fork: -0.35,
    },
    eel: { h: 0.09, w: 0.8, hx: 0.16, blunt: 0.62, ped: 0.12, tail: 0.06, span: 0.06, eye: 0.013, fork: -0.5, long: 1 },
    shark: { h: 0.15, w: 0.85, hx: 0.36, blunt: 0.74, ped: 0.13, tail: 0.2, span: 0.3, eye: 0.013, hetero: 1 },
    ray: { span: 1, nose: 0.15, tail: 0.6, thick: 1, eye: 0.022 },
    squid: { h: 0.17, fins: 0.5, finw: 0.2, arms: 0.26, eye: 0.03 },
  },
  HIGH: { nx: 46, nr: 20 },
  LOW: { nx: 9, nr: 6 },
  rough: false, // the low one is being written
  P: null,
  N: null,
  F: null,
  I: null,

  shape(kind) {
    const G = { ...this.FAM[kind.fam], ...kind.g };
    // (an eel's fins run together round its end: it has no tail of its own unless its row gives it one)
    if (kind.fam === 'eel') {
      if (G.round) G.span = G.h * 0.95;
      else if (!(G.fork > 0)) G.nofan = 1;
    }
    return G;
  },

  /* ---- the writer ---- */
  open() {
    this.P = [];
    this.N = [];
    this.F = [];
    this.I = [];
  },
  v(p, n, f) {
    this.P.push(p[0], p[1], p[2]);
    this.N.push(n[0], n[1], n[2]);
    this.F.push(f[0], f[1], f[2], f[3]);
    return this.P.length / 3 - 1;
  },
  /* a smooth sheet over a grid of points g[i][j], each { p, f }; its normals by its neighbours, all turned to the side
     of `out(p)`; `round`: j closes on itself */
  sheet(g, out, round) {
    const ni = g.length,
      nj = g[0].length,
      id = [];
    for (let i = 0; i < ni; i++) {
      id.push([]);
      for (let j = 0; j < nj; j++) {
        const a = g[Math.min(ni - 1, i + 1)][j].p,
          b = g[Math.max(0, i - 1)][j].p,
          jn = round ? (j + 1) % (nj - 1) : Math.min(nj - 1, j + 1),
          jp = round ? (j + nj - 2) % (nj - 1) : Math.max(0, j - 1),
          c = g[i][jn].p,
          d = g[i][jp].p,
          u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
          w = [c[0] - d[0], c[1] - d[1], c[2] - d[2]],
          n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
          o = out(g[i][j].p),
          l = Math.hypot(n[0], n[1], n[2]),
          s = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? -1 : 1;
        id[i].push(this.v(g[i][j].p, l > 1e-9 ? n.map(q => (q * s) / l) : o, g[i][j].f));
      }
    }
    for (let i = 0; i < ni - 1; i++)
      for (let j = 0; j < nj - 1; j++) {
        this.tri(id[i][j], id[i + 1][j], id[i + 1][j + 1]);
        this.tri(id[i][j], id[i + 1][j + 1], id[i][j + 1]);
      }
  },
  /* a triangle of vertices written, wound to agree with their normals (the kit's material, on the deck and in a leap,
     is two-sided: a face wound against them was lit from the inside; the atlas' own material never minded) */
  tri(a, b, c) {
    const P = this.P,
      N = this.N,
      e = (k, q) => P[3 * k + q] - P[3 * a + q],
      f = [
        e(b, 1) * e(c, 2) - e(b, 2) * e(c, 1),
        e(b, 2) * e(c, 0) - e(b, 0) * e(c, 2),
        e(b, 0) * e(c, 1) - e(b, 1) * e(c, 0),
      ];
    let d = 0;
    for (let q = 0; q < 3; q++) d += f[q] * (N[3 * a + q] + N[3 * b + q] + N[3 * c + q]);
    if (d < 0) this.I.push(a, c, b);
    else this.I.push(a, b, c);
  },
  /* a thin tapered rod through points, as thick as r(t) */
  rod(pts, r, part, n = 6) {
    // (on the deck nobody counts its sides)
    if (this.rough) n = 3;
    const g = pts.map((p, i) => {
      const q = [],
        t = i / (pts.length - 1),
        a = pts[Math.min(pts.length - 1, i + 1)],
        b = pts[Math.max(0, i - 1)],
        d = new V3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize(),
        e1 = new V3(0, 1, 0).cross(d);
      if (e1.length() < 0.1) e1.set(1, 0, 0);
      e1.normalize();
      const e2 = d.clone().cross(e1);
      for (let j = 0; j <= n; j++) {
        const an = (j / n) * TAU,
          c = Math.cos(an) * r(t),
          s = Math.sin(an) * r(t);
        q.push({
          p: [p[0] + e1.x * c + e2.x * s, p[1] + e1.y * c + e2.y * s, p[2] + e1.z * c + e2.z * s],
          f: [0.5 - p[0], Math.sin(an), part, t],
          c: p,
        });
      }
      return q;
    });
    // (its outside is away from its own middle line)
    const mid = new Map();
    for (const row of g) for (const q of row) mid.set(q.p, q.c);
    this.sheet(
      g,
      p => {
        const c = mid.get(p);
        return [p[0] - c[0], p[1] - c[1], p[2] - c[2] + 1e-6];
      },
      true
    );
  },
  /* a flatfish's eye: it stands up from the head on a mound of skin (`on(x, y)` → how far out the skin is there, how
     high on the flank, and y again, kept within the fish) and looks its own way (`dir`): a ball, the lids of skin round it, a thin iris, a large pupil
     wider than high. In radii of the ball: the mound's foot and height, how high the ball's middle is; in radians from
     where it looks: the pupil's edge, the iris', where the lids begin and end */
  LID: { FOOT: 2.2, RISE: 1.05, OUT: 0.42, PUPIL: 0.56, IRIS: 0.86, FROM: 0.78, TO: 2.3, THICK: 1.1, FLAT: 0.78 },
  lidded(at, dir, r, on) {
    if (this.rough) return;
    const Q = this.LID,
      d = new V3(...dir).normalize(),
      e1 = new V3(0, 1, 0).cross(d).normalize(),
      e2 = d.clone().cross(e1).normalize(),
      m = 28,
      mid = [at[0], at[1], -on(at[0], at[1])[0] - r * Q.OUT],
      grid = (n, point, out) => {
        const g = [];
        for (let i = 0; i <= n; i++) {
          const row = [];
          for (let j = 0; j <= m; j++) row.push(point(i / n, (j / m) * TAU));
          g.push(row);
        }
        this.sheet(g, out, true);
      },
      away = p => [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]],
      // a place on the ball, so far (radians) from where it looks; the opening is wider than high
      ball = (far, a, k) => {
        const cs = Math.cos(a),
          sn = Math.sin(a) * lerp(Q.FLAT, 1, smoothstep(Q.IRIS, Q.TO, far)),
          l = Math.hypot(cs, sn),
          x = (Math.sin(far * l) / l) * cs * k,
          y = (Math.sin(far * l) / l) * sn * k,
          z = Math.cos(far * l) * k;
        return ['x', 'y', 'z'].map((q, i) => mid[i] + r * (e1[q] * x + e2[q] * y + d[q] * z));
      },
      skin = p => [0.5 - p[0], on(p[0], p[1])[1], PART.body, 0];
    // the mound: out of the head and back into it, no edge to be seen (level with the skin there, its rings closer)
    grid(
      16,
      (q, a) => {
        const t = 1 - (1 - q) * (1 - q),
          x = at[0] + Math.cos(a) * r * Q.FOOT * t,
          y = at[1] + Math.sin(a) * r * Q.FOOT * t,
          // (no wider than the fish)
          [z, v, edge] = on(x, y),
          p = [x, edge, -z - r * (Q.RISE * Math.pow(1 - t * t, 2.4) * Math.sqrt(1 - v * v) - 0.01 * t)];
        return { p, f: skin(p) };
      },
      () => [0, 0, -1]
    );
    // the lids, their edge turned in to the ball
    grid(
      12,
      (t, a) => {
        const p = ball(lerp(Q.FROM, Q.TO, t), a, lerp(0.98, Q.THICK, Math.min(1, t * 6)));
        return { p, f: skin(p) };
      },
      away
    );
    grid(
      10,
      (t, a) => {
        const far = t * Q.IRIS;
        // (the material's pupil ends at 0.56)
        const w = far < Q.PUPIL ? (far / Q.PUPIL) * 0.56 : lerp(0.56, 1, (far - Q.PUPIL) / (Q.IRIS - Q.PUPIL));
        return { p: ball(far, a, 1), f: [0, 0, PART.eye, w] };
      },
      away
    );
  },
  /* an eye: a low dome at `at` looking along `dir` (a side of the head) */
  eye(at, dir, r) {
    if (this.rough) return;
    const d = new V3(...dir).normalize(),
      e1 = Math.abs(d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0).cross(d).normalize(),
      e2 = d.clone().cross(e1).normalize(),
      g = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4,
        up = Math.sqrt(1 - t * t * 0.92) * r * 0.5,
        row = [];
      for (let j = 0; j <= 14; j++) {
        const a = (j / 14) * TAU,
          c = Math.cos(a) * r * t,
          s = Math.sin(a) * r * t;
        row.push({
          p: [0, 1, 2].map(k => {
            const q = 'xyz'[k];
            return at[k] + e1[q] * c + e2[q] * s + d[q] * up;
          }),
          f: [0, 0, PART.eye, t],
        });
      }
      g.push(row);
    }
    this.sheet(g, p => [p[0] - at[0] + d.x * r, p[1] - at[1] + d.y * r, p[2] - at[2] + d.z * r], true);
  },
  /* a fan of skin from a root: `at` its middle, `dir` the way it points (its length), `across` half its breadth at the
     end; `cut(s)` (s −1 … 1 across): how long it is there */
  fan(at, root, dir, across, cut, part = PART.fin, n = 10, side = 1) {
    const g = [];
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * 2 - 1,
        row = [];
      for (let j = 0; j <= 3; j++) {
        const t = j / 3,
          k = cut(s) * t;
        row.push({
          p: [0, 1, 2].map(q => at[q] + root[q] * s * (1 - t) + dir[q] * k + across[q] * s * t),
          f: [0.5 - at[0], s, part, t],
        });
      }
      g.push(row);
    }
    this.sheet(g, () => [0.02, 0.1, side]);
  },

  /* ---- a body by its profile ---- */
  frame(G) {
    const u0 = (G.bill || 0) + (G.beak || G.plates || 0),
      end = G.nofan || G.whip ? 1 : 1 - G.tail * 0.86,
      H = G.h / 2,
      taper = G.whip ? 1.5 : G.long ? 0.55 : 1.15,
      ped = G.ped;
    // how broad for its height: the tail's stalk is deep and thin, the head broad
    const wide = s => lerp(1.12, 0.8, smoothstep(0.1, 0.95, s));
    // half the height at s (0 the snout … 1 the tail's root), and where its middle line runs
    const hh = s => {
        if (s < G.hx) return H * Math.pow(Math.sin((Math.PI / 2) * Math.max(0.0008, s / G.hx)), G.blunt);
        const t = (s - G.hx) / (1 - G.hx),
          low = G.nofan || G.whip ? 0.05 : ped;
        return H * (low + (1 - low) * Math.pow(Math.max(0, Math.cos((Math.PI / 2) * Math.min(1, t))), taper));
      },
      mid = s => {
        const f = 1 - hh(s) / H;
        let y = s < G.hx ? -(G.steep ? 0.5 * G.steep : 0.12) * H * f : 0;
        if (G.hump) y += H * 0.22 * Math.exp(-(((s - 0.38) / 0.16) ** 2));
        return y;
      };
    return { u0, end, hh, mid, H, wide, x: s => 0.5 - lerp(u0, end, s), at: u => clamp((u - u0) / (end - u0), 0, 1) };
  },
  body(G, B, Q) {
    const g = [];
    for (let i = 0; i <= Q.nx; i++) {
      // (closer together at the head, where it bends)
      const s = Math.pow(i / Q.nx, 1.25),
        h = B.hh(s),
        y0 = B.mid(s),
        w = h * G.w * B.wide(s),
        row = [];
      for (let j = 0; j <= Q.nr; j++) {
        const a = (j / Q.nr) * TAU,
          sn = Math.sin(a),
          cs = Math.cos(a);
        row.push({
          p: [B.x(s), y0 + h * sn, w * Math.sign(cs) * Math.pow(Math.abs(cs), 0.9)],
          // (a parrotfish's mouth is a thing of its own, `plates`: none is drawn on the skin)
          f: [Math.max(0.5 - B.x(s), G.plates ? 0.07 : 0), sn, PART.body, s],
        });
      }
      g.push(row);
    }
    this.sheet(g, p => [0.001, p[1] - B.mid(B.at(0.5 - p[0])), p[2] + 1e-9], true);
  },
  /* a fin along the body's edge from u0 to u1 (of the fish's length), h high; `up` 1 its back, −1 its belly */
  fin(B, u0, u1, h, shape, up = 1, part = PART.fin, sweep = 0.35) {
    const n = shape === 'spiny' ? 22 : 12,
      g = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        u = lerp(u0, u1, t),
        s = B.at(u),
        base = B.mid(s) + up * B.hh(s) * 0.93,
        k = {
          // a triangle leaning back; a soft low fin; spines with the skin hung between them; a ribbon; a sickle; a sail
          tri: () => Math.min(t / 0.4, Math.pow((1 - t) / 0.6, 1.15)),
          soft: () => Math.pow(Math.sin(Math.PI * clamp(t * 0.94 + 0.05, 0, 1)), 0.55),
          spiny: () => Math.min(1, t * 5 + 0.25) * (1 - 0.45 * t) * (i % 2 ? 0.72 : 1),
          long: () => Math.min(1, t * 7, (1 - t) * 9),
          sickle: () => Math.min(1, t * 7) * Math.pow(1 - t, 2.1),
          sail: () => Math.min(1, t * 9) * (1 - 0.7 * t),
        }[shape](),
        row = [];
      for (let j = 0; j <= 2; j++) {
        const q = j / 2;
        row.push({ p: [0.5 - u - sweep * h * k * q * q, base + up * h * k * q, 0], f: [u, up, part, q] });
      }
      g.push(row);
    }
    this.sheet(g, () => [0, 0, 1]);
  },
  /* a pair of fins from the flanks: at u, so high on the flank, so long, spread out from the body by `out` */
  pair(G, B, u, v, len, wide, out, drop = 0.35, part = PART.fin, cut = s => 1 - 0.3 * s * s, side = 1) {
    const s = B.at(u),
      y = B.mid(s) + B.hh(s) * v,
      z = B.hh(s) * G.w * Math.sqrt(Math.max(0.05, 1 - v * v));
    for (const d of [1, -1])
      this.fan(
        [0.5 - u, y, d * z * 0.94],
        [wide * 0.22, wide * 0.1, 0],
        [-len * Math.cos(out), -len * drop * Math.cos(out), d * len * Math.sin(out)],
        [wide * 0.35, wide, 0],
        cut,
        part,
        10,
        side
      );
  },
  tail(G, B, part) {
    if (G.nofan || G.whip) return;
    const x = B.x(1),
      r = B.hh(1) * 0.95,
      L = G.tail,
      S = G.span;
    if (G.hetero) {
      // a shark's: the backbone runs up into the long lobe
      const low = 1 - 0.5 * G.hetero;
      this.fan([x + 0.01, 0, 0], [0, r, 0], [-L, 0.02, 0], [0, S / 2, 0], q =>
        q > 0 ? 0.28 + 0.78 * Math.pow(q, 1.25) : (0.28 + 0.5 * Math.pow(-q, 1.3)) * low
      );
      return;
    }
    const f = G.round ? -0.35 : G.square ? 0.08 : G.lunate ? 0.9 : G.fork;
    this.fan(
      [x + 0.012, B.mid(1), 0],
      [0, r, 0],
      [-L, 0, 0],
      [G.moon && !G.square ? -L * 0.25 : 0, S / 2, 0],
      // (forked: short in the middle; f < 0: rounded, longest there)
      q => (f >= 0 ? 1 - f * 0.72 * (1 - Math.pow(Math.abs(q), G.moon ? 1.6 : 1.05)) : 1 + f * 0.55 * q * q),
      part,
      16
    );
  },
  /* ---- what stands on a body, by the family and by what the row says ---- */
  fins(k, G, B) {
    const F = k.fam,
      A = PART.accent,
      f = (...a) => this.fin(B, ...a),
      H = G.h;
    if (F === 'cod') {
      if (G.long) {
        f(0.28, 0.38, H * 0.42, 'tri');
        f(0.41, 0.84, H * 0.3, 'long');
        f(0.46, 0.84, H * 0.28, 'long', -1);
      } else {
        f(0.27, 0.42, H * 0.5, 'tri');
        f(0.44, 0.64, H * 0.36, 'soft', 1, PART.fin, 0.6);
        f(0.67, 0.83, H * 0.3, 'soft', 1, PART.fin, 0.6);
        f(0.46, 0.66, H * 0.34, 'soft', -1, PART.fin, 0.6);
        f(0.69, 0.83, H * 0.28, 'soft', -1, PART.fin, 0.6);
      }
      this.pair(G, B, 0.27, -0.05, 0.12, 0.028, 0.35);
      this.pair(G, B, 0.2, -0.85, 0.07, 0.014, 0.3, 0.7);
    } else if (F === 'herring') {
      const d = G.back ? 0.66 : G.under ? 0.45 : 0.43;
      f(d, d + 0.12, H * 0.5, 'tri');
      f(G.under ? 0.56 : 0.7, 0.82, H * (G.under ? 0.28 : 0.2), 'tri', -1);
      if (G.wings) this.pair(G, B, 0.24, 0.3, G.wings, 0.1, 0.75, 0.05);
      else this.pair(G, B, 0.24, -0.6, 0.11, 0.018, 0.25, 0.4);
      this.pair(G, B, 0.5, -0.92, 0.06, 0.012, 0.25, 0.6);
    } else if (F === 'tuna') {
      if (G.trout) {
        f(0.42, 0.55, H * 0.5, 'tri');
        f(0.74, 0.78, H * 0.2, 'soft', 1, PART.fin, 1);
        f(0.68, 0.78, H * 0.42, 'tri', -1);
      } else if (G.sail && !G.high) {
        f(0.12, 0.86, G.sail, 'sail', 1, A, 0.3);
        f(0.5, 0.86, G.sail * 0.5, 'long', -1);
      } else if (G.high) {
        f(G.bill + 0.1, G.bill + 0.26, G.high, 'sickle', 1, PART.fin, 0.7);
        if (G.sail) f(G.bill + 0.2, 0.78, G.sail, 'long', 1);
        f(0.8, 0.84, 0.03, 'tri');
        f(0.64, 0.74, 0.07, 'sickle', -1, PART.fin, 0.8);
      } else if (G.long) {
        f(0.3, 0.42, H * 0.5, 'tri');
        f(0.44, 0.84, H * 0.3, 'sail');
        f(0.48, 0.84, H * 0.26, 'sail', -1);
      } else {
        const y = G.finlets === 2 ? A : PART.fin;
        f(0.29, 0.48, H * 0.44, 'sickle', 1, PART.fin, 0.5);
        f(0.52, 0.6, G.scythe ? 0.17 : H * 0.4, 'sickle', 1, y, 0.9);
        f(0.56, 0.64, G.scythe ? 0.17 : H * 0.4, 'sickle', -1, y, 0.9);
        // the finlets behind them
        for (let i = 0; i < 7; i++) {
          const u = 0.64 + i * 0.033;
          f(u, u + 0.02, H * 0.085, 'tri', 1, y, 1.2);
          f(u + 0.012, u + 0.032, H * 0.085, 'tri', -1, y, 1.2);
        }
      }
      this.pair(G, B, (G.bill || 0) + 0.27, -0.1, G.bill ? 0.15 : 0.16, 0.016, 0.22, 0.28);
    } else if (F === 'perch' && G.mola) {
      // a head with two oars
      f(0.66, 0.84, 0.36, 'tri', 1, PART.fin, 0.25);
      f(0.66, 0.84, 0.36, 'tri', -1, PART.fin, 0.25);
      this.pair(G, B, 0.42, 0, 0.1, 0.05, 0.3, 0);
    } else if (F === 'perch' && G.lobes) {
      // fins on stalks, as four legs, and a tail of three parts
      f(0.32, 0.43, H * 0.5, 'spiny');
      f(0.56, 0.68, H * 0.5, 'soft', 1, PART.fin, 1.1);
      f(0.6, 0.72, H * 0.5, 'soft', -1, PART.fin, 1.1);
      this.pair(G, B, 0.26, -0.45, 0.17, 0.04, 0.6, 0.9);
      this.pair(G, B, 0.48, -0.85, 0.15, 0.035, 0.5, 1);
      f(0.74, 0.93, H * 0.42, 'soft');
      f(0.74, 0.93, H * 0.42, 'soft', -1);
    } else if (F === 'perch') {
      const a = G.blunt < 0.5 ? 0.24 : 0.28;
      if (G.trigger) {
        f(0.28, 0.4, H * 0.3, 'spiny');
        f(0.54, 0.8, 0.14, 'sickle', 1, A, 0.9);
        f(0.56, 0.8, 0.12, 'sickle', -1, A, 0.9);
      } else if (G.spines) {
        f(0.26, 0.52, G.spines, 'spiny', 1, PART.fin, 0.55);
        f(0.54, 0.82, H * 0.14, 'long');
        f(0.5, 0.82, H * 0.14, 'long', -1);
      } else if (G.two) {
        f(0.28, 0.44, H * 0.5, 'spiny');
        f(0.52, 0.68, H * 0.42, 'sail');
        f(0.58, 0.7, H * 0.4, 'sail', -1);
      } else if (G.short) {
        f(0.36, 0.64, H * 0.34, 'soft');
        f(0.58, 0.72, H * 0.28, 'soft', -1);
      } else {
        const h = H * (G.low ? 0.2 : G.hump ? 0.16 : 0.34);
        f(a, 0.56, h, G.low || G.hump ? 'long' : 'spiny', 1, k.pat === 'scales' ? A : PART.fin);
        f(0.56, 0.78, h * 0.95, 'soft', 1, k.pat === 'scales' ? A : PART.fin, 0.8);
        f(0.58, 0.75, h * 0.95, 'soft', -1, k.pat === 'scales' ? A : PART.fin, 0.8);
      }
      if (G.wings) this.pair(G, B, 0.24, -0.25, G.wings, 0.075, 0.95, 0.3, A);
      else this.pair(G, B, 0.3, -0.2, G.pecround ? 0.13 : 0.16, G.pecround ? 0.06 : 0.03, 0.4, 0.45);
      if (!G.trigger) this.pair(G, B, 0.32, -0.9, G.spines ? 0.2 : 0.12, 0.022, 0.25, 0.75);
    } else if (F === 'flat') {
      // the fins go all round it
      f(0.08, 0.85, H * 0.17, 'soft', 1, PART.fin, 0.5);
      f(0.22, 0.85, H * 0.17, 'soft', -1, PART.fin, 0.5);
      this.pair(G, B, 0.215, -0.14, 0.1, 0.022, 0.3, 0.12, PART.fin, s => 1 - 0.45 * s * s, -1);
    } else if (F === 'eel') {
      const h = G.fin || 0.032;
      if (G.two) {
        f(0.4, 0.48, 0.055, 'tri');
        f(0.68, 0.77, 0.06, 'tri');
        f(0.68, 0.77, 0.06, 'tri', -1);
      } else if (G.back) {
        f(0.72, 0.84, 0.045, 'tri');
        f(0.7, 0.84, 0.045, 'tri', -1);
      } else if (G.whip) {
        f(0.17, 0.25, G.high, 'tri');
        f(0.34, 0.98, 0.016, 'long');
        f(0.26, 0.98, 0.028, 'long', -1);
      } else {
        const y = G.redfin ? A : PART.fin;
        f(G.crest ? 0.06 : 0.16, 0.985, h, 'long', 1, y, 0.2);
        if (!G.redfin) f(0.42, 0.985, h * 0.85, 'long', -1, y, 0.2);
        if (G.crest) f(0.025, 0.085, G.crest, 'spiny', 1, A, 0.75);
      }
      if (!G.nopec) this.pair(G, B, (G.beak || 0) + 0.15, -0.1, 0.06, 0.016, 0.45, 0.2);
      if (G.oars) {
        // two long rays, each ending in a blade
        for (const z of [1, -1]) {
          const x = 0.5 - 0.12;
          this.rod(
            [
              [x, -0.03, z * 0.008],
              [x - 0.1, -0.16, z * 0.05],
              [x - 0.24, -0.22, z * 0.07],
            ],
            () => 0.0028,
            A
          );
          this.fan([x - 0.24, -0.22, z * 0.07], [0, 0.003, 0], [-0.04, -0.008, 0], [0, 0.012, 0], () => 1, A, 4);
        }
      }
    } else if (F === 'shark') {
      const x = G.dx || 0.43;
      if (G.d1) f(x - 0.06, x + 0.05, G.d1 ?? 0.1, 'tri', 1, PART.fin, 0.75);
      if (G.d1 === undefined) f(x - 0.06, x + 0.05, 0.1, 'tri', 1, PART.fin, 0.75);
      f((G.dx || 0.7) - 0.02, (G.dx || 0.7) + 0.05, G.d2 || 0.035, 'tri', 1, PART.fin, 0.9);
      if (!G.noanal) f(0.7, 0.77, 0.035, 'tri', -1, PART.fin, 0.9);
      this.pair(G, B, 0.27, -0.55, G.pec || 0.17, 0.018, 0.75, 0.35, PART.fin, s => 0.8 + 0.2 * s);
      this.pair(G, B, 0.58, -0.8, 0.06, 0.016, 0.5, 0.5);
    }
  },
  /* ---- heads: eyes, beards, bills ---- */
  head(k, G, B) {
    const H = B.H,
      F = k.fam,
      se = F === 'eel' ? 0.045 : F === 'shark' ? 0.075 : G.hx * (G.blunt < 0.5 ? 0.3 : 0.36),
      y = B.mid(se) + B.hh(se) * (G.low ? 0.5 : 0.32),
      zw = B.hh(se) * G.w * 1.12;
    if (F === 'flat') {
      // both on the one side, as a flatfish has them (−Z: the one a portrait shows): close together over the mouth, a
      // ridge between them, the upper one a little further back
      const r = G.eye * 1.05,
        x0 = 0.5 - G.eyes,
        y0 = B.mid(B.at(G.eyes)) + B.hh(B.at(G.eyes)) * 0.24,
        // (the skin as `body` writes it)
        on = (x, y) => {
          const s = B.at(0.5 - x),
            v = clamp((y - B.mid(s)) / B.hh(s), -1, 1);
          return [B.hh(s) * G.w * B.wide(s) * Math.pow(1 - v * v, 0.45), v, B.mid(s) + B.hh(s) * v];
        };
      // (the upper one looks up and forward, the lower one down)
      this.lidded([x0 - r * 0.75, y0 + r * 1.45], [0.2, 0.16, -1], r, on);
      this.lidded([x0 + r * 0.75, y0 - r * 1.45], [0.35, -0.38, -1], r, on);
    } else if (G.hammer) {
      const x = B.x(0.05),
        g = [];
      for (let i = 0; i <= 18; i++) {
        const t = (i / 18) * 2 - 1,
          c = 0.034 * (1 - 0.35 * t * t) + 0.004 * Math.cos(t * 12),
          back = -0.045 * t * t,
          row = [];
        for (let j = 0; j <= 10; j++) {
          const a = (j / 10) * TAU,
            e = Math.abs(t) > 0.999 ? 0.2 : 1;
          row.push({
            p: [x + back + Math.cos(a) * c * e, 0.004 + Math.sin(a) * 0.014 * e, t * G.hammer],
            f: [0.06, Math.sin(a), PART.body, 0.05],
          });
        }
        g.push(row);
      }
      this.sheet(g, p => [p[0] - x + 0.045 * (p[2] / G.hammer) ** 2, p[1] - 0.004, p[2] * 0.02], true);
      for (const d of [1, -1]) this.eye([x - 0.04, 0.005, d * G.hammer], [0.15, 0, d], 0.015);
    } else for (const d of [1, -1]) this.eye([B.x(se), y, d * zw * 0.86], [0.12, 0.12, d], G.eye);
    const tip = B.x(0);
    if (G.barb) {
      const x = B.x(0.05),
        yb = B.mid(0.05) - B.hh(0.05) * 0.8,
        l = 0.035 * G.barb;
      for (const d of G.barb > 1.2 ? [1, -1] : [0])
        this.rod(
          [
            [x, yb, d * 0.012],
            [x - l * 0.4, yb - l * 0.8, d * 0.016],
            [x - l, yb - l * 1.2, d * 0.018],
          ],
          t => 0.0035 * (1 - 0.8 * t),
          PART.fin
        );
    }
    if (G.bill)
      this.rod(
        [
          [tip - 0.05, B.mid(0.04) + H * 0.2, 0],
          [tip + G.bill * 0.5, B.mid(0) + 0.002, 0],
          [0.5, B.mid(0) - 0.002, 0],
        ],
        t => lerp(0.026, 0.0035, Math.pow(t, 0.7)),
        PART.body,
        10
      );
    if (G.beak)
      for (const d of [1, -1])
        this.rod(
          [
            [tip - 0.03, B.mid(0.03) + d * 0.006, 0],
            [tip + G.beak * (d > 0 ? 0.9 : 1), B.mid(0) + d * 0.003, 0],
          ],
          t => lerp(0.0095, 0.002, t),
          PART.body
        );
    if (G.plates) this.plates(G, B);
    if (G.frill)
      // the gills' edges, six frills of them
      for (let i = 0; i < 5; i++) {
        const s = B.at(0.11 + i * 0.018);
        for (const d of [1, -1])
          this.fan(
            [B.x(s), B.mid(s) - B.hh(s) * 0.1, d * B.hh(s) * G.w * 1.02],
            [0, B.hh(s) * 0.85, 0],
            [-0.016, 0, d * 0.012],
            [0, B.hh(s) * 0.95, 0],
            q => 0.85 + 0.15 * Math.cos(q * 22),
            PART.accent,
            16
          );
      }
  },

  /* a parrotfish's mouth: its teeth, grown together into two plates, show as a pale edge from under thick lips of skin,
     a little open between them; all of it runs out at the corners. S: how far back on the head the lips begin; in
     lengths of the fish: how far the upper jaw stands out over the lower, the gap at the front; in radians up from the
     edge: where the lip begins, how far under it the tooth goes; how much of the lip's size the tooth is; how straight
     the lip runs up to the head (0 a ball's bulge, 1 a slope: the forehead goes on in it) */
  PLATE: { S: 0.034, OVER: 0.005, GAP: 0.0045, LIP: 0.3, UNDER: 0.6, TOOTH: 0.94, SLOPE: 0.85 },
  plates(G, B) {
    const Q = this.PLATE,
      xc = B.x(Q.S),
      ym = B.mid(0),
      wz = B.hh(Q.S) * G.w * B.wide(Q.S),
      n = 28,
      // a place on a jaw (`d` 1 the upper, −1 the lower): `a` round the mouth (0 the front, ±π/2 its corners), `h` up
      // from its edge to the head
      at = (d, a, h, k) => {
        const l = (0.5 - xc - (d < 0 ? Q.OVER : 0)) * k,
          c = Math.max(0, Math.cos(a)),
          top = d * (B.mid(Q.S) - ym) + B.hh(Q.S),
          up = lerp(Math.sin(h), h / (Math.PI / 2), Q.SLOPE);
        return [
          xc + l * c * Math.cos(h),
          ym + d * (Q.GAP * c + (top - Q.GAP) * Math.sqrt(c) * up),
          wz * Math.sin(a) * lerp(1, 0.72, up * c) * k,
        ];
      },
      // (skin: as high on the flank as the head is there; not so near the snout that the shader draws a mouth on it)
      skin = p => [0.07, clamp((p[1] - B.mid(Q.S)) / B.hh(Q.S), -1, 1), PART.body, 0],
      jaw = (d, hs, f) => {
        const g = [];
        for (let i = 0; i <= n; i++)
          g.push(
            hs.map(([h, k]) => {
              const p = at(d, (i / n - 0.5) * Math.PI, h, k);
              return { p, f: f(p) };
            })
          );
        this.sheet(g, p => [p[0] - xc + 0.001, p[1] - ym, p[2]]);
      };
    for (const d of [1, -1]) {
      jaw(
        d,
        [0, 0.2, 0.4, 0.6, 0.8, 1].map(t => [t * Q.UNDER, Q.TOOTH]),
        () => [0, 0, PART.light, 0]
      );
      // (its edge turned in to the tooth)
      jaw(d, [[Q.LIP, Q.TOOTH], ...[0.04, 0.15, 0.35, 0.6, 0.8, 1].map(t => [lerp(Q.LIP, Math.PI / 2, t), 1])], skin);
    }
    // the dark of the mouth, a little way in
    const g = [];
    for (let i = 0; i <= n; i++)
      g.push(
        [1, -1].map(d => {
          const p = at(d, (i / n - 0.5) * Math.PI, 0, Q.TOOTH);
          return { p: [lerp(xc, p[0], 0.86), p[1] + d * 0.002, p[2] * 0.96], f: [0, 0, PART.dark, 0] };
        })
      );
    this.sheet(g, () => [1, 0, 0]);
  },

  /* ---- a ray: a disc, a tail, its eyes on top ---- */
  ray(k, G, Q) {
    const n = Q.nx,
      m = Q.nr,
      L = 0.62, // the disc's length
      half = t => {
        const a = 0.46,
          e =
            t < a
              ? Math.pow(Math.sin((Math.PI / 2) * (t / a)), G.wing ? 1.5 : 0.85)
              : Math.pow(Math.max(0, 1 - Math.pow((t - a) / (1 - a), G.wing ? 0.75 : 1.7)), G.wing ? 1.3 : 0.75);
        return (G.span / 2) * L * (G.fat ? Math.pow(e, 0.7) * lerp(1, 0.55, t) : e);
      },
      thick = (t, q) =>
        0.062 * G.thick * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.62)), 0.7) * Math.pow(1 - q * q, 1.35);
    for (const up of [1, -1]) {
      const g = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          row = [];
        for (let j = 0; j <= m; j++) {
          const q = (j / m) * 2 - 1,
            // (a pointed wing's tip is swept back)
            x = 0.5 - t * L - (G.wing ? 0.1 * Math.pow(Math.abs(q), 2.4) * Math.sin(Math.PI * t) : 0);
          row.push({
            p: [x, up * thick(t, q) * (up > 0 ? 1 : 0.35) + (G.wing ? 0.05 * q * q : 0), q * half(t)],
            f: [t * 0.6, up * (1 - 0.4 * Math.abs(q)), PART.body, Math.abs(q)],
          });
        }
        g.push(row);
      }
      this.sheet(g, () => [0, up, 0]);
    }
    // the snout: a point before the disc, or a duck's bill
    if (G.nose > 0.05 || G.snout) {
      const l = G.snout ? 0.07 : G.nose * 0.35;
      this.rod(
        [
          [0.47, 0.012, 0],
          [0.5 + l * 0.6, 0.006, 0],
          [0.5 + l, 0.002, 0],
        ],
        t => lerp(G.snout ? 0.05 : 0.034, G.snout ? 0.02 : 0.004, t),
        PART.body,
        10
      );
    }
    const x1 = 0.5 - L,
      tl = G.tail * L;
    this.rod(
      [0, 0.25, 0.5, 0.75, 1].map(t => [x1 + 0.06 - t * (tl + 0.06), 0.012 + 0.02 * Math.sin(t * 2.4), 0]),
      t => lerp((G.fat ? 0.085 : 0.02) * (G.wing ? 0.7 : 1), 0.002, Math.pow(t, 0.7)),
      PART.body,
      8
    );
    if (G.fat) {
      this.fan([x1 - tl + 0.03, 0.025, 0], [0, 0.01, 0.0], [-0.09, 0, 0], [0, 0.06, 0.02], q => 1 - 0.3 * q * q);
      for (const d of [1, -1])
        this.fan([0.12, 0.0, d * 0.13], [0.03, 0, 0], [-0.05, 0, d * 0.1], [0.07, 0, 0], q => 1 - 0.3 * q * q);
    } else if (!G.wing)
      for (const u of [0.72, 0.86])
        this.fan([x1 - tl * u, 0.022, 0], [0.018, 0, 0], [-0.02, 0.035, 0], [0.012, 0, 0], () => 1, PART.fin, 4);
    for (const d of [1, -1])
      this.eye([G.fat ? 0.4 : 0.37, thick(0.2, 0.15) * 0.96, d * (G.fat ? 0.045 : 0.05)], [0.2, 1, d * 0.5], G.eye);
    if (G.thorns)
      for (let i = 0; i < 13; i++) {
        const x = 0.26 - i * 0.05,
          t = (0.5 - x) / L,
          y = t < 1 ? thick(t, 0) : 0.028;
        this.rod(
          [
            [x, y - 0.004, 0],
            [x - 0.014, y + 0.018, 0],
          ],
          q => 0.006 * (1 - q) + 0.0006,
          PART.light,
          5
        );
      }
    if (G.lure) {
      // its rod and the bait it fishes with; the mouth, wide open in front
      this.rod(
        [
          [0.44, thick(0.1, 0), 0],
          [0.47, 0.16, 0],
          [0.54, 0.2, 0.01],
          [0.6, 0.17, 0.015],
        ],
        () => 0.0035,
        PART.fin
      );
      this.fan(
        [0.6, 0.17, 0.015],
        [0, 0.004, 0],
        [0.04, -0.02, 0.01],
        [0, 0.016, 0.012],
        q => 1 - 0.4 * q * q,
        PART.light,
        5
      );
      const g = [];
      for (let i = 0; i <= 14; i++) {
        const a = ((i / 14) * 2 - 1) * 1.25,
          row = [];
        for (let j = 0; j <= 2; j++)
          row.push({
            p: [0.415 + Math.cos(a) * 0.095, 0.02 + 0.024 * (j - 1) * Math.cos(a), Math.sin(a) * 0.13],
            f: [0, 0, PART.dark, j / 2],
          });
        g.push(row);
      }
      this.sheet(g, () => [1, 0.3, 0]);
    }
  },
  /* ---- a squid: the mantle behind (−X), the head, the arms before it ---- */
  squid(k, G, Q) {
    const R = G.h / 2,
      x1 = 0.5 - G.arms, // where the arms begin
      x0 = -0.5,
      neck = x1 - 0.1,
      g = [];
    for (let i = 0; i <= Q.nx; i++) {
      const t = i / Q.nx,
        x = lerp(x0, x1, t),
        tn = (neck - x0) / (x1 - x0),
        r =
          t < tn
            ? R *
              Math.pow(
                Math.sin((Math.PI / 2) * Math.min(1, (t / tn) * 1.35 + 0.004)),
                k.id === 'cuttlefish' ? 0.5 : 0.8
              )
            : R * (0.62 + 0.14 * Math.sin(((t - tn) / (1 - tn)) * Math.PI)),
        row = [];
      for (let j = 0; j <= Q.nr; j++) {
        const a = (j / Q.nr) * TAU;
        row.push({
          p: [x, Math.sin(a) * r * 0.86, Math.cos(a) * r],
          f: [0.5 - x, Math.sin(a), PART.body, t],
        });
      }
      g.push(row);
    }
    this.sheet(g, p => [0, p[1], p[2] + 1e-9], true);
    // the fins: a diamond at the mantle's end, or a fringe all along it
    for (const d of [1, -1]) {
      const l = (neck - x0) * G.fins,
        rows = [];
      const n = this.rough ? 5 : 14,
        m = this.rough ? 1 : 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          x = x0 + 0.01 + t * l,
          out = G.fins === 1 ? Math.min(1, t * 5, (1 - t) * 9) : Math.sin(Math.PI * Math.pow(t, 0.8)),
          r = R * Math.min(1, 0.25 + t * 1.2),
          row = [];
        for (let j = 0; j <= m; j++) {
          const q = j / m;
          row.push({
            p: [x, 0.012 * Math.sin(q * 2 + i * 0.9) * q, d * (r * 0.8 + (G.finw * out + r * 0.15) * q)],
            f: [0.5 - x, 0.2, PART.fin, q],
          });
        }
        rows.push(row);
      }
      this.sheet(rows, () => [0, 1, 0]);
    }
    for (const d of [1, -1]) this.eye([x1 - 0.045, 0.012, d * R * 0.66], [0.1, 0.1, d], G.eye * (G.whips ? 0.7 : 1));
    // eight arms, and two longer ones with a club at the end
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU,
        sp = 0.16 + 0.07 * Math.sin(i * 2.4),
        l = G.arms * (0.72 + 0.2 * Math.sin(i * 1.7));
      this.rod(
        (this.rough ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map(t => [
          x1 - 0.02 + l * t,
          Math.sin(a) * (R * 0.4 + l * sp * Math.sin(t * 2.3)) + 0.012 * Math.sin(t * 7 + i),
          Math.cos(a) * (R * 0.4 + l * sp * Math.sin(t * 2.3)),
        ]),
        t => R * 0.24 * (1 - 0.88 * t),
        PART.body
      );
    }
    for (const d of [1, -1]) {
      const l = G.arms * (G.whips ? 1.75 : 1.12),
        pts = [0, 0.2, 0.4, 0.6, 0.8, 0.9, 1].map(t => [
          x1 - 0.02 + l * t,
          (G.whips ? 0.05 : 0.02) * Math.sin(t * 6 + d),
          d * (R * 0.25 + 0.06 * Math.sin(t * 2.6)),
        ]);
      this.rod(pts, t => (t > 0.78 && t < 0.99 ? R * 0.2 : R * 0.09), PART.body);
    }
  },

  /* ---- the whole fish ---- */
  write(kind, Q) {
    const G = this.shape(kind);
    this.rough = Q === this.LOW;
    this.open();
    if (kind.fam === 'ray') this.ray(kind, G, Q);
    else if (kind.fam === 'squid') this.squid(kind, G, Q);
    else {
      const B = this.frame(G);
      this.body(G, B, Q);
      if (Q === this.HIGH) {
        this.fins(kind, G, B);
        this.head(kind, G, B);
      } else {
        // (on the deck: a back fin and a belly fin are enough)
        this.fin(B, 0.34, 0.6, G.h * 0.3, 'soft');
        if (kind.fam === 'flat') this.fin(B, 0.3, 0.8, G.h * 0.14, 'soft', -1);
      }
      this.tail(G, B, kind.g.redfin ? PART.accent : kind.g.finlets === 2 ? PART.fin : PART.fin);
    }
  },
  /* a species' mesh geometry, for the atlas: made when it is looked at, disposed by whoever asked for it */
  build(kind) {
    this.write(kind, this.HIGH);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('fish', new THREE.Float32BufferAttribute(this.F, 4));
    g.setIndex(this.I);
    g.computeBoundingBox();
    this.P = this.N = this.F = this.I = null;
    return g;
  },
  /* a family's fish as it lies on the deck: few triangles, in the kit's terms (grey: the instance gives its colour) */
  low(fam) {
    const kind = { id: '', fam, g: {}, pat: 'plain' };
    this.write(kind, this.LOW);
    const g = new THREE.BufferGeometry(),
      n = this.P.length / 3,
      C = new Float32Array(n * 3),
      K = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const v = this.F[i * 4 + 1],
        part = this.F[i * 4 + 2],
        s = part === PART.eye ? 0.02 : part ? 0.6 : lerp(1.15, 0.5, smoothstep(-0.25, 0.75, fam === 'flat' ? 0.15 : v));
      C.fill(s, i * 3, i * 3 + 3);
      K[i * 4] = KIND.paint;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setAttribute('kit', new THREE.BufferAttribute(K, 4));
    g.setIndex(this.I);
    this.P = this.N = this.F = this.I = null;
    return g;
  },

  /* ---- the material: one for every species; a species is its uniforms (`dress`) ---- */
  uniforms() {
    const { uniform } = THREE.TSL,
      col = () => uniform(new THREE.Color());
    return {
      back: col(),
      belly: col(),
      accent: col(),
      pat: uniform(0),
      mode: uniform(0), // 0 a fish, 1 a ray (its pattern is seen from above), 2 a squid
      gills: uniform(0),
      wet: uniform(1), // how it shines
      legend: uniform(0), // a legend shines a little by itself
      size: uniform(0.2), // its height: a pattern's marks go by it
      t: uniform(0), // s: it swims
      swim: uniform(0), // how hard
    };
  },
  dress(U, k) {
    const G = this.shape(k);
    U.back.value.setHex(k.back);
    U.belly.value.setHex(k.belly);
    U.accent.value.setHex(k.accent);
    U.pat.value = this.PATS.indexOf(k.pat);
    U.mode.value = k.fam === 'ray' ? 1 : k.fam === 'squid' ? 2 : 0;
    U.gills.value = k.fam === 'shark' && !G.frill ? 1 : 0;
    // (a flatfish is dull, and lies with its broad side to the lamp: it was all one highlight)
    U.wet.value = k.fam === 'flat' ? 0.04 : 1;
    U.legend.value = k.rare === 'l' ? 1 : 0;
    U.size.value = G.h || 0.5;
    U.swim.value =
      k.fam === 'eel' ? 0.05 : k.fam === 'flat' ? 0.012 : k.fam === 'squid' ? 0.008 : G.mola ? 0.004 : 0.022;
  },
  /* lit by itself (a lamp over the fish, the room's light, a shine): it is drawn off the scene, for the pictures of the
     atlas, and gives its colour as the screen takes it */
  material(U) {
    const T3 = THREE.TSL,
      {
        Fn,
        attribute,
        varying,
        positionLocal,
        positionGeometry,
        normalLocal,
        normalWorld,
        positionWorld,
        cameraPosition,
        faceDirection,
        texture,
        vec2,
        vec3,
        vec4,
        float,
        mix,
        max,
        min,
        abs,
        sin,
        fract,
        floor,
        step,
        pow,
        dot,
        length,
        normalize,
        smoothstep: ss,
      } = T3,
      one = x => float(1).sub(x),
      F = varying(attribute('fish', 'vec4'), 'vFish'),
      L = varying(positionGeometry, 'vFishAt'),
      part = floor(F.z.add(0.5)),
      is = n => one(step(0.5, abs(part.sub(n)))),
      pt = name => one(step(0.5, abs(U.pat.sub(this.PATS.indexOf(name)))));
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false });
    // it swims: a wave runs down the body, next to nothing at the head; a ray beats its wings
    m.positionNode = Fn(() => {
      const u = attribute('fish', 'vec4').x,
        p = positionLocal.toVar(),
        w = sin(u.mul(6).sub(U.t.mul(5)))
          .mul(U.swim)
          .mul(u.mul(u).add(0.06)),
        ray = step(0.5, U.mode).mul(one(step(1.5, U.mode)));
      p.z.addAssign(w.mul(one(ray)).mul(1.5));
      p.y.addAssign(
        sin(U.t.mul(2.4).sub(u.mul(2)))
          .mul(p.z.mul(p.z))
          .mul(0.45)
          .mul(ray)
      );
      return p;
    })();
    m.colorNode = Fn(() => {
      const u = F.x,
        v = F.y,
        ray = step(0.5, U.mode).mul(one(step(1.5, U.mode))),
        // the place on the skin, flat: from the side, or (a ray) from above
        q = mix(L.xy, L.xz, ray),
        n1 = texture(TEX.noise, q.mul(2.3).add(0.13)).r,
        n2 = texture(TEX.noise, q.mul(7.1).add(0.37)).g,
        n3 = texture(TEX.noise, q.mul(19)).b,
        // dark above, light below; its edge wanders
        up = mix(ss(-0.42, 0.45, v.add(n1.sub(0.5).mul(0.25))), ss(-0.1, 0.1, v), ray),
        c = mix(U.belly, U.back, up).toVar(),
        ac = U.accent,
        // spots in a grid of so many to the length, each its own size: 1 in the middle of one
        dots = (n, lo, hi) => {
          const g = q.mul(n),
            id = floor(g),
            h = fract(sin(dot(id, vec2(127.1, 311.7))).mul(43758.5453)),
            off = vec2(h, fract(h.mul(57.31)))
              .sub(0.5)
              .mul(0.5),
            d = length(fract(g).sub(0.5).sub(off));
          return one(ss(h.mul(hi - lo).add(lo), h.mul(hi - lo).add(lo + 0.08), d));
        },
        line = (at, w) => one(ss(w, w * 2, abs(v.sub(at)))),
        over = (k, col, a) => c.assign(mix(c, col, k.mul(a)));
      c.mulAssign(n2.mul(0.22).add(0.89));
      over(
        pt('spots')
          .mul(ss(0.55, 0.72, n2.mul(0.6).add(n3.mul(0.5))))
          .mul(ss(-0.25, 0.1, v)),
        ac,
        0.75
      );
      over(
        pt('waves')
          .mul(
            ss(
              0.1,
              0.5,
              sin(
                L.x
                  .mul(92)
                  .add(sin(L.y.mul(75)).mul(1.7))
                  .add(n1.mul(3))
              )
            )
          )
          .mul(ss(0.12, 0.3, v)),
        ac,
        0.9
      );
      over(
        pt('bars')
          .mul(ss(0.15, 0.6, sin(L.x.mul(46).add(n1.mul(5)))))
          .mul(ss(-0.35, 0.2, v)),
        ac,
        0.7
      );
      // a thumb's mark behind the gills, a thin dark line along the flank
      over(pt('thumb').mul(one(ss(0.1, 0.17, length(vec2(u.sub(0.31).div(U.size), v.sub(0.12).mul(0.5)))))), ac, 0.85);
      over(
        max(pt('thumb').mul(0.7), pt('line'))
          .mul(line(0.1, 0.035))
          .mul(ss(0.17, 0.2, u)),
        ac,
        0.75
      );
      over(max(pt('silver'), pt('band')).mul(one(ss(0.1, 0.35, abs(v.sub(0.12))))), ac, 0.55);
      over(
        pt('specks')
          .mul(dots(46, 0.02, 0.2))
          .mul(ss(-0.5, 0.0, v)),
        ac,
        0.8
      );
      over(
        pt('dots')
          .mul(dots(15, 0.04, 0.2))
          .mul(ss(-0.95, -0.4, v)),
        ac,
        0.95
      );
      over(pt('marble').mul(ss(0.42, 0.62, n1.mul(0.6).add(n2.mul(0.45)))), ac, 0.6);
      over(pt('blotch').mul(ss(0.62, 0.7, n1.mul(0.55).add(n2.mul(0.5)))), ac, 0.8);
      const spot = length(vec2(u.sub(0.46).div(U.size), v.mul(0.5)));
      over(pt('eyespot').mul(one(ss(0.2, 0.24, spot))), vec3(0.75, 0.68, 0.4), 0.8);
      over(pt('eyespot').mul(one(ss(0.15, 0.19, spot))), ac, 0.95);
      over(
        pt('brow')
          .mul(one(ss(0.012, 0.03, abs(u.sub(0.085)))))
          .mul(ss(0.25, 0.5, v)),
        ac,
        0.95
      );
      over(
        pt('brow').mul(one(ss(0.13, 0.24, length(vec2(u.sub(0.27).div(U.size), v.sub(0.35).mul(0.5)))))),
        vec3(0.08),
        0.7
      );
      over(
        pt('bellylines')
          .mul(ss(0.35, 0.7, sin(v.mul(26))))
          .mul(ss(-0.12, -0.25, v))
          .mul(ss(0.22, 0.3, u)),
        ac,
        0.85
      );
      over(
        pt('scutes')
          .mul(line(0.05, 0.05))
          .mul(ss(-0.2, 0.2, sin(u.mul(330)))),
        ac,
        0.8
      );
      over(pt('knobs').mul(dots(20, 0.1, 0.26)), ac, 0.6);
      over(
        pt('sidebars')
          .mul(ss(0.3, 0.6, sin(L.x.mul(60))))
          .mul(one(ss(0.35, 0.6, abs(v.sub(0.35))))),
        ac,
        0.5
      );
      over(
        pt('scales').mul(
          ss(
            0.35,
            0.48,
            max(abs(fract(L.x.mul(24).add(L.y.mul(24))).sub(0.5)), abs(fract(L.x.mul(24).sub(L.y.mul(24))).sub(0.5)))
          )
        ),
        ac,
        0.55
      );
      over(
        pt('facelines')
          .mul(ss(0.5, 0.8, sin(L.y.mul(46).add(L.x.mul(28)))))
          .mul(one(ss(0.2, 0.34, u))),
        ac,
        0.95
      );
      // (a ring: light round a dark middle)
      const g2 = q.mul(15),
        dr = length(fract(g2).sub(0.5));
      over(
        pt('rings')
          .mul(up)
          .mul(one(ss(0.04, 0.1, abs(dr.sub(0.26))))),
        ac,
        0.95
      );

      // the gills' edge, the mouth; a shark's five slits
      const plain = one(step(0.5, U.mode)),
        gill = one(ss(0.0, 0.006, abs(u.sub(one(v.mul(v)).mul(0.035).add(0.175))))).mul(one(ss(0.6, 0.85, abs(v)))),
        mouth = one(ss(0.03, 0.09, abs(v.add(0.3).add(u.mul(1.2))))).mul(one(ss(0.045, 0.065, u))),
        slit = one(ss(0.0012, 0.0034, abs(fract(u.sub(0.19).div(0.017)).sub(0.5).mul(0.017))))
          .mul(step(0.19, u))
          .mul(step(u, 0.275))
          .mul(one(ss(0.3, 0.45, abs(v.add(0.05)))));
      c.mulAssign(one(gill.mul(plain).mul(one(U.gills)).mul(0.5)));
      c.mulAssign(one(mouth.mul(plain).mul(0.65)));
      c.mulAssign(one(slit.mul(U.gills).mul(0.6)));

      // fins: the back's colour thinning out, with their rays; some wear the pattern's
      const rays = ss(0.2, 0.9, sin(u.mul(420).add(v.mul(34)))).mul(0.16),
        finC = mix(U.back, U.belly, F.w.mul(0.35).add(0.12)).mul(one(rays).mul(0.95));
      c.assign(mix(c, finC, is(PART.fin)));
      c.assign(mix(c, ac.mul(one(rays)), is(PART.accent)));
      c.assign(mix(c, vec3(0.02, 0.012, 0.012), is(PART.dark)));
      c.assign(mix(c, vec3(0.86, 0.8, 0.64), is(PART.light)));

      // the light on it: a lamp above and before it, the sea's blue from below, a wet shine, an edge of light
      const V = normalize(cameraPosition.sub(positionWorld)),
        N0 = normalize(normalWorld.mul(faceDirection)),
        N = mix(N0, normalize(N0.add(V)), max(is(PART.fin), is(PART.accent)).mul(0.5)),
        Ld = normalize(vec3(0.35, 0.85, 0.6)),
        dif = dot(N, Ld).mul(0.5).add(0.5),
        H = normalize(Ld.add(V)),
        wet = mix(float(0.35), float(0.9), max(pt('silver'), pt('waves'))),
        spec = pow(max(dot(N, H), 0), 38)
          .mul(wet)
          .mul(U.wet),
        rim = pow(one(max(dot(N, V), 0)), 3);
      const lit = c
        .mul(dif.mul(dif).mul(1.15).add(0.2))
        .add(c.mul(vec3(0.1, 0.22, 0.32)).mul(one(N.y.mul(0.5).add(0.5))))
        .add(vec3(0.75, 0.85, 0.9).mul(spec.mul(0.5)))
        .add(vec3(0.28, 0.5, 0.62).mul(rim).mul(0.22))
        .toVar();
      // the eye: an iris of gold or silver, a black pupil, a glint
      const r = F.w,
        iris = mix(vec3(0.62, 0.5, 0.22), vec3(0.5, 0.52, 0.5), U.gills),
        eye = mix(
          vec3(0.008),
          iris.mul(
            one(ss(0.82, 1.0, r))
              .mul(0.8)
              .add(0.2)
          ),
          ss(0.52, 0.6, r)
        ).add(vec3(1).mul(pow(max(dot(N, H), 0), 90)));
      lit.assign(mix(lit, eye, is(PART.eye)));
      // lanterns along a deep one's belly
      lit.addAssign(
        pt('lights')
          .mul(is(PART.body))
          .mul(dots(24, 0.0, 0.16))
          .mul(ss(0.0, -0.3, v))
          .mul(ac)
          .mul(1.4)
      );
      // a legend: a pale light of its own at its edges and over its back
      lit.addAssign(
        vec3(1.0, 0.78, 0.3)
          .mul(U.legend)
          .mul(is(PART.body))
          .mul(rim.mul(0.4).add(ss(0.75, 1, sin(u.mul(20).sub(U.t.mul(1.6)))).mul(0.06)))
      );
      return vec4(T3.sRGBTransferOETF(min(lit, vec3(1))), 1);
    })();
    return m;
  },
};
