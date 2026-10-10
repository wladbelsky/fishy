'use strict';
/* Pooled particles.
 *
 * The wallpaper runs for days without a reload, so nothing here allocates per spawn: each pool is
 * one InstancedMesh sized once, and a dead particle is a slot waiting to be reused. Spawn rates run
 * off time accumulators, never per-frame counts, or they would scale with FPS.
 *
 * Everything is driven by WORLD, which means everything has a non-zero idle floor — fireflies drift
 * in silence, music only makes them busier. */

const FX_VERT = `
attribute vec3 iOffset;
attribute vec2 iSize;
attribute vec4 iTint;        // rgb + alpha
varying vec4 vTint;
void main() {
  vTint = iTint;
  vec3 p = vec3(position.xy * iSize, 0.0) + iOffset;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FX_FRAG = `
precision mediump float;
varying vec4 vTint;
void main() {
  if (vTint.a < 0.01) discard;
  gl_FragColor = vec4(vTint.rgb * vTint.a, vTint.a);   // premultiplied: additive without the black box
}`;

/* A fixed-size pool of quads. `spawn` overwrites the oldest slot, so a loud passage cannot grow it. */
class Pool {
  constructor(n, scene, order) {
    this.n = n; this.i = 0;
    this.life = new Float32Array(n);      // seconds remaining, <= 0 = free
    this.max = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n);
    this.seed = new Float32Array(n);

    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    g.instanceCount = n;
    this.off = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.size = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    for (const a of [this.off, this.size, this.tint]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iOffset', this.off);
    g.setAttribute('iSize', this.size);
    g.setAttribute('iTint', this.tint);

    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: FX_VERT, fragmentShader: FX_FRAG,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }

  spawn(x, y, vx, vy, life, w, h) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.life[i] = life; this.max[i] = life;
    this.vx[i] = vx; this.vy[i] = vy;
    this.seed[i] = Math.random() * 100;
    this.off.array[i * 3] = x; this.off.array[i * 3 + 1] = y; this.off.array[i * 3 + 2] = 0;
    this.size.array[i * 2] = w; this.size.array[i * 2 + 1] = h;
    return i;
  }

  /* each(i, t) returns the alpha for this particle, or writes extra motion itself */
  update(dt, each) {
    const o = this.off.array, c = this.tint.array;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { c[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) { c[i * 4 + 3] = 0; continue; }
      o[i * 3] += this.vx[i] * dt;
      o[i * 3 + 1] += this.vy[i] * dt;
      each(i, 1 - this.life[i] / this.max[i]);
    }
    this.off.needsUpdate = true; this.size.needsUpdate = true; this.tint.needsUpdate = true;
  }

  setTint(i, col, a) {
    const c = this.tint.array;
    c[i * 4] = col.r; c[i * 4 + 1] = col.g; c[i * 4 + 2] = col.b; c[i * 4 + 3] = a;
  }
}

const FX = {
  flies: null, glints: null, drops: null,
  GRAV: 95,                           // px/s^2: droplets arc up and fall back into the lake
  _flyAcc: 0, _glintAcc: 0,
  _col: null,

  init(fgScene) {
    this.flies = new Pool(70, fgScene, 70);
    this.glints = new Pool(48, fgScene, 46);
    this.drops = new Pool(64, fgScene, 48);
    this._dropCol = new THREE.Color();
    this._col = new THREE.Color();
    return this;
  },

  /* Water thrown up by a splash. Each droplet lives exactly as long as its arc takes to come back
   * down to where it left, so it vanishes as it meets the surface instead of falling through it. */
  splash(x, y, strength) {
    const n = 3 + Math.round(clamp(strength, 0, 1) * 8);
    for (let i = 0; i < n; i++) {
      const vy = rand(16, 34) * (0.6 + strength * 0.6), vx = rand(-16, 16);
      const big = strength > 0.6 && Math.random() < 0.35 ? 2 : 1;   // a hard splash throws some fat drops
      this.drops.spawn(x + rand(-2, 2), y + 1, vx, vy, 2 * vy / this.GRAV, big, big);
    }
  },

  /* night: 0..1 from skyBodies(). */
  update(dt, pal, sk, night) {
    const W = RENDER.W, H = RENDER.H, horizonY = (HORIZON_UV - 0.5) * H;

    // --- fireflies: a night thing. Their number follows the high end, their drift is their own.
    const want = CFG.fireflies * night * (0.35 + 0.65 * WORLD.sparkle);
    this._flyAcc += dt * want * 9;
    while (this._flyAcc >= 1) {
      this._flyAcc -= 1;
      this.flies.spawn(rand(-W * 0.5, W * 0.5), rand(-H * 0.48, horizonY + 10),
        rand(-3, 3), rand(-1.5, 2.5), rand(3.5, 9), 1, 1);
    }
    this._col.setHex(0xffe9a0);
    this.flies.update(dt, (i, u) => {
      const s = this.flies.seed[i];
      // a firefly is a lamp being switched on and off, not a fading dot
      const blink = 0.45 + 0.55 * Math.sin(T * (2.1 + s * 0.04) + s);
      const fade = Math.sin(u * Math.PI);
      this.flies.off.array[i * 3] += Math.sin(T * 0.7 + s) * dt * 4;
      this.flies.setTint(i, this._col, clamp(blink * fade, 0, 1) * 0.9);
    });

    // --- glints: brief specks on the water where the light catches a ripple
    const lit = Math.max(sk.sun.vis, sk.moon.vis);
    this._glintAcc += dt * lit * (0.6 + 1.9 * WORLD.sparkle) * 7;
    while (this._glintAcc >= 1) {
      this._glintAcc -= 1;
      this.glints.spawn(rand(-W * 0.5, W * 0.5), rand(-H * 0.5, horizonY - 2), 0, 0, rand(0.18, 0.5), 1, 1);
    }
    this._col.copy(sk.sun.vis >= sk.moon.vis ? pal.sun : MOON_COLOR);
    this.glints.update(dt, (i, u) => {
      this.glints.setTint(i, this._col, Math.sin(u * Math.PI) * 0.75);
    });

    // droplets: lit like the surface they came from, a little brighter
    this._dropCol.copy(pal.water).lerp(WHITE, 0.55).lerp(this._col, 0.2);
    const g = this.GRAV * dt;
    this.drops.update(dt, i => {
      this.drops.vy[i] -= g;
      this.drops.setTint(i, this._dropCol, 0.85);
    });
  },
};
