'use strict';
/* ===== The sky =====
   `SKY.at(direction, mode)` is the sky as a function of direction, in TSL — one function for three users:
     'full'  the dome: the gradient, the sun's and the moon's discs, stars, clouds lit from the sun's side;
     'soft'  what the water mirrors: the gradient, the glow round the lights, clouds without their shading;
     'air'   the colour of the distance: the gradient and the glow only.
   **The mist** (`MIST`) lies on the sea: there is no line where the water ends. Everything that has a distance takes the
   same colour by the same rule (`mist`, `mistAt`): the sheet from some hundred metres out, more and more; the dome a
   few degrees up from the horizon, less and less; an island or a ship (js/main.js, `AIR`) more at its foot than at its
   top. It is thicker about dawn and dusk, and wanders a little by itself.
   The dome is a mesh that follows the camera, drawn last (only where nothing else is). The isometric view never sees it
   — an orthographic view has no horizon — but its water still mirrors `SKY.at`.

   **The sun and the moon ride low arcs across the southern sky**, as far north in winter: up in the south-east, 16°
   at the highest, down in the south-west. The horizon view looks south with a frame 18° of sky high, so both are in
   the picture for as long as they are up, the light is always low (long reflections on the water, relief on the
   waves), and yet nothing is faked: the discs, the light on the scene and the path on the water are one direction.
   The moon's phase is the real one for the PC's date. */
const _skyCol = new THREE.Color();
const SKY = {
  R: 9000, // the dome's radius, inside the horizon camera's far plane
  /* a body's arc: how far each side of south it rises and sets, how high it climbs — degrees */
  SUN: { sweep: 36, top: 16 },
  MOON: { sweep: 33, top: 13.5 },
  SUN_R: 1.35, // the discs' radii, degrees (the real ones are a quarter of a degree: a speck on a screen)
  MOON_R: 1.25,
  MOON_COL: 0xcfd8f0,
  U: null,
  mesh: null,
  at: null,
  sunDir: new V3(0, 1, 0),
  moonDir: new V3(0, 1, 0),
  light: new V3(0, 1, 0), // towards the light that is up (the sun, else the moon)
  lightK: 1, // its strength, 0..1
  moonlit: 0, // 1 while that light is the moon's
  phase: 0.5, // the moon's: 0 new, 0.5 full
  cover: 0.4, // how much of the sky the clouds take, 0..1
  drift: new THREE.Vector2(),
  DRIFT: 10, // where `drift` wraps: a whole number of tiles at both rates it is read at
  SWAY: 1000, // where the aurora's `sway` wraps: a whole number of tiles at every rate (a float32 uniform, run for days)
  /* M: m over which the mist has taken most of what is seen through it; POW: how late it begins; UP: how far up the sky
     it reaches (a sine: 0.03 is 1.7°); TOP: m over the sea it thins away in; PALE: how much of the palette's own fog is
     in its colour; DUSK: how much thicker it is with the sun at the horizon; MOON: how much of the
     moon's light is in it under the moon */
  MIST: { M: 2800, POW: 1.3, UP: 0.03, TOP: 110, PALE: 0.35, DUSK: 0.5, MOON: 0.13 },
  mistK: 1,

  init(scene) {
    const {
      Fn,
      If,
      uniform,
      positionLocal,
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
      sqrt,
      fract,
      floor,
      length,
      smoothstep: ss,
    } = THREE.TSL;
    const col = () => uniform(new THREE.Color()),
      dir = () => uniform(new V3(0, 1, 0));
    const U = (this.U = {
      top: col(),
      hor: col(),
      sunCol: col(),
      moonCol: uniform(new THREE.Color(this.MOON_COL)),
      sunDir: dir(),
      moonDir: dir(),
      sunK: uniform(1), // how much of each is seen (they fade at the horizon)
      moonK: uniform(0),
      moonX: dir(), // the moon's disc: its right and up in the sky, and where its light comes from in that frame
      moonY: dir(),
      moonL: dir(),
      star: uniform(0),
      cloud: uniform(0.4), // coverage
      cloudLit: col(), // a cloud's sunward and shaded colours
      cloudDark: col(),
      drift: uniform(new THREE.Vector2()), // the clouds' way over the sky, in texture units
      T: uniform(0),
      fog: col(), // the mist's own colour, and how thick it is (1: as MIST has it)
      mist: uniform(1),
      flash: uniform(0), // lightning, and where in the sky
      flashDir: dir(),
      aurora: uniform(0),
      shimmer: uniform(0.4),
      sway: uniform(0),
    });
    const one = x => float(1).sub(x),
      hash = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)),
      cosD = deg => Math.cos(deg * DEG);
    /* the clouds lie on a plane overhead: towards the horizon they are seen edge on, flattened into banks */
    const cloudUV = d => d.xz.div(max(d.y, 0).add(0.12)).mul(0.1),
      density = uv =>
        texture(TEX.noise, uv.add(U.drift))
          .r.mul(0.72)
          .add(texture(TEX.noise, uv.mul(3.3).add(U.drift.mul(2.1))).g.mul(0.28)),
      cover = n => ss(one(U.cloud).sub(0.1), one(U.cloud).add(0.16), n);

    /* the mist's colour on a level bearing d (a unit vector; its height is not asked) */
    this.mist = d => {
      const f = vec3(d.x, 0.02, d.z).normalize(),
        // (the moon lights it over its own path on the sea: dark there, it would cut the path off with a line)
        m = max(dot(f, U.moonDir.mul(vec3(1, 0, 1)).normalize()), 0);
      return mix(this.at(f, 'air'), U.fog, this.MIST.PALE).add(
        U.moonCol.mul(pow(m, 70).mul(this.MIST.MOON).mul(U.moonK))
      );
    };
    /* how much of it lies between the eye and something `dist` m off */
    this.mistAt = dist => one(dist.mul(U.mist).div(this.MIST.M).pow(this.MIST.POW).negate().exp());
    /* the northern lights: two curtains hung round the horizon. Where along it a thing is, is read off a circle in the
       noise (no angle: an angle has a seam). Each has a sharp lower hem that wanders, rays that run up from it and fade,
       green below and violet above; what the water mirrors of it has no rays. */
    this.aurora = (d, mode) => {
      const flat = d.xz.div(length(d.xz).max(0.001)),
        one2 = (r, at, high, seed) => {
          const n = texture(TEX.noise, flat.mul(r).add(vec2(seed, U.sway.mul(0.013).add(seed)))).r,
            hem = n.sub(0.5).mul(0.2).add(at),
            v = d.y.sub(hem),
            body = ss(-0.004, 0.018, v).mul(max(v, 0).mul(high).negate().exp()),
            // (it is not all round: it comes and goes along the horizon)
            here = ss(0.36, 0.62, texture(TEX.noise, flat.mul(0.17).add(vec2(U.sway.mul(0.004), seed))).g);
          // (a rough sea smears it up and down; from above, all that is left is its colour)
          if (mode === 'soft')
            return [abs(v).mul(5).negate().exp().mul(here.mul(0.8).add(0.12)).mul(0.38).add(d.y.mul(0.14)), v];
          const rays = texture(TEX.noise, flat.mul(r * 5.5).add(vec2(U.sway.mul(0.05), seed))).g,
            fine = texture(TEX.noise, flat.mul(r * 17).add(vec2(U.sway.mul(-0.09), seed))).b,
            k = mix(float(0.62), ss(0.3, 0.75, rays.mul(0.7).add(fine.mul(0.3))).mul(1.5), U.shimmer);
          return [body.mul(here).mul(k), v];
        },
        col = v => mix(vec3(0.1, 0.95, 0.5), vec3(0.5, 0.22, 0.85), ss(0.03, 0.22, v)),
        [a, va] = one2(0.23, 0.07, 7, 0.31);
      if (mode === 'soft') return col(va).mul(a).mul(U.aurora);
      const [b, vb] = one2(0.31, 0.15, 9, 0.74);
      return col(va).mul(a).add(col(vb).mul(b).mul(0.6)).mul(U.aurora);
    };
    this.at = (d, mode) => {
      const y = max(d.y, 0),
        sd = max(dot(d, U.sunDir), 0),
        md = max(dot(d, U.moonDir), 0),
        c = mix(U.hor, U.top, pow(y.div(0.42).min(1), 0.6)).toVar();
      // the glow round each light: wide and faint, then close and bright
      c.addAssign(
        U.sunCol.mul(
          pow(sd, 6)
            .mul(0.1)
            .add(pow(sd, 48).mul(0.22))
            .add(pow(sd, 700).mul(mode === 'air' ? 0 : 0.5))
            .mul(U.sunK)
        )
      );
      c.addAssign(U.moonCol.mul(pow(md, 300).mul(0.1).add(pow(md, 40).mul(0.02)).mul(U.moonK)));
      // (the lights of the north are in the mist over the sea too: there is no line where the water that mirrors them ends)
      c.addAssign(vec3(0.01, 0.1, 0.06).mul(y.mul(22).negate().exp()).mul(U.aurora));
      if (mode === 'air') return c;
      // (ten looks at the noise: only where there is one)
      If(U.aurora.greaterThan(0.004), () => {
        c.addAssign(this.aurora(d, mode));
      });
      const uv = cloudUV(d),
        n = density(uv),
        k = cover(n)
          .mul(ss(-0.01, 0.06, d.y))
          .toVar();
      // (lightning lights the clouds from within, most of all where it is)
      const bolt = U.flash.mul(
          pow(max(dot(d, U.flashDir), 0), 9)
            .mul(1.5)
            .add(0.22)
        ),
        lit2 = vec3(0.62, 0.7, 0.95).mul(bolt);
      if (mode === 'soft') return mix(c, mix(U.cloudDark, U.cloudLit, 0.45).add(lit2.mul(0.6)), k.mul(0.9));

      // stars: a grid over the sky, a star in one cell of eleven, each with its own place, size, brightness and twinkle
      const q = d.xz.div(y.add(0.6)).mul(58),
        cell = floor(q),
        h = hash(cell),
        at2 = vec2(hash(cell.add(7.3)), hash(cell.add(19.1)))
          .mul(0.6)
          .add(0.2),
        r = length(fract(q).sub(at2)),
        tw = sin(U.T.mul(h.mul(3).add(1)).add(h.mul(40)))
          .mul(0.2)
          .add(0.8),
        star = one(ss(0.0, h.mul(0.05).add(0.035), r))
          .mul(ss(0.91, 0.912, h))
          .mul(hash(cell.add(3.7)).mul(0.7).add(0.3))
          .mul(tw);
      c.addAssign(
        vec3(0.85, 0.92, 1)
          .mul(star)
          .mul(U.star.mul(U.star))
          .mul(ss(0.0, 0.09, d.y))
          .mul(one(k))
          .mul(1.5)
      );

      // the sun's disc, bright enough to bloom
      c.addAssign(
        U.sunCol
          .mul(ss(cosD(this.SUN_R), cosD(this.SUN_R * 0.86), dot(d, U.sunDir)))
          .mul(U.sunK)
          .mul(9)
      );
      // the moon's: a sphere lit from where the sun is, so its phase and the tilt of its horns come by themselves
      const mu = dot(d, U.moonX).div(Math.sin(this.MOON_R * DEG)),
        mv = dot(d, U.moonY).div(Math.sin(this.MOON_R * DEG)),
        r2 = mu.mul(mu).add(mv.mul(mv)),
        nz = sqrt(one(r2).max(0)),
        lit = ss(-0.04, 0.14, vec3(mu, mv, nz).dot(U.moonL)),
        seas = texture(TEX.noise, vec2(mu, mv).mul(0.21).add(0.37)).g,
        face = mix(float(0.62), float(1), ss(0.35, 0.62, seas)).mul(nz.mul(0.35).add(0.65));
      // (its dark side is the sky's own colour: it hides nothing, only stars)
      c.assign(
        mix(
          c,
          U.moonCol.mul(face).mul(1.55),
          one(ss(0.9, 1.0, r2))
            .mul(ss(0.0, 0.02, dot(d, U.moonDir)))
            .mul(lit.mul(0.97).add(0.03))
            .mul(U.moonK)
        )
      );

      // clouds: brighter where the cloud thins towards the sun, a rim of light close to it; they hide what is behind
      const sun2 = U.sunDir.xz.normalize(),
        lightK = n
          .sub(density(uv.add(sun2.mul(0.022))))
          .mul(5)
          .add(0.55)
          .clamp(0, 1),
        cl = mix(U.cloudDark, U.cloudLit, lightK).add(U.sunCol.mul(pow(sd, 14).mul(0.5).mul(one(k)).mul(U.sunK)));
      c.assign(mix(c, cl.add(lit2.mul(n.mul(0.8).add(0.3))), k.mul(0.93)));
      // the mist over the horizon: all of it at the sea's edge, nothing a few degrees up
      return mix(c, this.mist(d), y.div(U.mist.mul(this.MIST.UP)).negate().exp());
    };

    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    m.colorNode = Fn(() => this.at(positionLocal.normalize(), 'full'))();
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m);
    this.mesh.scale.setScalar(this.R);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10; // after everything opaque: only the sky's own pixels are shaded
    scene.add(this.mesh);
  },

  /* a body's direction from its arc (x −1 rising … +1 setting, up −1…1): bearings round south, east of it first */
  place(a, arc, out) {
    const b = (180 + a.x * arc.sweep) * DEG,
      e = a.up * arc.top * DEG,
      c = Math.cos(e);
    return out.set(Math.sin(b) * c, Math.sin(e), -Math.cos(b) * c);
  },

  /* pal: the hour's palette; b: skyBodies(hour); ms: the date (the moon's phase) */
  update(dt, pal, b, ms) {
    const U = this.U;
    U.top.value.copy(pal.skyTop);
    U.hor.value.copy(pal.skyHor);
    U.sunCol.value.copy(pal.sun);
    U.star.value = pal.star;
    // (the palette's fog is a day's; with the sun near the horizon there is more of it)
    this.mistK =
      WEATHER.now.mist *
      (1 + this.MIST.DUSK * Math.exp(-((b.sun.up / 0.22) ** 2))) *
      (1 + 0.15 * Math.sin(T * 0.011 + 1));
    U.mist.value = this.mistK;
    U.fog.value.copy(pal.fog);
    U.T.value = T % 3600;
    this.place(b.sun, this.SUN, this.sunDir);
    this.place(b.moon, this.MOON, this.moonDir);
    U.sunDir.value.copy(this.sunDir);
    U.moonDir.value.copy(this.moonDir);
    const W = WEATHER,
      shade = W.shade();
    U.sunK.value = b.sun.vis * shade;
    U.moonK.value = b.moon.vis * shade;
    U.flash.value = W.flash;
    if (W.dir) U.flashDir.value.copy(W.dir);
    U.aurora.value = W.aurora * 0.85;
    U.shimmer.value = W.shimmer;
    // (the middle of the music sways it: it drifts by itself all the same)
    this.sway = ((this.sway || 0) + dt * (0.7 + 1.1 * MOOD.gear)) % this.SWAY;
    U.sway.value = this.sway;

    // the moon: its disc's frame in the sky, and the sun's direction in it by the phase (new: behind it, full: before it)
    this.phase = moonPhase(ms);
    const X = U.moonX.value,
      Y = U.moonY.value,
      a = this.phase * TAU;
    X.set(0, 1, 0).cross(this.moonDir).normalize();
    Y.copy(this.moonDir).cross(X).normalize();
    // the lit limb faces the sun, wherever under the horizon it is
    let sx = this.sunDir.dot(X),
      sy = this.sunDir.dot(Y);
    const sl = Math.hypot(sx, sy) || 1;
    sx /= sl;
    sy /= sl;
    U.moonL.value.set(sx * Math.sin(a), sy * Math.sin(a), -Math.cos(a));
    const full = (1 - Math.cos(a)) / 2;

    // whichever light is up lights the scene; the handover happens while both are faint
    const sun = b.sun.vis > 0.02;
    this.light.copy(sun ? this.sunDir : this.moonDir);
    if (this.light.y < 0.03) this.light.setY(0.03).normalize();
    this.lightK = (sun ? b.sun.vis : b.moon.vis * (0.35 + 0.65 * full)) * (0.12 + 0.88 * shade);
    this.moonlit = sun ? 0 : 1;

    // clouds: the coverage wanders slowly round the property's; they drift with the wind
    const want = clamp(
      WEATHER.now.cloud * CFG.clouds * (0.97 + 0.12 * Math.sin(T * 0.004) + 0.08 * Math.sin(T * 0.0131 + 2)),
      0,
      1.02
    );
    this.cover += (want - this.cover) * (1 - Math.exp(-dt * 0.2));
    U.cloud.value = this.cover;
    const v = (0.0012 + 0.0035 * WIND.k) * dt;
    // (wrapped at `DRIFT`: the detail reads it times 2.1, and at 1 the clouds' edges jumped)
    this.drift.x = wrap01((this.drift.x + Math.cos(WIND.dir) * v) / this.DRIFT) * this.DRIFT;
    this.drift.y = wrap01((this.drift.y + Math.sin(WIND.dir) * v) / this.DRIFT) * this.DRIFT;
    U.drift.value.copy(this.drift);
    // lit by the sun's colour by day and a little of it by night, shaded towards the sky above
    const day = 1 - b.night,
      L = lerp(0.14, 0.95, day) * (1 - 0.86 * WEATHER.now.gloom * (1 - 0.4 * b.night));
    U.cloudLit.value.copy(pal.sun).multiplyScalar(L).add(_skyCol.copy(pal.amb).multiplyScalar(0.42));
    U.cloudDark.value
      .copy(pal.amb)
      .lerp(pal.skyTop, 0.45)
      .multiplyScalar(lerp(0.75, 0.82, day) * (1 - 0.5 * WEATHER.now.gloom * (1 - 0.5 * b.night)));

    this.mesh.visible = CFG.cam !== 'iso';
    this.mesh.position.copy(CAM.view.position);
  },
};
