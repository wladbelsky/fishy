'use strict';
/* ===== How she is dressed: her paint, her name, what she carries =====
   The look is the log's (`LOG.d.look`: a colour a part, the ornaments that are on), chosen in the yard
   (js/yard.js) from what js/awards.js has opened.
   - **Paint** is the uniforms of her material (`KIT.uniforms`): a new one runs over the old in `DRY` s; no shader is made.
   - **The name** is written on a canvas (no font or picture is loaded) and laid on her bows and her transom as a skin of
     the hull's own shape, a hair's breadth off it. It is the property `shipname`: the user's.
   - **The ornaments** are meshes of the kit in her own frame, all of them there from the start and hidden, so that
     nothing is made when one is put on. The string of lights glows with her lamps. */
const RIG = {
  DRY: 1.1,
  OFF: 0.018, // m: how far off the plating the name lies
  BULB: 0.95, // m between two bulbs
  COLS: [0xffc46a, 0xff6a4a, 0x7fd0ff, 0x9be08a, 0xff9ad0],
  toys: {}, // an ornament's id → its mesh
  bulbs: [], // { p (her frame), c, w }
  tail: null,
  plate: null, // { cv, tex, mat, ink, meshes }
  now: null, // the paints as they are on her: { part: Color }
  want: null,
  said: null, // the name that is written
  t: 0,

  init() {
    const U = SHIP.model.U;
    this.slots = { hull: U.c1, house: U.c2, trim: U.c3, band: U.c4, white: U.c5, saddle: U.c6 };
    this.want = {};
    for (const part in this.slots) this.want[part] = new THREE.Color();
    this.names();
    this.build();
    this.build2();
    this.dress(true);
  },
  /* the look as the log has it, put on; `at once`: the start */
  dress(atOnce) {
    const l = LOG.d.look;
    const orca = l.hull === 'orca';
    for (const part in this.slots) {
      // (the orca's white and its saddle are the hull's own colour but on that paint, so they come with it)
      if (part === 'white' || part === 'saddle')
        this.want[part].setHex(orca ? this.ORCA[part] : AWARDS.colour('hull', l.hull));
      else this.want[part].setHex(AWARDS.colour(part, l[part]));
      if (atOnce) this.slots[part].value.copy(this.want[part]);
    }
    for (const id in this.toys) this.toys[id].visible = l.extras.includes(id);
    this.orcaOn();
    this.write();
  },
  name() {
    return AWARDS.called(CFG.shipName) || AWARDS.NAME;
  },

  /* ---- her name ---- */
  names() {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 160;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    const { texture, uniform } = THREE.TSL,
      ink = uniform(new THREE.Color(0xf2efe6)),
      mat = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.6, metalness: 0 });
    mat.colorNode = ink;
    mat.opacityNode = texture(tex).a;
    const g = SHIP.model.group,
      meshes = [];
    // a patch of the hull between two stations and two heights, `at(s, t)` → [point, normal]; s along the writing
    const patch = (n, m, at) => {
      const P = [],
        N = [],
        V = [],
        I = [];
      for (let j = 0; j <= m; j++)
        for (let i = 0; i <= n; i++) {
          const [p, q] = at(i / n, j / m);
          P.push(p[0] + q[0] * this.OFF, p[1] + q[1] * this.OFF, p[2] + q[2] * this.OFF);
          N.push(...q);
          V.push(i / n, j / m);
          if (i < n && j < m) {
            const a = j * (n + 1) + i,
              b = a + n + 1;
            I.push(a, a + 1, b + 1, a, b + 1, b);
          }
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2));
      geo.setIndex(I);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 3;
      g.add(mesh);
      meshes.push(mesh);
    };
    const T = TRAWLER,
      [u0, u1, y0, y1] = this.BOW;
    // (read from outside: to starboard the bow is on the right, to port on the left)
    for (const s of [1, -1])
      patch(14, 3, (a, b) => {
        const u = lerp(u0, u1, s > 0 ? a : 1 - a),
          // (along the sheer of the belting, not level: level letters look as if they slid aft)
          y = lerp(y0, y1, b) + (u - u0) * 1.1;
        return [T.pt(u, y, s), T.nrm(u, y, s)];
      });
    const [sy0, sy1, sz] = this.STERN;
    patch(2, 1, (a, b) => {
      const y = lerp(sy0, sy1, b);
      return [
        [T.x(0, y) - 0.01, y, lerp(-sz, sz, a)],
        [-1, 0, 0],
      ];
    });
    this.plate = { cv, tex, mat, ink, meshes };
  },
  LEAP: 1.4, // how much larger the painted dolphin is than it was drawn
  ORCA: { white: 0xf2f3ef, saddle: 0x777f84 }, // the orca paint's white and saddle (paint slots 5 and 6 of the kit)
  /* the painted kraken: its arms [station, lean aft (rad), how far it sways, m long, turns of the curl at its tip, m
     broad at the root, bends along it, where the curl begins (of its length), how it tightens, how it tapers] — five,
     from her quarter to her bow, each its own shape (the user, 2026-12-21); they rise from `FOOT` m (under her
     waterline, by the turn of her bilge; where she draws less, from `KEEL` of her draught) and none higher than `TOP`,
     under her name and her number; its colour, its suckers' */
  KRAKEN: {
    ARMS: [
      // (a double S, a loose curl; a tight spiral; a free hook; thick and wavy; thin, a wide spiral)
      [0.13, 0.12, -0.32, 7.4, 0.8, 0.72, 2.6, 0.6, 1.2, 0.75],
      [0.3, 0.1, -0.45, 8.6, 1.1, 0.92, 1.2, 0.45, 1.3, 1.0],
      [0.47, -0.04, 0.5, 8.2, -0.5, 0.82, 1.6, 0.7, 1.0, 0.9],
      [0.63, 0.06, -0.4, 8.4, 1.05, 1.02, 2.1, 0.5, 1.4, 0.55],
      [0.79, -0.1, 0.36, 7.6, -1.2, 0.64, 1.4, 0.45, 1.1, 0.95],
    ],
    FOOT: -2.3,
    KEEL: 0.85,
    TOP: 2.15,
    N: 34,
    C: 0x5e2a4e,
    S: 0xe8c8b8,
  },
  // the captain's wheel: the funnel's after face (m), m over the boat deck, its radius, how far off the face
  WHEEL: { X: 0.3, UP: 1.15, R: 0.36, OUT: 0.16 },
  // the hull number: its figures, the station and height (m) of their foot, m high, broad, apart, a stroke, a corner
  // cut off, its black edge
  HULLNO: { NO: '07', AT: 0.866, Y: 2.42, H: 0.74, W: 0.42, GAP: 0.1, T: 0.115, C: 0.09, EDGE: 0.045 },
  MITRE: 2.5,
  LEAPS: [0.855, 2.72], // where she has it: the station, the height (m), below the forecastle's belting, by the anchor
  BZ: { W: 1.0, H: 0.68, GAP: 0.1, SWING: 0.22 }, // the signal flags: m long, high, between the two; rad they swing
  // the feasts': the tree's tiers (m over the gantry's beam: from, to, radius) and baubles; the garland's swags (m),
  // their sag, bulbs a swag (+1); the pumpkins (radius, height to it, m from the wheelhouse front, how far out); the
  // balloon
  TREE: {
    TIERS: [
      [0.25, 0.85, 0.55],
      [0.65, 1.25, 0.42],
      [1.0, 1.55, 0.28],
    ],
    BAUBLES: 12,
  },
  GARLAND: { SWAG: 0.9, SAG: 0.13, ON: 4 },
  PUMPKIN: { R: 0.3, H: 0.78, AT: -0.12, OUT: 1.72 },
  HEART: { SIZE: 0.45, LINE: 2.2, DEEP: 0.16 },
  /* the searchlight: where on the wheelhouse roof (m from its front, to starboard), its head over it; its beam's length,
     its far radius, how far down it looks (rad); how far to either side it sweeps (rad) and how fast; how bright the
     beam and the pool it makes are; the pool's half-length and half-breadth (m) */
  SEARCH: {
    AT: [-1.2, -0.5],
    UP: 0.55,
    LEN: 140,
    R: 5,
    TILT: 0.12,
    SWEEP: 1.2,
    RATE: 0.21,
    BEAM: 0.35,
    POOL: 2.4,
    SIZE: [22, 4.5],
  },
  BOW: [0.665, 0.85, 2.32, 2.86], // stations from, to; heights from, to (m over her waterline)
  STERN: [1.42, 1.9, 1.5], // heights from, to; half its breadth
  write() {
    const s = this.name(),
      P = this.plate,
      hull = this.want.hull;
    // (dark letters on a light hull)
    const light = hull.r * 0.3 + hull.g * 0.6 + hull.b * 0.1 > 0.3;
    P.ink.value.setHex(light ? 0x1c2733 : 0xf2efe6);
    if (this.said === s) return;
    this.said = s;
    const { cv, tex } = P,
      c = cv.getContext('2d'),
      W = cv.width,
      H = cv.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${H * 0.82}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
    const wide = s.length * H * 0.06,
      w = c.measureText(s).width + wide,
      k = Math.min(1, (W * 0.97) / w);
    c.save();
    c.translate(W / 2, H * 0.54);
    c.scale(k, 1);
    if ('letterSpacing' in c) c.letterSpacing = `${(H * 0.06).toFixed(1)}px`;
    c.fillText(s, 0, 0);
    c.restore();
    tex.needsUpdate = true;
  },

  /* ---- the ornaments ---- */
  build() {
    const K = KIT,
      M = SHIP.model,
      { xb, bd, wxa, ry } = M.spots,
      T = TRAWLER,
      toy = (id, fn) => {
        K.open();
        fn();
        const m = K.mesh(M.mat);
        m.visible = false;
        M.group.add(m);
        return (this.toys[id] = m);
      },
      mast = [wxa + 1.06, ry + 4.45, 0],
      head = T.pt(1, T.rail(1) + 0.95, 0),
      aft = [-11.0, 7.2, 0];
    // a line between two places with a little slack in it
    const hang = (a, b, sag) => t => [
      lerp(a[0], b[0], t),
      lerp(a[1], b[1], t) - sag * 4 * t * (1 - t),
      lerp(a[2], b[2], t),
    ];
    const along = (line, gap, fn) => {
      const a = line(0),
        b = line(1),
        n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / gap));
      for (let i = 1; i < n; i++) fn(line(i / n), i, (b[0] - a[0]) / n);
    };
    const wire = (line, r) =>
      K.tube(
        Array.from({ length: 11 }, (_, i) => line(i / 10)),
        r,
        4
      );

    // ---- the string of lights: stem, masthead, gantry
    toy('lights', () => {
      let n = 0;
      for (const line of [hang(head, mast, 0.35), hang(mast, aft, 0.7)]) {
        K.ink(0x23262a, KIND.rope);
        wire(line, 0.014);
        along(line, this.BULB, p => {
          const c = this.COLS[n++ % this.COLS.length],
            at = [p[0], p[1] - 0.13, p[2]];
          K.ink(0x23262a, KIND.dark).cyl([p[0], p[1], p[2]], [p[0], p[1] - 0.07, p[2]], 0.035, 0.035, 5);
          K.ink(c, KIND.lamp).cyl([p[0], p[1] - 0.06, p[2]], [p[0], p[1] - 0.2, p[2]], 0.05, 0.03, 6);
          this.bulbs.push({ p: at, c: new THREE.Color(c), w: new V3() });
        });
      }
    });
    // ---- bunting on the same lines, a little lower
    toy('flags', () => {
      const F = [0xc23a2a, 0xf0ede2, 0x27609a, 0xe0a526, 0x2f8f5c];
      let n = 0;
      for (const line of [hang(head, mast, 0.75), hang(mast, aft, 1.25)]) {
        K.ink(0xe8e2d0, KIND.rope);
        wire(line, 0.012);
        along(line, 0.62, (p, i, dx) => {
          const q = line(Math.min(1, i / 20 + 0.02)),
            w = Math.sign(dx) * 0.21;
          K.ink(F[n++ % F.length], KIND.paint).fan([
            [p[0] - w, p[1], p[2]],
            [p[0] + w, p[1], p[2]],
            [p[0], p[1] - 0.52, p[2] + 0.05 * Math.sin(q[0] * 3)],
          ]);
        });
      }
    });
    // ---- eyes on her bows: a white almond, the iris, the pupil, a brow
    toy('eyes', () => {
      for (const s of [1, -1]) {
        const at = (du, dy, off) => {
            const u = 0.952 + du * 0.026,
              y = 3.42 + dy * 0.36,
              p = T.pt(u, y, s),
              n = T.nrm(u, y, s);
            return [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off];
          },
          disc = (c, cx, rx, ry2, off, pinch = 1) => {
            const pts = [];
            for (let i = 0; i < 20; i++) {
              const a = (i / 20) * TAU,
                sy = Math.sin(a);
              pts.push(at(cx + Math.cos(a) * rx, Math.sign(sy) * Math.pow(Math.abs(sy), pinch) * ry2, off));
            }
            K.ink(c, KIND.paint).fan(pts);
          };
        disc(0x15181c, 0, 1.16, 1.14, 0.015, 1.3);
        disc(0xf4f1e6, 0, 1.0, 0.95, 0.022, 1.3);
        disc(0x2b76a8, 0.16, 0.5, 0.66, 0.029);
        disc(0x101214, 0.2, 0.25, 0.34, 0.036);
        disc(0xffffff, 0.32, 0.1, 0.13, 0.042);
      }
    });
    // ---- the ship's cat: ginger, on the wheelhouse's roof by the searchlight, looking where she is going
    const cat = [wxa + 2.2, ry, 0.85];
    toy('cat', () =>
      K.at([...cat, -0.35, 0, 0, 1.75], () => {
        const G = 0xd98436,
          W = 0xf3e8d6;
        K.ink(G, KIND.paint);
        K.cyl([-0.06, 0, 0], [0.0, 0.3, 0], 0.145, 0.095, 10);
        K.cyl([0.0, 0.28, 0], [0.02, 0.34, 0], 0.095, 0.07, 10);
        for (const z of [0.1, -0.1]) K.cyl([-0.03, 0, z], [-0.04, 0.13, z], 0.085, 0.05, 8);
        K.cyl([-0.02, 0.41, 0], [0.075, 0.42, 0], 0.085, 0.075, 10).cyl(
          [0.075, 0.415, 0],
          [0.11, 0.4, 0],
          0.05,
          0.035,
          8
        );
        for (const z of [0.052, -0.052])
          K.fan([
            [0.0, 0.47, z - 0.034],
            [0.0, 0.47, z + 0.034],
            [-0.005, 0.56, z * 1.15],
          ]);
        K.ink(W, KIND.paint).cyl([0.07, 0.08, 0], [0.085, 0.26, 0], 0.045, 0.05, 8);
        for (const z of [0.05, -0.05]) K.cyl([0.08, 0, z], [0.06, 0.17, z], 0.026, 0.03, 6);
        K.ink(0x1c2420, KIND.dark);
        for (const z of [0.034, -0.034]) K.box(0.082, 0.437, z, 0.012, 0.02, 0.018);
        K.box(0.112, 0.408, 0, 0.012, 0.012, 0.018);
      })
    );
    K.open();
    K.at([0, 0, 0, 0, 0, 0, 1.75], () =>
      K.ink(0xc97428, KIND.paint).tube(
        [
          [0, 0.03, 0],
          [-0.13, 0.04, 0.02],
          [-0.23, 0.1, 0.03],
          [-0.26, 0.22, 0.02],
          [-0.22, 0.31, 0],
        ],
        0.027,
        6
      )
    );
    this.tail = K.mesh(M.mat);
    this.tail.position.set(cat[0] - 0.2, cat[1], cat[2] - 0.08);
    this.toys.cat.add(this.tail);
    // (the tail is placed in the cat's parent's frame: the cat's own mesh stands at nought)
    // ---- a brass dolphin leaping from the stem head
    toy('dolphin', () => {
      const s = T.pt(1, T.rail(1), 0),
        c = [s[0] + 0.28, s[1] + 0.1, 0],
        R = 0.62,
        n = 9;
      K.ink(0xdaa93f, KIND.paint);
      for (let i = 0; i < n; i++) {
        const a = t => lerp(2.75, 0.15, t),
          p = t => [c[0] + Math.cos(a(t)) * R, c[1] + Math.sin(a(t)) * R * 1.05, 0],
          r = t => 0.03 + 0.135 * Math.pow(Math.sin(Math.PI * clamp(t * 0.86 + 0.1, 0, 1)), 0.8);
        K.cyl(p(i / n), p((i + 1) / n), r(i / n), r((i + 1) / n), 10, i === 0 || i === n - 1);
      }
      const tip = [c[0] + Math.cos(0.15) * R, c[1] + Math.sin(0.15) * R],
        tl = [c[0] + Math.cos(2.75) * R, c[1] + Math.sin(2.75) * R];
      K.cyl([tip[0] - 0.01, tip[1] + 0.03, 0], [tip[0] + 0.07, tip[1] - 0.15, 0], 0.045, 0.022, 8);
      K.fan([
        [c[0] + 0.1, c[1] + R * 1.18, 0],
        [c[0] - 0.14, c[1] + R * 1.5, 0],
        [c[0] - 0.14, c[1] + R * 1.12, 0],
      ]);
      for (const z of [1, -1]) {
        K.fan([
          [tl[0] + 0.02, tl[1], 0],
          [tl[0] - 0.1, tl[1] - 0.12, z * 0.24],
          [tl[0] + 0.04, tl[1] - 0.13, z * 0.05],
        ]);
        K.fan([
          [c[0] + 0.3, c[1] + R * 0.82, z * 0.1],
          [c[0] + 0.16, c[1] + R * 0.5, z * 0.3],
          [c[0] + 0.15, c[1] + R * 0.82, z * 0.11],
        ]);
      }
    });
    // ---- geraniums in boxes along the boat deck's rail
    toy('garden', () => {
      const rnd = seeded(0x6e7),
        x0 = xb - 0.1,
        box = (x, z, ry2) =>
          K.at([x, bd, z, ry2], () => {
            K.ink(0x8f5c34, KIND.paint).box(0, 0.15, 0, 0.98, 0.24, 0.26, [0, -0.03]);
            for (let i = 0; i < 26; i++) {
              const px = (rnd() - 0.5) * 0.94,
                pz = (rnd() - 0.5) * 0.26,
                h = 0.3 + rnd() * 0.2;
              if (i % 2) K.ink([0x3f7a38, 0x568f44][(i % 4) >> 1], KIND.paint).box(px, h - 0.05, pz, 0.13, 0.1, 0.12);
              else
                K.ink([0xd8352c, 0xe85a6a, 0xf2efe6][Math.floor(rnd() * 3)], KIND.paint).box(
                  px,
                  h + 0.05,
                  pz,
                  0.1,
                  0.08,
                  0.1
                );
            }
          });
      for (const s of [1, -1]) for (const x of [x0 - 0.75, x0 - 1.95]) box(x, s * 2.56, 0);
      for (const z of [-1.2, 0, 1.2]) box(-1.32, z, Math.PI / 2);
    });
    /* ---- a ship's wheel on the funnel's after side, over the boat deck where all can see it (the user, 2026-12-21; it
       was on the house's after wall, through the boat deck over it): oak and brass, on a shaft out of the funnel */
    toy('wheel', () => {
      const { X, UP, R, OUT } = this.WHEEL,
        c = [X - OUT, bd + UP, 0];
      K.ink(0xdaa93f, KIND.paint).cyl([X + 0.1, c[1], 0], [c[0], c[1], 0], 0.035, 0.035, 8);
      K.cyl([X + 0.01, c[1], 0], [X - 0.03, c[1], 0], 0.09, 0.09, 10);
      K.at([...c, Math.PI / 2], () => {
        K.ink(0x7a4a26, KIND.paint).torus([0, 0, 0], 'z', R, 0.05, 20, 6);
        K.ink(0xdaa93f, KIND.paint).cyl([0, 0, -0.07], [0, 0, 0.07], 0.12, 0.12, 12);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU,
            x = Math.cos(a),
            y = Math.sin(a);
          K.ink(0x7a4a26, KIND.paint).cyl([x * 0.1, y * 0.1, 0], [x * (R + 0.06), y * (R + 0.06), 0], 0.03, 0.03, 6);
          K.cyl([x * (R + 0.06), y * (R + 0.06), 0], [x * (R + 0.18), y * (R + 0.18), 0], 0.04, 0.026, 6);
        }
      });
    });
    // ---- the rowing boat of the lake this was, on the boat deck abaft the funnel, its rod still in it
    toy('boat', () => {
      K.ink(0x3c4146, KIND.dark);
      for (const z of [-0.65, 0.65]) K.box(-0.5, bd + 0.3, z, 0.6, 0.6, 0.09, [-0.12, 0]);
      K.ink(0xb08a52, KIND.rope).cyl([-0.4, bd + 0.85, -0.2], [0.1, bd + 2.9, 1.0], 0.022, 0.009, 5);
    });
    const boat = new THREE.Mesh(HARBOUR.geo.skiff, M.mat);
    boat.scale.setScalar(0.54);
    boat.position.set(-0.5, bd + 0.72, 0);
    boat.rotation.y = Math.PI / 2;
    boat.castShadow = boat.receiveShadow = true;
    this.toys.boat.add(boat);
  },

  /* ---- what was given for what is met at sea ---- */
  /* a flat picture on her plating: `pts` [along, up] in metres round (u0, y0) of the hull, so far off it.
     `onPlate`: along is measured on the plating itself — by stations alone a picture near the stem, where she narrows,
     comes out drawn long (the dolphin did; the orca's white was drawn so, and is kept); and any outline is cut into
     triangles, not only one seen whole from its middle */
  decal(c, s, u0, y0, pts, off, o = {}) {
    // (`o`: `plate` — along measured on her plating; `cut` — any outline cut into triangles; `slot` — a paint of hers)
    if (o === true) o = { plate: true };
    const onPlate = !!o.plate,
      cut = o.cut ?? onPlate;
    const T = TRAWLER,
      at = ([a, b]) => {
        const y = y0 + b,
          u = onPlate ? this.walk(u0, y, s, a) : u0 + a / T.LEN,
          p = T.pt(u, y, s),
          n = T.nrm(u, y, s);
        return [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off];
      },
      mid = pts.reduce((m, p) => [m[0] + p[0] / pts.length, m[1] + p[1] / pts.length], [0, 0]);
    if (!cut) {
      KIT.ink(c, KIND.paint, o.slot || 0).fan([at(mid), ...pts.map(at), at(pts[0])]);
      return;
    }
    // (cut into triangles, and those into smaller ones until none is longer than `MESH` m: a long flat triangle across
    // her rounded side sank into the plating in its middle, and the hull showed through it in slashes — the orca's
    // belly; each point laid on the plating, each triangle turned to face out of her)
    const out = T.nrm(u0, y0, s),
      memo = new Map(),
      on = q => {
        const k = q[0].toFixed(4) + ',' + q[1].toFixed(4);
        let p = memo.get(k);
        if (!p) memo.set(k, (p = at(q)));
        return p;
      },
      put = (A, B, C) => {
        const [a, b, d] = [on(A), on(B), on(C)],
          nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]),
          nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]),
          ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
        if (nx * out[0] + ny * out[1] + nz * out[2] < 0) KIT.tri(a, d, b);
        else KIT.tri(a, b, d);
      },
      split = (A, B, C) => {
        const l = [
            Math.hypot(B[0] - C[0], B[1] - C[1]),
            Math.hypot(C[0] - A[0], C[1] - A[1]),
            Math.hypot(A[0] - B[0], A[1] - B[1]),
          ],
          m = l.indexOf(Math.max(...l));
        if (l[m] <= this.MESH) return put(A, B, C);
        // (the longest side halved)
        const [P, Q, R] = m === 0 ? [A, B, C] : m === 1 ? [B, C, A] : [C, A, B],
          h = [(Q[0] + R[0]) / 2, (Q[1] + R[1]) / 2];
        split(P, Q, h);
        split(P, h, R);
      };
    KIT.ink(c, KIND.paint, o.slot || 0);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(
      pts.map(q => new THREE.Vector2(q[0], q[1])),
      []
    ))
      split(pts[i], pts[j], pts[k]);
  },
  MESH: 0.45, // m: the longest side of a triangle of a picture on her plating
  /* the station `a` m along her plating from u0, at the height y */
  walk(u0, y, s, a) {
    const du = Math.sign(a) * 0.0005;
    let u = u0,
      p = TRAWLER.pt(u, y, s),
      left = Math.abs(a);
    while (left > 1e-6) {
      const q = TRAWLER.pt(u + du, y, s),
        d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (d >= left) return u + (du * left) / d;
      left -= d;
      u += du;
      p = q;
    }
    return u;
  },
  build2() {
    const K = KIT,
      M = SHIP.model,
      { wxa, ry, bd } = M.spots,
      toy = (id, fn) => {
        K.open();
        fn();
        const m = K.mesh(M.mat);
        m.visible = false;
        M.group.add(m);
        return (this.toys[id] = m);
      },
      // (a curve through a few points, closed, as a ring of many)
      ring = (q, n = 6) => {
        const out = [];
        for (let i = 0; i < q.length; i++)
          for (let k = 0; k < n; k++) {
            const t = k / n,
              a = q[(i - 1 + q.length) % q.length],
              b = q[i],
              c = q[(i + 1) % q.length],
              d = q[(i + 2) % q.length],
              f = j =>
                0.5 *
                (2 * b[j] +
                  (c[j] - a[j]) * t +
                  (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
                  (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
            out.push([f(0), f(1)]);
          }
        return out;
      };
    /* ---- a dolphin painted on either bow, leaping: the back arched, the tail down by the anchor, the head aft over
       the name (m; the head +x, turned aft on the hull). The user's word, 2026-12-21: a leaping dolphin, as on a sign */
    const leaper = {
      body: [
        [-0.6, -0.267],
        [-0.613, -0.083],
        [-0.583, 0.117],
        [-0.508, 0.292],
        [-0.408, 0.417],
        [-0.313, 0.508],
        [-0.367, 0.547],
        [-0.42, 0.58],
        [-0.413, 0.617],
        [-0.342, 0.637],
        [-0.2, 0.63],
        [0.0, 0.592],
        [0.2, 0.525],
        [0.367, 0.433],
        [0.458, 0.35],
        [0.483, 0.292],
        [0.558, 0.253],
        [0.597, 0.2],
        [0.567, 0.142],
        [0.467, 0.137],
        [0.333, 0.167],
        [0.167, 0.147],
        [0.033, 0.13],
        [-0.017, 0.033],
        [-0.117, -0.05],
        [-0.208, -0.097],
        [-0.242, -0.067],
        [-0.217, 0.008],
        [-0.203, 0.117],
        [-0.3, 0.067],
        [-0.383, -0.05],
        [-0.43, -0.167],
        [-0.437, -0.283],
        [-0.367, -0.292],
        [-0.258, -0.333],
        [-0.22, -0.383],
        [-0.3, -0.425],
        [-0.392, -0.453],
        [-0.433, -0.483],
        [-0.467, -0.567],
        [-0.542, -0.642],
        [-0.583, -0.653],
        [-0.608, -0.617],
        [-0.592, -0.5],
        [-0.583, -0.383],
      ],
      belly: [
        [0.55, 0.172],
        [0.35, 0.185],
        [0.15, 0.168],
        [0.05, 0.152],
        [0.07, 0.235],
        [0.2, 0.275],
        [0.37, 0.262],
        [0.5, 0.215],
      ],
      eye: [[0.367, 0.325]][0],
    };
    toy('leaper', () => {
      for (const s of [1, -1]) {
        const the = (c, pts, off) =>
          this.decal(
            c,
            s,
            ...this.LEAPS,
            pts.map(p => [-p[0] * this.LEAP, p[1] * this.LEAP]),
            off,
            true
          );
        the(0x9cc7e0, ring(leaper.body, 4), 0.02);
        the(0xf4f7f8, ring(leaper.belly, 4), 0.026);
        const [ex, ey] = leaper.eye;
        the(
          0x0d1418,
          Array.from({ length: 8 }, (_, k) => [
            ex + 0.024 * Math.cos((k / 8) * TAU),
            ey + 0.024 * Math.sin((k / 8) * TAU),
          ]),
          0.032
        );
      }
    });
    // ---- a humpback's flukes, dark blue, on both sides of the funnel
    /* ---- the kraken's arms painted on her sides, amidships: curling up out of the sea she floats in (the hidden award,
       stage 14) */
    toy('kraken', () => {
      const K2 = this.KRAKEN,
        n = K2.N;
      for (const s of [1, -1])
        for (const [u0, lean, sway, len, curl, w0, bends, from, tight, taper] of K2.ARMS) {
          /* its middle line walked up from its root by a heading that sways to and fro and, over its last part, turns
             ever faster: the tip rolls up (as a line of so many straight pieces with a taper it was a triangle) */
          const mid = [[0, 0]],
            ds = len / n,
            width = t => w0 * Math.pow(1 - t, taper) + 0.03;
          let th = Math.PI / 2 + lean * s,
            top = 0;
          for (let i = 1; i <= n; i++) {
            const t = i / n,
              p = mid[i - 1];
            th =
              Math.PI / 2 +
              lean * s +
              sway * Math.sin(t * Math.PI * bends) * s +
              curl * s * TAU * Math.pow(smoothstep(from, 1, t), tight);
            mid.push([p[0] + Math.cos(th) * ds, p[1] + Math.sin(th) * ds]);
            top = Math.max(top, mid[i][1] + width(t) / 2);
          }
          // (one too tall is drawn smaller, whole: the bulwark's top is the end of her plating)
          const foot = Math.max(K2.FOOT, -K2.KEEL * TRAWLER.draft(u0)),
            k = Math.min(1, (K2.TOP - foot) / top),
            w = t => (width(t) * k) / 2;
          for (const q of mid) ((q[0] *= k), (q[1] *= k));
          const side = (i, sgn) => {
              const a = mid[Math.max(0, i - 1)],
                b = mid[Math.min(n, i + 1)],
                l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
                h = w(i / n) * sgn;
              return [mid[i][0] - ((b[1] - a[1]) / l) * h, mid[i][1] + ((b[0] - a[0]) / l) * h];
            },
            out = [];
          for (let i = 0; i <= n; i++) out.push(side(i, 1));
          for (let i = n; i >= 0; i--) out.push(side(i, -1));
          this.decal(K2.C, s, u0, foot, out, 0.02, true);
          // its suckers, pale, in a row along the inside of the curl
          for (let i = 4; i < n * 0.85; i += 2) {
            const t = i / n,
              r = w(t) * 0.3,
              c = side(i, 0.45 * Math.sign(curl * s));
            this.decal(
              K2.S,
              s,
              u0,
              foot,
              Array.from({ length: 6 }, (_, j) => [
                c[0] + Math.cos((j / 6) * TAU) * r,
                c[1] + Math.sin((j / 6) * TAU) * r,
              ]),
              0.026,
              true
            );
          }
        }
    });
    toy('flukes', () => {
      for (const s of [1, -1]) {
        const z = y => s * (0.6 - (0.1 * y) / 2.5 + 0.012),
          p = (x, y) => [1.0 + x, bd + y, z(y)],
          tail = ring(
            [
              [0, -0.05],
              [-0.08, 0.42],
              [-0.5, 0.82],
              [-0.36, 0.86],
              [0, 0.62],
              [0.36, 0.86],
              [0.5, 0.82],
              [0.08, 0.42],
            ],
            4
          );
        K.ink(0x22384f, KIND.paint).fan([
          p(0, 0.6),
          ...tail.map(q => p(q[0], q[1] + 0.35)),
          p(tail[0][0], tail[0][1] + 0.35),
        ]);
      }
    });
    // ---- the ghost's lantern on the mast: a cage of brass, a pale green light in it
    const lamp = [wxa + 1.18, ry + 3.15, 0];
    toy('lantern', () => {
      K.ink(0x8a7a3a, KIND.paint).box(lamp[0], lamp[1] + 0.22, 0, 0.22, 0.05, 0.22);
      K.box(lamp[0], lamp[1] - 0.2, 0, 0.24, 0.05, 0.24);
      for (const x of [-1, 1]) for (const z of [-1, 1]) K.box(lamp[0] + x * 0.1, lamp[1], z * 0.1, 0.025, 0.42, 0.025);
      K.ink(0x6dffb4, KIND.lamp).box(lamp[0], lamp[1], 0, 0.15, 0.32, 0.15);
      K.ink(0x23262a, KIND.dark).cyl([lamp[0], lamp[1] + 0.24, 0], [lamp[0] - 0.12, lamp[1] + 0.5, 0], 0.012, 0.012, 4);
    });
    this.lantern = { p: lamp, w: new V3(), c: new THREE.Color(0x5dffa8) };
    /* ---- Bravo Zulu, "well done" in the navies' flags, on the starboard yardarm: B (red, swallow-tailed) over Z
       (yellow, blue, red, black); each flies aft, a little out from the halyard, and the two swing round it on the wind
       as the heart balloon does (a mesh of their own, `this.bzFlags`, turned about the halyard) */
    const hx = wxa + 1.06,
      hz = 1.18,
      ht = ry + 3.08;
    toy('bz', () => {
      K.ink(0xe8e2d0, KIND.rope);
      K.tube(
        [
          [hx, ry + 3.2, hz],
          [hx, ry + 0.02, hz],
        ],
        0.012,
        4
      );
    });
    {
      const { W, H, GAP } = this.BZ,
        flag = (y, parts) => {
          const at = (u, v) => [-0.04 - u * W, y - ht - v * H, 0.06 * u * Math.sin(u * 3.2)];
          for (const [c, pts] of parts) K.ink(c, KIND.paint).fan(pts.map(q => at(q[0], q[1])));
        },
        mid = [0.5, 0.5];
      K.open();
      flag(ht, [
        [
          0xc8282a,
          [
            [0, 0.5],
            [0, 0],
            [1, 0],
            [0.72, 0.5],
            [1, 1],
            [0, 1],
          ],
        ],
      ]);
      flag(ht - H - GAP, [
        [0xf2c318, [[0, 0], [1, 0], mid]],
        [0x1d4f9c, [[1, 0], [1, 1], mid]],
        [0xc8282a, [[1, 1], [0, 1], mid]],
        [0x141414, [[0, 1], [0, 0], mid]],
      ]);
      this.bzFlags = K.mesh(M.mat);
      this.bzFlags.position.set(hx, ht, hz);
      this.toys.bz.add(this.bzFlags);
    }
    /* ---- the feasts' ornaments ---- */
    const { wxf, wwa, wwf, wy1, gantry } = M.spots,
      T = TRAWLER,
      hang = (a, b, sag) => t => [
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t) - sag * 4 * t * (1 - t),
        lerp(a[2], b[2], t),
      ],
      // (a flat outline of any shape, cut into triangles, each point put where `at` says)
      flat = (pts, at) => {
        const P = pts.map(at);
        for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(
          pts.map(q => new THREE.Vector2(q[0], q[1])),
          []
        ))
          K.tri(P[i], P[j], P[k]);
      },
      // (a round thing on a grid: `r(θ, φ)` its radius out from c, `h` how high it is to its radius)
      ball = (c, R, h, rib, nu = 20, nv = 8) =>
        K.skin(
          Array.from({ length: nv + 1 }, (_, i) => {
            const f = -Math.PI / 2 + (i / nv) * Math.PI;
            return Array.from({ length: nu + 1 }, (_, j) => {
              const a = (j / nu) * TAU,
                r = R * rib(a) * Math.cos(f);
              return [
                c[0] + r * Math.cos(a),
                c[1] + R * h * Math.sin(f) * (1 - 0.12 * Math.cos(f)),
                c[2] + r * Math.sin(a),
              ];
            });
          })
        );
    // ---- a Christmas tree lashed on top of the gantry, as trawlers have it, with a star and baubles
    this.tree = [];
    toy('tree', () => {
      const [gx, gy] = gantry,
        T2 = this.TREE;
      K.ink(0x5a3a22, KIND.paint).cyl([gx, gy, 0], [gx, gy + 0.3, 0], 0.07, 0.06, 6);
      K.ink(0x1f5a30, KIND.paint);
      for (const [y0, y1, r] of T2.TIERS) K.cyl([gx, gy + y0, 0], [gx, gy + y1, 0], r, 0.02, 12);
      const top = gy + T2.TIERS.at(-1)[1];
      K.ink(0xffd35a, KIND.lamp);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + Math.PI / 2,
          b = a + Math.PI / 5;
        K.fan([
          [gx, top + 0.12, 0],
          [gx + Math.cos(a) * 0.17, top + 0.12 + Math.sin(a) * 0.17, 0],
          [gx + Math.cos(b) * 0.07, top + 0.12 + Math.sin(b) * 0.07, 0],
          [gx + Math.cos(a + (2 * Math.PI) / 5) * 0.17, top + 0.12 + Math.sin(a + (2 * Math.PI) / 5) * 0.17, 0],
        ]);
      }
      this.tree.push({ p: [gx, top + 0.12, 0], c: new THREE.Color(0xffd35a), w: new V3(), star: true });
      const rnd = seeded(0x7ee);
      for (let i = 0; i < T2.BAUBLES; i++) {
        const [y0, y1, r] = T2.TIERS[i % T2.TIERS.length],
          t = 0.15 + rnd() * 0.5,
          a = rnd() * TAU,
          y = gy + lerp(y0, y1, t) - 0.04,
          rr = r * (1 - t) + 0.03,
          c = this.COLS[i % this.COLS.length],
          p = [gx + Math.cos(a) * rr, y, Math.sin(a) * rr];
        K.ink(c, KIND.lamp).box(p[0], p[1], p[2], 0.08, 0.08, 0.08);
        this.tree.push({ p, c: new THREE.Color(c), w: new V3() });
      }
    });
    // ---- a garland in swags under the wheelhouse roof's brow, its bulbs running round
    this.garland = [];
    toy('garland', () => {
      const G = this.GARLAND,
        y = wy1 - 0.03,
        f = wwf + 0.27,
        a = wwa + 0.25,
        x0 = wxa - 0.22,
        x1 = wxf + 0.16,
        sides = [
          [
            [x0, y, -a],
            [x1, y, -f],
          ],
          [
            [x1, y, -f],
            [x1, y, f],
          ],
          [
            [x1, y, f],
            [x0, y, a],
          ],
        ];
      let n = 0;
      for (const [A, B] of sides) {
        const L = Math.hypot(B[0] - A[0], B[2] - A[2]),
          swags = Math.max(2, Math.round(L / G.SWAG));
        for (let k = 0; k < swags; k++) {
          const line = hang(
            [lerp(A[0], B[0], k / swags), y, lerp(A[2], B[2], k / swags)],
            [lerp(A[0], B[0], (k + 1) / swags), y, lerp(A[2], B[2], (k + 1) / swags)],
            G.SAG
          );
          K.ink(0x1d3a24, KIND.rope).tube(
            Array.from({ length: 7 }, (_, i) => line(i / 6)),
            0.016,
            4
          );
          for (let i = 1; i < G.ON; i++) {
            const p = line(i / G.ON),
              c = this.COLS[n % this.COLS.length];
            K.ink(c, KIND.lamp).cyl([p[0], p[1], p[2]], [p[0], p[1] - 0.09, p[2]], 0.035, 0.025, 6);
            this.garland.push({ p: [p[0], p[1] - 0.05, p[2]], c: new THREE.Color(c), w: new V3(), i: n++ });
          }
        }
      }
    });
    // ---- two jack-o'-lanterns on the wheelhouse roof's fore corners, their faces outboard, a candle in each (on the
    // forecastle the bulwark hid them)
    this.pumpkins = [];
    toy('pumpkin', () => {
      const P = this.PUMPKIN;
      for (const s of [1, -1]) {
        const c = [wxf + P.AT, ry + P.R * P.H, s * P.OUT];
        K.ink(0xe8731c, KIND.paint);
        ball(c, P.R, P.H, a => 1 - 0.09 * Math.pow(Math.abs(Math.sin(a * 4)), 0.6), 24, 8);
        K.ink(0x5b6b2a, KIND.paint).cyl(
          [c[0], c[1] + P.R * P.H * 0.9, c[2]],
          [c[0] + 0.04, c[1] + P.R * P.H + 0.12, c[2]],
          0.04,
          0.03,
          6
        );
        // the face, on the pumpkin's own skin (u along her, v up, of its radius): eyes, a nose, a grin
        const on = ([u, v]) => {
          const q = 1 - u * u - v * v;
          return [c[0] + u * P.R, c[1] + v * P.R * P.H, c[2] + s * (P.R * Math.sqrt(Math.max(0.02, q)) + 0.012)];
        };
        K.ink(0xffc24a, KIND.lamp);
        for (const e of [-1, 1])
          flat(
            [
              [e * 0.18, 0.1],
              [e * 0.5, 0.1],
              [e * 0.34, 0.42],
            ],
            on
          );
        flat(
          [
            [-0.07, -0.06],
            [0.07, -0.06],
            [0, 0.08],
          ],
          on
        );
        flat(
          [
            [-0.52, -0.2],
            [-0.25, -0.3],
            [-0.15, -0.24],
            [0, -0.32],
            [0.15, -0.24],
            [0.25, -0.3],
            [0.52, -0.2],
            [0.38, -0.42],
            [0.15, -0.52],
            [0.05, -0.45],
            [-0.05, -0.53],
            [-0.2, -0.5],
            [-0.4, -0.4],
          ],
          on
        );
        this.pumpkins.push({ p: [c[0], c[1], c[2] + s * P.R * 1.1], c: new THREE.Color(0xff9a30), w: new V3() });
      }
    });
    // ---- a heart-shaped balloon on a string from the wheelhouse roof's after corner, swaying
    toy('heart', () => {
      K.ink(0x9aa0a4, KIND.dark).box(wxa - 0.05, wy1 + 0.17, wwa + 0.05, 0.1, 0.1, 0.1);
    });
    {
      const B = this.HEART,
        k = B.SIZE / 17,
        heart = t => [
          16 * Math.pow(Math.sin(t), 3) * k,
          (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 17) * k,
        ],
        mid = [0, 15 * k];
      K.open();
      K.ink(0xe8e2d0, KIND.rope).tube(
        [
          [0, 0, 0],
          [0.05, B.LINE * 0.5, 0.03],
          [0, B.LINE, 0],
        ],
        0.008,
        3
      );
      K.ink(0xd8202e, KIND.paint).skin(
        Array.from({ length: 9 }, (_, i) => {
          const f = -Math.PI / 2 + (i / 8) * Math.PI;
          return Array.from({ length: 33 }, (_, j) => {
            const h = heart((j / 32) * TAU);
            return [
              mid[0] + (h[0] - mid[0]) * Math.cos(f),
              B.LINE + mid[1] + (h[1] - mid[1]) * Math.cos(f),
              B.DEEP * Math.sin(f),
            ];
          });
        })
      );
      this.balloon = K.mesh(M.mat);
      this.balloon.position.set(wxa - 0.05, wy1 + 0.22, wwa + 0.05);
      this.toys.heart.add(this.balloon);
    }
    /* ---- a searchlight on the wheelhouse roof (the user, 2026-12-21; for riding out a storm by night): its head
       sweeps the sea ahead and to either side, and by night its beam is drawn — a cone of light as a lighthouse's —
       and lights the water where it falls (`WATER.U.spot…`) */
    const SL = this.SEARCH,
      sx = M.spots.wxf + SL.AT[0],
      sz = SL.AT[1];
    toy('searchlight', () => {
      K.ink(0x2a2f34, KIND.dark).cyl([sx, ry, sz], [sx, ry + 0.05, sz], 0.2, 0.2, 12);
      K.cyl([sx, ry + 0.05, sz], [sx, ry + SL.UP, sz], 0.07, 0.06, 8);
    });
    {
      K.open();
      // (about its own pivot: a yoke, the drum along +x, its glass forward)
      K.ink(0x2a2f34, KIND.dark).box(0, 0.03, 0, 0.14, 0.06, 0.56);
      for (const z of [-0.26, 0.26]) K.box(0, 0.15, z, 0.07, 0.26, 0.04);
      K.ink(0x3c4349, KIND.paint).cyl([-0.26, 0.22, 0], [0.18, 0.22, 0], 0.19, 0.22, 14);
      K.ink(0x23282c, KIND.dark).cyl([-0.26, 0.22, 0], [-0.3, 0.22, 0], 0.16, 0.16, 12);
      K.ink(0xfff2d6, KIND.lamp).cyl([0.18, 0.22, 0], [0.2, 0.22, 0], 0.2, 0.2, 14);
      this.head = K.mesh(M.mat);
      this.head.position.set(sx, ry + SL.UP, sz);
      this.toys.searchlight.add(this.head);
      const g = new THREE.CylinderGeometry(SL.R, 0.18, SL.LEN, 16, 1, true);
      g.translate(0, SL.LEN / 2, 0);
      g.rotateZ(-Math.PI / 2);
      const { Fn, uv, float, abs, dot, normalize, normalView, positionView, vec4, uniform } = THREE.TSL,
        m = new THREE.MeshBasicNodeMaterial({
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        });
      this.beamK = uniform(0);
      m.colorNode = Fn(() => {
        const v = uv().y,
          along = float(1).sub(v).pow(1.5).mul(v.mul(30).min(1)),
          k = along.mul(abs(dot(normalize(normalView), normalize(positionView))).pow(2)).mul(this.beamK);
        return vec4(k, k.mul(0.94), k.mul(0.82), 1);
      })();
      this.beam = new THREE.Mesh(g, m);
      this.beam.position.set(0.2, 0.22, 0);
      this.beam.renderOrder = 5;
      this.beam.frustumCulled = false;
      this.head.add(this.beam);
    }
    // ---- the orca's white: a patch behind the eye, her belly, a grey saddle
    toy('orca', () => {
      for (const s of [1, -1]) {
        const f = p => [p[0] * s, p[1]];
        this.decal(
          0xf2f3ef,
          s,
          0.88,
          3.15,
          ring([
            [-0.9, -0.1],
            [-0.1, 0.12],
            [0.7, 0.12],
            [0.2, -0.16],
            [-0.5, -0.22],
          ]).map(f),
          0.016,
          { cut: true, slot: 5 }
        );
        this.decal(
          0xf2f3ef,
          s,
          0.5,
          1.55,
          ring([
            [-5, -0.1],
            [-2, 0.28],
            [2.5, 0.35],
            [5.5, 0.1],
            [3, -0.2],
            [-2.5, -0.22],
          ]).map(f),
          0.016,
          { cut: true, slot: 5 }
        );
        this.decal(
          0x777f84,
          s,
          0.2,
          2.7,
          ring([
            [-1.4, -0.1],
            [0, 0.22],
            [1.4, -0.06],
            [0, -0.26],
          ]).map(f),
          0.016,
          { cut: true, slot: 6 }
        );
      }
    });
    /* ---- with the haze grey, her hull number on either bow as a warship has it: white block figures edged black, level
       with her name just forward of it (the user, 2026-12-21), over the painted dolphin if she wears it — the black edge
       keeps them apart */
    toy('number', () => {
      const { NO, AT, Y, H, W, GAP, T: t, C: c, EDGE } = this.HULLNO,
        ci = c * 0.6,
        // (a nought without a hole: two halves)
        half = [
          [W / 2, H],
          [c, H],
          [0, H - c],
          [0, c],
          [c, 0],
          [W / 2, 0],
          [W / 2, t],
          [t + ci, t],
          [t, t + ci],
          [t, H - t - ci],
          [t + ci, H - t],
          [W / 2, H - t],
        ],
        FIG = {
          0: [half, half.map(p => [W - p[0], p[1]])],
          7: [
            [
              [0, H],
              [W, H],
              [W, H - t],
              [W * 0.42 + t, 0],
              [W * 0.42, 0],
              [W - t * 1.25, H - t],
              [0, H - t],
            ],
          ],
        },
        wide = NO.length * W + (NO.length - 1) * GAP;
      // (an outline pushed out by r all round: each corner along the middle of its two sides' normals, a sharp one no
      // further than `MITRE` times r)
      const grow = (p, r) => {
        let A = 0;
        for (let i = 0; i < p.length; i++) {
          const a = p[i],
            b = p[(i + 1) % p.length];
          A += a[0] * b[1] - b[0] * a[1];
        }
        const o = A > 0 ? 1 : -1,
          nrm = (a, b) => {
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            return [((b[1] - a[1]) / l) * o, (-(b[0] - a[0]) / l) * o];
          };
        return p.map((q, i) => {
          const m = nrm(p[(i - 1 + p.length) % p.length], q),
            n = nrm(q, p[(i + 1) % p.length]),
            k = Math.min(this.MITRE, 1 / Math.max(0.2, (1 + m[0] * n[0] + m[1] * n[1]) / 2));
          return [q[0] + ((m[0] + n[0]) / 2) * k * r, q[1] + ((m[1] + n[1]) / 2) * k * r];
        });
      };
      for (const s of [1, -1])
        for (const [colour, r, off] of [
          [0x111316, EDGE, 0.036],
          [0xf1f0ea, 0, 0.042],
        ])
          [...NO].forEach((d, i) => {
            const x0 = i * (W + GAP) - wide / 2;
            // (read from outside: to starboard the bow is on the right, to port on the left)
            for (const p of FIG[d])
              this.decal(
                colour,
                s,
                AT,
                Y,
                (r ? grow(p, r) : p).map(q => [(x0 + q[0]) * s, q[1]]),
                off,
                true
              );
          });
    });
  },

  /* the searchlight: its head always on the sweep; by night its beam, the glow of its glass and its pool on the sea */
  sweep() {
    const S = this.SEARCH,
      U = WATER.U,
      on = this.toys.searchlight.visible ? SHIP.lights : 0;
    this.head.rotation.set(0, S.SWEEP * Math.sin(this.t * S.RATE) + 0.2 * Math.sin(this.t * S.RATE * 2.7), -S.TILT);
    this.beam.visible = on > 0.02;
    this.beamK.value = on * S.BEAM;
    if (!this.beam.visible) {
      U.spotLight.value.setRGB(0, 0, 0);
      return;
    }
    // (where its axis meets the sea)
    this.head.updateMatrixWorld();
    const p = _sp.set(0.2, 0.22, 0).applyMatrix4(this.head.matrixWorld),
      d = _sd.set(1, 0, 0).transformDirection(this.head.matrixWorld);
    FX.glow.add(_sg.copy(p).addScaledVector(d, 0.1), this.lampC, 1.3, on);
    if (d.y > -0.01) {
      U.spotLight.value.setRGB(0, 0, 0);
      return;
    }
    const t = p.y / -d.y;
    U.spotAt.value.set(p.x + d.x * t, 0, p.z + d.z * t);
    U.spotDir.value.set(d.x, 0, d.z).normalize();
    U.spotFrom.value.copy(p);
    U.spotSize.value.set(...S.SIZE);
    U.spotLight.value.copy(this.lampC).multiplyScalar(on * S.POOL);
  },
  lampC: new THREE.Color(0xfff0d4),
  /* the orca's white is drawn while it is worn, or still fading into the hull's colour; the hull number with the haze
     grey */
  orcaOn() {
    const a = this.slots.white.value,
      b = this.slots.hull.value;
    this.toys.orca.visible =
      LOG.d.look.hull === 'orca' || Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) > 0.01;
    this.toys.number.visible = LOG.d.look.hull === 'haze';
  },
  /* ---- every step: paint that dries, the cat's tail, the lights ---- */
  update(dt) {
    this.t += dt;
    const k = 1 - Math.exp((-dt * 3) / this.DRY);
    for (const part in this.slots) this.slots[part].value.lerp(this.want[part], k);
    this.orcaOn();
    if (this.said !== this.name()) this.write();
    if (this.toys.cat.visible) {
      // (now and then it has a thought)
      const a = Math.sin(this.t * 0.31) > 0.4 ? 1 : 0.15;
      this.tail.rotation.y = 0.35 + a * 0.5 * Math.sin(this.t * 1.9);
    }
    if (this.toys.lantern.visible) {
      const L = this.lantern;
      FX.glow.add(
        SHIP.local(_rp.set(...L.p), L.w),
        L.c,
        1.1,
        0.25 + 0.85 * SHIP.lights + 0.08 * Math.sin(this.t * 1.7)
      );
    }
    const glow = (b, size, k) => FX.glow.add(SHIP.local(_rp.set(b.p[0], b.p[1], b.p[2]), b.w), b.c, size, k);
    if (this.toys.tree.visible)
      for (let i = 0; i < this.tree.length; i++) {
        const b = this.tree[i];
        if (b.star) glow(b, 1.0, 0.2 + 0.8 * SHIP.lights);
        else if (SHIP.lights > 0.02) glow(b, 0.5, SHIP.lights * (0.45 + 0.35 * Math.sin(this.t * 2.1 + i * 2.3)));
      }
    if (this.toys.garland.visible && SHIP.lights > 0.02)
      for (const b of this.garland)
        // (they run round the house, a light at a time chasing the next)
        glow(b, 0.6, SHIP.lights * (0.25 + 0.6 * Math.max(0, Math.sin(this.t * 3 - b.i * 0.9))));
    if (this.toys.pumpkin.visible)
      for (const b of this.pumpkins)
        glow(b, 0.9, (0.15 + 0.75 * SHIP.lights) * (0.85 + 0.15 * Math.sin(this.t * 9 + b.p[2])));
    if (this.toys.heart.visible) {
      // (it rides the wind over her and nods to her pitching)
      this.balloon.rotation.x = 0.12 * Math.sin(this.t * 0.8) + 0.06 * Math.sin(this.t * 2.3);
      this.balloon.rotation.z = 0.15 + 0.08 * Math.sin(this.t * 1.1 + 1);
    }
    if (this.toys.bz.visible) {
      // (round the halyard, and a little up and down with her roll)
      this.bzFlags.rotation.y = this.BZ.SWING * Math.sin(this.t * 0.7 + 2) + 0.07 * Math.sin(this.t * 1.9);
      this.bzFlags.rotation.x = 0.05 * Math.sin(this.t * 1.3);
    }
    this.sweep();
    if (this.toys.lights.visible && SHIP.lights > 0.02)
      for (let i = 0; i < this.bulbs.length; i++) {
        const b = this.bulbs[i];
        FX.glow.add(
          SHIP.local(_rp.set(b.p[0], b.p[1], b.p[2]), b.w),
          b.c,
          0.85,
          // (a little livelier under music: they sway, they do not blink)
          SHIP.lights * (0.62 + 0.12 * Math.sin(this.t * 1.3 + i * 1.7) * (0.5 + MOOD.sparkle))
        );
      }
  },
};
const _rp = new V3(),
  _sp = new V3(),
  _sd = new V3(),
  _sg = new V3();
