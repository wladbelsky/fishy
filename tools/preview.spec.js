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
