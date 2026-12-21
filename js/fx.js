'use strict';
/* ===== Small things that glow or fly =====
   `FX.glow`: the halo round each lamp — one instanced sprite for all of them, additive, bright enough to bloom; the
   lamps' own bodies are in their models (KIND.lamp). Whoever owns lamps writes them every step: `begin`, `add`, `end`.
   `FX.smoke`: what the harbours' chimneys give off — the same pool as the spray, rising and drifting with the wind.
   `FX.spray`: water thrown up — a bow coming down into a sea, later a haul breaking the surface. A pool, a ring: the
   oldest is written over; spawned by whoever makes it, by time accumulators, never by the frame.
   Both are one draw each, exist from the start (the warm-up compiles them), and are hidden while they have nothing. */
const FX = {
  glow: null,
  spray: null,
  smoke: null,
  init(scene) {
    this.glow = new Glows(scene, 360);
    this.spray = new Spray(scene, CFG.low ? 140 : 260);
    // (smoke rises a little faster as it goes, and keeps the wind's speed)
    this.smoke = new Spray(scene, CFG.low ? 90 : 170, -0.06, 0);
  },
  rebase(dx, dz) {
    this.spray.rebase(dx, dz);
    this.smoke.rebase(dx, dz);
  },
};
class Glows {
  constructor(scene, n) {
    const { instancedBufferAttribute, uv, vec4, float, length } = THREE.TSL;
    this.n = n;
    this.k = 0;
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    const m = new THREE.SpriteNodeMaterial({
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const c = instancedBufferAttribute(this.aCol),
      d = float(1)
        .sub(length(uv().sub(0.5)).mul(2))
        .max(0);
    m.positionNode = instancedBufferAttribute(this.aPos);
    // a hot core and a wide soft skirt; the colour's fourth number is the size
    m.colorNode = vec4(c.rgb.mul(d.pow(6).mul(5).add(d.pow(2).mul(0.5))), 1);
    m.scaleNode = c.a;
    this.mesh = new THREE.Sprite(m);
    this.mesh.count = 1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 7;
    scene.add(this.mesh);
  }
  begin() {
    this.k = 0;
  }
  add(p, col, size, k) {
    if (this.k >= this.n || k <= 0.01) return;
    const i = this.k++,
      P = this.aPos.array,
      C = this.aCol.array;
    P[i * 3] = p.x;
    P[i * 3 + 1] = p.y;
    P[i * 3 + 2] = p.z;
    C[i * 4] = col.r * k;
    C[i * 4 + 1] = col.g * k;
    C[i * 4 + 2] = col.b * k;
    C[i * 4 + 3] = size;
  }
  end() {
    this.mesh.count = Math.max(1, this.k);
    this.mesh.visible = this.k > 0;
    if (this.k) this.aPos.needsUpdate = this.aCol.needsUpdate = true;
  }
}
class Spray {
  /* `fall`: m/s² down; `drag`: how quickly the sideways speed is lost (1/s) */
  constructor(scene, n, fall = 7.5, drag = 1.4) {
    const { instancedBufferAttribute, uv, vec4, float, length } = THREE.TSL;
    this.n = n;
    this.fall = fall;
    this.drag = drag;
    this.next = 0;
    this.items = [];
    for (let i = 0; i < n; i++)
      this.items.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 1, a: 1 });
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    this.col = THREE.TSL.uniform(new THREE.Color(1, 1, 1));
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    const c = instancedBufferAttribute(this.aCol),
      d = float(1)
        .sub(length(uv().sub(0.5)).mul(2))
        .max(0);
    m.positionNode = instancedBufferAttribute(this.aPos);
    m.colorNode = vec4(this.col, d.pow(1.5).mul(c.x));
    m.scaleNode = c.y;
    this.mesh = new THREE.Sprite(m);
    this.mesh.count = 1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }
  /* one drop cloud: from (x, y, z) at (vx, vy, vz), living `life` s, growing from s0 to s1 m, as opaque as `a` */
  spawn(x, y, z, vx, vy, vz, life, s0, s1, a) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.n;
    Object.assign(it, { on: true, x, y, z, vx, vy, vz, t: 0, life, s0, s1, a });
  }
  update(dt, col) {
    const P = this.aPos.array,
      C = this.aCol.array;
    let k = 0;
    for (const it of this.items) {
      if (!it.on) continue;
      it.t += dt;
      if (it.t >= it.life) {
        it.on = false;
        continue;
      }
      // drops fall; the fine stuff hangs: drag takes the sideways speed
      const drag = Math.exp(-dt * this.drag);
      it.vx *= drag;
      it.vz *= drag;
      it.vy -= this.fall * dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.z += it.vz * dt;
      const u = it.t / it.life;
      P[k * 3] = it.x;
      P[k * 3 + 1] = it.y;
      P[k * 3 + 2] = it.z;
      C[k * 2] = it.a * (1 - u) * Math.min(1, u / 0.1);
      C[k * 2 + 1] = lerp(it.s0, it.s1, Math.sqrt(u));
      k++;
    }
    this.live = k;
    this.col.value.copy(col);
    this.mesh.count = Math.max(1, k);
    this.mesh.visible = k > 0;
    if (k) {
      for (const a of [this.aPos, this.aCol]) {
        a.needsUpdate = true;
        a.clearUpdateRanges();
        a.addUpdateRange(0, k * a.itemSize);
      }
    }
  }
  rebase(dx, dz) {
    for (const it of this.items) {
      it.x -= dx;
      it.z -= dz;
    }
  }
}
