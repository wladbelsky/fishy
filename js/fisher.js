'use strict';
/* The boat, the fisherman in it, his rod, line and float, and whatever he lands.
 *
 * The man is four pose sprites from one pose-controlled generation (tools/poses.py,
 * tools/fisherposes.py), so it is the same person in every pose, and each pose carries joint anchors
 * (POSE_DATA). The feet are planted on the boat floor in every pose, so swapping poses reads as him
 * getting up rather than the sprite jumping; the rod hangs from the fists and the catch from the
 * raised fist. He is drawn *behind* the hull, which hides his legs below the gunwale — what you see
 * of someone sitting or standing in a rowboat.
 *
 * The rod is a curve, not a sprite, so it can bend: barely at rest, twitching on a nibble, bowed and
 * shaking while he fights a fish. Everything rides the water's swell, in phase with the lake. */

/* A sprite's reflection in the lake. The water shader can only reflect what was drawn in pass A
 * (it samples rtBG), and the boat has to be drawn *over* the water, so its reflection is a flipped
 * copy underneath instead — the usual 2D trick. The wobble is per-row so it breaks up like the
 * surface rather than sliding as a block. */
const REFLECT_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform vec3 uTint, uWater;
uniform float uTime, uAmp, uAlpha, uCut;
varying vec2 vUv;
void main() {
  if (vUv.y < uCut) discard;       // the submerged part has no reflection
  float wob = sin(vUv.y * 26.0 + uTime * 1.9) * 0.5 + sin(vUv.y * 11.0 - uTime * 1.3) * 0.5;
  vec2 uv = vec2(vUv.x + wob * uAmp, vUv.y);
  if (uv.x < 0.0 || uv.x > 1.0) discard;
  vec4 c = texture2D(map, uv);
  if (c.a < 0.5) discard;
  // fades out with distance from the waterline, and sinks towards the water colour
  float f = uAlpha * (1.0 - smoothstep(0.0, 0.85, (vUv.y - uCut) / max(1.0 - uCut, 0.01)));
  gl_FragColor = vec4(mix(c.rgb * uTint, uWater, 0.45), f);
}`;

/* Which pose the bite state calls for. The catch comes *out* of the water in `show`; `stow` is him
 * bending to put it away. */
const POSE_OF = { idle: 'sit', nibble: 'rise', hooked: 'fight', show: 'show', stow: 'rise' };
const POSES_ALL = ['sit', 'rise', 'fight', 'show'];

/* How the rod is held per pose: its angle above the horizon, and its rest bend. Raised while fighting. */
const ROD = { sit: { ang: 38, bend: 0.08 }, rise: { ang: 46, bend: 0.12 }, fight: { ang: 64, bend: 0.55 } };

const _p = new THREE.Vector2();   // scratch: a joint in group space
const _w = new THREE.Vector3();   // scratch: a group-space point taken to world space

/* The caught fish's own shader: the layer shader plus a clip below a world-space height. On `stow`
 * the fish is lowered into the chest; the chest's front wall and the hull hide it, except where it
 * reached below the waterline — there the hull is cut away and the fish showed in the lake under
 * the boat. The clip line is the chest's floor. */
const FISH_VERT = `
varying vec2 vUv;
varying float vY;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vY = w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FISH_FRAG = LAYER_FRAG
  .replace('varying vec2 vUv;', 'varying vec2 vUv;\nvarying float vY;\nuniform float uClipY;')
  .replace('void main() {', 'void main() {\n  if (vY < uClipY) discard;');

/* A tiny texture painted pixel by pixel: fn(x, y) returns a 0xRRGGBB colour or null for clear.
 * Used for props too small for SD — at a dozen pixels a generated sprite downsamples to mush. */
function pixTex(w, h, fn) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y);
    if (c === null) continue;
    img.data.set([c >> 16 & 255, c >> 8 & 255, c & 255, 255], (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* The glow of a legendary catch: a radial falloff posterised into a few flat rings, so a light
 * source in a pixel-art scene still reads as pixel art. Additive, premultiplied, alpha untouched —
 * the same blend the particle pools use. `uSquash` flattens it into its own reflection on the lake. */
const GLOW_FRAG = `
precision mediump float;
uniform vec3 uColor;
uniform float uK, uSquash;
varying vec2 vUv;
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  d.y /= uSquash;
  float r = length(d);
  float a = pow(clamp(1.0 - r, 0.0, 1.0), 1.6);
  a = floor(a * 4.0 + 0.5) / 4.0;            // four flat steps
  gl_FragColor = vec4(uColor * a * uK, 0.0);
}`;
const _glow = new THREE.Color();

/* The tackle chest on the forward thwart: planked body with brass clasp and iron corners, and a
 * separate lid so it can swing open on its hinge. Texture pixels; the boat's scale applies. */
const CHEST = { w: 16, body: 8, lid: 3 };
const _O = 0x2b1b10, _P1 = 0x8b5a33, _P2 = 0x7b4d2b, _SEAM = 0x5c3920, _IRON = 0x8e959c, _BRASS = 0xc8a24a;
function chestBodyTex() {
  const { w, body: h } = CHEST;
  return pixTex(w, h, (x, y) => {
    if (x === 0 || x === w - 1 || y === h - 1) return _O;
    if ((x <= 2 || x >= w - 3) && y >= h - 3) return _IRON;          // corner brackets
    if (y <= 1 && (x === 7 || x === 8)) return _BRASS;               // the clasp
    if (y === 3) return _SEAM;
    return y < 4 ? _P1 : _P2;
  });
}
function chestLidTex() {
  const { w, lid: h } = CHEST;
  return pixTex(w, h, (x, y) => (y === 0 || x === 0 || x === w - 1) ? _O : y === 1 ? 0xa8703f : _P1);
}

/* The boat lantern, hung from a short pole at the stern: an iron frame round dark glass, and a
 * separate overlay of just the glass and flame that adds light once it is dark. Native pixels — at
 * 5x7 any scaling would smear it. */
const LANTERN = { w: 5, h: 8, pole: 16, arm: 3 };
const _LO = 0x23201f, _LI = 0x4a4540, _LG = 0x3a3f46;
function lanternTex() {
  return pixTex(LANTERN.w, LANTERN.h, (x, y) => {
    if (y === 0) return x === 2 ? _LO : null;                          // the ring it hangs by
    if (y === 1 || y === 6) return x >= 1 && x <= 3 ? _LI : null;      // cap and base
    if (y === 7) return x === 2 ? _LO : null;
    return x === 0 || x === 4 ? _LO : _LG;                             // frame round the glass
  });
}
function lanternLitTex() {
  return pixTex(LANTERN.w, LANTERN.h, (x, y) =>
    y >= 2 && y <= 5 && x >= 1 && x <= 3 ? (x === 2 && (y === 3 || y === 4) ? 0xfff0b8 : 0xffb24e) : null);
}
/* additive: the overlay's colour times uK, alpha untouched */
const LIT_FRAG = `
precision mediump float;
uniform sampler2D map;
uniform float uK;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;
  gl_FragColor = vec4(c.rgb * uK, 0.0);
}`;
// warmer than the flame: at night the grade takes saturation out, and a paler halo read as grey fog
const _lamp = new THREE.Color(0xff9236);

const FISHER = {
  group: null, parts: null, tex: {}, ready: false,
  /* where the boat floats: fraction of the way from the horizon to the bottom of the frame */
  dist: 0.42,
  /* the boat's width as a fraction of the frame — the medium shot the scene is framed for */
  boatW: 0.26,
  /* Measured off boat.png (tools/boatsprite.py; 38 rows, seen a little from above). Amidships, where
   * he sits, the near gunwale's top is row 23 and the keel row 36; the keel rises towards both ends.
   * Fractions are of the sprite height, from the bottom:
   *   gunwale  the near gunwale's top amidships — where the rod is laid while he shows the catch
   *   water    where the lake cuts the hull: a third of the hull below the gunwale is under water,
   *            and the rising ends ride clear of it
   *   bench    where a seated man's hips rest, on a thwart a little under the gunwale
   *   keel     the floor he stands on. The near side (boat.png) hides everything of him below the
   *            gunwale, so the floor only has to be low enough that standing he is not on the rim.
   * The old flat profile needed its numbers measured around stilts the generation had put under it;
   * a new boat sprite needs them measured again. */
  gunwale: 0.40, water: 0.18, bench: 0.33, keel: 0.19, standX: -0.10,
  pose: 'sit', _poseT: 9, hover: false, _ox: 0, _oy: 0, _ease: new THREE.Vector2(),
  depth: 0.40,                     // parallax depth, like LAYER_DEFS: 0 horizon .. 1 in your lap

  load(onDone) {
    const srcs = { boat: 'assets/sprites/boat.png', boatBack: 'assets/sprites/boat_back.png' };
    for (const n of POSES_ALL) srcs[n] = 'assets/sprites/fisher_' + n + '.png';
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
  _part(key, texKey, order, reflOrder) {
    const tex = this.tex[texKey];
    const uni = {
      map: { value: tex }, uTint: { value: new THREE.Color(1, 1, 1) },
      uHaze: { value: new THREE.Color(1, 1, 1) }, uHazeK: { value: 0.04 }, uAlpha: { value: 1 },
      uSat: { value: 0.9 }, uCut: { value: 0 },
    };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: layerUniforms(uni),
      transparent: false, depthWrite: false, depthTest: false,
    }));
    const rUni = {
      map: { value: tex }, uTint: { value: new THREE.Color(1, 1, 1) },
      uWater: { value: new THREE.Color() }, uTime: { value: 0 },
      uAmp: { value: 0.012 }, uAlpha: { value: 0.38 }, uCut: { value: 0 },
    };
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: REFLECT_FRAG, uniforms: rUni,
      transparent: true, depthWrite: false, depthTest: false,
    }));
    mesh.frustumCulled = refl.frustumCulled = false;
    mesh.renderOrder = order; refl.renderOrder = reflOrder;
    return { key, mesh, refl, uni, rUni };
  },

  build(fgScene) {
    if (!this.tex.boat || !this.tex.boatBack || POSES_ALL.some(n => !this.tex[n]) || typeof POSE_DATA === 'undefined') return this;
    this.group = new THREE.Group();
    // the man is behind the hull (39 < 40) so the gunwale hides his legs; same for the reflections
    // he sits *in* the boat: its far side and inside behind him (38.5), its near side in front (40),
    // which hides his legs below the gunwale. The reflections mirror the same way
    this.parts = [this._part('boat', 'boat', 40, 35), this._part('fisher', 'sit', 39, 34),
                  this._part('boatBack', 'boatBack', 38.5, 34.5)];
    for (const p of this.parts) { this.group.add(p.refl); this.group.add(p.mesh); }
    this._buildTackle();
    this._buildChest();
    this._buildLantern();
    fgScene.add(this.group);
    this.ready = true;
    this.layout();
    return this;
  },

  layout() {
    if (!this.ready) return;
    const W = RENDER.W, H = RENDER.H;
    const boat = this.tex.boat.image;
    this.bw = Math.round(W * this.boatW);
    this.bh = Math.round(this.bw * boat.height / boat.width);
    // one texel-to-pixel scale for boat and man alike, so they stay in proportion at any width
    this.k = this.bw / boat.width;
    const b = this.parts[0], bb = this.parts[2];
    this.waterY = Math.round(-this.bh / 2 + this.bh * this.water);
    this.benchY = Math.round(-this.bh / 2 + this.bh * this.bench);
    this.floorY = Math.round(-this.bh / 2 + this.bh * this.keel);
    this.gunY = Math.round(-this.bh / 2 + this.bh * this.gunwale);
    for (const p of [b, bb]) {
      p.mesh.scale.set(this.bw, this.bh, 1);
      p.mesh.position.set(0, 0, 0);
      p.uni.uCut.value = p.rUni.uCut.value = this.water;
      p.refl.scale.set(this.bw, -this.bh, 1);
      p.refl.position.set(0, 2 * this.waterY, 0);       // mirrored about the waterline
    }
    this.footX = Math.round(this.bw * this.standX);
    this._placePose(this.pose);
    if (this.chest) this._layoutChest();
    if (this.lantern) this._layoutLantern();
    const horizonY = (HORIZON_UV - 0.5) * H;
    this.baseY = horizonY - (horizonY + H / 2) * this.dist;
    this.baseX = Math.round(-W * 0.06);
  },

  /* A pose anchor (texture pixels, from the top-left) -> group space, for the current pose. */
  joint(name, out) {
    const d = POSE_DATA.poses[this.pose], j = d[name], k = this.k;
    return (out || _p).set(this._cx + this._ox + (j[0] - d.w / 2) * k, this._cy + this._oy + (d.h / 2 - j[1]) * k);
  },

  /* Seated, his hips are on the bench; otherwise his feet are on the floor. Horizontally the ankles
   * always land on the same spot, so getting up reads as rising out of the seat, not sliding. Anything
   * of him below the waterline is cut like the hull is. */
  _placePose(name) {
    const d = POSE_DATA.poses[name], k = this.k, f = this.parts[1];
    const ax = (d.r_ank[0] + d.l_ank[0]) / 2, ay = (d.r_ank[1] + d.l_ank[1]) / 2;
    const seated = name === 'sit';
    const py = seated ? d.r_hip[1] : ay, ty = seated ? this.benchY : this.floorY;
    this._cx = Math.round(this.footX - (ax - d.w / 2) * k);
    this._cy = Math.round(ty - (d.h / 2 - py) * k);
    const mw = Math.round(d.w * k), mh = Math.round(d.h * k);
    f.mesh.scale.set(mw, mh, 1);
    f.refl.scale.set(mw, -mh, 1);
    f.uni.uCut.value = f.rUni.uCut.value = clamp((this.waterY - (this._cy - mh / 2)) / mh, 0, 1);
    f.uni.map.value = f.rUni.map.value = this.tex[name];
  },

  /* Sprites cannot be morphed, but the body can be carried: the new pose starts with its neck where
   * the old one's was and eases to its own place. Getting up then reads as rising, not a swap — and
   * the legs, briefly lower than the floor, are behind the hull anyway. Replaced a 1 px "settle". */
  _setPose(name) {
    if (name === this.pose) return;
    const was = this.joint('neck').clone();
    this.pose = name;
    this._poseT = 0;
    this._placePose(name);
    this._ox = this._oy = 0;
    const now = this.joint('neck');
    this._ease.set(was.x - now.x, was.y - now.y);
  },

  /* The caught fish is one mesh with a swapped map. Textures are cached by species id and never
   * disposed — fifty small sprites is a bounded set, and the wallpaper runs for days, so churning
   * GPU textures on every catch would be the worse trade. */
  _fishTex: {},

  showFish(sp) {
    if (!this.fish || !sp) return;
    const have = this._fishTex[sp.id];
    if (have) { this.fishUni.map.value = have; return; }
    new THREE.TextureLoader().load(asset('assets/fish/' + sp.id + '.png'), tex => {
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      this._fishTex[sp.id] = tex;
      if (CATCH.current && CATCH.current.sp.id === sp.id) this.fishUni.map.value = tex;
    }, undefined, () => {});
  },

  /* The chest stands behind the hull like the man does (the gunwale hides its foot) but in front
   * of him; the lid hangs in a pivot at its far hinge, so rotating the pivot swings it open towards
   * him. The catch is lowered in behind the chest's front wall on `stow`. */
  _buildChest() {
    const mk = (tex, order) => {
      const uni = { map: { value: tex }, uTint: this.parts[0].uni.uTint, uHaze: this.parts[0].uni.uHaze,
                    uHazeK: { value: 0.04 }, uAlpha: { value: 1 }, uSat: { value: 0.9 }, uCut: { value: 0 } };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: layerUniforms(uni),
        transparent: false, depthWrite: false, depthTest: false,
      }));
      m.frustumCulled = false;
      m.renderOrder = order;
      return m;
    };
    this.chest = mk(chestBodyTex(), 39.5);
    this._buildGlow();
    this.lidPivot = new THREE.Group();
    this.lid = mk(chestLidTex(), 39.5);
    this.lidPivot.add(this.lid);
    this.group.add(this.chest);
    this.group.add(this.lidPivot);
  },

  _buildGlow() {
    const mk = (squash, order) => {
      const uni = { uColor: { value: new THREE.Color() }, uK: { value: 0 }, uSquash: { value: squash } };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: GLOW_FRAG, uniforms: uni,
        transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      }));
      m.frustumCulled = false; m.renderOrder = order; m.visible = false;
      this.group.add(m);
      return { m, uni };
    };
    this.glow = mk(1, 47);            // around the fish, over everything in the boat
    this.glowWater = mk(0.22, 36);    // its light on the lake, under the boat's reflection
  },

  /* The lantern on its pole at the stern, behind him: the pole stands behind the hull like he does, so
   * the gunwale hides its foot. A halo round it and a column of light on the water, both the
   * posterised glow the legendary catches use, in lamplight. */
  _buildLantern() {
    const add = (o, order) => { o.frustumCulled = false; o.renderOrder = order; this.group.add(o); return o; };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    this.pole = add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x3a2a1c, depthWrite: false })), 38.7);
    const uni = { map: { value: lanternTex() }, uTint: this.parts[0].uni.uTint, uHaze: this.parts[0].uni.uHaze,
                  uHazeK: { value: 0.04 }, uAlpha: { value: 1 }, uSat: { value: 0.9 }, uCut: { value: 0 } };
    this.lantern = add(new THREE.Mesh(new THREE.PlaneGeometry(LANTERN.w, LANTERN.h), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LAYER_FRAG, uniforms: layerUniforms(uni),
      transparent: false, depthWrite: false, depthTest: false,
    })), 38.8);
    this.litUni = { map: { value: lanternLitTex() }, uK: { value: 0 } };
    this.lanternLit = add(new THREE.Mesh(new THREE.PlaneGeometry(LANTERN.w, LANTERN.h), new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT, fragmentShader: LIT_FRAG, uniforms: this.litUni,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    })), 38.81);
    const glow = (order) => {
      const u = { uColor: { value: _lamp.clone() }, uK: { value: 0 }, uSquash: { value: 1 } };
      const m = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: GLOW_FRAG, uniforms: u,
        transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      })), order);
      return { m, uni: u };
    };
    this.lampHalo = glow(47);
    this.lampWater = glow(36);           // on the lake, under the boat's reflection
    this._lampK = 0;
  },

  /* A little behind his back, clear of the stern's curl; the pole rises to about his shoulder and the
   * lantern hangs from a short arm reaching aft. */
  _layoutLantern() {
    const gun = this.gunY;
    this.poleX = Math.round(-this.bw * 0.33);
    this.poleTop = gun + LANTERN.pole;
    const pos = this.pole.geometry.attributes.position;
    pos.setXYZ(0, this.poleX + 0.5, this.benchY, 0);
    pos.setXYZ(1, this.poleX + 0.5, this.poleTop + 0.5, 0);
    pos.setXYZ(2, this.poleX - LANTERN.arm + 0.5, this.poleTop + 0.5, 0);
    pos.needsUpdate = true;
    this.pole.geometry.computeBoundingSphere();
  },

  /* lit from dusk; a slow flame flicker, never music-driven — it is a lamp, not a meter */
  _updateLantern(t, night) {
    if (!this.lantern) return;
    // it hangs from the arm's end and swings a pixel either way as the boat rolls
    const sw = Math.round(Math.sin(t * 0.62 - 0.6) * 1.2);
    const lx = this.poleX - LANTERN.arm + sw + 0.5, ly = this.poleTop - LANTERN.h / 2 + 1;
    for (const m of [this.lantern, this.lanternLit]) m.position.set(lx, ly, 0);
    const on = smoothstep(0.25, 0.7, night);
    const flick = 0.88 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1.7);
    this._lampK = on * flick;
    this.litUni.uK.value = this._lampK;
    const h = this.lampHalo, w = this.lampWater, vis = this._lampK > 0.01;
    h.m.visible = w.m.visible = vis;
    if (!vis) return;
    h.m.scale.set(46, 46, 1);
    h.m.position.set(Math.round(lx), Math.round(ly), 0);
    h.uni.uK.value = this._lampK * 0.55;
    // a column of light under it on the rippled water, the way a lamp reflects
    w.m.scale.set(12, 38, 1);
    w.m.position.set(Math.round(lx), this.waterY - 17, 0);
    w.uni.uK.value = this._lampK * 0.45 * (CFG.reflections ? 1 : 0);
  },

  _layoutChest() {
    const k = this.k, w = Math.round(CHEST.w * k), bh = Math.round(CHEST.body * k), lh = Math.round(CHEST.lid * k);
    // on the forward thwart, just in front of him, where his hands are when he bends to stow
    const cx = Math.round(this.footX + 26 * k), bottom = this.benchY;
    this.chest.scale.set(w, bh, 1);
    this.chest.position.set(cx, bottom + bh / 2, 0);
    this.chestTop = bottom + bh;
    this.chestX = cx;
    this.lidPivot.position.set(cx + w / 2, this.chestTop, 0);     // the hinge, at the far end
    this.lid.scale.set(w, lh, 1);
    this.lid.position.set(-w / 2, lh / 2, 0);
  },

  /* Rod, line and float are geometry, not sprites: at this scale they are one or two pixels wide,
   * where a texture would only quantise worse. */
  _buildTackle() {
    const line = n => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true }));
      l.frustumCulled = false;
      return l;
    };
    // held, the rod is drawn behind him (38.9 < 39): it runs between his hands, so from the side his
    // near fist and body hide the grip. Drawn over him it read as a stick laid across his arm.
    // It must be opaque for that order to mean anything: three.js draws every transparent material
    // after all the opaque ones, so a transparent rod at 38.9 still landed on top of his arm.
    this.rod = line(14); this.rod.renderOrder = 38.9; this.rod.material.transparent = false;
    this.rod.material.depthWrite = false;
    this._rodQ = new Float32Array(6);                     // butt, control, tip, relative to the anchor
    this._anc = new THREE.Vector2(); this._ancFrom = new THREE.Vector2();   // the grip, or the laid butt
    this.line = line(14); this.line.renderOrder = 44; this.line.material.opacity = 0.75;

    this.float = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xd8503c, toneMapped: false }));
    this.float.frustumCulled = false;
    this.float.renderOrder = 45;

    this.fishUni = {
      map: { value: null }, uTint: { value: new THREE.Color(1, 1, 1) },
      uHaze: { value: new THREE.Color(1, 1, 1) }, uHazeK: { value: 0 },
      uAlpha: { value: 1 }, uSat: { value: 0.95 }, uCut: { value: 0 }, uClipY: { value: -1e6 },
    };
    this.fish = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: FISH_VERT, fragmentShader: FISH_FRAG, uniforms: layerUniforms(this.fishUni),
      transparent: false, depthWrite: false, depthTest: false,
    }));
    this.fish.frustumCulled = false;
    this.fish.renderOrder = 46;
    this.fish.visible = false;

    for (const o of [this.rod, this.line, this.float, this.fish]) this.group.add(o);
    this._tip = new THREE.Vector2();
  },

  /* The rod as a quadratic curve from the butt (just behind the fists) to the tip. Bending pulls the
   * tip down towards the line and a little back, the middle stays put, so the rod bows instead of
   * pivoting; the tip is shortened as it drops so the rod keeps roughly its length. */
  _updateRod(t, dt, pal, rodLife) {
    const R = ROD[this.pose];
    const L = POSE_DATA.poses.fight.h * this.k * 1.3;          // ~1.3x his height: a real rod
    let bx, by, cx, cy, tx, ty, gx = 0, gy = 0;
    if (R) {
      const a = this.joint('r_wri').clone(), b = this.joint('l_wri');
      gx = (a.x + b.x) / 2; gy = (a.y + b.y) / 2;
      const th = R.ang * Math.PI / 180, dx = Math.cos(th), dy = Math.sin(th);
      let bend = R.bend + 0.04 * Math.sin(t * 1.3) + 0.03 * rodLife * Math.sin(t * 5.1);
      if (CATCH.state === 'nibble') bend += CATCH.floatDip() * 0.30;
      if (CATCH.state === 'hooked') bend += 0.12 * Math.sin(t * 9.0) + 0.08 * Math.sin(t * 14.3);
      bend = clamp(bend, 0, 0.95);
      bx = gx - dx * L * 0.18; by = gy - dy * L * 0.18;          // butt, tucked behind the grip
      cx = bx + dx * L * 0.55; cy = by + dy * L * 0.55;          // control point: the straight midpoint
      tx = bx + dx * L * (1 - 0.18 * bend); ty = by + dy * L - bend * L * 0.55;
    } else {
      // showing the catch: the rod is laid along the gunwale, its tip out over the bow; it used to
      // simply vanish and reappear
      const gun = this.gunY;
      bx = this.footX - this.bw * 0.20; by = gun + 1;
      tx = bx + L * 0.98; ty = gun + 3;
      cx = (bx + tx) / 2; cy = (by + ty) / 2 + 0.5;
    }
    // The grip is pinned to his fists every frame; only the rod's shape *relative to the grip* eases.
    // When the whole curve chased its target, the butt trailed his hands whenever he changed pose —
    // the body moves in ~0.3 s, the chase took longer — and the rod floated beside him. Between held
    // and laid down (no fists to pin to) the anchor itself travels, over ~0.45 s.
    const held = !!R, ax = held ? gx : bx, ay = held ? gy : by;
    if (this._rodHeld === undefined) { this._rodHeld = held; this._ancT = 9; }
    if (held !== this._rodHeld) {
      this._rodHeld = held; this._ancT = 0;
      this._ancFrom.set(this._anc.x, this._anc.y);
    }
    this._ancT += dt;
    const k = smoothstep(0, 0.45, this._ancT);
    this._anc.set(lerp(this._ancFrom.x, ax, k), lerp(this._ancFrom.y, ay, k));
    if (k >= 1) this._ancFrom.set(ax, ay);
    // the shape: slowly for the first moments of a new pose (laying it down took two frames at the fast
    // rate), then fast enough that a fight's shaking still reads
    const rate = this._poseT < 0.4 ? 6 : 16;
    const q = this._rodQ, e = this._rodInit ? 1 - Math.exp(-dt * rate) : 1;
    this._rodInit = true;
    q[0] += (bx - ax - q[0]) * e; q[1] += (by - ay - q[1]) * e; q[2] += (cx - ax - q[2]) * e;
    q[3] += (cy - ay - q[3]) * e; q[4] += (tx - ax - q[4]) * e; q[5] += (ty - ay - q[5]) * e;
    const ox = this._anc.x, oy = this._anc.y;
    const p0x = ox + q[0], p0y = oy + q[1], p1x = ox + q[2], p1y = oy + q[3], p2x = ox + q[4], p2y = oy + q[5];
    const pos = this.rod.geometry.attributes.position, n = pos.count - 1;
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = 1 - u;
      pos.setXYZ(i, v * v * p0x + 2 * v * u * p1x + u * u * p2x, v * v * p0y + 2 * v * u * p1y + u * u * p2y, 0);
    }
    pos.needsUpdate = true;
    this.rod.geometry.computeBoundingSphere();
    // laid on the gunwale it must be in front of the hull, or the boat hides it; it only slips behind
    // him once the butt is back in his hands, so it never vanishes into the hull on the way
    this.rod.renderOrder = R && Math.abs(p0x - bx) + Math.abs(p0y - by) < 3 ? 38.9 : 43;
    this.rod.material.color.setHex(0x3a2a1c).lerp(pal.amb, 0.25);
    if (this.pole) this.pole.material.color.copy(this.rod.material.color);
    this._tip.set(p2x, p2y);
  },

  /* The line hangs from the rod tip to the float in a slack catenary; the float rides the same swell
   * as the water. While the catch is held up the rod is down and the line and float are reeled in. */
  _updateTackle(t, pal, swell, rodLife) {
    const holding = this.pose === 'show';                 // the line is reeled in with the catch
    this.line.visible = this.float.visible = !holding;
    if (holding) return;
    const bw = this.bw, bh = this.bh;
    const bob = Math.sin(t * 1.9) * 0.6 + Math.sin(t * 2.7 + 0.8) * 0.3;
    const play = Math.sin(t * 5.3) * 0.35 + Math.sin(t * 8.1 + 2.0) * 0.2;   // the float's own fidget
    const dip = CATCH.floatDip();
    const fx = bw * 0.82, fy = this.waterY + bob * 1.1 * swell + play * rodLife - dip * bh * 0.42;
    // under the surface it is a dimmer, shorter stub rather than gone, so the eye can follow it
    this.float.scale.set(2, dip > 0.6 ? 2 : 3, 1);
    this.float.position.set(Math.round(fx), Math.round(fy), 0);
    // where the float shows on screen: its band slides by boatShift in pass C, the lake's does not, so
    // splashes and the biting fish's shadow (drawn on the lake) add it
    this.floatPos = { x: this.group.position.x + fx + RENDER.boatShift.x, y: this.group.position.y + fy + RENDER.boatShift.y };

    const tip = this._tip, pos = this.line.geometry.attributes.position, n = pos.count - 1;
    // slack, in proportion to its length: a fixed 2-3 px over a line ~80 px long read as a wire. It
    // hangs lowest towards the float, a lively line pulls taut, a nibble tightens it and a hooked fish
    // pulls it straight
    const len = Math.hypot(fx - tip.x, fy - tip.y), st = CATCH.state;
    const sag = len * (0.075 + 0.03 * swell - 0.025 * rodLife) * (st === 'hooked' ? 0.1 : st === 'nibble' ? 0.5 : 1);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      pos.setXYZ(i, lerp(tip.x, fx, u), lerp(tip.y, fy, u) - 5.2 * u * u * (1 - u) * sag, 0);
    }
    pos.needsUpdate = true;
    this.line.geometry.computeBoundingSphere();
    this.line.material.color.copy(pal.amb).lerp(WHITE, 0.15);
    this.float.material.color.setHex(0xd8503c).lerp(pal.sun, 0.25).lerp(pal.water, dip * 0.55);
  },

  /* The catch hangs from the raised fist by its mouth, head up, swinging a little like a hung weight.
   * Sprites face either way, so `face` from the species table decides which end is the head. On
   * `stow` it goes down from the hand into the boat. */
  _updateCatch(t, night) {
    this._glowK = 0;
    const c = CATCH.current;
    // fetch the sprite while the fish is still being played (`hooked`, ~3 s), not when it surfaces
    if (c && !this._fishTex[c.sp.id] && this._loading !== c.sp.id) { this._loading = c.sp.id; this.showFish(c.sp); }
    const tex = c && this._fishTex[c.sp.id];
    if (!c || !tex || (CATCH.state !== 'show' && CATCH.state !== 'stow')) { this.fish.visible = false; return; }
    this.fishUni.map.value = tex;

    // drawn bigger than life so a perch still reads, but a 2 m catfish must not tower over him
    const man = POSE_DATA.poses.show.h * this.k;
    const len = Math.round(man * clamp(0.22 + (c.size / 180) * 0.6, 0.22, 0.85));
    const thick = Math.max(3, Math.round(len * tex.image.height / tex.image.width));
    this.fish.scale.set(len, thick, 1);

    const fist = this.joint('r_wri').clone();
    const base = (c.sp.face === 'left' ? -1 : 1) * Math.PI / 2;    // head end up
    if (CATCH.state === 'show') {
      const swing = Math.sin(t * 2.6) * 0.14;
      this.fish.rotation.z = base + swing;
      this.fish.position.set(Math.round(fist.x + Math.sin(swing) * len / 2),
                             Math.round(fist.y - Math.cos(swing) * len / 2), 0);
      this.fish.renderOrder = 46;                               // held up in front of him
      this.fishUni.uClipY.value = -1e6;
    } else {
      // stow: carried over to the open chest, then lowered in behind its front wall — the chest and
      // the hull hide it as it goes. Before the chest existed it was lowered out of the frame, which
      // read as him throwing the catch away.
      const u = clamp(CATCH.t / CATCH.T.stow, 0, 1);
      const over = smoothstep(0, 0.3, u), down = smoothstep(0.3, 0.75, u);
      const hx = lerp(fist.x, this.chestX, over);
      const hy = lerp(fist.y, this.chestTop + len, over) - down * (len + 4);
      this.fish.rotation.z = base;
      this.fish.position.set(Math.round(hx), Math.round(hy - len / 2), 0);
      this.fish.renderOrder = 39.45;                            // behind the chest, in front of him
      _w.set(this.chestX, this.benchY, 0);
      this.group.localToWorld(_w);
      this.fishUni.uClipY.value = _w.y;                         // nothing of it below the chest floor
    }
    this.fishUni.uAlpha.value = 1;
    this.fishUni.uTint.value.copy(this.parts[0].uni.uTint.value);
    this.fish.visible = true;

    // a legendary catch is a light: faint by day, and at night it lights him, the boat and the lake
    if (c.sp.glow) {
      const fade = CATCH.state === 'stow' ? 1 - smoothstep(0.3, 0.75, CATCH.t / CATCH.T.stow) : 1;
      const pulse = 0.85 + 0.15 * Math.sin(t * 3.3);
      this._glowK = (0.25 + 0.75 * night) * fade * pulse;
      _glow.setHex(parseInt(c.sp.glow, 16));
      const g = this.glow, gw = this.glowWater, size = Math.round(len * 2.6);
      g.m.scale.set(size, size, 1);
      g.m.position.copy(this.fish.position);
      g.uni.uColor.value.copy(_glow); g.uni.uK.value = this._glowK * 0.55;
      gw.m.scale.set(Math.round(size * 1.4), Math.round(size * 1.4), 1);
      gw.m.position.set(this.fish.position.x, this.waterY - 3, 0);
      gw.uni.uColor.value.copy(_glow); gw.uni.uK.value = this._glowK * 0.35 * (CFG.reflections ? 1 : 0);
    }
  },

  /* swell drives how hard it rocks; in silence the idle floor still moves it. */
  update(t, pal, swell, rodLife, night) {
    if (!this.ready) return;
    if (rodLife === undefined) rodLife = 0.3;
    const dt = this._lastT === undefined ? 0 : clamp(t - this._lastT, 0, 0.25);
    this._lastT = t;
    this._setPose(POSE_OF[CATCH.state] || 'sit');
    this._poseT += dt;

    const roll = Math.sin(t * 0.62) * 0.9 + Math.sin(t * 1.07 + 1.1) * 0.5;
    // mid-depth for the parallax: between the far shore and the reeds in front. The group moves in
    // whole pixels and pass C slides the boat's band by the rest (render.js), so the parallax glides;
    // the bob on the swell stays in whole pixels on purpose — that one is pixel-art motion
    const px = -CAM.x * this.depth, py = -CAM.y * this.depth * 0.4;
    this.group.position.set(this.baseX + Math.round(px), Math.round(this.baseY + roll * 1.6 * swell) + Math.round(py), 0);
    RENDER.boatShift.x = px - Math.round(px); RENDER.boatShift.y = py - Math.round(py);
    this.group.rotation.z = roll * 0.016 * swell;

    // the man, carried from the last pose towards this one's place (see _setPose)
    const f = this.parts[1], e = 1 - smoothstep(0, 0.28, this._poseT);
    this._ox = Math.round(this._ease.x * e); this._oy = Math.round(this._ease.y * e);
    const fx = this._cx + this._ox, fy = this._cy + this._oy, mh = f.mesh.scale.y;
    f.mesh.position.set(fx, fy, 0);
    f.refl.position.set(fx, 2 * this.waterY - fy, 0);
    f.uni.uCut.value = f.rUni.uCut.value = clamp((this.waterY - (fy - mh / 2)) / mh, 0, 1);

    // the lid: open while the catch goes in, shut again before he sits down. Otherwise it eases
    // towards ajar while the chest is hovered (a hint that it can be clicked) and stays up while the
    // catch log it opens is on screen.
    if (this.lidPivot) {
      let open;
      if (CATCH.state === 'stow') {
        const u = clamp(CATCH.t / CATCH.T.stow, 0, 1);
        open = u < 0.2 ? u / 0.2 : u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2;
        this._lid = open;
      } else {
        const want = UI.open ? 0.75 : this.hover ? 0.4 : 0;
        this._lid = (this._lid || 0) + (want - (this._lid || 0)) * (1 - Math.exp(-dt * 10));
        open = this._lid;
      }
      this.lidPivot.rotation.z = -open * 1.75;               // swings up and back towards him
    }

    this._updateRod(t, dt, pal, rodLife);
    this._updateTackle(t, pal, swell, rodLife);
    this._updateCatch(t, night || 0);
    this._updateLantern(t, night || 0);
    if (this.glow) this.glow.m.visible = this.glowWater.m.visible = this._glowK > 0.001;
    for (const p of this.parts) {
      p.uni.uTint.value.copy(pal.amb).lerp(pal.sun, 0.45).lerp(WHITE, 0.30).multiplyScalar(1.35);
      if (this._glowK > 0.001) p.uni.uTint.value.lerp(_glow, 0.35 * this._glowK);   // lit by the catch
      if (this._lampK > 0.01) p.uni.uTint.value.lerp(_lamp, 0.16 * this._lampK);     // and by the lantern
      p.uni.uHaze.value.copy(pal.fog);
      p.rUni.uTime.value = t;
      p.rUni.uTint.value.copy(p.uni.uTint.value);
      p.rUni.uWater.value.copy(pal.water);
      p.rUni.uAmp.value = 0.006 + 0.012 * swell;
      p.refl.visible = CFG.reflections && !CFG.mirror;      // with the mirror, pass C reflects the boat band
    }
    const g = RENDER._grade.uniforms;
    g.uBoatWater.value = 0.5 + (this.group.position.y + this.waterY + RENDER.boatShift.y) / RENDER.H;
    g.uBoatX.value = 0.5 + (this.group.position.x + RENDER.boatShift.x) / RENDER.W;
  },
};
