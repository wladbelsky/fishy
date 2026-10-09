'use strict';
/* The boat and (later) the fisherman riding on it.
 *
 * The character is assembled from parts and posed procedurally rather than played back as frames:
 * SD cannot hold one person's design steady across a sprite sheet, but it only has to draw them
 * once if the joints are animated here. The same rig carries a caught fish in the hand later.
 *
 * Everything sits on the water surface, so the bob shares its phase with the water's swell. */

/* A sprite's reflection in the lake. The water shader can only reflect what was drawn in pass A
 * (it samples rtBG), and the boat has to be drawn *over* the water, so its reflection is a flipped
 * copy underneath instead — the usual 2D trick. The wobble is per-row so it breaks up like the
 * surface rather than sliding as a block. */
const REFLECT_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform vec3 uTint, uWater;
uniform float uTime, uAmp, uAlpha;
varying vec2 vUv;
void main() {
  float wob = sin(vUv.y * 26.0 + uTime * 1.9) * 0.5 + sin(vUv.y * 11.0 - uTime * 1.3) * 0.5;
  vec2 uv = vec2(vUv.x + wob * uAmp, vUv.y);
  if (uv.x < 0.0 || uv.x > 1.0) discard;
  vec4 c = texture2D(map, uv);
  if (c.a < 0.5) discard;
  // fades out with distance from the waterline, and sinks towards the water colour
  float f = uAlpha * (1.0 - smoothstep(0.0, 0.85, vUv.y));
  gl_FragColor = vec4(mix(c.rgb * uTint, uWater, 0.45), f);
}`;

/* Where the rod tip sits inside the fisher sprite, as a fraction of its box from the centre. */
const ROD_TIP = { x: 0.44, y: 0.47 };

const FISHER = {
  group: null, parts: null, tex: {}, ready: false,
  /* where the boat floats: fraction of the way from the horizon to the bottom of the frame */
  dist: 0.42,
  /* the boat's width as a fraction of the frame — the medium shot the scene is framed for */
  boatW: 0.26,
  /* the figure's height in hull heights, and how far he sits down into the hull */
  figH: 2.05, sitIn: 0.62,

  load(onDone) {
    const srcs = { boat: 'assets/sprites/boat.png', fisher: 'assets/sprites/fisher_idle.png' };
    const loader = new THREE.TextureLoader();
    let left = Object.keys(srcs).length;
    const done = () => { if (--left === 0 && onDone) onDone(); };
    for (const [k, url] of Object.entries(srcs)) {
      loader.load(asset(url), tex => {
        tex.minFilter = tex.magFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        this.tex[k] = tex;
        done();
      }, undefined, done);
    }
    return this;
  },

  /* one sprite plus its flipped reflection, sharing a tint */
  _part(key, order) {
    const uni = {
      map: { value: this.tex[key] }, uTint: { value: new THREE.Color(1, 1, 1) },
      uHaze: { value: new THREE.Color(1, 1, 1) }, uHazeK: { value: 0.04 }, uAlpha: { value: 1 },
      uSat: { value: 0.9 },
    };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: uni,
      transparent: false, depthWrite: false, depthTest: false,
    }));
    const rUni = {
      map: { value: this.tex[key] }, uTint: { value: new THREE.Color(1, 1, 1) },
      uWater: { value: new THREE.Color() }, uTime: { value: 0 },
      uAmp: { value: 0.012 }, uAlpha: { value: 0.38 },
    };
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: REFLECT_FRAG, uniforms: rUni,
      transparent: true, depthWrite: false, depthTest: false,
    }));
    mesh.frustumCulled = refl.frustumCulled = false;
    mesh.renderOrder = order; refl.renderOrder = 35;
    return { key, mesh, refl, uni, rUni, tex: this.tex[key] };
  },

  build(fgScene) {
    if (!this.tex.boat || !this.tex.fisher) return this;
    this.group = new THREE.Group();
    this.parts = [this._part('boat', 40), this._part('fisher', 42)];
    for (const p of this.parts) { this.group.add(p.refl); this.group.add(p.mesh); }
    this._buildTackle(fgScene);
    fgScene.add(this.group);
    this.ready = true;
    this.layout();
    return this;
  },

  layout() {
    if (!this.ready) return;
    const W = RENDER.W, H = RENDER.H;
    const boat = this.tex.boat.image, fish = this.tex.fisher.image;
    const bw = Math.round(W * this.boatW), bh = Math.round(bw * boat.height / boat.width);
    const fh = Math.round(bh * this.figH), fw = Math.round(fh * fish.width / fish.height);

    // the figure sits down into the hull, a touch aft of centre
    const place = {
      boat:   { w: bw, h: bh, x: 0, y: 0 },
      fisher: { w: fw, h: fh, x: -Math.round(bw * 0.08), y: Math.round(bh * (0.5 - this.sitIn) + fh / 2) },
    };
    for (const p of this.parts) {
      const q = place[p.key];
      p.mesh.scale.set(q.w, q.h, 1);
      p.mesh.position.set(q.x, q.y, 0);
      p.refl.scale.set(q.w, -q.h, 1);
      // mirrored about the waterline, which is the hull's bottom edge
      p.refl.position.set(q.x, -bh / 2 - (q.y + q.h / 2 - (-bh / 2)) + 1, 0);
    }
    const horizonY = (HORIZON_UV - 0.5) * H;
    this.baseY = horizonY - (horizonY + H / 2) * this.dist;
    this.baseX = Math.round(-W * 0.06);
  },

  /* The line hangs from the rod tip to the float in a slack catenary, and the float rides the
   * same swell as the water. Both are geometry, not sprites: at this scale they are one or two
   * pixels wide, where a texture would only quantise worse. */
  /* The caught fish is one mesh with a swapped map. Textures are cached by species id and never
   * disposed — fifty small sprites is a bounded set, and the wallpaper runs for days, so churning
   * GPU textures on every catch would be the worse trade. */
  _fishTex: {},

  showFish(sp) {
    if (!this.fish || !sp) return;
    const have = this._fishTex[sp.id];
    if (have) { this.fishUni.map.value = have; this.fish.visible = true; return; }
    new THREE.TextureLoader().load(asset('assets/fish/' + sp.id + '.png'), tex => {
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      this._fishTex[sp.id] = tex;
      if (CATCH.current && CATCH.current.sp.id === sp.id) {
        this.fishUni.map.value = tex; this.fish.visible = true;
      }
    }, undefined, () => {});
  },

  _buildTackle(fgScene) {
    const seg = 14;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 3), 3));
    this.lineGeo = g;
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75 }));
    this.line.frustumCulled = false;
    this.line.renderOrder = 44;

    this.float = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xd8503c, toneMapped: false }));
    this.float.frustumCulled = false;
    this.float.renderOrder = 45;

    this.fishUni = {
      map: { value: null }, uTint: { value: new THREE.Color(1, 1, 1) },
      uHaze: { value: new THREE.Color(1, 1, 1) }, uHazeK: { value: 0 },
      uAlpha: { value: 1 }, uSat: { value: 0.95 },
    };
    this.fish = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: this.fishUni,
      transparent: false, depthWrite: false, depthTest: false,
    }));
    this.fish.frustumCulled = false;
    this.fish.renderOrder = 46;
    this.fish.visible = false;

    this.group.add(this.line);
    this.group.add(this.float);
    this.group.add(this.fish);
  },

  /* tipLocal / floatLocal are in the group's pixel space, so they rock with the boat. */
  _updateTackle(t, pal, swell, rodLife) {
    if (!this.line) return;
    const b = this.parts[0].mesh, f = this.parts[1].mesh;
    const bh = b.scale.y, bw = b.scale.x, fw = f.scale.x, fh = f.scale.y;
    // the rod runs up and to the right in the sprite, so its tip is the sprite's top-right corner
    const tip = { x: f.position.x + fw * ROD_TIP.x, y: f.position.y + fh * ROD_TIP.y };
    // the float rides the swell out in front of the boat, sitting on the waterline (the hull's keel)
    const bob = Math.sin(t * 1.9) * 0.6 + Math.sin(t * 2.7 + 0.8) * 0.3;
    const play = Math.sin(t * 5.3) * 0.35 + Math.sin(t * 8.1 + 2.0) * 0.2;   // the float's own fidget
    const dip = CATCH.floatDip();
    let fx = bw * 0.74, fy = -bh * 0.52 + bob * 1.1 * swell + play * rodLife - dip * bh * 0.42;
    // while the catch is held up, the line runs to it and the float is reeled in with it
    const landed = this.fish && this.fish.visible;
    if (landed) { fx = this.fish.position.x; fy = this.fish.position.y; }
    this.float.visible = !landed;
    // under the surface it is a dimmer, shorter stub rather than gone, so the eye can follow it
    this.float.scale.set(2, dip > 0.6 ? 2 : 3, 1);
    this.float.position.set(Math.round(fx), Math.round(fy), 0);
    this.floatPos = { x: this.group.position.x + fx, y: this.group.position.y + fy };

    const pos = this.lineGeo.attributes.position, n = pos.count - 1;
    const sag = 2.0 + 1.6 * swell - 0.9 * rodLife;   // a lively line pulls taut
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      pos.setXYZ(i, lerp(tip.x, fx, u), lerp(tip.y, fy, u) - Math.sin(u * Math.PI) * sag, 0);
    }
    pos.needsUpdate = true;
    this.lineGeo.computeBoundingSphere();
    this.line.material.color.copy(pal.amb).lerp(WHITE, 0.15);
    this.float.material.color.setHex(0xd8503c).lerp(pal.sun, 0.25)
      .lerp(pal.water, dip * 0.55);
  },

  /* The catch is raised over the fisherman during `show` and lowered into the chest during `stow`. */
  _updateCatch(t, pal) {
    if (!this.fish) return;
    const c = CATCH.current;
    // fetch the sprite while the fish is still being played (`hooked`, ~3 s), not when it surfaces
    if (c && !this._fishTex[c.sp.id] && this._loading !== c.sp.id) { this._loading = c.sp.id; this.showFish(c.sp); }
    if (!c || (CATCH.state !== 'show' && CATCH.state !== 'stow')) { this.fish.visible = false; return; }
    if (this.fishUni.map.value === null || this._shownId !== c.sp.id) {
      this._shownId = c.sp.id;
      this.fishUni.map.value = null;
      this.fish.visible = false;
      this.showFish(c.sp);
    }
    const tex = this.fishUni.map.value;
    if (!tex || !tex.image) return;

    const f = this.parts[1].mesh, fh = f.scale.y;
    // bigger fish read bigger, but a 2 m catfish must not fill the frame
    const k = clamp(0.30 + (c.size / 120) * 0.55, 0.30, 0.95);
    const h = Math.max(4, Math.round(fh * k));
    const w = Math.round(h * tex.image.width / tex.image.height);
    this.fish.scale.set(w, h, 1);

    let rise, alpha;
    if (CATCH.state === 'show') {
      const u = clamp(CATCH.t / 0.5, 0, 1);               // lifted out of the water
      rise = lerp(-fh * 0.2, fh * 0.30, u) + Math.sin(t * 3.1) * 1.2;
      alpha = 1;
    } else {
      const u = clamp(CATCH.t / CATCH.T.stow, 0, 1);      // lowered away into the chest
      rise = lerp(fh * 0.30, -fh * 0.1, u);
      alpha = 1 - u * 0.9;
    }
    this.fish.position.set(f.position.x + Math.round(f.scale.x * 0.5 + w * 0.5), Math.round(f.position.y + rise), 0);
    this.fishUni.uAlpha.value = alpha;
    this.fishUni.uTint.value.copy(this.parts[0].uni.uTint.value);
    this.fish.visible = true;
  },

  /* swell drives how hard it rocks; in silence the idle floor still moves it. */
  update(t, pal, swell, rodLife) {
    if (!this.ready) return;
    const roll = Math.sin(t * 0.62) * 0.9 + Math.sin(t * 1.07 + 1.1) * 0.5;
    this.group.position.set(this.baseX, Math.round(this.baseY + roll * 1.6 * swell), 0);
    this.group.rotation.z = roll * 0.016 * swell;
    this._updateTackle(t, pal, swell, rodLife === undefined ? 0.3 : rodLife);
    this._updateCatch(t, pal);
    for (const p of this.parts) {
      p.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
      p.uni.uHaze.value.copy(pal.fog);
      p.rUni.uTime.value = t;
      p.rUni.uTint.value.copy(p.uni.uTint.value);
      p.rUni.uWater.value.copy(pal.water);
      p.rUni.uAmp.value = 0.006 + 0.012 * swell;
      p.refl.visible = CFG.reflections;
    }
  },
};
