'use strict';
/* ===== The trawler =====
   A small stern trawler of our own drawing, 28 m: a high flared bow under a raised forecastle, the wheelhouse on it,
   a casing and a funnel behind, then the long low working deck — winch, hatch, net drum — and the gantry over the
   stern with the trawl doors hung outboard on their gallows. Written with the kit (js/kit.js) into a handful of
   meshes of one material: the body, and each part that moves (the radar's scanner; the net drum and the net on it, the
   doors, the warps to them, the cod end on the deck, the fish hold's cover: js/trawl.js works them). `still`: a ship
   that only passes (js/traffic.js) has all but the scanner in the one body.
   **The hull is a formula** (`TRAWLER.z(u, y)`: the half-breadth at the station u — 0 the transom … 1 the stem — and
   the height y over the waterline), so anything that hangs on it (fenders, scuppers, belting, anchors) and anything
   that needs its shape (the waterline's outline for the wake, the points buoyancy samples) asks the same function.
   Model frame: +X the bow, +Y up, +Z starboard; y = 0 the waterline; x = 0 about amidships. */
const TRAWLER = {
  X0: -13.2, // the transom
  X1: 13.0, // the stem at the waterline
  BEAM: 3.8, // half of it
  DECK: 1.35, // the working deck over the waterline
  BREAK: 0.62, // where the forecastle begins
  FC: 0.7, // the forecastle's deck under its rail
  SKIN: 0.14, // how thick a bulwark is
  LEN: 28,

  /* the rail's half-breadth, its height, the draught, how full the waterline is — all by the station */
  half(u) {
    const b = u < 0.45 ? lerp(0.9, 1, smoothstep(0, 0.45, u)) : 1 - Math.pow((u - 0.45) / 0.55, 2.3);
    return Math.max(0.045, this.BEAM * b);
  },
  rail(u) {
    const q = u < 0.3 ? 0.2 * ((0.3 - u) / 0.3) ** 2 : 1.5 * ((u - 0.3) / 0.7) ** 2;
    // (the forecastle's rail stands a step above the working deck's)
    return 2.35 + q + 1.2 * smoothstep(0.58, 0.62, u);
  },
  draft(u) {
    return u < 0.6 ? lerp(1.15, 3.0, smoothstep(0, 0.25, u)) : lerp(3.0, 2.6, smoothstep(0.6, 1, u));
  },
  wl(u) {
    return (1 - 0.55 * smoothstep(0.5, 1, u)) * lerp(0.94, 1, smoothstep(0, 0.3, u));
  },
  /* the half-breadth at the height y: full and round under water amidships, a V forward; flared above it at the bow */
  z(u, y) {
    const B = this.half(u),
      bw = B * this.wl(u);
    if (y <= 0) {
      const s = clamp(-y / this.draft(u), 0, 1),
        p = lerp(3, 1.25, smoothstep(0.5, 0.95, u));
      return bw * Math.pow(1 - Math.pow(s, p), 1 / p);
    }
    return bw + (B - bw) * Math.pow(clamp(y / this.rail(u), 0, 1), lerp(1, 1.7, smoothstep(0.5, 1, u)));
  },
  /* where along her that is: the stem rakes forward above the water and is cut away under it; the transom leans aft */
  x(u, y) {
    const r = Math.pow(smoothstep(0.5, 1, u), 1.2),
      stem = y >= 0 ? 0.34 * y : -1.3 * (y / 2.6) ** 2;
    return lerp(this.X0, this.X1, u) + r * stem - (1 - smoothstep(0, 0.12, u)) * 0.06 * y;
  },
  pt(u, y, side = 1) {
    return [this.x(u, y), y, side * this.z(u, y)];
  },
  /* the way out of the hull there (a unit vector) */
  nrm(u, y, side = 1) {
    const e = 0.004,
      a = this.pt(u + e, y, side),
      b = this.pt(u - e, y, side),
      c = this.pt(u, y + 0.03, side),
      d = this.pt(u, y - 0.03, side),
      U = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      W = [c[0] - d[0], c[1] - d[1], c[2] - d[2]],
      n = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]],
      l = Math.hypot(n[0], n[1], n[2]) * (n[2] * side < 0 ? -1 : 1) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  },
  deck(u) {
    return u < this.BREAK ? this.DECK : this.rail(u) - this.FC;
  },
  uOf(x) {
    return (x - this.X0) / (this.X1 - this.X0);
  },
  /* the waterline, round her from the stem down the starboard side, across the transom and back up the port side:
     [x, z] — what the wake's foam hugs */
  outline(n = 22) {
    const o = [];
    for (let i = 0; i <= n; i++) {
      const u = 1 - i / n;
      o.push([this.x(u, 0), this.z(u, 0)]);
    }
    for (let i = n; i >= 0; i--) o.push([o[i][0], -o[i][1]]);
    return o;
  },
  /* the stations a skin is laid over between two of them: closer together at the ends, and one at each corner of
     the rail's step */
  stations(a, b, n) {
    const s = new Set();
    for (let i = 0; i < n; i++) s.add(lerp(a, b, 0.5 - 0.5 * Math.cos((Math.PI * i) / (n - 1))));
    for (const k of [0.58, 0.6, this.BREAK]) if (k > a && k < b) s.add(k);
    return [...s].sort((p, q) => p - q);
  },

  /* where the gear is made fast, in her frame: the blocks under the gantry, the doors on their gallows (by side) */
  block: s => [-11.1, 6.58, s * 1.5],
  door: s => [-12.3, 4.0, s * 3.98],
  /* a wire from a to b: the matrix that lays a unit bar (0 … 1 along +Y) between them */
  between(a, b, out = new THREE.Matrix4()) {
    const d = _twD.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      l = d.length() || 1e-3;
    _twQ.setFromUnitVectors(_twUp, d.divideScalar(l));
    return out.compose(_twP.set(a[0], a[1], a[2]), _twQ, _twS.set(1, l, 1));
  },

  /* → { group, U, mat, parts: { body, radar, drum, roll, doors, warps, heap, cover }, lamps: [{ p, c, s, k }], tris,
     tick(dt) } */
  build(paint, still) {
    const T = this,
      K = KIT,
      U = K.uniforms(paint),
      mat = K.material(U),
      g = new THREE.Group(),
      lamps = [],
      rnd = seeded(0x7a41),
      D = T.DECK;
    const WOOD = 0x8f6e48,
      STEEL = 0x3c4146,
      DARK = 0x1b1d20,
      WHITE = 0xe9e5d8,
      GLASS = 0x0c1418,
      ROPE = 0x9b8c6c,
      WIRE = 0x555a5e;
    // a lamp: a small glowing body, and its place kept for the glow sprites and the light it throws
    const lamp = (p, c, s, k, r = 0.08) => {
      K.ink(c, KIND.lamp).box(p[0], p[1], p[2], r * 2, r * 2, r * 2);
      lamps.push({ p, c, s, k });
    };

    K.open();
    /* ---- the hull: one skin a side from the keel to the rail, the transom across its end ---- */
    const us = T.stations(0, 1, 38),
      ys = u => {
        const d = T.draft(u),
          Y = T.rail(u),
          o = [];
        for (const t of [0, 0.3, 0.55, 0.75, 0.9, 1]) o.push(-d * (1 - t));
        for (const t of [0.05, 0.11, 0.18, 0.3, 0.45, 0.6, 0.74, 0.87, 1]) o.push(Y * t);
        return o;
      };
    for (const s of [1, -1]) {
      const grid = us.map(u => ys(u).map(y => T.pt(u, y, s)));
      K.ink(0xb23a2c, KIND.hull, 1).skin(grid, (i, j) => T.rail(us[i]) - grid[i][j][1], [0, 0, s]);
    }
    {
      const a = ys(0).map(y => T.pt(0, y, 1));
      K.ink(0xb23a2c, KIND.hull, 1);
      for (let j = 0; j < a.length - 1; j++) {
        const p = a[j],
          q = a[j + 1];
        // (flat, so each corner's distance under the rail is written by hand)
        for (const [P, k] of [
          [[p[0], p[1], p[2]], 0],
          [[q[0], q[1], q[2]], 1],
          [[q[0], q[1], -q[2]], 1],
          [[p[0], p[1], p[2]], 0],
          [[q[0], q[1], -q[2]], 1],
          [[p[0], p[1], -p[2]], 0],
        ]) {
          K.par(T.rail(0) - (k ? q[1] : p[1]));
          K.v(P, [-1, 0, 0]);
        }
      }
    }
    /* ---- inside the bulwarks, the rail on top of them, the two decks ---- */
    const inner = (u, y, s) => [T.x(u, y), y, s * Math.max(0.02, T.z(u, y) - T.SKIN)],
      aft = us.filter(u => u <= T.BREAK),
      fwd = T.stations(T.BREAK, 0.975, 14);
    for (const s of [1, -1]) {
      for (const [list, dk] of [
        [aft, () => D],
        [fwd, u => T.rail(u) - T.FC],
      ]) {
        K.ink(0xd6d1c2, KIND.paint).skin(
          list.map(u => [0, 0.5, 1].map(t => inner(u, lerp(dk(u), T.rail(u), t), s))),
          null,
          [0, 0, -s]
        );
      }
      // the rail: a rounded timber capping
      K.ink(0x5b3a22, KIND.paint).skin(
        T.stations(0, 0.992, 40).map(u => {
          const Y = T.rail(u),
            zo = T.z(u, Y) + 0.05,
            zi = Math.max(0, T.z(u, Y) - T.SKIN - 0.05),
            x = T.x(u, Y);
          return [
            [x, Y - 0.05, s * zo],
            [x, Y + 0.05, s * zo],
            [x, Y + 0.05, s * zi],
            [x, Y - 0.05, s * zi],
          ];
        }),
        null,
        [0, 1, 0]
      );
    }
    // the working deck (planked) and the forecastle's (painted steel), each a little cambered
    const across = (u, y, n) => {
      const w = Math.max(0.02, T.z(u, y) - T.SKIN),
        o = [];
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * 2 - 1;
        o.push([T.x(u, y), y + 0.05 * (1 - t * t), t * w]);
      }
      return o;
    };
    K.ink(WOOD, KIND.deck).skin(
      aft.map(u => across(u, D, 6)),
      null,
      [0, 1, 0]
    );
    K.ink(0x4a6a5a, KIND.paint).skin(
      fwd.map(u => across(u, T.rail(u) - T.FC, 6)),
      null,
      [0, 1, 0]
    );
    {
      // the transom from inside, its rail, and the bulkhead under the forecastle's break
      const w = T.z(0, D) - T.SKIN,
        x = T.x(0, D) + T.SKIN,
        Y = T.rail(0);
      K.ink(0xd6d1c2, KIND.paint).quad([x, D, -w], [x, D, w], [x, Y, w], [x, Y, -w]);
      K.ink(0x5b3a22, KIND.paint).box(T.x(0, Y) + 0.06, Y, 0, 0.3, 0.1, 2 * T.z(0, Y) + 0.1);
    }
    const ub = T.BREAK,
      xb = T.x(ub, D),
      yb = T.rail(ub) - T.FC,
      wb = T.z(ub, D) - T.SKIN;
    const bulk = K.ink(WHITE, KIND.paint, 2).wall([xb, D, wb], [xb, D, -wb], [xb, yb, -wb], [xb, yb, wb], [-1, 0, 0]);

    /* ---- what hangs on the hull ---- */
    const dPt = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
    for (const s of [1, -1]) {
      // belting at the level of each deck
      for (const [a, b, y] of [
        [0, 0.985, () => D + 0.03],
        [0.6, 0.985, u => T.rail(u) - T.FC],
      ]) {
        K.ink(0x23262a, KIND.dark).tube(
          T.stations(a, b, 34).map(u => dPt(T.pt(u, y(u), s), T.nrm(u, y(u), s), 0.03)),
          0.07,
          5
        );
      }
      // scuppers: slots at the working deck's edge
      for (let u = 0.07; u < 0.56; u += 0.07) {
        const n = T.nrm(u, D + 0.16, s),
          du = 0.3 / (T.X1 - T.X0),
          c = (a, b) => dPt(T.pt(u + a * du, D + 0.16 + b * 0.06, s), n, 0.012);
        K.ink(0x0d0f11, KIND.dark).quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1));
      }
      // tyres for fenders, each on its lanyard from the rail
      for (const u of [0.16, 0.33, 0.5]) {
        const n = T.nrm(u, 0.95, s),
          c = dPt(T.pt(u, 0.95, s), n, 0.17);
        K.ink(0x15161a, KIND.dark).torus(c, 'z', 0.4, 0.15, 12, 6);
        K.ink(ROPE, KIND.rope).tube([[c[0], c[1] + 0.4, c[2]], dPt(T.pt(u, T.rail(u) - 0.05, s), n, 0.06)], 0.025, 4);
      }
      // an anchor housed against the bow
      {
        const u = 0.9,
          y = 3.25,
          n = T.nrm(u, y, s),
          p = dPt(T.pt(u, y, s), n, 0.05);
        K.at([p[0], p[1], p[2], Math.atan2(n[0], n[2])], () => {
          K.ink(DARK, KIND.dark);
          K.box(0, 0.05, 0.05, 0.13, 1.0, 0.1);
          K.box(0, -0.42, 0.05, 0.74, 0.14, 0.12);
          K.box(-0.33, -0.24, 0.05, 0.12, 0.42, 0.1);
          K.box(0.33, -0.24, 0.05, 0.12, 0.42, 0.1);
          K.ink(0x08090a, KIND.dark).cyl([0, 0.62, -0.02], [0, 0.62, 0.06], 0.16, 0.16, 10);
        });
      }
    }

    /* ---- the house: a casing on the working deck, the boat deck over it, the wheelhouse on the forecastle ---- */
    const block = (xa, xf, wa, wf, y0, y1, rk = 0) => {
      const f = {
        aft: K.wall([xa, y0, wa], [xa, y0, -wa], [xa, y1, -wa], [xa, y1, wa], [-1, 0, 0]),
        fwd: K.wall([xf, y0, -wf], [xf, y0, wf], [xf + rk, y1, wf], [xf + rk, y1, -wf], [1, 0, 0]),
        stbd: K.wall([xa, y0, wa], [xf, y0, wf], [xf + rk, y1, wf], [xa, y1, wa], [0, 0, 1]),
        port: K.wall([xf, y0, -wf], [xa, y0, -wa], [xa, y1, -wa], [xf + rk, y1, -wf], [0, 0, -1]),
      };
      K.quad([xa, y1, -wa], [xa, y1, wa], [xf + rk, y1, wf], [xf + rk, y1, -wf]);
      return f;
    };
    // n windows along a wall between s0 and s1, each its own chance of being lit after dark
    const windows = (q, n, s0, s1, t0, t1, lit = [0.15, 1.0]) => {
      const w = (s1 - s0) / n;
      for (let i = 0; i < n; i++) {
        K.ink(GLASS, KIND.glass, 0, lerp(lit[0], lit[1], rnd()));
        K.pane(q, s0 + (i + 0.09) * w, s0 + (i + 0.91) * w, t0, t1, 0.025);
      }
      // (their frame: a dark band behind them)
      K.ink(0x22282d, KIND.dark).pane(q, s0 - 0.01, s1 + 0.01, t0 - 0.03, t1 + 0.03, 0.012);
    };
    const door = (q, s0, s1, t1, glass) => {
      K.ink(0x4b5a66, KIND.paint).pane(q, s0, s1, 0.03, t1, 0.03);
      if (glass) {
        K.ink(GLASS, KIND.glass, 0, lerp(0.3, 1.1, rnd()));
        K.pane(q, lerp(s0, s1, 0.25), lerp(s0, s1, 0.75), t1 * 0.62, t1 * 0.88, 0.045);
      }
    };
    const xc = -0.4, // the casing's after end
      cw = 2.25,
      bd = yb + 0.1; // the boat deck's top
    {
      K.ink(WHITE, KIND.paint, 2);
      const c = block(xc, xb + 0.2, cw, cw, D, yb);
      door(c.aft, 0.14, 0.31, 0.94, true);
      windows(c.aft, 2, 0.55, 0.85, 0.56, 0.74, [0.3, 1.4]);
      for (const f of [c.stbd, c.port]) windows(f, 3, 0.18, 0.9, 0.56, 0.74, [0.3, 1.5]);
      door(c.stbd, 0.02, 0.2, 0.94, false);
      door(bulk, 0.04, 0.12, 0.92, false);
      door(bulk, 0.88, 0.96, 0.92, false);
      // the boat deck: the forecastle's deck carried aft over the casing, a shelter over the winch
      K.ink(0x56616a, KIND.paint).box((xc - 0.75 + xb + 0.3) / 2, yb + 0.05, 0, xb + 0.3 - (xc - 0.75), 0.1, 4.9);
      for (const s of [1, -1])
        K.ink(WHITE, KIND.paint, 2).cyl([xc - 0.6, D, s * 2.32], [xc - 0.6, yb, s * 2.32], 0.05, 0.05, 6);
      // its rails
      const rail = pts => {
        K.ink(WHITE, KIND.paint, 2);
        for (const h of [0.52, 0.98])
          K.tube(
            pts.map(p => [p[0], bd + h, p[2]]),
            0.024,
            5
          );
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i],
            b = pts[i + 1],
            n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.9));
          for (let j = 0; j <= n; j++) {
            const x = lerp(a[0], b[0], j / n),
              z = lerp(a[2], b[2], j / n);
            K.cyl([x, bd, z], [x, bd + 0.98, z], 0.022, 0.022, 5, false);
          }
        }
      };
      rail([
        [xb + 0.1, 0, -2.4],
        [xc - 0.7, 0, -2.4],
        [xc - 0.7, 0, 2.4],
        [xb + 0.1, 0, 2.4],
      ]);
      // the funnel: tapered, a band of the company's colour, a black top, two exhausts
      K.ink(WHITE, KIND.paint, 2).box(1.0, bd + 1.25, 0, 1.4, 2.5, 1.2, [0.12, 0.1]);
      K.ink(0x1f4e79, KIND.paint, 4).box(1.0, bd + 1.95, 0, 1.27, 0.42, 1.09);
      K.ink(DARK, KIND.dark).box(1.0, bd + 2.58, 0, 1.2, 0.16, 1.02);
      for (const x of [0.75, 1.25]) K.cyl([x, bd + 2.6, 0], [x - 0.12, bd + 3.15, 0], 0.085, 0.085, 8);
      // life rafts in their canisters, on cradles
      for (const x of [-0.55, 1.95]) {
        K.ink(0xf1f0ea, KIND.paint).cyl([x, bd + 0.42, 1.85], [x + 1.05, bd + 0.42, 1.85], 0.29, 0.29, 12);
        K.ink(0xe8622a, KIND.paint).cyl([x + 0.42, bd + 0.42, 1.85], [x + 0.63, bd + 0.42, 1.85], 0.3, 0.3, 12, false);
        K.ink(STEEL, KIND.dark)
          .box(x + 0.2, bd + 0.08, 1.85, 0.08, 0.16, 0.6)
          .box(x + 0.85, bd + 0.08, 1.85, 0.08, 0.16, 0.6);
      }
      // a knuckle-boom crane, folded, on the port quarter of the boat deck
      K.ink(STEEL, KIND.dark).cyl([-0.55, bd, -1.75], [-0.55, bd + 1.25, -1.75], 0.21, 0.19, 10);
      K.ink(0xe0a526, KIND.paint, 3).cyl([-0.55, bd + 1.2, -1.75], [-4.0, bd + 2.3, -1.75], 0.15, 0.11, 8);
      K.cyl([-4.0, bd + 2.3, -1.75], [-1.7, bd + 1.5, -1.75], 0.09, 0.08, 8);
      K.ink(0xb9bcc0, KIND.dark).cyl([-0.95, bd + 0.75, -1.75], [-2.1, bd + 1.62, -1.75], 0.05, 0.05, 6);
      K.ink(DARK, KIND.dark).box(-1.7, bd + 1.3, -1.75, 0.12, 0.3, 0.1);
    }
    const wy0 = yb - 0.06,
      wy1 = wy0 + 2.42,
      wxa = xb + 0.25,
      wxf = wxa + 3.25,
      wwa = 2.15,
      wwf = 1.86;
    {
      // the wheelhouse: windows all round, the forward ones leaning out; a brow over them
      K.ink(WHITE, KIND.paint, 2);
      const h = block(wxa, wxf, wwa, wwf, wy0, wy1, 0.3);
      windows(h.fwd, 5, 0.04, 0.96, 0.52, 0.88, [0.1, 0.8]);
      for (const f of [h.stbd, h.port]) windows(f, 4, 0.2, 0.97, 0.52, 0.88, [0.1, 0.9]);
      windows(h.aft, 2, 0.5, 0.95, 0.52, 0.88, [0.2, 1.0]);
      door(h.aft, 0.12, 0.32, 0.86, true);
      K.ink(0xcbc6b6, KIND.paint);
      block(wxa - 0.25, wxf + 0.12, wwa + 0.22, wwf + 0.24, wy1, wy1 + 0.12, 0.32);
      const ry = wy1 + 0.12;
      // life rings on its sides
      for (const s of [1, -1])
        K.ink(0xe8622a, KIND.paint).torus([wxa + 0.55, wy0 + 0.62, s * (wwa + 0.06)], 'z', 0.33, 0.075, 14, 6);
      // side lights (red to port, green to starboard), each in its screen
      for (const s of [1, -1]) {
        K.ink(DARK, KIND.dark).box(wxf - 0.55, wy1 - 0.3, s * (wwf + 0.19), 0.5, 0.26, 0.06);
        lamp([wxf - 0.5, wy1 - 0.3, s * (wwf + 0.28)], s > 0 ? 0x28ff70 : 0xff2a1a, 0.9, s > 0 ? 'stbd' : 'port', 0.07);
      }
      // the mast: a pole and two legs, the radar's platform, a crosstree, a pennant
      K.ink(0xe0a526, KIND.paint, 3).cyl([wxa + 1.25, ry, 0], [wxa + 1.05, ry + 4.7, 0], 0.12, 0.06, 8);
      for (const s of [1, -1]) K.cyl([wxa + 0.2, ry, s * 1.0], [wxa + 1.13, ry + 2.8, 0], 0.06, 0.05, 6);
      K.box(wxa + 1.75, ry + 1.42, 0, 1.0, 0.07, 0.8);
      K.cyl([wxa + 1.2, ry + 1.0, 0], [wxa + 2.1, ry + 1.4, 0], 0.04, 0.04, 5);
      K.tube(
        [
          [wxa + 1.1, ry + 3.2, -1.25],
          [wxa + 1.1, ry + 3.2, 1.25],
        ],
        0.04,
        6
      );
      K.ink(0xe0a526, KIND.paint, 3).fan([
        [wxa + 1.02, ry + 4.55, 0],
        [wxa + 0.02, ry + 4.4, 0],
        [wxa + 1.03, ry + 4.2, 0],
      ]);
      lamp([wxa + 1.32, ry + 3.6, 0], 0xfff2d8, 0.9, 'mast', 0.08);
      lamp([wxa + 1.05, ry + 4.78, 0], 0xfff2d8, 0.7, 'top', 0.06);
      // a satellite dome, whip aerials, a searchlight
      K.ink(0xf1f0ea, KIND.paint).cyl([wxa + 2.7, ry, -1.25], [wxa + 2.7, ry + 0.32, -1.25], 0.27, 0.29, 12);
      K.cyl([wxa + 2.7, ry + 0.32, -1.25], [wxa + 2.7, ry + 0.56, -1.25], 0.29, 0.08, 12);
      for (const s of [1, -1])
        K.ink(0xd8d8d2, KIND.dark).cyl([wxa + 0.1, ry, s * 1.85], [wxa - 0.15, ry + 3.1, s * 1.9], 0.022, 0.012, 4);
      K.ink(STEEL, KIND.dark).cyl([wxf - 0.3, ry, 0], [wxf - 0.3, ry + 0.3, 0], 0.04, 0.04, 6);
      K.ink(DARK, KIND.dark).cyl([wxf - 0.42, ry + 0.38, 0], [wxf - 0.14, ry + 0.38, 0], 0.15, 0.17, 10);
      K.ink(0x9fb6c4, KIND.glass, 0, 9).cyl([wxf - 0.14, ry + 0.38, 0], [wxf - 0.13, ry + 0.38, 0], 0.15, 0.15, 10);
      // stays: forward to the stem head, aft to the gantry
      K.ink(WIRE, KIND.rope).tube([[wxa + 1.06, ry + 4.5, 0], T.pt(1, T.rail(1) + 0.9, 0)], 0.018, 4);
      K.tube(
        [
          [wxa + 1.06, ry + 4.5, 0],
          [-11.0, 7.2, 0],
        ],
        0.018,
        4
      );
      // floodlights under the boat deck's after edge, looking down the working deck
      for (const s of [1, -1]) {
        K.ink(DARK, KIND.dark).box(xc - 0.72, yb - 0.12, s * 1.3, 0.16, 0.14, 0.3);
        lamp([xc - 0.82, yb - 0.14, s * 1.3], 0xffe6b8, 1.1, 'flood', 0.07);
      }
    }

    /* ---- the forecastle: windlass, bollards, vents, a jackstaff ---- */
    {
      const fy = x => T.deck(T.uOf(x)) + 0.03;
      K.ink(STEEL, KIND.dark).box(9.4, fy(9.4) + 0.3, 0, 0.95, 0.6, 1.5);
      for (const s of [1, -1]) {
        K.ink(DARK, KIND.dark).cyl([9.4, fy(9.4) + 0.4, s * 0.8], [9.4, fy(9.4) + 0.4, s * 1.25], 0.3, 0.3, 10);
        K.ink(STEEL, KIND.dark);
        for (const x of [7.6, 8.05]) K.cyl([x, fy(x), s * 1.45], [x, fy(x) + 0.36, s * 1.45], 0.09, 0.1, 8);
        K.ink(0xe0a526, KIND.paint, 3).cyl([6.95, fy(7), s * 1.0], [6.95, fy(7) + 0.55, s * 1.0], 0.11, 0.11, 8);
        K.cyl([6.95, fy(7) + 0.55, s * 1.0], [6.95, fy(7) + 0.68, s * 1.0], 0.22, 0.1, 8);
      }
      K.ink(0x56616a, KIND.paint).box(10.9, fy(10.9) + 0.1, 0, 0.8, 0.2, 0.8);
      const st = T.pt(1, T.rail(1), 0);
      K.ink(WHITE, KIND.paint).cyl([st[0] - 0.25, st[1], 0], [st[0] - 0.05, st[1] + 1.5, 0], 0.03, 0.02, 5);
    }

    /* ---- the working deck: the winch under the boat deck's shelter, the hatch, fish boxes, the drum's stands ---- */
    {
      K.ink(STEEL, KIND.dark).box(-2.0, D + 0.3, 0, 1.3, 0.5, 3.5);
      K.ink(0xe0a526, KIND.paint, 3).box(-2.0, D + 0.85, 0, 0.95, 0.75, 0.72);
      for (const s of [1, -1]) {
        K.ink(WIRE, KIND.rope).cyl([-2.0, D + 0.85, s * 0.45], [-2.0, D + 0.85, s * 1.58], 0.5, 0.5, 14, false);
        K.ink(STEEL, KIND.dark);
        for (const z of [0.42, 1.6]) K.cyl([-2.0, D + 0.85, s * z], [-2.0, D + 0.85, s * (z + 0.06)], 0.66, 0.66, 14);
      }
      K.ink(STEEL, KIND.dark).box(-5.0, D + 0.24, 0, 1.9, 0.42, 1.7);
      // (its cover slides off while the catch goes below: under it the hold is dark)
      K.ink(0x07090a, KIND.dark).quad(
        [-5.8, D + 0.455, -0.72],
        [-5.8, D + 0.455, 0.72],
        [-4.2, D + 0.455, 0.72],
        [-4.2, D + 0.455, -0.72]
      );
      const boxes = [0x2a6fb0, 0xd9b23a, 0xdedad0, 0x2a6fb0, 0xd9b23a];
      let bi = 0;
      for (const [x, z, n] of [
        [-3.9, -2.55, 3],
        [-3.9, -1.7, 2],
        [-6.9, 2.45, 4],
        [-7.8, 2.45, 2],
      ])
        for (let i = 0; i < n; i++) {
          K.ink(boxes[bi++ % boxes.length], KIND.paint).box(
            x + (rnd() - 0.5) * 0.06,
            D + 0.2 + i * 0.3,
            z,
            0.8,
            0.28,
            0.52,
            [0.03, 0.03]
          );
        }
      // the net drum's stands
      for (const s of [1, -1]) K.ink(STEEL, KIND.dark).box(-8.3, D + 0.6, s * 1.98, 0.9, 1.2, 0.14, [0.28, 0]);
      // the stern roller
      const xr = T.x(0, T.rail(0)) + 0.05,
        yr = T.rail(0) + 0.12;
      K.ink(0x8d9296, KIND.dark).cyl([xr, yr, -1.45], [xr, yr, 1.45], 0.17, 0.17, 12);
      for (const s of [1, -1]) K.ink(STEEL, KIND.dark).box(xr, yr - 0.05, s * 1.55, 0.3, 0.36, 0.14);
      lamp([xr - 0.2, yr + 0.05, 1.9], 0xfff2d8, 0.8, 'stern', 0.06);
    }

    /* ---- the gantry over the stern, its blocks, the warps to them from the winch; the doors' gallows ---- */
    const gx = -10.6,
      gy = 7.0,
      block2 = T.block;
    {
      K.ink(0xe0a526, KIND.paint, 3);
      for (const s of [1, -1]) {
        K.cyl([gx, D, s * 2.9], [gx - 0.5, gy, s * 2.75], 0.17, 0.13, 10);
        K.cyl([gx - 0.28, D + 3.1, s * 2.83], [-8.7, D, s * 2.95], 0.09, 0.09, 6);
        K.cyl([gx - 0.42, gy - 1.5, s * 2.77], [gx - 0.5, gy - 0.1, s * 1.7], 0.07, 0.07, 6);
      }
      K.box(gx - 0.5, gy + 0.1, 0, 0.36, 0.34, 5.9);
      for (const s of [1, -1]) {
        const b = block2(s);
        K.ink(DARK, KIND.dark).cyl([b[0], b[1], b[2] - 0.07], [b[0], b[1], b[2] + 0.07], 0.2, 0.2, 10);
        K.box(b[0], b[1] + 0.25, b[2], 0.06, 0.3, 0.06);
        // the warp: off the winch's drum, up to the block (from there to the door it is a part of its own)
        K.ink(WIRE, KIND.rope).tube(
          [
            [-2.3, D + 1.25, s * 1.0],
            [b[0] + 0.15, b[1] + 0.12, b[2]],
          ],
          0.022,
          4
        );
        // floodlights under the beam
        K.ink(DARK, KIND.dark).box(gx - 0.36, gy - 0.16, s * 0.8, 0.14, 0.14, 0.3);
        lamp([gx - 0.26, gy - 0.18, s * 0.8], 0xffe6b8, 1.1, 'work', 0.07);
        // the gallows: a post off the rail and an arm outboard
        const yr = T.rail(T.uOf(-12.3));
        K.ink(0xe0a526, KIND.paint, 3).cyl([-12.3, yr - 0.6, s * 3.22], [-12.3, 4.4, s * 3.3], 0.1, 0.09, 8);
        K.cyl([-12.3, 4.35, s * 3.22], [-12.3, 4.35, s * 4.0], 0.08, 0.07, 8);
        K.cyl([-12.3, yr + 0.5, s * 3.26], [-12.3, 4.3, s * 3.75], 0.05, 0.05, 5);
      }
    }
    /* ---- what moves, each a mesh of its own — or, on a ship that only passes, written into the body ---- */
    const parts = { doors: [], warps: [] },
      made = [],
      part = (m, fn, put) => made.push({ m, fn, put });
    // the net drum, and the net wound on it with the floats caught in its turns
    const dm = K.frame(-8.3, D + 1.15, 0);
    part(
      dm,
      () => {
        K.ink(STEEL, KIND.dark).cyl([0, 0, -1.7], [0, 0, 1.7], 0.3, 0.3, 12, false);
        for (const s of [1, -1]) K.cyl([0, 0, s * 1.7], [0, 0, s * 1.78], 1.08, 1.08, 18);
        // (spokes of paint, so that it is seen to turn)
        for (const s of [1, -1])
          for (let i = 0; i < 4; i++)
            K.ink(0xe0a526, KIND.paint, 3).at([0, 0, s * 1.79, 0, (i * Math.PI) / 2], () =>
              K.box(0.66, 0, 0, 0.66, 0.12, 0.03)
            );
      },
      m => (parts.drum = m)
    );
    part(
      dm,
      () => {
        K.ink(0x2f8a6a, KIND.net).cyl([0, 0, -1.69], [0, 0, 1.69], 0.88, 0.88, 18, false);
        for (let i = 0; i < 12; i++) {
          const a = rnd() * TAU;
          K.ink(0xe8922a, KIND.paint).box(Math.cos(a) * 0.9, Math.sin(a) * 0.9, -1.5 + rnd() * 3, 0.18, 0.18, 0.2);
        }
      },
      m => (parts.roll = m)
    );
    // the trawl doors, hung outboard on their gallows by two short chains; the warps to them
    for (const s of [1, -1]) {
      const p = T.door(s);
      part(
        K.frame(p[0], p[1], p[2], 0, 0, s * 0.08),
        () => {
          K.ink(0x6b4a3a, KIND.dark).box(0, -0.9, 0, 1.75, 1.5, 0.09);
          K.ink(0x34383c, KIND.dark).box(0, -1.68, 0, 1.85, 0.12, 0.16);
          K.ink(0xe0a526, KIND.paint, 3).box(0, -0.9, s * 0.06, 0.5, 0.5, 0.05);
          K.ink(WIRE, KIND.rope);
          for (const x of [-0.55, 0.55]) K.cyl([x, -0.15, 0], [0, 0.25, 0], 0.03, 0.03, 4, false);
        },
        m => parts.doors.push(m)
      );
      part(
        T.between(T.block(s), [p[0], p[1] + 0.25, p[2]]),
        () => K.ink(WIRE, KIND.rope).cyl([0, 0, 0], [0, 1, 0], 0.03, 0.03, 4, false),
        m => parts.warps.push(m)
      );
    }
    // the cod end, heaped by the stern, floats on it
    part(
      K.frame(-11.6, D, 0),
      () => {
        K.ink(0x2f8a6a, KIND.net).box(0, 0.3, 0, 1.7, 0.55, 2.7, [0.35, 0.5]);
        for (let i = 0; i < 9; i++)
          K.ink(0xe8922a, KIND.paint).box(-0.3 + rnd() * 0.7, 0.62, -1.0 + i * 0.25, 0.2, 0.16, 0.17);
      },
      m => (parts.heap = m)
    );
    // the hold's cover
    part(
      K.frame(-5.0, D + 0.48, 0),
      () => K.ink(0xe0a526, KIND.paint, 3).box(0, 0.01, 0, 2.02, 0.08, 1.82),
      m => (parts.cover = m)
    );
    if (still) for (const q of made) K.at(q.m, q.fn);
    parts.body = K.mesh(mat);
    g.add(parts.body);
    if (!still)
      for (const q of made) {
        K.open();
        q.fn();
        const m = K.mesh(mat);
        q.m.decompose(m.position, m.quaternion, m.scale);
        g.add(m);
        q.put(m);
      }
    // the radar's scanner, turning
    K.open();
    K.ink(0xf1f0ea, KIND.paint).cyl([0, 0, 0], [0, 0.16, 0], 0.11, 0.09, 8);
    K.box(0, 0.22, 0, 0.14, 0.11, 1.7);
    const radar = (parts.radar = K.mesh(mat));
    radar.position.set(wxa + 1.85, wy1 + 0.12 + 1.46, 0);
    g.add(radar);

    let tris = 0;
    g.traverse(o => {
      if (o.isMesh) tris += o.userData.tris;
    });
    return {
      group: g,
      U,
      mat,
      parts,
      lamps,
      tris,
      // where her ornaments stand (js/rig.js): the forecastle's break, the boat deck, the wheelhouse (its after and
      // fore walls, their half-breadths, its roof's brow) and its roof, the top of the gantry's beam
      spots: { xb, bd, wxa, wxf, wwa, wwf, wy1, ry: wy1 + 0.12, gantry: [gx - 0.5, gy + 0.27] },
      // where her two floodlights' light comes from, in her own frame (the material wants them in the world)
      floodA: new V3(xc - 1.6, yb + 0.6, 0),
      floodB: new V3(gx + 0.6, gy - 0.3, 0),
      tick(dt) {
        radar.rotation.y -= dt * 2.4;
      },
    };
  },
};
const _twD = new V3(),
  _twP = new V3(),
  _twS = new V3(),
  _twUp = new V3(0, 1, 0),
  _twQ = new THREE.Quaternion();
