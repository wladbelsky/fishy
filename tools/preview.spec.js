/* Review sheets: pictures to look at after a visual change (not tests of anything).
     npx playwright test -c tools/preview.config.js [-g "hours|quick"]      (tools/test.ps1 -c … in Docker)
   → review/*.jpg. `-g quick` with SHOT='?hour=19&camera=iso' draws that one view. */
const fs = require('fs'),
  path = require('path');
const { test } = require('../tests/support/harness');
const OUT = path.resolve(__dirname, '..', 'review');
fs.mkdirSync(OUT, { recursive: true });
const save = (name, b64) => fs.writeFileSync(path.join(OUT, name), Buffer.from(b64, 'base64'));

/* one page, many frames: each drawn into a cell of a sheet with its label. `cells`: [label, fn run in the page before
   the frame] as strings, since they cross into the page */
async function sheet(wp, name, cols, cells, cw = 640, ch = 360) {
  const b64 = await wp.run(
    ([cols, cells, cw, ch]) => {
      const rows = Math.ceil(cells.length / cols),
        cv = Object.assign(document.createElement('canvas'), { width: cols * cw, height: rows * ch }),
        g = cv.getContext('2d');
      cells.forEach(([label, code], i) => {
        new Function(code)();
        __t.sim(0.5);
        __t.render();
        const x = (i % cols) * cw,
          y = Math.floor(i / cols) * ch;
        g.drawImage(renderer.domElement, x, y, cw, ch);
        g.font = '600 15px ui-monospace, Consolas, monospace';
        g.fillStyle = 'rgba(0,0,0,.55)';
        g.fillRect(x + 8, y + 8, g.measureText(label).width + 14, 24);
        g.fillStyle = '#fff';
        g.fillText(label, x + 15, y + 25);
      });
      return cv.toDataURL('image/jpeg', 0.9).split(',')[1];
    },
    [cols, cells, cw, ch]
  );
  save(name, b64);
}
const HOURS = [0, 4.5, 6, 7.5, 10, 13, 16.5, 19, 20.5, 22];

for (const cam of ['horizon', 'iso'])
  test(`hours ${cam}`, async ({ wp }) => {
    await wp.boot({ query: `?hour=13&camera=${cam}` });
    await sheet(
      wp,
      `hours-${cam}.jpg`,
      5,
      HOURS.map(h => [
        `${cam} · ${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`,
        `CFG.fixedHour = ${h};`,
      ])
    );
  });
test('quick', async ({ wp }) => {
  await wp.boot({ query: process.env.SHOT || '?hour=13' });
  // PRE: a line of JavaScript run in the page first (HELM.leg = …); SIMT: seconds simulated before the picture
  if (process.env.PRE) await wp.run(code => new Function(code)(), process.env.PRE);
  await wp.sim(parseFloat(process.env.SIMT || '1'));
  await wp.shot(path.join(OUT, 'quick.jpg'));
});

/* the sea itself: both views, quiet and under heavy bass, near and far */
test('waves', async ({ wp }) => {
  await wp.boot({ query: '?hour=10' });
  const view = (cam, zoom) => `__t.props({ camera: '${cam}', zoom: ${zoom} });`;
  await sheet(wp, 'waves.jpg', 3, [
    ['horizon · quiet', view('horizon', 100) + '__t.sim(8);'],
    ['horizon · zoom 200', view('horizon', 200)],
    ['horizon · zoom 50', view('horizon', 50)],
    ['iso · quiet', view('iso', 100)],
    ['iso · zoom 200', view('iso', 200)],
    ['iso · zoom 50', view('iso', 50)],
    ['horizon · heavy bass', view('horizon', 100) + "__t.sim(14, 'bass');"],
    ['iso · heavy bass', view('iso', 100)],
    ['iso · heavy bass · zoom 200', view('iso', 200)],
  ]);
});

/* the showroom: the trawler from the usual sides, by day and with her lamps lit */
test('model', async ({ wp }) => {
  await wp.boot({ url: '/models.html', query: '?m=trawler' });
  const v = (az, el, d, extra = '') =>
    `SHOW.az = ${az}; SHOW.el = ${el}; SHOW.d = ${d}; SHOW.look = [0, 3, 0]; ${extra} SHOW.light(); SHOW.place();`;
  const day = 'SHOW.night = false;',
    night = 'SHOW.night = true;';
  await sheet(
    wp,
    'model.jpg',
    3,
    [
      ['quarter', v(125, 14, 44, day)],
      ['bow', v(35, 10, 44, day)],
      ['side', v(90, 4, 42, day)],
      ['stern', v(180, 12, 34, day)],
      ['above', v(90, 80, 46, day)],
      ['deck', v(150, 35, 24, day)],
      ['bottom (no sea)', v(60, -8, 44, day + 'SHOW.sea.visible = false;')],
      ['night · quarter', v(125, 14, 44, night + 'SHOW.sea.visible = true;')],
      ['night · deck', v(150, 35, 24, night)],
    ],
    960,
    540
  );
});

/* what is met at sea (stage 12), on its own: ships, the oil rig, beasts, in the showroom */
test('fleet', async ({ wp }) => {
  await wp.boot({ url: '/models.html', query: '?m=box' });
  const show = (m, az = 125, el = 12, d = 0, night = false, sea = true) =>
    `scene.remove(SHOW.model.group); SHOW.model = SHOW.make('${m}'); scene.add(SHOW.model.group); SHOW.look = SHOW.model.look;` +
    ` SHOW.az = ${az}; SHOW.el = ${el}; SHOW.d = (${d} || SHOW.model.d); SHOW.night = ${night}; SHOW.sea.visible = ${sea}; SHOW.light(); SHOW.place();`;
  await sheet(
    wp,
    'fleet.jpg',
    4,
    [
      ['container ship', show('box')],
      ['ferry', show('ferry', 60)],
      ['ferry · night', show('ferry', 60, 12, 0, true)],
      ['icebreaker', show('icebreaker', 50)],
      ['tug', show('tug', 60, 16)],
      ['tug and barge', show('tow', 70, 14)],
      ['yacht', show('yacht', 120, 8)],
      ['small boats', show('smack1', 60, 18)],
      ['lifeboat', show('lifeboat', 55, 12)],
      ['tall ship', show('tall', 60, 8)],
      ['tall ship · astern', show('tall', 150, 10)],
      ['a carrier group', show('carrier', 60, 16)],
      ['the carrier', show('carrier', 35, 14, 380)],
      ['the rig', show('rig', 60, 8)],
      ['the rig · night', show('rig', 150, 14, 0, true)],
      ['humpback', show('whale', 60, 18, 0, false, false)],
      ['orca', show('orca', 60, 12, 0, false, false)],
      ['dolphin', show('dolphin', 60, 12, 0, false, false)],
    ],
    720,
    450
  );
});

/* … and at sea: beasts about her, ships passing, the rig, the ghost; `MEETS=2` the second half */
test('meets', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const at = (hour, cam, code, zoom = 100, weather = 'fair') =>
      `CFG.fixedHour = ${hour}; CFG.weather = '${weather}'; __t.props({ camera: '${cam}', zoom: ${zoom} }); BEASTS.reset(); TRAFFIC.reset();` +
      ` CAM.held = false; TRAWL.rest = 1e9; HELM.release(); TRAFFIC.next = BEASTS.next = 1e9; ${code}`,
    till = (c, n = 4000) => `for (let i = 0; i < ${n} && !(${c}); i++) step(0.05);`,
    // (under way on a course over deep water)
    go =
      'jumpTo(0, 0); SHIP.hdg = HELM.course = 2.6; SHIP.v = 5; HELM.setCourse(2.6); CAM.follow(0, true); __t.sim(3);',
    // a ship brought to so far off, so many degrees to the right of the middle of the view, heading across it
    ship = (key, d, off, way = 78) =>
      `{ const s = TRAFFIC.ships.find(q => q.key === '${key}'), b = (CAM.az + ${off}) * DEG; s.on = s.group.visible = true; s.v = 5; s.hdg = b + ${way} * DEG;` +
      ` s.x = SHIP.x + Math.sin(b) * ${d}; s.z = SHIP.z - Math.cos(b) * ${d}; } __t.sim(0.5);`,
    rig = (d, cam = '') =>
      `{ let g = null; for (let r = 0; r < 12 && !g; r++) g = WORLD.near(0, 0, 8000 + r * 6000, 'sights').find(f => f.kind === 'rig');` +
      ` jumpTo(g.x + ${d}, g.z + 60); SHIP.hdg = HELM.course = -1.75; HELM.setCourse(-1.75); ${cam} CAM.follow(0, true); __t.sim(1); }`,
    ghost = d =>
      `GHOST.appear(); GHOST.k = 1; GHOST.t = 20; { const b = (CAM.az - 8) * DEG; GHOST.x = SHIP.x + Math.sin(b) * ${d}; GHOST.z = SHIP.z - Math.cos(b) * ${d}; GHOST.hdg = b + 1.3; } __t.sim(0.5);`,
    A = [
      ['whale · a breath', at(13, 'horizon', go + "BEASTS.begin('whale'); __t.sim(3.2);")],
      [
        'whale · going down',
        at(13, 'horizon', go + "BEASTS.begin('whale');" + till("BEASTS.act === 'sound' && BEASTS.whale.t > 5")),
      ],
      [
        'whale · out of the water',
        at(
          13,
          'horizon',
          go +
            "const R = Math.random; Math.random = () => 0.4; BEASTS.begin('whale'); BEASTS.left = 1; BEASTS.surface(); Math.random = R;" +
            till('BEASTS.whale.t > 2.3')
        ),
      ],
      ['orcas', at(11, 'horizon', go + "BEASTS.begin('orcas'); __t.sim(62);")],
      ['dolphins', at(15, 'horizon', go + "BEASTS.begin('dolphins'); __t.sim(26);")],
      ['dolphins · iso', at(13, 'iso', go + "BEASTS.begin('dolphins'); __t.sim(26);")],
      ['orcas · iso', at(13, 'iso', go + "BEASTS.begin('orcas'); __t.sim(48);")],
      ['whale · iso', at(13, 'iso', go + "BEASTS.begin('whale'); __t.sim(3.4);")],
      ['a yacht', at(12, 'horizon', go + ship('yacht', 130, 6))],
    ],
    B = [
      ['a ferry at dusk', at(19.4, 'horizon', go + ship('ferry', 620, -6))],
      ['a tall ship', at(17, 'horizon', go + ship('tall', 260, 8))],
      ['a tug with a barge', at(10, 'horizon', go + ship('tug', 330, 4, -80))],
      ['a container ship', at(14, 'horizon', go + ship('box', 1100, 2))],
      ['a lifeboat', at(13, 'horizon', go + '__t.sim(40);' + ship('lifeboat', 120, 5), 100, 'storm')],
      [
        'small boats',
        at(
          9,
          'horizon',
          'jumpTo(-900, 1900); TRAFFIC.launch(TRAFFIC.ships.at(-1)); ' +
            '{ const s = TRAFFIC.ships.find(q => q.on); CAM.held = true; jumpTo(ORIGIN.x + s.x + 130, ORIGIN.z + s.z - 90); CAM.held = true; CAM.az = 235;' +
            ' for (const q of TRAFFIC.ships) if (q.key === "boats") { q.on = q.group.visible = true; } } __t.sim(0.5);'
        ),
      ],
      ['the rig', at(13, 'horizon', rig(700))],
      ['the rig · night', at(22.5, 'horizon', rig(520))],
      ['the rig · iso', at(13, 'iso', rig(160), 60)],
      ['the ghost', at(1, 'horizon', go + '__t.sim(4);' + ghost(330))],
      ['the ghost · fog', at(14, 'horizon', go + '__t.sim(60);' + ghost(140), 100, 'fog')],
      ['a carrier group', at(15, 'horizon', go + '__t.sim(60);' + ship('carrier', 1800, 3), 100, 'clear')],
      ['an icebreaker', at(11, 'horizon', 'jumpTo(-14684, -12334); __t.sim(2);' + ship('icebreaker', 420, 4))],
    ];
  await sheet(wp, 'meets.jpg', 3, process.env.MEETS === '2' ? B : A, 960, 540);
});

/* what is met at sea, the second part (stage 14): by lot, on the floes, astern, round her by night, in the sky; the
   kraken's paint and the orca's */
test('wonders', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const at = (hour, cam, code, zoom = 100, weather = 'fair') =>
      `CFG.fixedHour = ${hour}; CFG.weather = '${weather}'; __t.props({ camera: '${cam}', zoom: ${zoom} }); BEASTS.reset(); TRAFFIC.reset(); WONDERS.reset();` +
      ` CAM.held = false; TRAWL.rest = 1e9; HELM.release(); TRAFFIC.next = BEASTS.next = WONDERS.next = 1e9; ${code}`,
    go =
      'jumpTo(0, 0); SHIP.hdg = HELM.course = 2.6; SHIP.v = 5; HELM.setCourse(2.6); CAM.follow(0, true); __t.sim(3);',
    // one by lot, brought to so far off, so many degrees to the right of the middle of the view
    lot = (id, d, off, s = 1) =>
      `WONDERS.begin('${id}'); __t.sim(${s}); { const o = WONDERS.o, b = (CAM.az + ${off}) * DEG, x = SHIP.x + Math.sin(b) * ${d}, z = SHIP.z - Math.cos(b) * ${d}, dx = x - o.x, dz = z - o.z;` +
      ' o.x = x; o.z = z; if (o.arms) for (const a of o.arms) { a.x += dx; a.z += dz; } if (o.hdg !== undefined) o.hdg = b + 1.4; } __t.sim(0.3);',
    rig = d =>
      `{ let g = null; for (let r = 0; r < 12 && !g; r++) g = WORLD.near(0, 0, 8000 + r * 6000, 'sights').find(f => f.kind === 'rig');` +
      ` jumpTo(g.x + ${d}, g.z + 60); SHIP.hdg = HELM.course = -1.75; HELM.setCourse(-1.75); CAM.follow(0, true); __t.sim(1); }`,
    look = (l, side = 78) =>
      `for (const a of AWARDS.LIST) LOG.d.awards[a.id] = 1; Object.assign(LOG.d.look, ${JSON.stringify(l)}); RIG.dress(true); CAM.held = false; PORT.view = () => ${side}; __t.sim(9);`;
  await sheet(
    wp,
    'wonders.jpg',
    3,
    [
      ['a lost container', at(13, 'horizon', go + lot('container', 110, 16), 120)],
      ['a submarine', at(12, 'horizon', go + lot('submarine', 380, 4, 20))],
      ['a balloon', at(15, 'horizon', go + lot('balloon', 900, -4))],
      ['the kraken · a storm', at(13, 'horizon', go + '__t.sim(40);' + lot('kraken', 420, 3, 22), 100, 'storm')],
      ['seals on the floes', at(11, 'horizon', 'jumpTo(-4500, -9000); SHIP.v = 2; __t.sim(6);', 130)],
      [
        'sharks astern',
        at(
          16,
          'horizon',
          go +
            'WONDERS.SHARK.CHANCE = 1; TRAWL.smell = 1; __t.sim(9); CAM.held = true; CAM.az = SHIP.hdg / DEG + 160; __t.sim(0.3);',
          130
        ),
      ],
      ['jellyfish · night', at(23, 'horizon', 'jumpTo(2827, 9153); WONDERS.JELLY.SHARE = 1; __t.sim(4);')],
      [
        'a helicopter to the rig',
        at(
          13,
          'horizon',
          rig(650) +
            'WONDERS.heliNext = 0; __t.sim(60); { const c = WONDERS.copter; CAM.held = true; CAM.az = Math.atan2(c.x - SHIP.x, -(c.z - SHIP.z)) / DEG; } __t.sim(0.2);'
        ),
      ],
      ['a shooting star', at(23, 'horizon', go + 'WONDERS.starNext = 0; __t.sim(0.3);', 100, 'clear')],
      ['jellyfish · iso', at(23, 'iso', 'jumpTo(2827, 9153); WONDERS.JELLY.SHARE = 1; __t.sim(4);', 70)],
      ['the kraken painted', at(13, 'horizon', look({ hull: 'white', extras: ['kraken'] }), 200)],
      ['the orca', at(13, 'horizon', look({ hull: 'orca', extras: [] }), 200)],
    ],
    960,
    540
  );
});

/* the trawler at sea: under way with her wake, close and far, by day, at dusk and at night, in both views */
test('ship', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const at = (hour, cam, zoom, extra = '') =>
    `CFG.fixedHour = ${hour}; __t.props({ camera: '${cam}', zoom: ${zoom} }); ${extra}`;
  // (a course is held by pointing far off on a bearing: the helm's own way in)
  const go = b => `HELM.leg = { x: SHIP.x + Math.sin(${b}) * 5000, z: SHIP.z - Math.cos(${b}) * 5000, thr: 1 };`;
  await sheet(
    wp,
    'ship.jpg',
    3,
    [
      ['13:00 · beam on', at(13, 'horizon', 100, go(1.57) + '__t.sim(40);')],
      ['13:00 · zoom 220', at(13, 'horizon', 220)],
      ['16:30 · going away', at(16.5, 'horizon', 130, go(3.3) + '__t.sim(25);')],
      ['19:00 · coming on', at(19, 'horizon', 130, go(0.2) + '__t.sim(30);')],
      ['19:00 · zoom 220', at(19, 'horizon', 220)],
      ['22:00 · night', at(22, 'horizon', 130, '__t.sim(6);')],
      ['22:00 · zoom 220', at(22, 'horizon', 220)],
      ['13:00 · iso', at(13, 'iso', 100, go(1.2) + '__t.sim(20);')],
      ['22:00 · iso · zoom 200', at(22, 'iso', 200, '__t.sim(4);')],
    ],
    960,
    540
  );
});

/* the world (stage 3): the start, an island close, its coast from above, the ice, the tropics, a buoy, ships passing,
   the lights at night — each view `jumpTo` a place found in js/world.js */
test('world', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const at = (hour, cam, zoom, az, place, extra = '') =>
    `CFG.fixedHour = ${hour}; __t.props({ camera: '${cam}', zoom: ${zoom} }); CAM.held = ${az !== null};` +
    (az !== null ? `CAM.az = ${az};` : '') +
    `${place} ${extra}`;
  // (out from an island's middle along a bearing to where the water is `d` m deep, then `off` m more)
  const coast = (x, z, a, d, off) =>
    `{ let s = 0; while (WORLD.depth(${x} + Math.sin(${a}) * s, ${z} - Math.cos(${a}) * s) < ${d}) s += 5;` +
    ` jumpTo(${x} + Math.sin(${a}) * (s + ${off}), ${z} - Math.cos(${a}) * (s + ${off})); }`;
  // (each brought up to where she passes closest, the view turned on the nearest)
  const ships =
    'for (const [i, s] of TRAFFIC.ships.entries()) { TRAFFIC.launch(s); s.x += Math.sin(s.hdg) * (7300 + i * 400); s.z -= Math.cos(s.hdg) * (7300 + i * 400); }' +
    ' const n = TRAFFIC.ships.reduce((a, s) => (Math.hypot(s.x - SHIP.x, s.z - SHIP.z) < Math.hypot(a.x - SHIP.x, a.z - SHIP.z) ? s : a));' +
    ' CAM.held = true; CAM.az = Math.atan2(n.x - SHIP.x, -(n.z - SHIP.z)) / DEG; __t.sim(2);';
  await sheet(
    wp,
    'world.jpg',
    3,
    [
      ['the start · 13:00', at(13, 'horizon', 100, null, 'jumpTo(0, 0);', '__t.sim(2);')],
      ['Gannet Rock · 1 km', at(13, 'horizon', 100, 200, 'jumpTo(-1000, 2050);')],
      ['its coast · iso', at(13, 'iso', 100, null, coast(-1395, 2990, 0.44, 14, 25))],
      ['arctic · an island, floes', at(11, 'horizon', 100, 10, 'jumpTo(-21151, -13000);', '__t.sim(2);')],
      ['arctic · bergs', at(15, 'horizon', 100, 60, 'jumpTo(-14684, -12334);', '__t.sim(2);')],
      ['arctic · floes · iso', at(11, 'iso', 100, null, 'jumpTo(-14684, -12334);', '__t.sim(2);')],
      ['tropics · Jasper Reef', at(12, 'horizon', 100, 330, 'jumpTo(-9116, 15000);')],
      ['tropics · shallows · iso', at(12, 'iso', 100, null, coast(-9496.7, 14360.9, 0.52, 3, 10))],
      ['a south cardinal mark', at(13, 'horizon', 170, 160, 'jumpTo(-4441, 3706);', '__t.sim(2);')],
      ['ships passing · 17:00', at(17, 'horizon', 100, null, 'jumpTo(0, 0);', ships)],
      ['the light at night · 23:00', at(23, 'horizon', 100, 200, 'jumpTo(-700, 1500);', '__t.sim(3);')],
      ['a buoy at night · iso', at(23, 'iso', 140, null, 'jumpTo(-4451, 3730);', '__t.sim(3);')],
    ],
    960,
    540
  );
});

/* fishing (stage 4): the trawl's phases in both views, the catch on the deck, shoals, the work by night */
test('fishing', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const at = (hour, cam, zoom) => `CFG.fixedHour = ${hour}; __t.props({ camera: '${cam}', zoom: ${zoom} });`,
    till = c => `for (let i = 0; i < 8000 && !(${c}); i++) step(0.05);`,
    // (towed as long as it takes to see it, with a good shoal in the net)
    haul =
      "TRAWL.got = 0.95; TRAWL.shoal = { rich: 1, kind: FISH.KINDS[0] }; if (TRAWL.phase === 'tow') TRAWL.go('haul');",
    shoal =
      '{ const s = FISH.near(0, 0, 9000, TRAWL.now()).find(q => q.kind.top && q.k > 0.9); jumpTo(s.x - 45, s.z - 45); TRAWL.rest = 1e9; HELM.leg = { x: SHIP.x, z: SHIP.z, thr: 0, until: 1e9 }; }';
  await sheet(
    wp,
    'fishing.jpg',
    3,
    [
      ['shooting the net', at(13, 'horizon', 170) + '__t.sim(20); TRAWL.begin(null); __t.sim(15);'],
      ['the net out · iso', at(13, 'iso', 130) + till('TRAWL.net >= 1')],
      ['towing', at(13, 'horizon', 130) + till("TRAWL.phase === 'tow'") + '__t.sim(15);'],
      ['hauling', at(16.5, 'horizon', 170) + haul + till('TRAWL.warp <= 0') + '__t.sim(10);'],
      ['the cod end comes up', at(16.5, 'horizon', 220) + till("TRAWL.phase === 'lift'") + '__t.sim(8);'],
      ['opened', at(16.5, 'horizon', 300) + till("TRAWL.phase === 'spill'") + '__t.sim(3.5);'],
      ['sorting', at(16.5, 'horizon', 300) + till("TRAWL.phase === 'sort'") + '__t.sim(5);'],
      ['a shoal · iso', at(11, 'iso', 80) + shoal + '__t.sim(12);'],
      ['a shoal · horizon', at(11, 'horizon', 130)],
      [
        'hauling by night',
        at(23, 'horizon', 170) +
          'TRAWL.begin(null);' +
          till("TRAWL.phase === 'tow'") +
          haul +
          till("TRAWL.phase === 'lift'") +
          '__t.sim(9);',
      ],
      ['sorting by night · iso', at(23, 'iso', 200) + till("TRAWL.phase === 'sort'") + '__t.sim(4);'],
      ['dusk', at(19.3, 'horizon', 150) + '__t.sim(8);'],
    ],
    960,
    540
  );
});

/* every species' portrait on one sheet, and the atlas: a tab, a species' page (stage 5) */
test('species', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const b64 = await wp.run(async () => {
    const cw = 300,
      ch = 178,
      cols = 8,
      cv = Object.assign(document.createElement('canvas'), { width: cols * cw, height: Math.ceil(60 / cols) * ch }),
      g = cv.getContext('2d'),
      pics = FISH.KINDS.map(k => STUDIO.picture(k));
    for (let i = 0; i < 4000 && (STUDIO.queue.length || STUDIO.busy); i++) {
      renderer._nodes.nodeFrame.update();
      STUDIO.tick();
      await new Promise(q => setTimeout(q, 5));
    }
    g.fillStyle = '#12304f';
    g.fillRect(0, 0, cv.width, cv.height);
    g.font = '600 13px ui-monospace, Consolas, monospace';
    FISH.KINDS.forEach((k, i) => {
      const x = (i % cols) * cw,
        y = Math.floor(i / cols) * ch;
      g.drawImage(pics[i], x + 8, y + 4, 284, 142);
      g.fillStyle = { c: '#e8e0cc', u: '#9fd0e8', r: '#ffb27a', l: '#ffd98a' }[k.rare];
      g.fillText(k.name, x + 10, y + 162);
    });
    return cv.toDataURL('image/jpeg', 0.92).split(',')[1];
  });
  save('species.jpg', b64);
});
test('atlas', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  await wp.run(() => {
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const k of FISH.KINDS)
      if (r() < { c: 0.9, u: 0.6, r: 0.4, l: 0.6 }[k.rare])
        LOG.d.kinds[k.id] = {
          n: 1 + Math.floor(r() * 400),
          kg: k.kg[0] * (1 + r() * 300),
          best: k.kg[0] + r() * 0.6 * (k.kg[1] - k.kg[0]),
          first: Date.now() - r() * 4e9,
          water: 'Cold waters',
        };
    LOG.d.hauls = 214;
    LOG.d.kg = 98400;
    ATLAS.news.add('salmon');
    ATLAS.toggle(true);
  });
  const shot = async name => {
    for (let i = 0; i < 60; i++) {
      await wp.run(() => __t.render());
      if (!(await wp.run(() => STUDIO.queue.length || STUDIO.busy))) break;
    }
    await wp.page.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 90 });
  };
  await shot('atlas-cold.jpg');
  await wp.run(() => ATLAS.go('warm'));
  await shot('atlas-warm.jpg');
  await wp.run(() => {
    ATLAS.go('warm', 0, FISH.kind('mahi'));
    T += 1;
  });
  await shot('atlas-page.jpg');
});

/* the world's models in the showroom: the three lighthouses, the marks, the ships that pass */
test('world models', async ({ wp }) => {
  const views = [
    ['lighthouse0', 140, 12, 70, 'lighthouse · red bands'],
    ['lighthouse1', 200, 8, 60, 'lighthouse · white'],
    ['lighthouse2', 120, 25, 66, 'lighthouse · black bands'],
    ['buoyN', 120, 8, 13, 'north cardinal'],
    ['buoyS', 120, 8, 13, 'south cardinal'],
    ['buoyE', 120, 8, 13, 'east cardinal'],
    ['buoyW', 120, 8, 13, 'west cardinal'],
    ['buoydanger', 120, 8, 13, 'isolated danger'],
    ['buoysafe', 120, 8, 13, 'safe water'],
    ['coaster', 130, 14, 150, 'coaster'],
    ['tanker', 130, 14, 220, 'tanker'],
    ['lighthouse0', 140, 12, 70, 'lighthouse · night', '&night=1'],
  ];
  const shots = [];
  for (const [m, az, el, d, label, extra = ''] of views) {
    await wp.boot({ url: '/models.html', query: `?m=${m}&az=${az}&el=${el}&d=${d}${extra}` });
    shots.push([
      label,
      await wp.run(() => {
        SHOW.place();
        renderFrame();
        return renderer.domElement.toDataURL('image/jpeg', 0.9);
      }),
    ]);
  }
  const b64 = await wp.run(async shots => {
    const cw = 640,
      ch = 360,
      cols = 4,
      cv = Object.assign(document.createElement('canvas'), {
        width: cols * cw,
        height: Math.ceil(shots.length / cols) * ch,
      }),
      g = cv.getContext('2d');
    for (const [i, [label, url]] of shots.entries()) {
      const im = new Image();
      im.src = url;
      await im.decode();
      const x = (i % cols) * cw,
        y = Math.floor(i / cols) * ch;
      g.drawImage(im, x, y, cw, ch);
      g.font = '600 15px ui-monospace, Consolas, monospace';
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(x + 8, y + 8, g.measureText(label).width + 14, 24);
      g.fillStyle = '#fff';
      g.fillText(label, x + 15, y + 25);
    }
    return cv.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, shots);
  save('world-models.jpg', b64);
});

/* harbours (stage 6): the way in, the landing, a village by day and by night, north and south */
test('harbour', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const at = (hour, cam, zoom) => `CFG.fixedHour = ${hour}; __t.props({ camera: '${cam}', zoom: ${zoom} });`,
    till = c => `for (let i = 0; i < 12000 && !(${c}); i++) step(0.05);`,
    // (off the sea buoy of the harbour on the island nearest to a place, her hold full, sent in)
    to = (x, z) =>
      `{ PORT.reset(); const f = WORLD.near(${x}, ${z}, 5000, 'land').filter(q => q.harbour)[0], p = WORLD.port(f), w = p.way.in[0];` +
      ' jumpTo(w[0] + (w[0] - p.x) * 0.1, w[1] + (w[1] - p.z) * 0.1); TRAWL.rest = 1e9;' +
      ' LOG.d.cargo = { cod: 2100, haddock: 1000, redfish: 600, whiting: 350 }; LOG.d.hold = TRAWL.hold = 4050; PORT.begin(p, true); }',
    inside = till("PORT.phase === 'in'") + '__t.sim(150);',
    land = till("PORT.phase === 'land'") + '__t.sim(38);';
  await sheet(
    wp,
    'harbour.jpg',
    3,
    [
      ['coming in · 10:00', at(10, 'horizon', 100) + to(-1636, 3428) + inside],
      ['the fairway · iso', at(10, 'iso', 70)],
      ['landing · 11:00', at(11, 'horizon', 100) + land],
      ['landing · iso', at(11, 'iso', 100)],
      ['the pier · iso', at(11, 'iso', 220) + '__t.sim(4);'],
      ['dusk', at(19.4, 'horizon', 100) + '__t.sim(8);'],
      ['night', at(22, 'horizon', 100) + '__t.sim(6);'],
      ['night · iso', at(22, 'iso', 100) + '__t.sim(4);'],
      ['the north', at(9, 'horizon', 100) + to(7968, -9159) + land],
      ['the north · iso', at(9, 'iso', 80) + '__t.sim(4);'],
      ['the south', at(12, 'horizon', 100) + to(2827, 13153) + land],
      ['the south · iso', at(12, 'iso', 80) + '__t.sim(4);'],
    ],
    960,
    540
  );
});

/* the yard (stage 7): paints, names and ornaments on her, the panel's three tabs, a slip */
test('yard', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  const all = 'for (const a of AWARDS.LIST) LOG.d.awards[a.id] = 1; YARD.slips = []; TRAWL.rest = 1e9;',
    look = (hour, cam, zoom, l, side = 78) =>
      `${all} CFG.fixedHour = ${hour}; __t.props({ camera: '${cam}', zoom: ${zoom} }); CFG.shipName = ${JSON.stringify(l.name || '')}; Object.assign(LOG.d.look, ${JSON.stringify(l)});` +
      ` RIG.dress(true); CAM.held = false; PORT.view = () => ${side}; __t.sim(9);`;
  await sheet(
    wp,
    'yard.jpg',
    3,
    [
      ['as she comes', look(13, 'horizon', 200, {})],
      [
        'lagoon, cream, white, orange',
        look(13, 'horizon', 200, {
          hull: 'turquoise',
          house: 'cream',
          trim: 'white',
          band: 'orange',
          name: 'SEA WOLF',
          extras: ['eyes', 'cat', 'dolphin', 'garden'],
        }),
      ],
      [
        'coal black, brass',
        look(
          17,
          'horizon',
          200,
          {
            hull: 'black',
            house: 'white',
            trim: 'brass',
            band: 'gold',
            name: 'GANNET',
            extras: ['flags', 'cat', 'boat'],
          },
          -78
        ),
      ],
      [
        'arctic white at dusk',
        look(20.2, 'horizon', 200, {
          hull: 'white',
          house: 'sky',
          trim: 'red',
          band: 'red',
          name: 'SILVER DARLING',
          extras: ['lights', 'eyes'],
        }),
      ],
      ['the lights at night · iso', look(23, 'iso', 220, { extras: ['lights', 'cat'] })],
      [
        'everything aboard · iso',
        look(12, 'iso', 260, {
          hull: 'violet',
          house: 'lemon',
          trim: 'copper',
          band: 'green',
          name: 'PEARL',
          extras: ['cat', 'eyes', 'garden', 'flags', 'dolphin', 'wheel', 'boat'],
        }),
      ],
    ],
    960,
    540
  );
});

/* the weather (stage 8): each kind by day in both views, the storm's lightning, snow, the aurora, the glowing sea */
test('weather', async ({ wp }) => {
  test.setTimeout(400000);
  await wp.boot({ query: '?hour=13' });
  const at = (w, hour, cam, zoom, sec, then = '') =>
      `TRAWL.rest = 1e9; WEATHER.next = 1e9; CFG.weather = '${w}'; CFG.fixedHour = ${hour};` +
      ` __t.props({ camera: '${cam}', zoom: ${zoom} }); __t.sim(${sec}); ${then}`,
    strike = 'WEATHER.LAST = 60; for (let i = 0; i < 40 && !WEATHER.bolt; i++) WEATHER.strike(); __t.sim(0.1);';
  await sheet(
    wp,
    'weather.jpg',
    3,
    [
      ['clear', at('clear', 13, 'horizon', 100, 35)],
      ['overcast', at('overcast', 13, 'horizon', 100, 35)],
      ['rain', at('rain', 13, 'horizon', 100, 35)],
      ['storm', at('storm', 13, 'horizon', 100, 40)],
      ['storm at dusk', at('storm', 20, 'horizon', 100, 6, strike)],
      ['storm · iso', at('storm', 13, 'iso', 100, 3)],
      ['fog at 8:00', at('fog', 8, 'horizon', 100, 40)],
      ['fog · iso', at('fog', 10, 'iso', 100, 3)],
      ['rain · iso', at('rain', 13, 'iso', 130, 35)],
      ['snow', 'jumpTo(-15000, -16000);' + at('rain', 12, 'horizon', 100, 35)],
      ['the lights', 'WEATHER.hold = { aurora: 1, glow: 0 };' + at('clear', 23, 'horizon', 100, 45)],
      [
        'a glowing sea',
        'jumpTo(0, 14000); WEATHER.hold = { aurora: 0, glow: 1 };' + at('clear', 23, 'horizon', 100, 45),
      ],
    ],
    960,
    540
  );
});

/* the README's pictures (docs/*.jpg): whole frames as they are seen, the instruments too, one after another in one page */
test('readme', async ({ wp }) => {
  test.setTimeout(600000);
  await wp.boot({ query: '?hour=13' });
  const DOCS = path.resolve(__dirname, '..', 'docs'),
    at = (w, hour, cam, zoom) =>
      `TRAWL.rest = 1e9; WEATHER.next = 1e9; CFG.weather = '${w}'; CFG.fixedHour = ${hour};` +
      ` __t.props({ camera: '${cam}', zoom: ${zoom} });`,
    till = c => `for (let i = 0; i < 12000 && !(${c}); i++) step(0.05);`,
    haul =
      "TRAWL.got = 0.95; TRAWL.shoal = { rich: 1, kind: FISH.KINDS[0] }; if (TRAWL.phase === 'tow') TRAWL.go('haul');",
    port =
      "{ PORT.reset(); const f = WORLD.near(-1636, 3428, 5000, 'land').filter(q => q.harbour)[0], p = WORLD.port(f)," +
      ' w = p.way.in[0]; jumpTo(w[0] + (w[0] - p.x) * 0.1, w[1] + (w[1] - p.z) * 0.1);' +
      ' LOG.d.cargo = { cod: 2100, haddock: 1000, redfish: 600, whiting: 350 }; LOG.d.hold = TRAWL.hold = 4050;' +
      ' PORT.begin(p, true); }',
    dress = extras =>
      `LOG.d.awards.nightstorm = 1; LOG.d.look = AWARDS.look({ ...LOG.d.look, extras: ${JSON.stringify(extras)} },` +
      ' LOG.d); RIG.dress(true);';
  fs.mkdirSync(DOCS, { recursive: true });
  for (const [name, code] of [
    ['day', at('fair', 10, 'horizon', 100) + 'jumpTo(-1000, 2050); __t.sim(4);'],
    [
      'underway',
      at('fair', 13, 'iso', 100) +
        'jumpTo(0, 0); SHIP.hdg = HELM.course = 2.6; SHIP.v = 5; HELM.setCourse(2.6); CAM.follow(0, true); __t.sim(3);' +
        "BEASTS.begin('dolphins'); __t.sim(26);",
    ],
    [
      'haul',
      at('fair', 17, 'horizon', 170) +
        'TRAWL.begin(null);' +
        till("TRAWL.phase === 'tow'") +
        haul +
        till("TRAWL.phase === 'lift'") +
        '__t.sim(8);',
    ],
    ['harbour', at('fair', 21.5, 'horizon', 100) + port + till("PORT.phase === 'land'") + '__t.sim(30);'],
    [
      'storm',
      'PORT.reset(); jumpTo(0, 0);' +
        at('storm', 19.6, 'horizon', 120) +
        '__t.sim(30); WEATHER.LAST = 60; for (let i = 0; i < 40 && !WEATHER.bolt; i++) WEATHER.strike(); __t.sim(0.1);',
    ],
    [
      'aurora',
      'PORT.reset(); jumpTo(-14684, -12334); WEATHER.hold = { aurora: 1, glow: 0 };' +
        dress(['searchlight', 'lights']) +
        at('clear', 23, 'horizon', 120) +
        '__t.sim(40); RIG.t = 2 / RIG.SEARCH.RATE; __t.sim(0.1);',
    ],
  ]) {
    await wp.run(c => new Function(c)(), code);
    await wp.shot(path.join(DOCS, name + '.jpg'), 0.86);
  }
});

/* Wallpaper Engine's thumbnail (project.json, `preview`), animated: a few seconds of her → review/cover-<name>.gif; the
   one chosen is copied to preview.gif. Under 1 MB: the Workshop takes no more. */
const FILMS = {
  dusk: "LOG.d.look.extras = ['lights']; RIG.dress(true); CFG.fixedHour = 19.7; CFG.zoom = 148; PORT.view = () => 62; __t.sim(20);",
};
for (const [name, code] of Object.entries(FILMS))
  test('cover ' + name, async ({ wp }) => {
    test.setTimeout(300000);
    const { gif } = require('./gif.js'),
      W = 300,
      N = 30,
      DT = 0.1;
    await wp.page.setViewportSize({ width: W * 2, height: W * 2 });
    await wp.boot({ query: '?hour=13&at=0,0&bloom=1' });
    await wp.page.evaluate(code => {
      TRAWL.rest = 1e9;
      new Function(code)();
    }, code);
    const frames = [];
    for (let k = 0; k < N; k++) {
      const b64 = await wp.page.evaluate(
        async ([W, DT]) => {
          __t.sim(DT);
          await __t.render();
          const c = document.createElement('canvas');
          c.width = c.height = W;
          const x = c.getContext('2d', { willReadFrequently: true });
          renderFrame();
          x.drawImage(renderer.domElement, 0, 0, W, W);
          const d = x.getImageData(0, 0, W, W).data;
          let s = '';
          for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192));
          return btoa(s);
        },
        [W, DT]
      );
      frames.push(new Uint8Array(Buffer.from(b64, 'base64')));
    }
    for (const still of [12, 18]) {
      const out = gif(frames, W, W, Math.round(DT * 100), still);
      fs.writeFileSync(path.join(OUT, `cover-${name}-${still}.gif`), out);
      console.log(`cover-${name}-${still}.gif`, out.length, 'bytes');
    }
    const strip = await wp.page.evaluate(
      async ([W]) => {
        renderFrame();
        return renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1];
      },
      [W]
    );
    save(`cover-${name}.jpg`, strip);
  });
