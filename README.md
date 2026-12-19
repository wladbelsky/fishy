# Fishy — a trawler at sea, for Wallpaper Engine

A live wallpaper: a trawler at work on an endless sea, drawn in procedural 3D. The scene follows your PC clock through
the whole day, and the music playing on your PC quietly animates the world around her.

> **Being rewritten.** Fishy was a pixel-art fisherman on a lake; it is being rebuilt from the keel up as a 3D trawler
> (the plan and its stages are in `CLAUDE.md`). Right now the sea, the sky, the trawler, the world and
> the fishing are in: she sails where you send her (or by herself) on an endless sea — islands with lighthouses,
> skerries and buoys, ice to the north and turquoise shallows to the south, ships passing on the horizon — finds a
> shoal, shoots her trawl, tows it, hauls it and lands the catch on her deck. The atlas of species comes next. The
> pixel-art lake is in the repository's history.

## Where it is going

- **Fishing by herself**: the trawl goes out, is towed, comes up; what is in it depends on where she is and how deep
  the water is.
- **You can take the helm**, with the mouse, a marker on the water or the compass. Leave them alone and the skipper
  sails her.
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
| Camera follows the ship | Wallpaper Engine only, the horizon view. On: the view swings round behind her as she turns, and the mouse is a wheel. Off: the view stays looking south, towards the sun and the moon, and she heads for the cursor on the water. In a browser the view always follows |
| Zoom, % | how close the camera is |
| Time of day | the PC's clock, a fixed hour, or a day that cycles in so many minutes |
| Clouds, % | how much of the sky the clouds take; 0 for a clear sky |
| Steer with the mouse | the mouse in the horizon view, a marker in the isometric one, the compass in both (below). Off, the skipper always has her |
| Compass | a ship's compass in the corner: her heading and speed, who has the helm — and a way to steer (below) |
| Echo sounder | the sea floor and the fish under her, and what the trawl is doing |
| Catch card | what each haul was, for a few seconds once it is on the deck |
| Audio sensitivity, % | how loud the music is taken to be |
| How much music moves the world, % | the whole effect, down to none at all |
| Graphics quality | *Auto* picks by the graphics card (and measures one it does not know), *Low* (30 fps, lighter picture), *High* |
| Bloom | a glow round what is brighter than white |

The frame rate is Wallpaper Engine's own limit (Settings → Performance).

## Steering

- **The horizon view: the mouse is a wheel.** Move it to the left or the right of the middle of the picture and she
  turns that way, the harder the further; in the middle she keeps her heading. (With *Camera follows the ship* off she
  heads for the cursor on the water instead.)
- **The isometric view: a click on the sea** drops a marker buoy: she sails to it and takes it up.
- **A click on the compass, in either view,** sets a course. The compass is the view seen from above — its top is where the camera
  looks — so a click to the right of its middle sends her to the right of the picture. A click on the little ship in
  its middle hands her back to the skipper.
- Left alone for twenty seconds, the skipper sails her: from shoal to shoal, past the islands.
- Whoever steers, she keeps off the rocks, the shallows and the ice. A marker dropped on land is put in the water
  nearest it. Under the compass: the water she is in (from the Arctic to the Tropics) and its depth, and the island in
  sight.

## Fishing

She does it by herself. The skipper makes for a shoal — gulls wheel over those near the surface, fish leap from them,
a small fish on the compass points to the nearest — and shoots the trawl over it: the net off its drum, the doors, the
warps. She tows it through the shoal at four knots, hauls it, the cod end is lifted over the stern and opened, and the
crew throw the catch below. A card says what it was. An order from you comes first: the gear is hauled, and under a
marker or a course she shoots nothing; steered by the mouse she fishes when you take her over a shoal.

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
