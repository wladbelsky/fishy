# Fishy — a trawler at sea, for Wallpaper Engine

A live wallpaper: a trawler at work on an endless sea, drawn in procedural 3D. The scene follows your PC clock through
the whole day, and the music playing on your PC quietly animates the world around her.

**[Watch it in a browser](https://wladbelsky.github.io/fishy/)** — nothing to install.

> **Being rewritten.** Fishy was a pixel-art fisherman on a lake; it is being rebuilt from the keel up as a 3D trawler
> (the plan and its stages are in `CLAUDE.md`). Right now the sea, the sky, the trawler, the world and
> the fishing are in: she sails where you send her (or by herself) on an endless sea — islands with lighthouses,
> skerries and buoys, ice to the north and turquoise shallows to the south, ships passing on the horizon — finds a
> shoal, shoots her trawl, tows it, hauls it and lands the catch on her deck, and every
> species caught goes into the atlas. With her hold full she puts into a harbour, where a crane lands the catch. The
> pixel-art lake is in the repository's history.

## Where it is going

- **Fishing by herself**: the trawl goes out, is towed, comes up; what is in it depends on where she is and how deep
  the water is.
- **You can take the helm**, with a marker on the water or the compass. Leave them alone and the skipper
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

In a browser: open [wladbelsky.github.io/fishy](https://wladbelsky.github.io/fishy/), or
serve the folder yourself (`python3 tools/serve.py`) and open `http://localhost:8765/`. The ⚙ button mirrors every
Wallpaper Engine property; any of them can also be given in the address (`?camera=iso&hour=22`).

## Properties

| Property | |
|---|---|
| Camera | *Horizon and sky* (a perspective view with the sky in the frame) or *Isometric* |
| Camera follows the ship | Wallpaper Engine only, the horizon view. On: the view swings round behind her as she turns. Off: it stays looking south, towards the sun and the moon. In a browser the view always follows |
| Zoom, % | how close the camera is |
| Time of day | the PC's clock, a fixed hour, or a day that cycles in so many minutes |
| Clouds, % | how much of the sky the clouds take; 0 for a clear sky |
| Weather | as it comes (below), or held: clear, fair, overcast, rain, storm, fog |
| Steer by clicking | a marker in the isometric view, the compass in both (below). Off, the skipper always has her |
| Compass | a ship's compass in the corner, the water she is in and the island in sight — and a way to steer (below) |
| Telegraph and gauges | the engine telegraph (below), her speed, the depth, how full the hold is, her rudder, the strain on the trawl's warps, a clock, and what the trawl is doing. After dark all the dials glow |
| Catch card | what each haul was, for a few seconds once it is on the deck |
| Audio sensitivity, % | how loud the music is taken to be |
| How much music moves the world, % | the whole effect, down to none at all |
| Atlas of species | the round button of the atlas (below) |
| Awards and paint | the medal's button (below) and the slips that tell of an award |
| Ship's name | what is painted on her bows and stern, up to 18 letters; empty: FISHY. In a browser also at the top of the yard |
| Graphics quality | *Auto* picks by the graphics card (and measures one it does not know), *Low* (30 fps, lighter picture), *High* |
| Bloom | a glow round what is brighter than white |

The frame rate is Wallpaper Engine's own limit (Settings → Performance).

## Steering

- **The isometric view: a click on the sea** drops a marker buoy: she sails to it and takes it up.
- **A click on the compass, in either view,** sets a course. The compass is the view seen from above — its top is where the camera
  looks — so a click to the right of its middle sends her to the right of the picture. A click on the little ship in
  its middle hands her back to the skipper.
- **A click on the little fish on the compass** sends her to the nearest shoal, to fish it.
- **A click on the little anchor on the compass** sends her to the nearest harbour.
- **The engine telegraph** beside the compass is the throttle: click an order from STOP to FULL, or drag its lever. She
  keeps to it for ten minutes whoever steers; a click on its hub gives the engine back to the skipper.
- With nothing ordered the skipper sails her: from shoal to shoal, past the islands.
- Whoever steers, she keeps off the rocks, the shallows and the ice. A marker dropped on land is put in the water
  nearest it. Under the compass: the water she is in (from the Arctic to the Tropics) and its depth, and the island in
  sight.

## Fishing

She does it by herself. The skipper makes for a shoal — gulls wheel over those near the surface, fish leap from them,
a small fish on the compass points to the nearest — and shoots the trawl over it: the net off its drum, the doors, the
warps. She tows it through the shoal at four knots, hauls it, the cod end is lifted over the stern and opened, and the
crew throw the catch below. A card says what it was. **The little fish on the
compass points to the nearest shoal: click on it** and she goes there and shoots at once. A marker or a course comes
first: the gear is hauled, and under one she shoots nothing.

## Harbour

Most islands have a village with a pier: timber houses in the north, white ones under tiles in the south, their windows
lit in the evening. When her hold is nearly full the skipper makes for the nearest. From the sea buoy on a pilot brings
her in between the marks and alongside; a crane lifts the catch out of the hold, and the tally goes up on a slate. Then
she puts to sea again. An order given meanwhile is carried out once she is out.

## On a phone

The instruments are a band along the top: a small compass and the telegraph's orders in a row. If the picture stays
black, the page tries another way of drawing by itself; with `?diag=1` in the address it shows what it knows.

## Weather

It changes slowly and by itself: clear, clouds, rain — snow in the north — and every few hours a storm with lightning;
fog on quiet mornings. On some clear nights there is an aurora over the cold seas, and in warm ones the water glows
where it is stirred. The music works in all of it: the bass lifts the swell, the highs stir the aurora, a heavy beat
picks the moment the bow comes down or the net is opened. Without music everything goes on by itself.

## The atlas

Sixty species live in this sea, all of them real but for how often they are met: cod and haddock in the cold, mackerel
and plaice in mild water, tuna and parrotfish in the tropics, lanternfish in the deeps — and four legends. The round
button, bottom right, opens the atlas: what has been caught, with the largest of each; what has not, as a shadow and the
water to look for it in. Click one for its own page. The skipper makes for the waters that still hide something.

The log — the atlas, the records, the hold, where she is — is kept in the browser's storage (Wallpaper Engine's own, a
monitor each) and goes on after a restart.

## Awards and paint

There are 31 awards: for hauls and landings, for species, for the ice and the tropics, for nights, dawns and a full
moon, for storms, for miles sailed. They open paints for her hull, house, trim and funnel, and things to carry: a ship's cat, a
string of lights, eyes on her bows. The medal, over the atlas' button, opens the yard, where you dress her; in a browser you can
type her name there too (in Wallpaper Engine it is among the properties). A lock says which award opens it.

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

Copyright (C) 2026 wladbelsky. Fishy is free software under the GNU General Public License, version 3 (`LICENSE.md`);
it comes with no warranty. three.js is MIT (`js/three.LICENSE.txt`).
