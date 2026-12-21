'use strict';
/* ===== The weather put to work =====
   js/front.js says what it is; here it is eased and given to all that asks: the clouds, the mist and the light
   (js/sky.js), the wind (js/mood.js) and the sea (js/water.js), the rain and the snow, lightning, the aurora and the
   sea's glow. One object, `WEATHER.now`, read by everybody; nothing else decides on weather.
   - **Gloom** is laid over the hour's palette (`tint`): greyer and darker, the sun's share gone first. The hours stay
     what they are: a storm at noon is not a night.
   - **Rain and snow** are one instanced mesh whose drops live in the shader: a box that goes with the camera, every
     drop's place a seed, the fall a shift that wraps. Nothing is written a frame but a few uniforms.
   - **Lightning** comes by itself, every `BOLTS` s of a storm; a heavy beat brings the next one forward, never out of
     nothing. A flash is two soft flickers, at least `APART` s from the last: the picture must not strobe.
   - **The aurora** is in the sky's shader, the glow in the sea's; how much of either is here (`aurora`, `glow`): the
     night, a clear sky and the right waters. The highs make the one shimmer and the other glitter — from a floor.
   - Property `weather` (CFG.weather): by itself (`auto`), or held. `?weather=storm`. */
const WEATHER = {
  now: {},
  want: {},
  EASE: 9, // s a change takes to come in (a front takes minutes; this is for a held one, and for a jump)
  DROPS: 4200,
  BOLTS: [8, 20], // s between two in a full storm
  APART: 5,
  LAST: 0.75, // s a flash lasts
  FAR: [2300, 4600], // m off
  next: 6,
  since: 99,
  flashT: 9,
  flash: 0,
  aurora: 0,
  glow: 0,
  shimmer: 0.4,
  U: null,
  drops: null,
  bolts: [],
  bolt: null,
  fall: new V3(),
  hold: null, // { aurora, glow }: by hand, and for the sheets and the tests
  _c: new THREE.Color(),

  init(scene) {
    FRONT.at(this.clock(), 0, sceneHour(0), this.held(), this.now);
    this.rain(scene);
    this.strikes(scene);
  },
  clock: () => TRAWL.now(),
  held: () => (CFG.weather === 'auto' ? null : CFG.weather),

  /* ---- first in a step, after the hour's palette was read: the state, the light, the wind ---- */
  update(dt, hour) {
    const w = this.now,
      q = FRONT.at(this.clock(), WORLD.temp(ORIGIN.x + SHIP.x, ORIGIN.z + SHIP.z), hour, this.held(), this.want),
      k = 1 - Math.exp(-dt / this.EASE);
    for (const i in q) w[i] = w[i] === undefined ? q[i] : w[i] + (q[i] - w[i]) * k;
    const night = smoothstep(0.55, 0.95, SKYB.night),
      open = 1 - smoothstep(0.35, 0.85, w.cloud * Math.min(1, CFG.clouds)),
      h = this.hold || {},
      hi = (MOOD.sparkle - MOOD.FLOOR.sparkle) / (1 - MOOD.FLOOR.sparkle);
    this.aurora = (h.aurora ?? w.aurora) * night * (0.15 + 0.85 * open) * (1 - w.fog);
    this.glow = (h.glow ?? w.glow) * night * (1 - 0.7 * w.gloom);
    this.shimmer += (0.4 + 0.6 * hi - this.shimmer) * (1 - Math.exp(-dt / 0.35));
    this.light(dt);
  },
  /* the hour's colours under this sky */
  tint(pal) {
    const g = this.now.gloom,
      // (a night has little left to take)
      d = g * (1 - 0.45 * SKYB.night),
      c = this._c,
      grey = (col, mix, dark) => {
        const l = col.r * 0.3 + col.g * 0.59 + col.b * 0.11;
        col.lerp(c.setRGB(l * 0.94, l * 1.0, l * 1.08), mix * g).multiplyScalar(1 - dark * d);
      };
    grey(pal.skyTop, 0.8, 0.78);
    grey(pal.skyHor, 0.8, 0.68);
    grey(pal.amb, 0.6, 0.42);
    grey(pal.fog, 0.8, 0.68);
    grey(pal.water, 0.5, 0.5);
    grey(pal.sun, 0.5, 0);
    pal.star *= 1 - Math.min(1, g * 1.4);
  },
  /* what is left of the sun's and the moon's own light */
  shade() {
    return 1 - smoothstep(0.08, 0.5, this.now.gloom);
  },

  /* ---- rain and snow ---- */
  rain(scene) {
    const { uniform, attribute, positionGeometry, varying, vec3, vec4, float, fract, mix, normalize, cross, sin } =
        THREE.TSL,
      { smoothstep: ss, max, abs, length, cameraPosition } = THREE.TSL;
    const U = (this.U = {
        mid: uniform(new V3()), // the box's middle, its size
        box: uniform(new V3(70, 36, 70)),
        fall: uniform(new V3()), // how far they have fallen and blown, wrapped in the box
        way: uniform(new V3(0, -1, 0)), // which way they fall
        eye: uniform(new V3(0, 0, 1)), // towards the eye of the isometric view
        flat: uniform(0), // 1: that view
        size: uniform(new THREE.Vector2(0.02, 1)), // a streak's breadth and length, m
        snow: uniform(0),
        t: uniform(0),
        col: uniform(new THREE.Color(1, 1, 1)),
        a: uniform(0),
      }),
      N = CFG.low ? this.DROPS >> 1 : this.DROPS,
      geo = new THREE.InstancedBufferGeometry(),
      S = new Float32Array(N * 4),
      rnd = seeded(0x5a1);
    for (let i = 0; i < S.length; i++) S[i] = rnd();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(S, 4));
    geo.instanceCount = N;
    const s = attribute('seed', 'vec4'),
      g = positionGeometry,
      place = fract(s.xyz.add(U.fall.sub(U.mid).div(U.box)))
        .sub(0.5)
        .mul(U.box)
        .add(U.mid),
      // (a flake wanders as it comes down)
      sway = vec3(sin(U.t.add(s.w.mul(40))), 0, sin(U.t.mul(0.8).add(s.w.mul(63))))
        .mul(0.35)
        .mul(U.snow),
      at = place.add(sway),
      eye = mix(normalize(cameraPosition.sub(at)), U.eye, U.flat),
      side = normalize(cross(U.way, eye)),
      // a streak lies along its fall; a flake is as broad as long, and faces the eye
      up = mix(U.way, normalize(cross(side, eye)), U.snow),
      m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
    m.positionNode = at
      .add(side.mul(g.x.mul(U.size.x)))
      .add(up.mul(g.y.sub(0.5).mul(U.size.y)))
      .mul(1);
    const q = varying(g.xy, 'vDrop'),
      w = varying(s.w, 'vDropW'),
      // (the nearest would be bars across the picture)
      near = varying(max(ss(1.5, 6, length(cameraPosition.sub(at))), U.flat), 'vDropN'),
      line = float(1)
        .sub(abs(q.x).mul(2))
        .mul(ss(0, 0.25, q.y))
        .mul(ss(1, 0.6, q.y)),
      flake = ss(0.5, 0.2, length(vec3(q.x, q.y.sub(0.5), 0)));
    m.colorNode = vec4(U.col, mix(line, flake, U.snow).mul(U.a).mul(near).mul(w.mul(0.6).add(0.4)));
    const mesh = (this.drops = new THREE.Mesh(geo, m));
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 8;
    scene.add(mesh);
    this.N = N;
  },
  falling(dt) {
    const w = this.now,
      U = this.U,
      much = Math.min(1, w.rain + w.snow),
      D = this.drops;
    D.visible = much > 0.02;
    if (!D.visible) return;
    const iso = CFG.cam === 'iso',
      snow = w.snow / (w.rain + w.snow),
      // (as fast as it is drawn, not as it falls: real rain is faster than a frame can show)
      v = lerp(17, 2.6, snow),
      blow = WIND.k * lerp(9, 4.5, snow),
      B = U.box.value;
    if (iso) {
      const h = this.span(),
        wide = h * Math.max(1, innerWidth / innerHeight) * 1.15;
      B.set(wide, 46, wide * 1.1);
      U.mid.value.set(CAM.tgt.x, 20, CAM.tgt.z);
      U.eye.value.copy(CAM.view.position).sub(CAM.tgt).normalize();
    } else {
      B.set(46, 28, 46);
      CAM.view.getWorldDirection(U.mid.value);
      U.mid.value.multiplyScalar(21).add(CAM.view.position);
    }
    U.flat.value = iso ? 1 : 0;
    const V = _wV.set(Math.cos(WIND.dir) * blow, -v, Math.sin(WIND.dir) * blow);
    U.way.value.copy(V).normalize().negate();
    for (const k of ['x', 'y', 'z']) this.fall[k] = (this.fall[k] + V[k] * dt) % (B[k] * 1000);
    U.fall.value.copy(this.fall);
    U.snow.value = snow;
    // (wrapped where both of the flakes' sways come round whole: at 1000 every flake stepped aside at once)
    U.t.value = T % (1000 * Math.PI);
    U.size.value.set(
      lerp(iso ? 0.2 : 0.034, iso ? 0.5 : 0.1, snow) * (iso ? this.span() / 110 : 1),
      lerp(iso ? 5 : 1.5, iso ? 0.5 : 0.1, snow) * (iso ? this.span() / 110 : 1)
    );
    U.col.value
      .copy(PAL.amb)
      .lerp(PAL.skyHor, 0.6)
      .multiplyScalar(lerp(1.5, 1.25, 1 - SKYB.night));
    if (snow > 0.3) U.col.value.lerp(this._c.setRGB(1, 1, 1), 0.35 * (1 - SKYB.night));
    U.a.value = lerp(iso ? 0.5 : 0.6, 0.9, snow) * smoothstep(0, 0.2, much);
    D.geometry.instanceCount = Math.max(1, Math.round(this.N * much));
  },
  /* m of sea across the isometric frame's height */
  span: () => CAM.ortho.top - CAM.ortho.bottom,

  /* ---- lightning ---- */
  strikes(scene) {
    const { uniform, vec4, positionGeometry, varying, abs, float } = THREE.TSL;
    this.boltK = uniform(0);
    const m = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
      // (z carries how far across the ribbon a vertex is: a hot core and a soft edge)
      e = float(1).sub(abs(varying(positionGeometry.z, 'vBolt')));
    m.colorNode = vec4(
      e
        .pow(3)
        .mul(3)
        .add(e.mul(0.5))
        .mul(this.boltK)
        .mul(THREE.TSL.vec3(0.72, 0.8, 1)),
      1
    );
    m.positionNode = THREE.TSL.vec3(positionGeometry.x, positionGeometry.y, 0);
    for (let n = 0; n < 3; n++) {
      const rnd = seeded(0xb017 + n),
        P = [],
        I = [],
        // a jagged line from the cloud down, thinner as it goes; now and then one that leaves it and dies
        line = (x, y, to, w, lean, depth) => {
          let i = 0;
          while (y > to) {
            const ny = Math.max(to, y - (0.03 + rnd() * 0.05)),
              nx = x + (rnd() - 0.5) * 0.075 + lean * 0.03,
              a = P.length / 3,
              w0 = w * (1 - i * 0.02),
              w1 = w * (1 - (i + 1) * 0.02);
            P.push(x - w0, y, -1, x + w0, y, 1, nx - w1, ny, -1, nx + w1, ny, 1);
            I.push(a, a + 1, a + 3, a, a + 3, a + 2);
            if (depth < 2 && rnd() < 0.2 && y < 0.85) {
              const d = rnd() < 0.5 ? -1 : 1;
              line(nx, ny, ny - 0.1 - rnd() * 0.28, w1 * 0.5, d * (0.8 + rnd()), depth + 1);
            }
            x = nx;
            y = ny;
            i++;
          }
        };
      line(0, 1, 0, 0.0075, (rnd() - 0.5) * 0.6, 0);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setIndex(I);
      const b = new THREE.Mesh(geo, m);
      b.frustumCulled = false;
      b.visible = false;
      b.renderOrder = 11;
      scene.add(b);
      this.bolts.push(b);
    }
  },
  strike() {
    this.since = this.flashT = 0;
    this.kind = Math.random();
    if (this.bolt) this.bolt.visible = false;
    this.bolt = null;
    // (two in three are seen, somewhere in the frame; the rest only light the cloud from within)
    const az = (CAM.az + (Math.random() - 0.5) * 52) * DEG,
      far = rand(...this.FAR);
    this.dir = _wD.set(Math.sin(az), 0.16, -Math.cos(az)).normalize().clone();
    SOUND.thunder(far, az, this.now.storm);
    if (CFG.cam === 'iso' || Math.random() < 0.34) return;
    const b = (this.bolt = this.bolts[randi(0, this.bolts.length - 1)]),
      p = CAM.view.position,
      h = far * rand(0.24, 0.32);
    b.position.set(p.x + Math.sin(az) * far, 0, p.z - Math.cos(az) * far);
    // (some are seen from behind: another bolt. Never mirrored by a scale: that is another pipeline)
    b.rotation.y = Math.atan2(p.x - b.position.x, p.z - b.position.z) + (Math.random() < 0.5 ? Math.PI : 0);
    b.scale.setScalar(h);
    b.visible = true;
  },
  light(dt) {
    const s = this.now.storm;
    this.since += dt;
    if (s > 0.3) {
      this.next -= dt * s;
      // a heavy beat does not make lightning, it only does not wait for it
      if (this.since > this.APART && this.next < this.BOLTS[0] && MOOD.hit(0.55)) this.next = 0;
      if (this.next <= 0 && this.since > this.APART) {
        this.next = rand(...this.BOLTS);
        this.strike();
      }
    }
    const u = (this.flashT += dt) / this.LAST;
    // up at once, a dip, a second softer flicker, out
    this.flash = u >= 1 ? 0 : (u < 0.16 ? 1 - u * 3.4 : 0.75 * Math.pow(1 - (u - 0.16) / 0.84, 2)) * s;
    this.boltK.value = u < 0.55 ? (1 - u / 0.55) * 1.1 : 0;
    if (this.bolt && u >= 0.55) {
      this.bolt.visible = false;
      this.bolt = null;
    }
  },
  rebase(dx, dz) {
    for (const b of this.bolts) {
      b.position.x -= dx;
      b.position.z -= dz;
    }
  },
};
const _wV = new V3(),
  _wD = new V3();
