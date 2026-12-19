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
  await wp.sim(1);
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
