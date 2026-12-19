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
    this.slots = { hull: U.c1, house: U.c2, trim: U.c3, band: U.c4 };
    this.want = { hull: new THREE.Color(), house: new THREE.Color(), trim: new THREE.Color(), band: new THREE.Color() };
    this.names();
    this.build();
    this.dress(true);
  },
  /* the look as the log has it, put on; `at once`: the start */
  dress(atOnce) {
    const l = LOG.d.look;
    for (const part in this.slots) {
      this.want[part].setHex(AWARDS.colour(part, l[part]));
      if (atOnce) this.slots[part].value.copy(this.want[part]);
    }
    for (const id in this.toys) this.toys[id].visible = l.extras.includes(id);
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
    // ---- a ship's wheel on the house's after wall, over the working deck: oak and brass
    toy('wheel', () => {
      const c = [-0.4 - 0.14, TRAWLER.DECK + 1.75, -0.55],
        R = 0.5;
      K.at([...c, Math.PI / 2], () => {
        K.ink(0x7a4a26, KIND.paint).torus([0, 0, 0], 'z', R, 0.05, 20, 6);
        K.ink(0xdaa93f, KIND.paint).cyl([0, 0, -0.07], [0, 0, 0.07], 0.12, 0.12, 12);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU,
            x = Math.cos(a),
            y = Math.sin(a);
          K.ink(0x7a4a26, KIND.paint).cyl([x * 0.1, y * 0.1, 0], [x * (R + 0.06), y * (R + 0.06), 0], 0.03, 0.03, 6);
          K.cyl([x * (R + 0.06), y * (R + 0.06), 0], [x * (R + 0.24), y * (R + 0.24), 0], 0.042, 0.028, 6);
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

  /* ---- every step: paint that dries, the cat's tail, the lights ---- */
  update(dt) {
    this.t += dt;
    const k = 1 - Math.exp((-dt * 3) / this.DRY);
    for (const part in this.slots) this.slots[part].value.lerp(this.want[part], k);
    if (this.said !== this.name()) this.write();
    if (this.toys.cat.visible) {
      // (now and then it has a thought)
      const a = Math.sin(this.t * 0.31) > 0.4 ? 1 : 0.15;
      this.tail.rotation.y = 0.35 + a * 0.5 * Math.sin(this.t * 1.9);
    }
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
const _rp = new V3();
