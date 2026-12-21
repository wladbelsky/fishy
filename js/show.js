'use strict';
/* ===== The showroom (models.html): a model on its own, built by the same code as in the wallpaper =====
   ?m=trawler | lighthouse0…2 | buoyN, buoyS, buoyE, buoyW, buoydanger, buoysafe | coaster | tanker | box | ferry |
   icebreaker | tug | tow | yacht | smack0…2 | lifeboat | tall | rig | whale | orca | dolphin, ?az= ?el= (degrees: where the camera stands, 0 = off her bow, 90 = off her starboard beam; how high),
   ?d= (metres), ?look=x,y,z, ?night=1 (lamps and windows lit), ?sea=0 (no waterline sheet), ?sun=az,el.
   Drag turns the view, the wheel zooms; the buttons are the usual views. Not part of the wallpaper: only looked at. */
let renderer,
  scene,
  T = 0,
  ready = false,
  shadersReady = false;
const SHOW = {
  cam: null,
  model: null,
  az: parseFloat(QS.get('az') || '125'),
  el: parseFloat(QS.get('el') || '14'),
  d: parseFloat(QS.get('d') || '44'),
  look: (QS.get('look') || '0,3,0').split(',').map(Number),
  night: QS.get('night') === '1',
  VIEWS: {
    quarter: [125, 14, 44],
    bow: [35, 10, 44],
    side: [90, 4, 42],
    stern: [180, 12, 34],
    ahead: [0, 8, 34],
    above: [90, 80, 46],
    deck: [150, 35, 24],
  },
  place() {
    const a = this.az * DEG,
      e = this.el * DEG,
      c = Math.cos(e) * this.d,
      l = this.look;
    this.cam.position.set(l[0] + Math.cos(a) * c, l[1] + Math.sin(e) * this.d, l[2] + Math.sin(a) * c);
    this.cam.lookAt(l[0], l[1], l[2]);
    this.cam.updateMatrixWorld();
  },
  /* what can be shown: each → { group, U, tris, len, look }; the kit's other models wear the land's kit material */
  MODELS: {
    trawler: () => {
      const m = TRAWLER.build();
      return { ...m, len: TRAWLER.LEN };
    },
    lighthouse: k => SHOW.kit(LAND.buildLighthouse(+k || 0), 'lighthouse', [3, 12, 0], 60),
    buoy: t => SHOW.kit(LAND.buildBuoy(t || 'N'), 'buoy ' + (t || 'N'), [0, 2.4, 0], 13),
    coaster: () => SHOW.kit(SHIPS.coaster().group, 'coaster', [0, 6, 0], 150),
    tanker: () => SHOW.kit(SHIPS.tanker().group, 'tanker', [0, 6, 0], 210),
    box: () => SHOW.kit(SHIPS.box().group, 'container ship', [0, 12, 0], 300),
    ferry: () => SHOW.kit(SHIPS.ferry().group, 'ferry', [0, 8, 0], 175),
    icebreaker: () => SHOW.kit(SHIPS.icebreaker().group, 'icebreaker', [0, 9, 0], 160),
    tug: () => SHOW.kit(SHIPS.tug().group, 'tug', [0, 3, 0], 46),
    tow: () => SHOW.kit(SHIPS.tug().group, 'tug and barge', [-50, 3, 0], 190),
    yacht: () => SHOW.kit(SHIPS.yacht().group, 'yacht', [0, 7, 0], 36),
    smack: k => SHOW.kit(SHIPS.boat(+k || 0).group, 'small boat', [0, 1.6, 0], 15),
    lifeboat: () => SHOW.kit(SHIPS.lifeboat().group, 'lifeboat', [0, 2.4, 0], 27),
    tall: () => SHOW.kit(SHIPS.tall().group, 'tall ship', [0, 16, 0], 105),
    carrier: () => SHOW.kit(SHIPS.group().group, 'a carrier group', [0, 30, 0], 900),
    rig: () => SHOW.kit(SHIPS.rig().mesh, 'oil rig', [4, 30, 0], 165),
    whale: () => SHOW.beast(() => BEASTS.humpback(), 'humpback', 19),
    orca: () => SHOW.beast(() => BEASTS.orca(true), 'orca', 10),
    dolphin: () => SHOW.beast(() => BEASTS.dolphin(), 'dolphin', 3.6),
  },
  beast(write, name, d) {
    KIT.open();
    write();
    return this.kit(KIT.mesh(LAND.kitMat), name, [0, 0, 0], d);
  },
  kit(obj, name, look, d) {
    const group = obj.isGroup ? obj : new THREE.Group().add(obj);
    let tris = 0;
    group.traverse(o => {
      if (o.isMesh) tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    });
    return { group, U: LAND.kitU, tris, name, look, d };
  },
  make(m) {
    if (!m.startsWith('trawler')) {
      LAND.kitU = KIT.uniforms();
      LAND.kitMat = KIT.material(LAND.kitU);
    }
    const k = Object.keys(this.MODELS).find(n => m.startsWith(n)) || 'trawler';
    return this.MODELS[k](m.slice(k.length));
  },
  light() {
    const n = this.night ? 1 : 0,
      U = this.model.U;
    U.lights.value = n;
    if (this.model.floodA) {
      U.lampA.value.copy(this.model.floodA);
      U.lampB.value.copy(this.model.floodB);
    } else {
      U.lampA.value.set(0, -1e4, 0);
      U.lampB.value.set(0, -1e4, 0);
    }
    this.sun.intensity = n ? 0.25 : 3.2;
    this.hemi.intensity = n ? 0.35 : 1.6;
    scene.background.set(n ? 0x070b10 : 0x8fa9bb);
    this.sea.material.color.set(n ? 0x05090d : 0x1d4f73);
  },
};
function renderFrame() {
  renderer.render(scene, SHOW.cam);
}
function step(dt) {
  T += dt;
  if (SHOW.model && SHOW.model.tick) SHOW.model.tick(dt);
}
function showInit() {
  const canvas = document.getElementById('c');
  renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: QS.get('gl') === 'webgl2' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fa9bb);
  const S = SHOW,
    [saz, sel] = (QS.get('sun') || '60,32').split(',').map(Number);
  S.cam = new THREE.PerspectiveCamera(32, 1, 0.5, 1200);
  S.sun = new THREE.DirectionalLight(0xfff4e2, 3.2);
  S.sun.position
    .set(Math.cos(saz * DEG) * Math.cos(sel * DEG), Math.sin(sel * DEG), Math.sin(saz * DEG) * Math.cos(sel * DEG))
    .multiplyScalar(80);
  S.sun.castShadow = true;
  S.sun.shadow.mapSize.set(2048, 2048);
  Object.assign(S.sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 20, far: 160 });
  S.sun.shadow.bias = -0.0006;
  S.sun.shadow.normalBias = 0.03;
  S.hemi = new THREE.HemisphereLight(0xcfe0f0, 0x2a4a60, 1.6);
  scene.add(S.sun, S.hemi);
  S.model = S.make(QS.get('m') || 'trawler');
  scene.add(S.model.group);
  if (S.model.look && !QS.has('look')) S.look = S.model.look;
  if (S.model.d && !QS.has('d')) S.d = S.model.d;
  // the waterline: a sheet she stands in (?sea=0 to see her bottom)
  S.sea = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1d4f73, transparent: true, opacity: 0.86 })
  );
  S.sea.visible = QS.get('sea') !== '0';
  scene.add(S.sea);
  S.light();
  const bar = document.getElementById('bar'),
    btn = (t, fn) => {
      const b = document.createElement('button');
      b.textContent = t;
      b.onclick = fn;
      bar.appendChild(b);
    };
  for (const k in S.VIEWS)
    btn(k, () => {
      [S.az, S.el, S.d] = S.VIEWS[k];
    });
  btn('night', () => {
    S.night = !S.night;
    S.light();
  });
  btn('sea', () => {
    S.sea.visible = !S.sea.visible;
  });
  document.getElementById('info').textContent = `${S.model.name || 'trawler'} · ${Math.round(S.model.tris)} triangles`;
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    drag = [e.clientX, e.clientY, S.az, S.el];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    S.az = drag[2] + (e.clientX - drag[0]) * 0.4;
    S.el = clamp(drag[3] + (e.clientY - drag[1]) * 0.3, -20, 89);
  });
  canvas.addEventListener('pointerup', () => (drag = null));
  canvas.addEventListener('wheel', e => {
    S.d = clamp(S.d * (e.deltaY > 0 ? 1.1 : 0.9), 6, 300);
  });
  const resize = () => {
    const w = innerWidth,
      h = innerHeight;
    if (!(w > 0 && h > 0)) return;
    renderer.setSize(w, h, false);
    S.cam.aspect = w / h;
    S.cam.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  ready = true;
  renderer.init().then(() => {
    resize();
    S.place();
    shadersReady = true;
    let last = 0;
    renderer.setAnimationLoop(ms => {
      step(Math.min(0.1, (ms - last) / 1000 || 0));
      last = ms;
      S.place();
      renderFrame();
    });
  });
}
addEventListener('DOMContentLoaded', showInit);
