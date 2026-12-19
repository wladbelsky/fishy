# Fishy — a trawler at sea, for Wallpaper Engine

A live wallpaper: a trawler at work on an endless sea, drawn in procedural 3D. The scene follows your PC clock through
the whole day, and the music playing on your PC quietly animates the world around her.

> **Being rewritten.** Fishy was a pixel-art fisherman on a lake; it is being rebuilt from the keel up as a 3D trawler
> (the plan and its stages are in `CLAUDE.md`). Right now the sea, the sky, the trawler and the world are in: she
> floats on the waves, leaves a wake, lights her lamps at dusk, sails where you send her (or by herself) on an endless
> sea — islands with lighthouses, skerries and buoys, ice to the north and turquoise shallows to the south, ships
> passing on the horizon. Fishing comes next. The pixel-art lake is in the repository's history.

## Where it is going

- **Fishing by herself**: the trawl goes out, is towed, comes up; what is in it depends on where she is, how deep the
  water is, the hour and the weather.
- **She sails to your cursor.** Point at the water and she heads there; click to set a waypoint. Leave the mouse alone
  and the skipper takes the helm.
- **An endless sea with zones**: colder to the north, warmer to the south, banks and deeps, islands with lighthouses,
  harbours to land the catch in.
- **A collection, not a game to manage**: an atlas of species with records, awards that unlock paint for the ship.
- **Music moves the world, it does not draw it.** Everything already moves in silence; music decides how lively it is.

## Install

From source: in Wallpaper Engine choose **Open Wallpaper → Open from File** and pick `project.json`, or copy the folder
into `...\Steam\steamapps\common\wallpaper_engine\projects\myprojects\`.

- Music reaction needs audio recording enabled in the WE settings (on by default).
- Steering needs mouse input enabled in WE.

In a browser: serve the folder (`python3 tools/serve.py`) and open `http://localhost:8765/`. The ⚙ button mirrors every
Wallpaper Engine property; any of them can also be given in the address (`?camera=iso&hour=22`).

## Properties

| Property | |
|---|---|
| Camera | *Horizon and sky* (a perspective view with the sky in the frame) or *Isometric* |
| Camera follows the ship | Wallpaper Engine only, the horizon view. On: the view swings round behind her as she turns, and she is steered by clicks and the compass. Off: the view stays looking south, towards the sun and the moon, and the cursor on the water steers her. In a browser the view always follows |
| Zoom, % | how close the camera is |
| Time of day | the PC's clock, a fixed hour, or a day that cycles in so many minutes |
| Clouds, % | how much of the sky the clouds take; 0 for a clear sky |
| Steer with the mouse | a click on the water drops a marker she sails to, a click on the compass sets a course; where the view does not turn (the isometric view, or *Camera follows the ship* off) the cursor on the water steers her too. Off, the skipper always has her |
| Compass | a ship's compass in the corner: her heading and speed, who has the helm — and a way to steer (below) |
| Audio sensitivity, % | how loud the music is taken to be |
| How much music moves the world, % | the whole effect, down to none at all |
| Graphics quality | *Auto* picks by the graphics card (and measures one it does not know), *Low* (30 fps, lighter picture), *High* |
| Bloom | a glow round what is brighter than white |

The frame rate is Wallpaper Engine's own limit (Settings → Performance).

## Steering

- **A click on the sea** drops a marker buoy: she sails to it and takes it up.
- **A click on the compass** sets a course. The compass is the view seen from above — its top is where the camera
  looks — so a click to the right of its middle sends her to the right of the picture. A click on the little ship in
  its middle hands her back to the skipper.
- **The cursor on the water** steers her wherever the view does not turn: in the isometric view, and in the horizon
  view with *Camera follows the ship* off.
- Left alone, the skipper sails her: to the fishing banks, past the islands.
- Whoever steers, she keeps off the rocks, the shallows and the ice. A marker dropped on land is put in the water
  nearest it. Under the compass: the water she is in (from the Arctic to the Tropics) and its depth, and the island in
  sight.

## Development

Plain JavaScript, no build step: `index.html` loads classic scripts, three.js r187 (`WebGPURenderer`, WebGL 2 as the
fallback) is vendored as `js/three.min.js`. npm is only for the tests, Prettier and rebuilding the three.js bundle.

- Tests: `powershell -ExecutionPolicy Bypass -File tools/test.ps1` (Playwright in Docker), or `npm ci` and
  `xvfb-run -a npx playwright test` where Node is installed (the WebGPU tests need a display).
- Formatting: `tools/format.ps1` or `npm run format`.
- Review sheets (pictures of the scene by the hour, in both cameras): `npx playwright test -c tools/preview.config.js`
  → `review/`.
- The showroom: `http://localhost:8765/models.html` — the trawler on her own, from any side, by day and with her lamps
  lit.

## Licence

GPL-3.0 (`LICENSE.md`). three.js is MIT (`js/three.LICENSE.txt`).
