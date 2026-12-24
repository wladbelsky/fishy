# CLAUDE.md — Fishy (a trawler at sea, web wallpaper for Wallpaper Engine)

Context for Claude Code when working on this project.

## About the user and communication
- The owner is Vlad. **Reply in Russian.** `README.md`, the WE property labels in `project.json`, the browser
  settings drawer, the interface and all code comments are in **English**.
- The user gives visual feedback in iterations. After every visual change, render it and *look* at the result (see
  "Running & testing") before reporting back.
- Machine-local facts (what is installed, measured timings) live in **`CLAUDE_ENV.md`**, which is git-ignored. Read it
  at the start of a session if it is there; it is the source of truth for *how* to run things on that machine. This
  file is the source of truth for *what* the project is.

## What it is
A trawler at work on an endless procedural sea, drawn in 3D with three.js for Wallpaper Engine (CEF/Chromium); also
previewable in a normal browser and published on the web. Runs 24/7.

The ship fishes by herself, sails where a click sends her, carries her catch to a harbour, and collects what
a wallpaper can collect: an atlas of species, records, awards that unlock paint. No money, no upgrades, no managing.

Two inputs drive the scene:
- **Time of day** from the system clock. The scene crossfades continuously through the day — light, sky, palette, sun
  and moon. No hard switches, everything interpolates.
- **Music** via the WE audio listener, band by band:
  | Band | Drives |
  |---|---|
  | bass | the swell, the ship pitching, large slow motion |
  | mid | warps and rigging under strain, gulls, fish under the surface |
  | high | glints, spray, small lights |
  | beat / sharp peaks | the bow slamming a wave, a fish jumping, the haul coming up |
  | overall loudness | global animation intensity |

**The guiding rule: this is not an audio visualiser.** Music must quietly animate a world that already looks right in
silence. If an effect reads as "a bar reacting to sound", it is wrong — scale the *liveliness* of something that
already moves on its own, don't drive it from zero.

**History.** Until 2026-12-19 this was a 2.5D pixel-art lake (three.js r149, layers of Stable Diffusion sprites, a man
with a rod in a rowboat, 50 freshwater species). It is in git before the commit "Stage 0"; nothing of its art or its SD
pipeline is used. What is kept: the audio analyser, the music → world mapping (`MOOD`), the day palettes, the settings
drawer, and the lessons below. Its catch log (`fishy.catch` in localStorage) is not read or
written by anything here.

## Plan (stages) — keep this list, it is the source of truth
**Stop rule: after each stage show screenshots in both cameras and STOP. Move to the next stage only when the user
says so.** One commit a stage (with the fixes of its review), pushed to the working branch.
Update the status here when a stage is finished.

0. **Skeleton** — done: the new stack (r187, WebGPU + TSL), the loop, quality presets, the shader warm-up, properties
   and the browser's settings, the test harness and the first tests, Prettier, CI. On the screen: an empty sea under a
   plain sky by the hour, a buoy as a stand-in subject, both cameras.
1. **Sea and sky** — done: the water (waves — one table for JS and TSL — Fresnel, foam where the crests break, the
   path of the sun and the moon), the day by the clock, sun / moon with its phase / stars / clouds, haze; both cameras
   on the buoy, which rides the waves. The bass already lifts the swell. See "The sea and the sky".
2. **The trawler and the helm** — done: the model (the kit, the hull as a formula; a showroom page, `models.html`),
   buoyancy on `waveH`, her wake drawn into a map the sea reads, spray, lamps at night; cursor → course, click → a
   marker, the skipper after the mouse has stood still; the floating origin. See "The trawler and the helm". Its
   review (the user, 2026-12-19): the horizon view follows her, a compass to steer by, a sea of its own for the
   isometric view.
3. **The world** — done: the depth field, zones (cold ↔ warm), islands with lighthouses, skerries, shoals and fishing
   banks, ice floes and icebergs, buoys (the cardinal marks and the rest, each light its rhythm), ships on the
   horizon, the water's colour by depth and warmth; the pilot keeping her off it all; the zone's line and the island in
   sight under the compass. See "The world".
4. **Fishing** — done: the trawl, every phase of it (the net off the drum and over the stern, doors, warps, the cod
   end lifted and opened, the catch on the deck), shoals by place and time, a haul's make-up, the crew, gulls, leaping
   fish, the catch card (and an echo sounder, replaced in its review by the telegraph and the gauges); the skipper goes from shoal to shoal. With it the user's word on the helm:
   the marker is the isometric view's, the compass works in both, the cursor steers nothing. See "Fishing".
5. **Species and the atlas** — done: sixty species (the list agreed with the user, 2026-12-20), `FISHGEN` (nine families
   of shape), their portraits, the atlas, records, the log that is kept (the fish, the hold, where she is), glowing
   legends; the skipper makes for the waters of what is missing. See "Species and the atlas".
6. **Harbour and landing** — done: a harbour on most islands (js/world.js finds the place), the pier with its village, its
   lights at night, the marks of the fairway, quiet water behind the pier; the skipper takes a full hold there by
   himself, a click on the compass' anchor sends her; the pilot berths her, a crane lands the catch, a tally board; the
   hold's gauge and a clock. With it the telephone (the user, 2026-12-19): a band of instruments along the top, and what
   to do when there is no picture. See "Harbour and landing", "A telephone".
7. **Awards and paint** — done: the awards' table, the yard (a panel of paints, ornaments and
   awards), four painted parts, her name on the hull, eight ornaments, the slip that tells of an award. See "Awards and
   paint".
8. **Weather and the whole of the music** — done: a front that wanders from clear to storm, fog, rain and snow, lightning,
   the aurora over cold seas and the glow of warm ones, the music in all of it and the beat where it may be heard. See
   "Weather, and the music in it".
9. ~~The director~~ — dropped (the user, 2026-12-19: "there is enough as it is"): a camera that jumps about by itself
   distracts on a wallpaper, and the view already turns to a harbour's village and to her side in the yard.
10. **Finish** — done: measured on the RTX 5080 (see "Quality …"), a day's
   voyage in fast time (memory level at 38 MB; what it found is under "Performance & memory invariants" and "The skipper's
   voyages"), the welcome, the cover, README, `project.json`, the search page `?diag=1` taken out. Done since: the basic
   PC (UHD 770) measured (2026-12-24: it needs nothing made lighter); a look in
   Wallpaper Engine itself, measured (2026-12-21, under "Quality …"); the telephone measured; the Workshop is the user's.
11. **Sound, in a browser only** — done (2026-12-20): every sound and track picked by the user by ear. With it: she sails on
   while nobody looks. See "Sound" and "Performance & memory invariants".
12. **Things met at sea, the first part** — done (2026-12-21; the user, 2026-12-20: before the release; by chance, and **no
   log of them**). See "Things met at sea". Each has its own water, hour and weather. A humpback (blow, back, flukes, now and then a breach), orcas in
   cold water, dolphins at her bow in warm; a yacht, a container ship, a ferry with rows of lights, small fishing boats by
   the islands, a tug with a barge, an icebreaker in the ice, a tall ship (rare), a lifeboat that puts out in a storm; an
   oil rig with its flare, always in its place; a ghost ship in fog or by night, unlit, gone as she is come near (very rare).
   **Awards** for some, the log keeping no more than that it was met, and only with the page in sight: dolphins — a
   dolphin painted on her bow (the brass one, for landings, stays); the whale — its flukes on the funnel; orcas — a
   black and white hull; the ghost — a pale green lantern at the mast; the rig — orange for the house; the carrier group
   (a nod to the user's own wallpaper) — haze grey for the hull and the flags "Bravo Zulu" at the yardarm.
13. **Harbours in more detail** — done (2026-12-21; the user, 2026-12-20: "the houses just stand in the grass"; the
   pier's arm ends in nothing). See "Harbours in detail". Streets first: the road up from the pier, a street along the shore, lanes to the doors, a
   square before the church, and the houses in rows along them, facing them. Then the houses (two storeys, wings, porches,
   dormers; in the south terraces, arches, awnings), what is round them (fences, sheds, gardens, washing, woodpiles, trees,
   boats drawn up), what a place lives by (a tavern, a shop, a slip, a net loft, racks of drying fish in the north, a
   market under awnings in the south), some life (smoke, people about, street lamps along the streets). Each harbour of its
   own size and with one thing of its own by its seed (a windmill, a cannery's chimney, a wireless mast, a boatyard …).
14. **Things met at sea, the second part** — done (2026-12-21; see "Things met at sea"): seals and walrus on the floes,
   shark fins astern while there is fish on the deck, glowing jellyfish by night; a helicopter to the rig, a balloon on a
   fair day, shooting stars; a lost container; a submarine that comes up and goes down; the arms of a kraken far off in a
   storm (a hidden award: one painted on her side). Struck out by the user as too small to be seen or not wanted: a turtle,
   flying fish, a bottle, a log with gulls, a waterspout, a ship in a bottle; by the same measure the old mine.
15. **Installing as an app, and the save moved by a code** — done (2026-12-21; the user, 2026-12-20: before the release; a
   code only, no QR). See "The app, and the log by a code".

Backlog (not in the plan): the camera coming a little nearer while the cod end is lifted (what is left of the
director), a pixel filter as a property. Not to be done (the user, 2026-12-20): seasons — the waters already are the cold
and the warm.

**The licence**: PolyForm Noncommercial 1.0.0 (`LICENSE.md`, `package.json`, README) since the sound was added — decided by
the user, 2026-12-19; GPL-3.0 until then, and what was published before stays under it.

### Decided with the user (2026-12-18)
- **Procedural 3D**, like the sibling wallpapers; nothing is loaded from a file, no Stable Diffusion.
- **A trawler and nets from the first frame**; the rod and the rowboat are gone.
- **The ship is steered by clicks; a cursor that only moves steers nothing.** (The user, 2026-12-19. Tried before it:
  she heads for the point under the cursor; the mouse as a wheel under the view that follows her. On a wallpaper the
  mouse moves for other reasons, and it took her from the skipper in the middle of his fishing.) **In the isometric
  view a click on the sea sets a waypoint**; **a click on the compass**, in either view, is a course she holds; **a
  click on the little fish on its rim** sends her to the nearest shoal, to fish it; **the engine telegraph** is the
  throttle; with nothing ordered (or mouse
  input off in WE) **the skipper** has her — to shoals, to zones with species not yet found, to a harbour when the
  hold is full.
- **The horizon view follows the ship, late, as Pit Wall's camera follows a car** (the user, 2026-12-19: fixed on the
  south, a marker could only be dropped on the one side of her — where the sun is). **A switch in Wallpaper Engine**
  (`camerafollow`) off: the view stays on the south; **in a browser the view always follows** (the switch is not shown
  there). The isometric view never turns.
- **Atmosphere and a collection, not an idle game**: an atlas of species and records, awards → paint, a harbour and
  landing. No money, upgrades, crew management or time away.
- **Two cameras by a property**: with the horizon and the sky, and isometric. **Both are kept and both polished** (the
  user, 2026-12-19, after saying earlier that day the isometric one would likely go: "bring it up; I think other waves
  should be drawn for that camera"). It has a sea of its own — see "The sea and the sky".
- **An endless sea with zones**: "north" colder (floes, icebergs, aurora), "south" warmer (turquoise, reefs); shoals,
  banks and deeps by noise; islands with lighthouses; each zone its own species.
- **Berthing is always the pilot's**: along a fairway from a sea buoy. Steering her alongside by hand would be a
  chore.
- **Species have no sprites**: a parametric generator — a family of shape, parameters, a pattern in the shader; a
  species is a row of a table. An atlas card is a render of the same model.

## The sea and the sky (stage 1)
- **One table of waves for JS and the shader** (`WAVE.TABLES[view]`: rows of length, height, bearing off `WAVE.DIR`,
  phase at the start, and `geo`; trochoidal, steepness `Q`): the shader
  and JS read the same numbers and the same phases (`WAVE.ph`, advanced in `WATER.swell`, sent as uniforms), so what
  floats stands on the sea that is drawn. `waveH(x, z)` the height, `waveAt(x, z, out)` height and normal — one
  fixed-point step back through the horizontal shift (the vertices are moved sideways too), close enough for a hull. Only the first `geo` components
  move vertices (`WAVE.GEO`, the table in use's), and only near (`r0`…`r1` by their length: far off the grid is too
  coarse and would crawl); all of them
  shade every pixel analytically. **A new component is a row; a change of a row changes both sides.**
- **A sea a view** (the user, 2026-12-19). The horizon view's table is seven rows written by hand: a 90 m swell that
  reads by its foreshortened crests. From straight above that swell is a slow change of shade and the short waves a
  corduroy, so **the isometric view has its own**: shorter waves, of the ship's size — and, since with three waves
  carrying the relief the same shapes came again and again, **drawn from a seed** (`WAVE.ISO` → `WAVE.gen`: 14 waves
  from 48 m down, lengths nudged off an even ratio, bearings to both sides of `DIR`, 8 of them in the mesh), which
  run in groups that do not repeat. `WATER.look()` (first in a step and before a frame) picks by the camera: the
  table for what floats (`WAVE.use` → `comps`, `ph`, `GEO`) and the mesh that is drawn — **a mesh and a material a
  view on one geometry** (`WATER.meshes`, `material(kind)`), both compiled and drawn under the splash (`WATER.all`),
  one visible. Every table's phases run on always. Up to `WAVE.MAXN` (16) phases go to the shader.
- **What the isometric material does otherwise** (`WATER.LOOK`): the relief is of the longer waves (`REL` by length)
  and stronger; the water's colour goes by the sea's height (deeper in the troughs, greener up the crests: from
  above the water's own colour is most of the picture); **glitter** — the light's mirror image is never in that frame,
  so faces turned a little towards the light flash as if it stood where they would mirror it (`lean`, `glint`; none
  under a low light: a rust on every crest); **foam along the ridges of the sea as it stands** (where the longer
  waves together are level along `DIR`: crest lines of single components crossed as an X), a lace of older foam
  behind them; no haze and no far edge. `CAM.ISO_H` 110 m of sea across the frame's height (it was 150: she was small).
- **The sheet** follows the camera's target snapped to its finest cell (`GRID`: cells grow with the distance,
  `RMAX` 7 km), fading into the sky's own colour before its edge (`EDGE`; not in the isometric view).
  `WAVE.rebase(dx, dz)` is for the floating origin of stage 2: phases are moved so the sea stays as it was (tested).
- **Shading is by the pixel's footprint** (`px` from `dFdx` / `dFdy` of the world position), never by the camera's
  kind: a component fades as a pixel outgrows it, foam's lace fades past 4–16 m a pixel, the glitter widens. Both
  cameras and every zoom go through the same shader with the same programs.
- **So that it reads as waves from any angle**: relief (a hill-shade of the waves' own slope against a light taken
  lower than it is, `reliefK` — with a floor at night), the sky mirrored by Fresnel (`SKY.at(R, 'soft')`; a mirrored
  ray never points under `SKY_MIN`: the horizon's band from the side, the high sky from above — there the steepest faces
  alone caught the dusk's orange, a rust of specks), light through the crests (`through`, the sun's colour and only by
  day), the path of whichever light is up.
- **Foam** (the user: waves and foam, so they can be told apart): `pile` — how far the crests of all components stack
  at a place — over `foamAt` breaks; inside such a patch the foam lies along the short components' crest lines, torn
  by a lace stretched along the crests; older foam trails behind (`wake`, the same sum a little later in phase). Crisp
  edges, soft thickness. Regularity is broken by two noises, each at two scales that share no period: `bend` shifts the
  place the shading-only components are read at, `group` makes them come in sets. **`foamAt` rises with the swell**
  (`CARRY`): under heavy bass the sea runs higher and somewhat whiter, not a storm — a sea twice as white on the beat
  would be a visualiser. `SWELL` [floor, full bass] is the amplitude's range.
- **The sun and the moon ride low southern arcs** (`SKY.SUN` / `MOON`: sweep and top elevation in degrees) and the
  horizon camera looks south (`CAM.az` 180, FOV 50, the horizon ~38 % down the frame): whichever is up is in the frame
  with its path on the water. Not astronomy — the palettes of the hour are authored, the arcs are staged for them.
  Around dawn and dusk both are up for a while. The moon's lit part is the date's (`moonPhase`), its dark part lets the
  sky through.
- **The mist on the sea** (`SKY.MIST`; the user, 2026-12-19: the horizon's line was too plain): one colour
  (`SKY.mist(d)`) and one rule (`mistAt(dist)`) for all that has a distance — the sheet takes more of it the further
  off, the dome less of it up from the horizon, an island or a ship more at its foot than at its top (`TOP`; js/main.js,
  `AIR`) — so there is no line where one ends. Thicker about dawn and dusk (`DUSK`). Not in the isometric view.
  The horizon is straight, and rightly: from 18 m up the earth's bend over the whole frame is under a pixel.
- **`SKY.at(d, mode)`** is the one sky: `'full'` the dome (gradient, glows, stars hashed by direction, the discs,
  clouds on a plane, drifting with `WIND`), `'soft'` what the water mirrors (no discs, no stars), `'air'` the colour
  the distance takes (the scene's `fogNode`, the sheet's far fade). Anything that needs the sky's colour asks it.
  The isometric view never draws the dome.
- **The property `clouds`** (%, 0–200; 0: none) scales the cover, which wanders slowly by itself. Weather: stage 8.
- **Tuning by eye**: `-g waves` and `-g hours`; look at dusk and night in the isometric view (what glows there is
  wrong), at zoom 50 (repetition shows) and under `wp.sim(…, 'bass')`. One isometric frame:
  `SHOT='?hour=10&camera=iso' PRE='HELM.setCourse(1.2);' SIMT=40` with `-g quick`.

## The trawler and the helm (stage 2)
- **The model is written, not loaded**: `KIT` writes parts into one geometry (colour and `kit` = kind, paint slot, a
  number for the kind, at every vertex), one material draws every kind. **Paint is uniforms** (`KIT.uniforms`: hull,
  house, trim, funnel band, bottom, boot-topping): stage 7 repaints without a shader. A new part of the ship is calls
  of the kit in `TRAWLER.build`; a part that will move is a mesh of its own in `parts`. The kit's smooth parts wind
  their faces to agree with their normals (`sm`): the material is two-sided, and a face wound against its normal is
  lit from the inside. Look a new or changed model over in the showroom (`-g model`) before the sea.
- **The hull is a formula** (`TRAWLER.z(u, y)`: half-breadth at the station u and the height y; the rail's step at the
  forecastle's break is `rail`): fenders, belting, scuppers, anchors hang on it by `pt` / `nrm`, the wake's skirt
  takes its `outline`. Model frame: +X the bow, +Y up, +Z starboard, y = 0 her waterline; she swims `SHIP.SINK` deeper.
- **She floats on the drawn sea**: the plane that fits `waveH` at eight places round her waterline (`SHIP.FLOAT`) is
  what three springs take her to (`SPRING`: stiff and well damped — softer ones resonated with the 28 m sea she
  steams into, and her stern went under); and her deck's edge is never nearer the sea than `DRY` (`awash`: she is
  lifted — else the sea showed through the deck). `WATER.swell(dt)` runs first in a step, so everything afloat asks
  the same phases the frame is drawn with.
- **She handles as a ship**: the helm only says a heading and how much engine (`SHIP.want`); rudder, turn rate and
  way each follow at their own pace (`RUD`, `RMAX`, the screw's race turns her at low speed), she heels out of a turn.
- **Who has the helm** (`HELM.mode`, in this order): `mark` — a click on the sea **in the isometric view** drops the
  marker buoy, gone with that view (`pick`: a ray through the camera's own matrices, from the near plane — its depth
  is −1 on WebGL and 0 on WebGPU); she goes to it whatever the mouse does, until it is reached or another order is
  given. `course` — a click on the compass: that bearing, full ahead, for `COURSE_HOLD` s (half an hour, the user, 2026-12-20: a belt of one water is 13–21 min
  across; `setCourse`; `release`:
  nothing is ordered any more). `fish` — a click on the compass' fish (`goFish`, `quarry`): she makes for that shoal,
  after it if it drifts, and shoots over it, rested or not. `skipper` — nothing ordered, or `CFG.steer` off (property
  `mousesteer`: then no order is taken at all): legs of a few hundred metres of clear water, to a shoal he knows of
  first (`fishLeg`), else the one that ends on a fishing bank or with an island in sight, now and then hove to; while
  the trawl is out he keeps the tow's course. `TRAWL.cap()` limits the engine whoever steers. The pointer is listened
  for on the canvas only: a click on the compass is not a click on the sea.
- **The horizon view follows her** (`CAM.follow`): its target runs after her with a lag and a little ahead, and its
  bearing `az` is on a critically damped spring (`SWING`, in pieces of ≤ 0.05 s) towards her heading + `QUARTER` (24°:
  she is seen from off her quarter, not from dead astern) — in a turn the view is behind her and comes round.
  `CAM.follows()`: always in a browser, by `CFG.camFollow` in WE, never with `?az=`; else it looks along `SOUTH`,
  where the sun and the moon cross. She starts heading east of south, so the first picture has the light's path in
  it. The fill light stands behind the camera wherever it looks.
- **The compass** (`HUD`, js/hud.js; property `compass`): an SVG built in code, bottom left. **It is the view seen from
  above** — its top is where the camera looks, in either view — so a click on it means the direction a click on the
  sea would: the card turns under a fixed lubber's mark, the ship in its middle lies as she heads, a brass bug at the
  course ordered, a flag at the marker's bearing, a small
  fish at the nearest shoal's (`HUD.shoal`; brass while she is sent there). A click on the card: `HELM.setCourse`; on the
  ship in the middle: `HELM.release`; **she is amber with a ring round her while the user has ordered something**
  (`HELM.told`, `HUD.HULL`; the user, 2026-12-20), by night too. Under it the water she is in and its depth, the island in sight, and what the
  user has ordered; nothing while the skipper has her, nor her heading and speed, which the dials have (the user,
  2026-12-19; on a telephone, without dials, they are there). Its DOM is written only where something changed.
- **The wake is a map, not meshes on the water** (`WAKE`): the ship's track is kept (a point every `STEP` m, `LIFE`
  s), and every frame ribbons are drawn from it, from above, into one half-float texture round her (`HALF` m): foam,
  the slick, the slope of the V's arms — a row of short slanting crests each (`CREST`, `SLANT`; as one smooth band an
  arm mirrored the sky like a searchlight's beam); plus a skirt of wash round her waterline. The water's shader reads it by the
  pixel's place. Nothing is fed back from frame to frame, so it is the same at any frame rate. **Anything else that
  disturbs the sea is one more ribbon there** (the trawl's doors, a boat, a quay). Its pass has its own scene and an
  orthographic camera — never the scene pass's.
- **The floating origin**: `ORIGIN` + a place in the scene = the place in the world. When she is `ORIGIN.R` m out,
  `rebase` (js/main.js) moves the scene back under her by whole `STEP`s and tells everything that has a place:
  `SHIP`, `HELM`, `WAKE`, `FX`, `CAM`, `WATER` (the waves' phases; and every noise the sea reads has an offset of its
  own — `tile` / `sq` in `WATER.init` — the origin as a fraction of that noise's tile, worked out in doubles).
  **Something new with a place in the scene gets a `rebase(dx, dz)` and a line there**; a new noise lookup in the
  water goes through `sq(scale)`. A test moves her a hundred kilometres and compares the picture.
- **Her lamps are not lights**: glows are sprites (`FX.glow`), the windows and lamp bodies glow in the material, the
  two floodlights light her deck in her own shader (`lampA`, `lampB`, in the world) and the water in the sea's
  (`shipAt`, `shipLight`). The scene's lights are three and never change: the sun or moon (with the one shadow map,
  fitted round her: `SHADOW`), the sky's hemisphere, and `fillLight` — the sky at the camera's back (the horizon view
  looks into the sun: without it everything shows its dark side).

## The world (stage 3)
- **js/world.js is pure** (the rule for pure files above; a test runs it alone with `Math.random` throwing): the sea is
  a function of a place in the world (`ORIGIN` + the scene's place) and `WORLD.SEED`. Its own noise (`hash`, `noise`,
  `fbm`); a thing drawn gets a `stream` of its own. Everything else asks it: the islands' meshes, the sea's colour, the
  helm.
- **The zones** (`temp`: −1 the ice … +1 the tropics): colder north, warmer south, `ZONE` m to either from the start,
  the edge wandering by some kilometres. Names in `ZONES`.
- **The ground** (`ground(x, z, out)`: m, under the sea negative; `out.id` what made it): the open floor from noise
  (`base`: deeps to ~520 m, gentle banks), and over it the land features of the 3 × 3 cells round the place (`rise`):
  an island (`R` its coast's radius, which wanders — bays, points — `H`, its `style`: `STYLES`, a row each — hill, cliff
  (moorland), fjell (a mountain, in the north), low (a cay). **The shore is a beach** that goes up by degrees and the
  land rises behind it; only on its `heads` (a few sectors of the coast, `bluff`) does it end in a cliff, the light on
  one of them. The user, 2026-12-19: with cliffs all round every island was a cake; a test holds their share down), a rock of skerries, a bank (a shoal: `top` m under). The highest wins. **Anything that
  needs the shape asks this one function**; `clear(x, z, need)` is "she may go there" (deep enough, no berg near).
- **The cells** (`CELL` 6 km): made from their seed (`make`) and kept (`memo`); what needs the ground (a buoy in the
  shallows, a berg on a shoal, where a light stands) is worked out when first asked (`finish`) — the ground asks only
  the cells' land, so a cell never makes its neighbours'. A cell holds at most one island (a light on most) or one
  cluster of skerries (a north and a south mark), a shoal (a shallow one marked: cardinals, `MARKS`), now and then a
  safe-water or a danger mark, bergs in cold water. **The start** (cell 0, 0): open water for `START_CLEAR` m, Gannet
  Rock 3.3 km off her starboard bow with its light facing her.
- **Drawn round the camera** (`LAND`, js/land.js): what is within `BUILD` m is built, past `DROP` let go (geometry
  disposed; a lighthouse's and a buoy's are everybody's). An island is a grid of the ground round it, only the
  squares that are its own and above `KEEP` m, **worked out a few rows a step** (`jobs`, 3 ms; a large island was
  20–35 ms at once) and shown when whole. What grows on it is written into the same mesh (`plant`: firs, round trees,
  palms along the beaches, boulders; `geometry.userData.ground` is how many vertices are the ground's own). **One material for land and ice** (`land` attribute: ice or not; the
  slope): the vertex's colour (sand, grass, scrub, rock, snow by warmth, height and slope), a grain in the island's
  own frame (never the scene's: it would jump at a rebase), strata on cliffs, the wet band, **the surf** — foam lace
  where the sea washes a slope, thin on a flat bar; ice lit a little from within (`glow`). Bergs: a ball pushed about
  by noise, a table or a peak. **Floes**: one instanced slab placed every step from the floe cells round the camera,
  nearest first (`ring`, `floeMemo`), riding the waves; she shoves those in her way aside (`pushed`).
- **The lights**: a lighthouse turns one to three beams in a period of its own, so a flash is seen whenever a beam
  sweeps past the eye (`marks`: no table of characters); at night its beams are drawn (one instanced cone mesh). A
  buoy's light keeps its mark's rhythm (`WORLD.MARKS`, `rhythm`). Glows keep a few pixels whatever the distance
  (`glow`). The air over the mist is clearer (`AIR.FAR`): an island
  3 km off stands out of it by its hills.
- **The sea's colour by the world** (js/water.js): `LAND.dtex`, a 192² map of 12 km round the camera (the depth's
  square root, the warmth, land), worked out a few rows a step when the camera has gone `MAP.SNAP` m from its middle
  and swapped in whole: deep water tinted by the zone (`cold`, `warm`), shallows the bottom's colour (`shallowC`
  greenish, `shallowW` turquoise only in the warmest seas) in patches of sand and weed.
- **The skipper's voyages** (js/helm.js, `TRIP` … `passage`; the user, 2026-12-19, asked whether he ever leaves his
  waters — he did not: 24 h within 15 km, one zone nine tenths of it). After `TRIP` hauls he is `bound` for other
  `grounds` 5–17 km off: the water of species still missing, else the far side of the world's warmth; under way he stops
  for a haul every `PASSING` s at most, and for nothing behind him. Kept in the log. Six ships sailed a day each: every
  one saw all five waters and 4–6 harbours. `rut`: ten minutes within 250 m, and he thinks of something else.
- **The pilot** (js/helm.js, `pilot` / `plan`): whoever steers she keeps `SAFE` m of water under her and off the bergs —
  the heading wanted if it is clear for `LOOK` m, else the nearest that is, slower for a sharp one; stopped with none.
  A marker on land is moved out to the water (`seaward`).
- **Ships passing** (`TRAFFIC`): see "Things met at sea".
- `jumpTo(x, z)` (js/main.js) puts her anywhere in the world: the scene moved under her, what is near built at once.
  `?at=x,z` starts her there, `?wseed=N` is another world.
- Tuning by eye (the world): `-g world`; one place: `SHOT='?hour=12&camera=iso' PRE='jumpTo(-9116, 15000);'` with `-g quick`.

## Things met at sea (stage 12)
- **js/meet.js is pure**: `MEET.SHIPS`, `BEASTS` — a row a kind: how common (`w`), its waters (`temp`), what is left of it
  by night, in a storm, in a fog; a ship's speed, how far off she passes (`cpa`; `iso` under the isometric view, which sees a
  hundred metres), how far off she is let in (`from`). `odds`, `choose` (a stream given), `haunted` (the ghost's hour).
  `KINDS`: the ids the log keeps (`LOG.d.met`) — never changed. A new thing met is a row there and a model.
- **The models** (js/ships.js, `SHIPS`): the kit's, in the land's kit material, each `{ group, lamps, len }` — the coaster,
  tanker, a container ship, a ferry, an icebreaker, a tug with its barge on a line, a yacht (heeled), three small boats, a
  lifeboat with a blue light (`blink`), a full-rigged ship (`rigged`: with `torn` her rags are the ghost's), the oil rig
  (after the user's own Motherbase, js/platform.js there: the jacket, the derrick, the flare's boom — written with the
  kit), its flame (`flame`, lamp-kind tongues). White water at a bow and astern is part of a hull (`foam`): the waves cover
  it and give it back. Showroom: `?m=box|ferry|…`, sheet `-g fleet`.
- **Ships** (`TRAFFIC`, js/traffic.js): one of each, hidden from the start; every `GAP` s `MEET.choose` says which may come
  (at most `MOST` at once; a storm's not counted, the same not again for `REST` s). Big ones start on the horizon and
  pass before the horizon view (`ACROSS`: anywhere round her, a carrier group went by astern of it, unseen — the user,
  2026-12-21); those let in nearer than `NEAR` are laid across the view, where she will be by then. They pass through clear water; one
  whose way leads at her turns, what lies in her way moves off (`keep`). The small boats work the shallows off an island
  near her (`fishers`).
- **The beasts** (`BEASTS`, js/beasts.js): one sort at a time, every `GAP` s, where its row allows and the water is deep
  enough (`DEEP`); one not met yet is likelier (`NEW`). **More of their time is spent out of the water than a real one
  spends**: a wallpaper is looked at now and then. The whale comes up `NEAR` ahead of her, breathes (the blow is spray),
  sounds with her flukes up, and the last time may breach; orcas pass along her side; dolphins ride before her stem
  (never under it: `STEM`, `CLEAR`) as long as she makes way, a leap higher on a beat. Their bodies arch in the vertex
  shader by a uniform of each mesh's own (`material`: bend, the tail's lift); dolphins are drawn `BIG`.
- **The rig** is the world's (`WORLD.RIG`, `RIGS`): a cell with no island may have one, in water of `DEPTH`, never in the
  ice; `clear` keeps her `OFF` it; it is a sight (the compass names it, the skipper's legs like it). js/land.js builds it as an
  item, its flame leaning with `WIND`, its lamps and the flare's glow by `TRAFFIC.lit`.
- **The ghost** (`GHOST`, js/traffic.js): `MEET.GHOST` a second of her hour; she comes out of nothing ahead of the view,
  keeps pace, level on a sea that does not move her, and is gone once come near (`SHY`). A material of her own: pale, her edges
  alone catching green, thinned by a drifting noise; **the green is round her, not on her** (the user, 2026-12-21: without
  it she was a sailing ship in a fog; painted green she was no ghost): a haze of glows about her hull and up her masts
  (`AURA`) and small fires at her mastheads, yards, bow and stern (`FIRES`).
- **Met** (`TRAFFIC.met`): close enough to be seen (`SEEN`; a beast when it is out by her), a ship in the horizon
  view's frame (`sight`, `FRAME`; the isometric one holds no big ship), **with the page in sight**
  (not while `AWAY` works off a pause) → `LOG.d.met[id]`. The awards: dolphins, the whale, orcas, the rig, the ghost, the carrier group
  ("Strike group", the user, 2026-12-21); what they open — a dolphin painted on her bows, a humpback's flukes on the
  funnel, the orca hull (with its white: `RIG`'s `orca`, shown with that paint), rig orange for the house, the ghost's
  lantern at the mast, haze grey for the hull (and with it her number, 07, on her bows by her name: `RIG.HULLNO`, edged
  black, over the painted dolphin) and the flags B and Z ("well done") on her starboard yardarm, swinging round their
  halyard as the heart balloon does (`RIG.BZ`). The kraken's arms are five, from her quarter to her bow, each its own
  shape, from under her bilge to her bulwark (`RIG.KRAKEN`); the captain's wheel hangs on the funnel's after side.
- **The second part** (stage 14, js/wonders.js, `WONDERS`). By lot (`MEET.WONDERS`, one at a time, every `GAP` s, `ANY` of
  the times): a lost container low in the water, drifting; a submarine that comes up abeam, runs on the surface and goes
  down; a hot-air balloon on a fair day (`fair`), drifting with `WIND`, its burner now and then; in a storm, the kraken's
  arms far off (their own material: swayed and curled in the vertex shader, `wave` a mesh's own) — the hidden award
  "Here be monsters", which paints its arms on her sides (`RIG.KRAKEN`). Where things are so, by no lot: seals and walrus
  on the floes near her (`LAND.decks`: the floes as `floeStep` places them), sharks' fins astern while the catch is about
  her (`TRAWL.smell`) in mild and warm water, jellyfish glowing round her on some warm nights (a share of the nights,
  by the date), a helicopter in to the rig she is near, down on its deck (`SHIPS.RIG.HELI`) and away, a shooting star now
  and then on a clear night (the horizon view only: glows in a trail). Each noted once a coming (`met`, `gone`).
- **The orca's paint** (the user, 2026-12-21): its white and its grey saddle are paint slots 5 and 6 of the kit (`c5`,
  `c6`): the hull's own colour on any other paint, so they come and go with it, never at once (`RIG.orcaOn`). Its patches
  are cut into triangles (`decal`'s `cut`), not fanned from their middle, and those into ones no longer than `MESH`
  (a long flat triangle across her rounded side sank into the plating in its middle: the belly showed in slashes).
- Sheets: `-g fleet` (the models), `-g meets` (`MEETS=2` its second half: ships, the rig, the ghost), `-g wonders` (the second part).

## Fishing (stage 4)
- **js/fish.js is pure** (the time is given to it): `near(x, z, R, t)` — the shoals round a place. A cell of `CELL` m
  holds none to two for `SPAN` s, the cells' times staggered; a shoal gathers and thins out (`k`), drifts, is of a kind
  that lives in that depth and warmth. `haul({ main, rich, got, depth, temp }, rnd)` — what comes up. **`KINDS`**: see "Species and
  the atlas".
- **The trawl is two numbers, not a film** (`TRAWL`, js/trawl.js): `net` (0 on the drum … 1 in the water) and `warp`
  (0 the doors on their gallows … 1 at depth); shooting runs them up, hauling down, so an order in the middle of it
  turns the gear round where it is (`ordered`). `phase`: stowed → shoot → tow → haul → lift → spill → sort → stow;
  `TIME`, `TOW`, `REST` how long, `THR` the most engine in each. About four and a half minutes a round, and as much
  steaming between.
- **Who shoots**: the skipper over a shoal he made for (`choice`: near, rich, not `fished`, clear water to it); one
  pointed at on the compass (`HELM.goFish`) she fishes at once. **An order comes first**: a marker or a course has the
  gear hauled, and under one she shoots nothing. Hauled before it has fished (`fishing` false) the bag comes up empty
  and no haul is counted.
- **The gear is drawn in her own frame** (children of her group: nothing to do at a rebase) but worked out on the sea
  (`GEAR`): what is astern lies along her wake's track (`TRAWL.astern`) and floats on `waveH`. The net is one band
  rewritten in place (`way`, `lay`), always its after part, measured from the cod end. The bag (`cod`) hangs by a
  pendulum in a rolling ship. The white water they make is `WAKE.extra`, one more ribbon of the wake's map. The parts
  (drum, the roll on it, doors, warps, heap, hold's cover) are `TRAWLER.build`'s; `still` (a ship that only passes)
  has them in the one body.
- **The catch** (`CATCH`): instanced fish (one low shape a family, `FISHGEN.low`) in the haul's shares, one of each
  kind on top; each lies in the heap in its number's place (the first
  at the bottom), so the heap grows from the planks and is taken down from the top, thrown to the open hold by the crew.
- **The crew** (`CREW`, js/crew.js): four hands, a place each for every phase (`WORK`, `SPOTS`), reached along the side
  of the deck (`LANES`: round the winch, the hatch, the drum — a test walks them all); one with nothing to do is below,
  not drawn. Poses are a few angles (`put`); coat, head, arms, legs are four instanced meshes.
- **Gulls and shoals as they are seen** (`LIFE`, js/life.js): her own flock by `TRAWL.smell`, seven over the nearest
  shoal that schools at the surface; kept out of the lens (`LENS`). A shoal is a dark ruffled patch of the sea
  (`WATER.U.shoals`, the three nearest) and fish leaping — by themselves, and some on the beat (`MOOD.takeBeats` is
  consumed here).
- **The bridge** (`BRIDGE`, js/bridge.js; property `instruments`; the user, 2026-12-19: these in place of the echo
  sounder): the engine telegraph and the gauges (speed, depth, the hold, rudder, the warps' strain; a clock), an SVG a dial, level with
  the compass. **The telegraph works**: a click on an order or its lever dragged there is `HELM.setEngine(k)` — so much
  engine whoever steers, for `COURSE_HOLD` s, a click on the hub gives it back; `TRAWL.cap()`, the pilot and the last
  metres to a marker hold her below it. The lever is what is asked (by itself when the skipper has it), the red hand
  what the engine does. Under them the trawl's work in words (`words`).
- **The dials after dark** (`LUME`, js/hud.js; the user, 2026-12-19): the compass', the telegraph's and the gauges'
  faces go dark with the dusk (`veil`), their brass dulls (`dull`), and what is read on them shines a phosphorus green
  (`paint`; it takes over quickly, `TURN`: half way ink and face would be one grey). Anything new on a dial that is to
  be read is put through `LUME.paint`, after the veil.
- **The catch card** (`CARD`; property `catchcard`): the atlas' portraits; NEW and RECORD marked.
- `hold` (kg) and `hauls` are kept in the log.
- By hand: `TRAWL.begin(null)` shoots here and now; `TRAWL.got = 0.9; TRAWL.go('haul')` a good haul. Sheets: `-g fishing`.

## Species and the atlas (stage 5)
- **A species is a row** of `FISH.KINDS` (js/fish.js, pure): where it lives (warmth, depth), how common (`c u r l`,
  weights in `WEIGHT`), what it weighs, its colours, its pattern, and what of its shape is not its family's (`g`). A
  new one is a row; the list was agreed with the user — do not add or drop one unasked. All are real. `lone` ones
  (sharks, rays, the rare …) form no shoals: they come up with another's haul. About 600 hauls fill nearly all of the
  book (some 75 hours of running), legends take the longest.
- **The shape** (`FISHGEN`, js/fishgen.js): cod, herring, tuna, perch, flat, eel and shark are one body formula with
  fins set on its edge; ray and squid are their own. **A flatfish has both its eyes on one side, as in life**
  (`lidded`: close together, each a ball in lids on a mound of skin that stands up from the head, looking its own way;
  the user, 2026-12-22, by a real one: as flat goggles far apart they looked a mistake). It is dull (`U.wet`) and its
  portrait tilted as it lies on the bottom, so that the eyes are seen to stand up. A parrotfish's beak is two plates of
  tooth under lips of skin (`plates`; the user, 2026-12-24, by a photo: as two cones on a round head it looked wrong). `fish` attribute = (from the snout,
  up the flank, part, a number for the part). **The pattern is in the shader** (`PATS`, one material, a species is its
  uniforms: `dress`). It lights itself and gives sRGB: it is drawn only into the studio's targets.
- **The studio** (`STUDIO`, js/atlas.js): a scene of its own drawn into a target by the one renderer, read back
  (`readRenderTargetPixelsAsync`; WebGL's rows are bottom first) onto a canvas of the page. Portraits one a frame, each
  kept; the open page's fish swims at `FPS`. Warmed under the splash. Geometry is disposed as the next is made.
- **The atlas** (`ATLAS`; property `atlas`): DOM over the picture, a tab a zone, as many pages as the window makes of it
  — nothing scrolls. What is not found is its shadow and the water to look in, never its name.
- **The log** (`LOG`, js/log.js; `fishy.log.v1`): written after a haul and every half minute (her place); what is read
  is checked field by field. A change of its shape is a new `v` and a way to read the old. She starts where the log
  left her (`?at=` wins; not in another world, not where the water is too shoal). `quest(t)`: the warmth of what is
  missing, which `HELM.nextLeg` leans towards; `TRAWL.choice` goes further for a kind not caught yet (`NEWS`).
- Sheets: `-g species` (all sixty at once), `-g atlas`. Look at all sixty after a change of the generator.

## Harbour and landing (stage 6)
- **Where** (`WORLD.port(f)`, pure; `portJob` the same a piece at a time, it is some 60 ms of looking at the ground): of
  24 bearings round an island with `f.harbour` the best place — a beach, deep water near, gentle land behind — that has
  a clear way in and out for her (`IN`, `OUT`: points from the berth). Its frame: the origin in the middle of the pier's
  head, `Z` to the land, `X` along the shore (`inPort(p, u, v)` → the world); `s` is the way she heads along `X` (1: the
  land to starboard). `village`: houses where the ground carries them, a church. `marks`: the sea buoy, red to port and
  green to starboard for who comes in. No ice near one; no tree in a village (`built` in js/land.js).
- **As it is seen** (`HARBOUR`, js/harbour.js): one mesh of the kit, a part of its island's item (`raise`; disposed with
  it), timber houses in the north, plaster and tiles in the south; windows are `KIND.glass`, lamps are `LAND.glow`s, two
  of them light the pier (`LAND.kitU.lampA` / `lampB`). What works — crane, tub, boxes, lines — is there once, hidden
  from the start, and put at the harbour she calls at (`stage`).
- **The lee**: `WAVE.lee`, one round place of quiet water (the nearest harbour's), multiplies the waves' amplitude in JS
  (`calm`) and in both materials (`high`): the sea there is still the one that floats things.
- **Every harbour can be come to**: both ends of its fairway have open deep water before them (`WORLD.open`, `PORT.SEA`
  of js/world.js): one of 43 had its sea buoy in 6.9 m, where the pilot at sea (7 m under her) would not go, and she went
  round before it for sixteen hours. Should it happen all the same (`LOST` s no nearer by her way): near the buoy
  the harbour's pilot takes her, far from it she gives that one up for `SHUN` s, and whoever sent her is told (`note`);
  the anchor points at it only if there is no other, and a click on it tries it again.
- **Her way there is laid on a chart** (`WORLD.routeJob`, pure, a piece at a time: A* over squares of 120 m, then only the
  corners kept; `PORT.chart`, `route`), round islands, shoals, rocks and ice, and anew if she is off it. It was guessed at
  before, and a shoal was not looked at: she was sent straight over it, the helm's pilot would not have it, and she
  circled at its edge until the order was dropped (a player on the Workshop, 2026-12-23: "slowly circle around the port
  for more than ten minutes"; one harbour in nineteen, from one side). The fairway is sailed at `FAST` 4.2 m/s, not 2.5:
  2 min 45 s from the buoy to the berth instead of 4 min 20 s. Under the compass the minutes left (`minutes`).
- **The call** (`PORT`, js/port.js): steam → in → moor → land → rest → cast → out. `holds()`: the pilot has her — no
  order takes her from him, an order waits (and its time with it). Her lines hold her at the berth; the sea still works
  her. The skipper goes when the hold is `FULL` (0.8 of `TRAWL.CAP`); with a full one nothing is shot. `course`
  takes her round the islands between. The log keeps the hold by species (`cargo`), `landings`, `landed`.
- **The view** alongside turns to the village (`PORT.view`), also where it is held on the south and the land would be at
  the camera's back (`behind`).
- `BOARD`: the slate with the tally; with the catch card's property.
- By hand: `TRAWL.hold = 4500` and wait; `PORT.begin(PORT.near, true)`. Sheet: `-g harbour`.

## Harbours in detail (stage 13)
- **A village is laid out by streets first** (`WORLD.village`, pure, `WORLD.VILLAGE`): the shore street behind the beach's
  top, the road from where the pier's arm meets the land (`p.foot`), a street or two above it (`GAP`), lanes up between
  them, a square where the road meets the first street above, its church at the head of it facing it. Then houses in rows
  along the streets, each facing its street (its door, the house's −z, towards it: `turn`), with gaps; beside the road and
  the lanes too. Nothing is put where something is (`taken`/`free`) or where the ground will not carry it (`fits`).
  `p.streets`, `p.square`, `p.houses`, `p.things`, `p.mark`, `p.reach` (no tree of the island's grows within it), `p.size`.
- **Each its own**: a size by its seed (a hamlet of a street … a little town of three, `HALF`, `HOUSES`), and one thing
  of its own — a windmill, a cannery and its chimney, a wireless mast (its light blinks), a boatyard with a boat on its
  slip; the next of them that has room, if that one has none.
- **The houses** (`HARBOUR.house`): one or two storeys, a wing behind, a porch and dormers in the north; in the south flat
  roofs behind a parapet, arches, shutters, awnings. A tavern (its sign, barrels) and a shop (a broad window, an awning) on
  the shore street nearest the road. On plinths as high as the ground falls away under them (`SUNK`).
- **What is round them** (`HARBOUR.thing`): gardens in fences, sheds, firewood (the north), washing, trees (firs, round
  ones, palms), a net loft and boats drawn up on the beach (some keel up), racks of fish drying in the north, a market's
  stalls on the square in the south, street lamps along the streets.
- **Laid on the ground as it is drawn**: the island's grid of heights is kept with its geometry (`userData.grid`) and
  `LAND.height` reads its triangles — the ground's formula parts from them by decimetres on a slope, and a street laid on
  the formula sank into the grass. Streets lie `LIFT` over it.
- **Some life**, about the harbour she is near only (`HARBOUR.life`): smoke from the chimneys lit today — more the
  colder and at night — and a cannery's stack (`FX.smoke`: the spray's pool, rising, drifting with `WIND`), a windmill's
  sails turning (`geo.sails`, a mesh of its own). No people walk the streets: they were, and the user took them out
  (2026-12-21: "as if too much").
- **Written a piece at a time** (`build` is a generator, as the ground is): a large harbour is some 25–30 thousand
  triangles, its pieces a few milliseconds each.

## Awards and paint (stage 7)
- **js/awards.js is pure** (the log is given to it): `LIST` — 42 awards, a row each: a number to reach (`of`) and where
  the log has it (`get`); `PAINT` — the colours of hull, house, trim and funnel band; `EXTRAS` — the ornaments; each
  from the start or `by` an award. **An id is in people's logs: never changed, never used again.** A new award or paint
  is a row; an ornament also wants its mesh in js/rig.js. No number is asked for that the world cannot give (tested).
- **What the awards ask about is kept by the log** (js/log.js): `big`, `deep`, `nights`, `dawns`, `moons`, `waters`,
  `ports`, `sailed`, `still` (the hidden award: to stop her engine and sit for ten minutes, as on the lake this was; it
  was first for having that lake's log, which nobody can have — the user, 2026-12-19). Additive fields:
  the record is still `v: 1`, an older one reads as noughts. `awards`: id → when; `look`: what she wears, always put
  through `AWARDS.look` (what is not open gives way to what she had).
- **On her** (`RIG`, js/rig.js): paint is the kit's uniforms, run over in `DRY` s; the name is a canvas on a skin of the
  hull's own shape (`BOW`, `STERN`), dark on a light hull; the ornaments are hidden meshes of her material, there from
  the start; the string of lights adds its glows with her lamps. **The searchlight** (for a storm ridden out by night,
  `nightstorm`; the user, 2026-12-21): its head on the wheelhouse roof always on the sweep (`SEARCH`), by night a cone
  of light as a lighthouse's (a material of its own, additive) and a pool where its axis meets the sea — the water's
  `spotAt` / `spotDir` / `spotFrom` / `spotLight` / `spotSize`, set by `RIG.sweep`, nothing while it is off.
- **The yard** (`YARD`, js/yard.js; property `awards`): the medal over the atlas' button; tabs Paint, Extras, Awards.
  While it is open the view goes to her side and nearer, and her into the middle of what the panel leaves (`view`,
  `close`, `shift`; `CAM.make` eases to it: `setViewOffset` / the isometric frame moved). Awards are asked for after a
  haul, a landing and every `EVERY` s (`check`), told one slip at a time, many at once by one.
- **Her name is the user's own** (the user, 2026-12-19: no ready-made names): the property `shipname`, empty for FISHY.
  In a browser it is typed at the top of the yard's paints (`SETTINGS.set`, js/settings.js: the drawer's setting, the
  same one); Wallpaper Engine passes no keys, so there the yard says it is among the wallpaper's properties.
- **The feasts** (the user, 2026-12-21): `AWARDS.FESTS` — Christmas and the new year (25 Dec – 10 Jan), Hallowe'en,
  St Valentine's — by the PC's calendar (`AWARDS.fest(month, day)`, pure; the log asks `LOG.date()`). Ten minutes at sea
  in their days, the page in sight (`LOG.d.fest`, not while `AWAY` works), and they open: a Christmas tree on the
  gantry's beam and a garland in swags under the wheelhouse roof's brow (its bulbs chasing round by night), two
  jack-o'-lanterns on the roof's fore corners (on the forecastle the bulwark hid them), a heart balloon on a string from
  the roof (`RIG.balloon`, swaying).
- By hand: `LOG.d.awards.arctic = 1; YARD.toggle(true)`; a feast: `LOG.date = () => new Date(2026, 11, 31)`. Sheet:
  `-g yard`.

## Weather, and the music in it (stage 8)
- **js/front.js is pure**: the weather is a function of the time and the seed — the same on every monitor, the same after
  a restart. **No kinds are switched**: one slow number `b` (0 fine … 1 a storm) wanders, and everything is read off a
  row of `KEYS` between two of them, so a storm clouds over and rains first. Shares: clear a sixth, fair two fifths,
  overcast a fifth, rain a tenth, a storm of some nine minutes every three hours. Fog is a number of its own.
- **js/weather.js puts it to work**: `WEATHER.now` is what everybody reads (cover, wind, sea, rain, snow, gloom, mist,
  storm, fog); `tint` lays the gloom over the hour's palette (a storm at noon is not a night), `shade` takes the sun and
  the moon. The sea runs `sea` higher on top of what the bass does, never over `WATER.MOST` (over it the crests loop).
- **Rain and snow** are one instanced mesh placed in its shader (a box that goes with the camera; `fall` wraps in it).
  The isometric view has no distance to be misty: it gets a **veil** over the picture (`PIPE.veil`) in drifting banks.
- **Lightning must not strobe**: `APART` s at least between two, two soft flickers each. It is a light for all (the sky's
  `flash`, the hemisphere, the exposure) and, two times in three, a bolt somewhere in the frame.
- **The aurora** (`SKY.aurora`, in the dome and in what the water mirrors) and **the glowing sea** (`U.glow` in the
  water: foam, the wake — torn, never a smooth band: that is a beam of light —, fish, sparks): `WEATHER.aurora`,
  `WEATHER.glow` — the night, a clear sky, the right waters, and not every night. By hand: `WEATHER.hold = { aurora: 1 }`.
- **The music**, whole:
  | Band | Drives |
  |---|---|
  | bass | the swell, and so her pitching |
  | mid | the warps' strain, gulls, fish, the aurora's sway |
  | high | glints on the sea, spray, the aurora's rays, sparks in a glowing sea, the string of lights |
  | loudness | the wind, how briskly the crew walk |
  | a beat | fish leap; on a bass one her bow comes down harder (if it is coming down); the cod end is slipped (it waits `TRAWL.BEAT` s at most); in a storm the next lightning does not wait |

  **A beat only chooses the moment of what was coming anyway.** The step's beats are `MOOD.now`, for everybody
  (`MOOD.hit(strength, band)`); nobody consumes them.
- Property `weather`: as it comes, or held (`FRONT.HELD`). The tests have a fair day unless they ask (`?weather=`).
  Sheet: `-g weather`.

## Sound (the user, 2026-12-20: on the web only, after Earth Fleet's)
- **js/sound.js** (`SOUND`), never in Wallpaper Engine nor under the tests (`allowed`; `?sound=1|0` is an order). Its settings
  are no properties: the top of the drawer, kept in `fishy.sound` (only what differs). It waits for the first click;
  hidden, the page is silent.
- **The files**: `assets/audio/<name>.mp3.js` = `AUDIODATA(name, mime, base64)`, scripts for the sake of `file://`; only they
  are kept (`tools/pack_audio.py`, `--unpack` gives the mp3s back). `assets/audio/tracks.js` lists them, with whose each is:
  README.md credits the same (tested). Loaded one by one, when first to be heard; without the folder the page is silent
  and says so — a Workshop copy may leave `assets/audio` out (110 MB).
- **No recording of a whole scene: every sound has its cause in the picture** (the user: hits of the bow in time with the
  thunder sounded wrong; they must be heard when she *is seen* to strike a wave). `bow(k)` is called by js/ship.js where the
  spray is thrown, with the same `k`; `thunder(far, az, k)` by `WEATHER.strike`, late by `far / BANG` (a third of the real
  delay) and duller; `cries` picks a bird that is there and pans it. The beds (`levels`): sea ↔ storm by the weather's
  `sea`, rain, hull by her way, surf near a coast, a faint colony of seals and gulls only near icebergs (the user).
  **Her engine** (the user): `engine()` by `SHIP.thr`, how loud and how fast it is played (`REVS`, `pace`); silent at her
  berth and with the telegraph at stop. **The trawl's winch** (the user): `winch()` by `TRAWL.phase`, only while something
  is wound; heavier hauling than paying out. Both have a switch and a volume of their own in the drawer (`WORKS`, the gain
  `hers`; the user), apart from the sea's. **Her bell** (the user, 2026-12-20): two strokes as an order of where to go is
  taken — a course, the marker, a shoal, a harbour (`bell(0)`, from js/helm.js and js/port.js; rung by `tick`, so that the
  click that lets the page sound is answered too); two lower ones as she is handed back by the compass' middle (`bell(1)`,
  js/hud.js), the telegraph's gong as its lever is put over (`bell(2)`, `setEngine`). The bow's hits are 30 % down on what they were (`BOW`; the user).
  A new thing that sounds is a call from where it happens, or a row in `levels`.
- **The music** (`situation`): storm, harbour / quay (by night), haul come at once, over the track that is playing; fog and
  the hours wait for it to end. A haul's music at most every `HAULS` s: there are two of them and she hauls all day.
  Morning and evening borrow every n-th track (`MIX`). `PAUSE`: only the sea between two. 34 tracks, every one picked by
  the user by ear; all instrumental, the fog's hummed. A new one is a row with `on`.
- **It feeds the analyzer** (`feed`), so the world answers what is heard; the synthetic beat is put off meanwhile (`demo`).
- **Levels** are measured, against the mixes the user approved: at the default volumes the calm sea and a track are about
  as loud as each other; **a storm stays under its
  music**, by some 2–3 dB as the ear has it (the user; louder than the music, the music was not heard at all). `BED` are gains, the files are all as loud.
  Her engine at full ahead, and the winch, are about as loud as a track (the user, 2026-12-20: "a little louder" than the 2–3 dB
  under it they were).
  What is to be heard over the sea needs a tone or a beat between 300 and 2000 Hz: the sea is noise and covers noise, and a
  small speaker gives no lows (the first engine and winch were not heard; the user).
- **How it was made** (the machine-local folder `D:\ace_step`): the sounds by `src/fishy_snd/build.py` (the engine and
  the winch: `engine.py`; the bell, nobody's recording: `bell.py`) out of open recordings, the music by ACE-Step 1.5 from words alone (never from anyone's recording). Sites that forbid robots
  (Freesound, BigSoundBank, OpenGameArt) are not downloaded from by a script.

## The app, and the log by a code (stage 15)
- **On the web it installs** (js/app.js, `APP`): `manifest.webmanifest`, the icons (`assets/app/`, drawn by
  `tools/icons.py`, not shipped art), `sw.js` — Earth Fleet's: a file with its `?v=N` given from what is kept (one start
  never mixes two versions), the rest the network first and what is kept with no network or none in `WAIT` ms; one copy a
  file; the page one copy whatever its address (`key`); the music not kept, only its list. What was loaded before the
  worker was there the page hands to it at the first start (`warm`), so it opens with no network after one visit (tested,
  offline). **All of it named only on http(s) and outside Wallpaper Engine** (`APP.web`): opened from the disk a page may
  ask for no file. Not under automation nor on localhost (a worker there would give the old page while the server is
  down) unless `?app`; `?app=0` never. The browser's offer is kept and made by the drawer's Install (shown only when there
  is one; asked once).
- **Her log moved by a code** (js/log.js, `SAVE`): the log's JSON squeezed (`deflate-raw`, `CompressionStream`; plain if
  the browser has none) in base64url behind `FISHY1-` (`FISHY0-` plain) — 0.4 KB new, some 3 KB with the whole book.
  Copied by the yard's awards (Save code: the clipboard — the code given to it as a promise, so the click still counts
  while it is made, as Safari wants —, else the old `execCommand`), put in by the drawer's HER LOG or by Wallpaper Engine's
  property `savecode` (no key reaches a wallpaper: a property is how a code gets in; **never from the address** — a link
  shared would put a stranger's log over the visitor's). What is put in is picked out of what is round it (`pick`); a code
  is at most `LONG` letters and opens into at most `MOST` bytes. A code loaded is written over this log (checked as any
  log is, `LOG.read`; the one it replaces kept in `fishy.log.before`) and the page starts again; `LOG.frozen` keeps the
  page, going, from writing its own log back over it, and another page of the browser (a tab, a monitor) starts again too
  (the `storage` event). **The property loads a code once** (`fishy.code`: the last loaded) — Wallpaper Engine gives its
  properties again at every start.

## A telephone (the user, 2026-12-19)
- **Its instruments** (style.css, "SMALL": narrower than 760 px or lower than 480): a band along the top — the compass
  small with its lines beside it, and in place of the dials `BRIDGE.strip`: the orders in a row, the gear's work, the
  hold as a bar. On its side the two halves stand next to each other. The card and the board come up at the bottom.
- **A black picture** (js/watch.js): in Chrome on the user's Android telephone (Adreno 750) the ship sailed and the
  canvas was black, with WebGPU; with WebGL 2 all was drawn. The driver refused one shader (`CreateGraphicsPipelines
  failed with VK_ERROR_UNKNOWN`), and **WebGPU drops a whole pass for one bad pipeline in it**. It was the kit's, for the
  floodlights' light as it was first written; written otherwise (`KIT.flood`) it is taken. What it refused had two things
  in it, `d.div(length(d))` and a `vec3` variable the lamps were summed in. **So in a standard material: `normalize(d)` or
  `inverseSqrt`, never a vector over its own length, and scalars summed as scalars.** The page that found it on the
  telephone itself (`?diag=1`: each part of the scene alone, then the shader with parts left out) went before the
  release; it is in git, commit 69f1410, should another driver do the like.
  (The kit's instances are coloured by `KIT.many` / `KIT.tint`, in the vertex shader; a test holds to it.)
- What stands against the next one (`WATCH`): a refusal is noticed at the end of the warm-up (`checked`) and the page
  starts again with WebGL 2, kept for three days or until the next version; a few frames are looked at, and black ones
  go a step down — no bloom, then WebGL 2, then a note on the screen; a lost device starts the page again; `sound`
  (js/main.js) keeps a pixel that is not a number out of the bloom, which would spread it over the whole frame; under
  the splash a telephone warms its shaders at a small picture (`WARM_K`).
- `?gl=webgl2` / `webgpu` is an order.

## Stack & layout
- Plain JS, `'use strict'` classic scripts sharing **global** scope (no modules: they may not load over `file://` in WE;
  top-level names unique across files), **no build step** for the wallpaper. npm only for the tests, Prettier and
  rebuilding three.js.
- three.js **r187** vendored as `js/three.min.js`: `three/webgpu` (WebGPURenderer and the node materials), TSL as
  `THREE.TSL`, the add-ons named in `tools/three-entry.js`; rebuilt by `tools/build_three.sh` (`.ps1` in Docker). Never
  edit it. An add-on wanted later: add it to the entry, rebuild, bump the cache-buster.
- `WebGPURenderer` — WebGPU where the browser has it (Wallpaper Engine's CEF does), its WebGL 2 backend otherwise
  (`?gl=webgl2`, what the tests run on). Node materials only: custom shading is TSL, never `ShaderMaterial` /
  `onBeforeCompile` (the node renderer ignores them).
- **Colour management is on** (as Pit Wall and Earth Fleet): hex colours are sRGB, lit in linear light, physical light
  intensities (no × π). The output is **Neutral tone mapping** (colours under ~0.8 come out as written — the palettes
  are authored for the screen; `?tm=aces|agx` to compare, `?exp=`), then sRGB.
- 1 unit = 1 m; +X east, +Y up, +Z south. A compass bearing: 0 north (−Z), 90 east (+X).
- Load order: `world → fish → front → meet → awards → core → audio → mood → sky → water → wake → kit → fishgen → trawler → land → harbour → ships → traffic → beasts → wonders → fx → ship → log → trawl → crew → life → helm → port → rig → weather → hud → bridge → atlas → card → yard → hello → camera → watch → sound → main → properties → app → settings`.
  `main.js` starts `init()` once every script has run (`DOMContentLoaded`), so the browser's settings are in first.

| File | Contents |
|---|---|
| `index.html` | script load order, canvas, splash (a float on the swell: only `transform` / `opacity` of HTML boxes move, the page's thread is busy), the settings button, the WE audio listener at the end of body |
| `js/three.min.js` | vendored three.js r187 — never edit |
| `js/world.js` | **pure**: `WORLD` — the sea as a function of a seed: noise (`hash`, `stream`, `noise`, `fbm`), the zones (`temp`, `zone`, `ZONES`), the ground (`base`, `ground(x, z, out)`, `depth`, `rise`, `clear`), the cells (`cell`, `make`, `finish`, `near`; islands, skerries, banks, buoys with `MARKS`, bergs, lights: `lightOn`), the floes (`floes`), names (`NAMES`, `name`) |
| `js/fish.js` | **pure**: `FISH` — the kinds (`KINDS`), what lives where (`living`), shoals by place and time (`cell`, `near`), a haul's make-up (`haul`) |
| `js/front.js` | **pure**: `FRONT` — the weather by time (`b`, `fog`, `row`, `KEYS`, `at`, `HELD`, `name`) |
| `js/meet.js` | **pure**: `MEET` — what is met at sea: the rows of ships and beasts (`SHIPS`, `BEASTS`), `odds`, `choose`, `haunted`, the ids the log keeps (`KINDS`) |
| `js/awards.js` | **pure**: `AWARDS` — the awards (`LIST`, `far`, `due`), paints and ornaments (`PAINT`, `EXTRAS`, `open`, `gifts`, `look`), a name as it is painted (`called`) |
| `js/core.js` | utils (`clamp`, `lerp`, `smoothstep`, `rand`, `seeded`…), `CFG`, `QS`, the quality presets (`gpuName`, `weakGPU`, `CFG.low` / `samples` / `dpr`, `CFG.perf`), the day cycle (`DAY_KEYS`, `dayPalette`, `skyBodies`, `sceneHour`), `moonPhase`, the generated textures `TEX` (`noise`, `ripple`: tileable, from `seeded` streams — `tileNoise`, `dataTex`) |
| `js/audio.js` | `AudioAnalyzer` — **a verbatim copy** of music-engine's `js/core/audio.js` (not formatted, in `.prettierignore`); `DemoSource`, `WebAudioSource` |
| `js/mood.js` | `MOOD`: audio → `swell` / `gear` / `sparkle` / `energy` with non-zero idle floors, tagged beats; `WIND` |
| `js/sky.js` | `SKY`: the sky as a function of a direction (`SKY.at(d, 'full' \| 'soft' \| 'air')`: the dome, what the water mirrors, the air's colour), its uniforms `SKY.U`, the dome, where the sun and the moon stand (`place`, `SUN`, `MOON`), `light` / `lightK` / `moonlit`, clouds |
| `js/wake.js` | `WAKE`: what a ship does to the sea — her track (`track`, `update`), drawn from above every frame as ribbons into one texture round her (`draw`: foam, the slick, the slope of her waves), read by the water's shader (`node`); `extra`: the trawl's ribbon |
| `js/kit.js` | `KIND`, `KIT`: the writer of geometry (`open`, `ink`, `at`, `box`, `cyl`, `tube`, `torus`, `skin`, `wall` / `pane`, `fan`, `mesh`) and the one material everything built is made of (`uniforms`, `material`: paint by slot, hull zones, glass, lamps, planks, net, the floodlights' light) |
| `js/fishgen.js` | `FISHGEN`: a fish from its row — the families' shapes (`FAM`), the writer (`body`, `fins`, `head`, `ray`, `squid`; `build`, `low`), the one material and its patterns (`PATS`, `dress`) |
| `js/trawler.js` | `TRAWLER`: the hull as a formula (`half`, `rail`, `draft`, `z(u, y)`, `x`, `pt`, `nrm`, `deck`, `outline`), `build(paint, still)` → `{ group, U, mat, parts: { body, radar, drum, roll, doors, warps, heap, cover }, lamps, floodA / floodB, tick }`, `between` (a wire's matrix) |
| `js/land.js` | `LAND`: the world drawn round the camera — islands and skerries as meshes of the ground (`island`, a generator worked a few rows a step: `jobs`), the land's material (`material`: colour, grain, strata, the surf), bergs (`berg`), floes (`floeGeo`, `floeStep`: one instanced mesh, shoved aside by her), lighthouses and buoys of the kit (`buildLighthouse`, `buildBuoy`, `kitMat`), the beams (`beamMesh`), the lights' rhythms (`marks`, `rhythm`, `glow`), the sea's map of depths (`dtex`, `mapStep`), `scan` / `build` / `drop`, `refresh`, `rebase`, `sight` |
| `js/harbour.js` | `HARBOUR`: a harbour as it is seen — the pier, the moles, the village (`build`: streets, the square, `house`, `church`, `thing`, `mark`), boats, the crane, boxes and lines (`stage`, `swing`, `moor`), lamps and the lee (`update`), chimneys' smoke (`life`) |
| `js/ships.js` | `SHIPS`: the models of others — the hull (`hull`, `shell`, `foam`), `house`, `ports`, `lights`; the ships, the small craft, the full-rigged ship (`rigged`), the oil rig (`rig`, `lattice`, `FLARE`) and its flame |
| `js/traffic.js` | `TRAFFIC`: the ships passing — let in by `MEET` (`admit`, `launch`, `fishers`), kept off her (`keep`), riding the sea, their lights (`lit`), `met`; `GHOST`: the ship that is not there |
| `js/wonders.js` | `WONDERS`: the second part of what is met — by lot (`begin`; `drift`, `dive`, `float`, `rise`), seals on the floes (`floes`), sharks (`sharks`), jellyfish (`glowing`), the helicopter (`flight`), shooting stars (`falling`); their models |
| `js/beasts.js` | `BEASTS`: the whale, orcas, dolphins — their bodies (`spindle`, `patch`, `flukes`, `fin`), the arching material, when they come (`begin`, `end`), how they move (`breathe`, `surface`, `school`) |
| `js/fx.js` | `FX`: `glow` (`Glows`: the lamps' halos, written every step), `spray` (`Spray`: a pool of drops) and `smoke` (the same, rising), each one instanced sprite |
| `js/ship.js` | `ORIGIN` (where the scene is in the world), `SHIP`: the trawler as a thing that moves — helm → rudder → turn, engine → way, afloat on `waveH` (`afloat`, `awash`, three springs), spray at the bow, her lamps |
| `js/log.js` | `LOG`: what is kept (`read`, `save`, `take`, `place`, `quest`); `SAVE`: the log as a code (`code`, `read`, `load`, `offer`, `copy`) |
| `js/trawl.js` | `TRAWL`: the round of work (`phase`, `net`, `warp`, `begin`, `ordered`, `cap`, `astern`, `hold`); `GEAR`: the net, doors, warps and bag as they are seen; `CATCH`: the fish on the deck |
| `js/crew.js` | `CREW`: the hands on deck — places by phase, the ways to them, poses |
| `js/life.js` | `LIFE`: gulls, leaping fish, the shoals' patches given to the sea |
| `js/helm.js` | `HELM`: who steers (`mode` 'mark' / 'course' / 'fish' / 'skipper'), clicks (`click`, `pick`), `setCourse` / `goFish` / `quarry` / `setEngine` / `release`, the skipper's legs (`fishLeg`, `nextLeg`), the pilot (`pilot`, `plan`, `seaward`), the marker buoy |
| `js/port.js` | `PORT`: calling at a harbour (`phase`, `begin`, `order`, `ordered`, `holds`, `course`, `follow`, `crane`); `BOARD`: the tally |
| `js/rig.js` | `RIG`: how she is dressed — paint (`dress`), her name (`names`, `write`), the ornaments (`build`, `toys`) |
| `js/weather.js` | `WEATHER`: the weather at work — `now`, `tint`, `shade`, rain and snow (`falling`), lightning (`strike`, `light`), how much aurora and glow |
| `js/hud.js` | `LUME`: the dials after dark; `HUD`: what is drawn over the picture — the compass (an SVG built in code; `viewAz`, `click`, `update`), the water she is in and the island in sight under it |
| `js/bridge.js` | `BRIDGE`: the engine telegraph (`telegraph`, `click`, `ORDERS`) and the gauges (`gauge`, `needle`), the gear's work in words (`words`); `kilos` |
| `js/atlas.js` | `STUDIO`: portraits of fish (`picture`, `show`, `tick`); `ATLAS`: the book (`sheet`, `leaf`) |
| `js/card.js` | `CARD`: a haul's card |
| `js/hello.js` | `HELLO`: a word at the first start, once (`?hello=1` shows it) |
| `js/yard.js` | `YARD`: the panel of paints, ornaments and awards (at their foot Save code: `list`'s `more`), the slips, what the camera does meanwhile |
| `js/water.js` | `WAVE` (the tables of waves, one a view: `TABLES`, `ISO` / `gen`, `init`, `use`, `advance`, `rebase`), `waveH(x, z)`, `waveAt(x, z, out)`; `WATER`: the sheet (`GRID`, `geometry`), a mesh and a material a view (`meshes`, `material(kind)`, `LOOK`, `look()`: relief, Fresnel, the light's path, foam), `swell` (the sea's state from `MOOD`, the phases), `update` (the hour's colours) |
| `js/camera.js` | `IsoCamera`, `CAM`: the two views (`horizon`: bearing `az`; `iso`), `tgt` and how it follows the ship (`follow`: the target's lag, the bearing's swing after her heading), `follows()` / `turns()`, zoom |
| `js/watch.js` | `WATCH`: is there a picture — a black frame, a lost device, what is tried then, the report on the screen |
| `js/sound.js` | `SOUND`: what a browser hears — the beds (`levels`, `bed`), single sounds (`one`, `bow`, `thunder`, `cries`), the music (`situation`, `pick`, `start`), `AUDIODATA` |
| `assets/audio/` | `tracks.js`: what there is to hear and whose it is; the sounds and the music as scripts |
| `js/main.js` | URL parameters (`URLP`, `START`), the WE property listener, `WECACHE`, `init`, `warm` / `settle`, `rebase` (the scene moved back under the ship), `jumpTo` (she is put elsewhere in the world), `SHADOW`, `AIR` / `initAir` (the scene's fog: the sky's own colour that way), `PIPE` (`initPipeline`, `updatePipeline`, `renderFrame`), `updateLights`, `AWAY` (time out of sight), `frame`, `step`, `VSYNC`, `RES`, `AUTOQ`, `PERF` / `GPU` / `perfFlags` / `perfReport` |
| `js/properties.js` | **generated** from `project.json` by `tools/gen_properties.py` — never edit by hand |
| `models.html`, `js/show.js` | the showroom: a model on its own, built by the same code (`SHOW`; `?az= ?el= ?d= ?night=1 ?sea=0`) — not part of the wallpaper |
| `js/app.js`, `manifest.webmanifest`, `sw.js`, `assets/app/` | `APP`: the page as an app on the web — the manifest named, the service worker, the browser's offer to install |
| `js/settings.js` | the browser's settings drawer, made from `WE_PROPERTIES`, HER LOG (its code copied and put in), Install, and the preview audio sources; returns early inside WE |
| `project.json` | the WE manifest and its properties |
| `preview.gif` | the WE / Workshop cover, animated: `-g cover` films it (`tools/gif.js`), the one chosen is copied here |
| `docs/*.jpg` | the README's pictures, 1280 × 720: `-g readme` takes them again |
| `tools/build_three.sh` / `.ps1`, `tools/three-entry.js` | rebuild `js/three.min.js` from the `three` devDependency with esbuild |
| `tools/test.ps1`, `tools/format.ps1` | the tests and Prettier in the Playwright Docker image (no local Node) |
| `tools/preview.spec.js`, `tools/preview.config.js` | the review sheets → `review/*.jpg` |
| `tools/pack_audio.py` | mp3 → `assets/audio/*.mp3.js`, and back |
| `tools/gen_properties.py`, `tools/serve.py` | regenerate `js/properties.js`; a preview server that forbids caching |
| `tools/icons.py` | draws the app's icons into `assets/app/` (Pillow) |
| `tests/`, `playwright.config.js`, `package.json` | the automated tests (Playwright Test); `.github/workflows/tests.yml` runs them on every push |

## Rules / conventions
- **After changing any JS/CSS file, bump the cache-buster** `?v=N` on every `<script>`/`<link>` in `index.html` and
  `models.html` —
  WE's CEF caches aggressively. Current: `v=169`.
- **Never add a runtime file load** (`TextureLoader` on a path, `fetch`, `XMLHttpRequest`, an image, a font, a module).
  Opened from the disk (`file://`) a plain Chrome makes every file its own origin: requests are refused, and WebGL
  and WebGPU refuse cross-origin images even when they load — the old wallpaper once showed only its procedural sky.
  Everything is drawn in code; data that must be a file is a classic script (as the browser's sounds are). `tests/boot.spec.js` opens the page from
  the disk. (The one exception, the app's manifest, its icons and service worker, is named on http(s) only: js/app.js.)
  **Wallpaper Engine itself is not so strict** (measured 2026-12-21, WE 2.9.74, in its devtools console): `fetch` and
  `XMLHttpRequest` of a file in the wallpaper's own folder answer 200, an image from it is read by a canvas and taken
  by WebGL as a texture; `fetch('../')`, out of the folder, is refused. A plain Edge from the disk refuses all of these
  (`--allow-file-access-from-files` opens them; WE passes no such flag, it limits access to the folder its own way)
  and takes `<script>`, CSS, an `<iframe>`'s `postMessage`, `data:` / `blob:` URLs (a base64 `data:` image does
  become a texture). So Fishy keeps the rule (its tests and a copy opened from the disk); **a later wallpaper that wants
  files (models, pictures, sound) may load them in WE**, tried in WE itself first — the old wallpaper's failure there
  was an older WE or another cause — with a fallback for a page opened from the disk.
- **No shader is made after the start.** `warm()` compiles everything under the splash (hidden things shown, empty
  instanced meshes given one instance, culling off), then `settle()` draws a few frames more. Anything that appears
  later (a ship, an effect, a harbour) must exist, hidden, at the warm-up, or it is a hitch of tens of milliseconds
  when it first shows. A test counts the programs.
- **Never put an `OrthographicCamera` in the scene pass**: three keeps what it draws apart by the camera's kind and
  made every shader anew at the first change of view (Earth Fleet: one frame of 3.2 s). The isometric view is
  `IsoCamera`, a perspective camera with an orthographic matrix.
- **WebGPU takes 8 vertex buffers a pipeline**; the tests draw with WebGL 2, which takes 16 — a test counts every
  mesh's attributes.
- **New WE property**: add it to `project.json`, read it in `applyUserProperties` (`main.js`) into `CFG`, then run
  `python tools/gen_properties.py`. Its `order` groups it (0–9 camera and time, 10–19 audio, 20–29 the ship and the
  catch, 30–39 the interface, 40–49 graphics). A dropdown label is at most 18 characters (WE cuts it off). Tests check
  the generated file, that the listener reads every key, and the labels.
- **Settings are reachable outside WE.** Every property is mirrored in the drawer behind the ⚙ button, kept in
  `localStorage` (`fishy.settings.v2`, **only what differs from the default**), and overridable by the address: any
  property by its key (`?camera=iso&bloom=0`), `?hour=22`. **What the address names wins** over properties and settings.
  Not mirrored: `camerafollow` (in a browser the view always follows) and `savecode` (the drawer's HER LOG puts a code in;
  never kept as a setting, never taken from the address).
- **Wallpaper Engine gives its properties once**: a page loaded again (a change of quality, F5 in its devtools) gets
  none, so `WECACHE` keeps the last ones (`fishy.we`, `fishy.weg`) and gives them again at the start.
- **`localStorage` keys are prefixed `fishy.`**: `file://` pages share one origin with the sibling wallpapers. Every
  access is wrapped — storage throws in private mode, is per monitor in WE and is wiped by its screensaver mode.
- **No scrolling UI and no keyboard.** WE passes clicks and mouse movement to the wallpaper, not the wheel or keys.
  Long content gets paged click targets. **In a browser the yard's lists scroll** (the user, 2026-12-21: a telephone and a
  PC; `YARD.list`), in Wallpaper Engine they are pages of what fits once the foot under them has its arrows.
- **The code is formatted by Prettier** (`.prettierrc.json`: 120 wide, single quotes; the version pinned in
  `package.json`): `npm run format` (or `tools/format.ps1` in Docker) after editing; a test fails on a file left
  unformatted. **A comment goes on a line of its own, or at a line's end with nothing after it** — a `// note` in the
  middle of a dense line hid the code after it some ten times in the sibling projects; a test looks for it. A block
  comment before code on the same line is tied to that code by Prettier: put a note on the code before as `// …` at
  that line's end. `const` scratch vectors at module level; short comments that say *why*.
- **Pure files** (js/world.js, js/fish.js, js/front.js, js/meet.js, js/awards.js) use no THREE, DOM, `Date` or
  `Math.random`: a seed is the same world everywhere and the rules can be tested without a screen. Generation draws
  from its own `seeded()` stream; a new thing drawn from a stream gets a stream of its own.
- Sim time is `T` (advances only in `step(dt)`); real time is `RT()` (audio, beat gaps). `?simclock` makes `RT()` the
  sim's (the tests).
- A cost, a duration or a threshold is never a bare number where it is used: name it where it is set.
- Original work: no real marques, logos or assets. (Fish are fish: real species' names are fine.)

## Audio
- `js/audio.js` is a **verbatim copy** of music-engine's `js/core/audio.js`. The WE spectrum format is the same and
  that file carries hard-won fixes (notably the clamps in `_estimateTempo`, without which a bad refinement gave a
  negative BPM and an endless octave-folding loop that hung the page inside WE). Fix bugs in both copies; do not
  diverge or reformat it here.
- `js/mood.js` is the only place audio becomes scene behaviour. Every parameter is `floor + (1 - floor) * music`, with
  deliberately high floors — in silence the sea still swells. Attack is fast and release slow, because water and steel
  have mass and a quick release reads as flicker.
- Beats are tagged with the band that carried them, so the scene can answer in kind.
- **Nothing is driven from zero.** If an effect reads as "a bar reacting to sound", it is wrong.

## Quality, the frame, performance (Pit Wall's machinery, by way of Earth Fleet — keep it in step with them)
- `CFG.quality`: `auto` / `low` / `high` (the property `quality`, `?q=`; kept in `fishy.quality`; a change reloads the
  page). `low`: no multisampling, pixel ratio ≤ 1.25 (2 on a telephone), 30 fps. `auto`: the card's name decides first
  (`weakGPU`: Intel UHD / HD / Iris, AMD's built-in, a telephone's → low); a card it does not know starts on high and
  is measured a minute in (`AUTOQ`): slow three windows running, and only if the card or the page itself needs the
  time, → low from then on (`fishy.autoq`, tried afresh after three days).
- `VSYNC`: the frame limit — Wallpaper Engine's own, else 60 (30 on low), `?fps=` (0: none). In a browser a whole
  number of the screen's frames when that is near the limit (165 Hz → 55), so frames stay even; in WE its limit exactly.
- `RES`: on the low preset the picture's resolution follows the frame rate (`?res=0.7` fixes it); the high one is
  always drawn whole.
- The canvas has no multisampling and no depth: the scene pass multisamples itself (`CFG.samples`, `?aa=`).
- `perfReport(60)` in the console (WE: Settings → General → "CEF devtools port", open it in Chrome): frames avg / p95 /
  max, hitches, CPU split into steps and drawing, draw calls, triangles; `perfFlags({ gputime: true })` + reload for
  the card's own time, `perfFlags({ bloom: false })` to measure without it, `perfFlags({})` back.
- Measured (2026-12-19, RTX 5080, Edge, 2560×1440, eight scenes: fair, storm, a harbour at night, the aurora, the
  glowing sea, both views): high 360–465 fps with no limit; at 60 no hitch, no frame over 24 ms, 1.5–2 ms of the
  processor a frame, the card 7–9 % busy at half its clock. Low costs the card a quarter less. No weather costs
  noticeably more than a fair day. The limiter on a 164 Hz screen: even, 55 fps; on 144 Hz it is not even (13.9 / 20.8
  ms: 60 does not go into it).
- Measured on the user's telephone (2026-12-21, Adreno 750, Chrome 159, WebGPU, `?perf=60`): low by itself, 720×1404
  (pixel ratio 2), the sea at dusk under way. At its 30: 30.1 fps, p95 33.3 ms, no hitch, 0.8 ms of simulation and 7 ms
  of drawing a frame. With no limit (`&fps=0`): 62 fps — the screen's own — p95 16.7 ms. Nothing to make lighter there.
- Measured in Wallpaper Engine itself (2026-12-21, the RTX 5080, 2560×1440, WebGPU, `perfReport(60)` through its devtools
  port): `auto` chose high and `AUTOQ` kept it (the card 4.3 ms a frame, the page 1.8, late 0.3 %); 60 fps, p95 18.3 ms,
  max 18.9, no hitch; 0.24 ms of simulation and 1.6 of drawing a frame; 58 draw calls, 181 thousand triangles, 68
  programs. The same as in Edge: Wallpaper Engine adds nothing of its own.
- Measured on the basic PC (2026-12-24, i5-13600, UHD 770, Edge, WebGPU, 1920×1080 at 100 Hz; each scene once; not in
  Wallpaper Engine, nor over a long run): `auto` chose low, the picture's resolution stayed whole. At its 30: 30.0 fps by
  day, in a storm and in a harbour at night, some 0.45 ms of simulation and 2 of drawing a frame; p95 40 ms, most likely
  the screen's (33.3 ms is no whole number of its 10 ms frames: they come by 30 and 40). With no limit 46–58 fps, the
  card 12–13 ms a frame of the 33 there are, 16 in the isometric view, the dearest of them; the bloom is 1.8 of it. On
  high 39 fps, 18.7 ms: low is the right choice.
- Targets: the user's basic PC (Intel UHD 770) — low at 30 fps; the RTX 5080 PC — high at a steady 60.

## Performance & memory invariants (the wallpaper never restarts — leaks accumulate for days)
- Never create geometry, materials or textures per spawn and drop them. Pools and `InstancedMesh`; anything removed
  for good is disposed.
- **A mesh taken out of the scene for good is told to `forget()`** (js/main.js), not only its geometry disposed: three
  keeps a record of every object it has drawn until its *material* is disposed, and ours are shared and never are. Every
  island ever passed stayed in memory, 5 MB an hour (found by a day's voyage in fast time before the release). A test
  sails one round over and over.
- Spawn rates use time accumulators, never per-frame counts (they must not scale with FPS).
- Shared scratch vectors must not be passed into a function that also writes them.
- The main loop keeps cadence with the frame limit; simulation runs in sub-steps of at most 50 ms, a stall in sight (a
  hitch, the machine asleep) is capped at 0.25 s.
- **She sails on while nobody looks** (`AWAY`, js/main.js; the user, 2026-12-20): the time a page is hidden, paused by
  Wallpaper Engine or asked for no frame is worked off, a little every second or, if the page was frozen, as it is seen
  again (an hour is half a second of work; `MOST` half an hour a pause — 4 h until the user, 2026-12-21). With the wallpaper closed nothing is counted: no time away.
  `AWAY.sail` steps only what decides where she is and what she has caught, 0.2 s at a time; **something new that has a
  say in that gets its line there** (without the crew, who clear the deck, she fished once and never again). `step(dt, true)`
  is the sea with no land and no dials, for the last `TAIL` s.
- A window of no size keeps the last good size (`resize`): a zero-size one once made every layout NaN.
- No `DynamicDrawUsage`: three sends such a buffer again in every pass (Pit Wall: megabytes a frame); `needsUpdate` is
  all it takes.

## Running & testing
- WE: "Open from File" → `project.json`.
- Browser preview: `python3 tools/serve.py` (what `.claude/launch.json` runs) → `http://localhost:8765/`, **not**
  `python -m http.server` — that one lets the browser cache `index.html`, which then keeps loading the old `?v=N`
  scripts (a fix was once "tested" against pre-fix code that way).
- URL parameters: every property by its key; `?hour=22`, `?cam=iso`, `?az=120` (the horizon view's bearing, held),
  `?camerafollow=0` (the view on the south; only where the page takes Wallpaper Engine's part, as the tests), `?zoom=`,
  `?q=low|high|auto`, `?aa=0`, `?res=0.7`, `?fps=0`, `?ts=N` (time scale), `?tm=aces|agx|neutral`, `?exp=1.2`,
  `?gl=webgl2`, `?gputime=1`, `?perf=60` (measured so many seconds and the report put on the screen, to be copied: a
  telephone has no console; `PERF.show`), `?demo` (the synthetic track under automation), `?simclock`, `?wecache`, `?autoq`,
  `?at=x,z` (where in the world she starts, metres east and south), `?wseed=N` (another world).
- **Tests** (`tests/`, Playwright Test, two projects): `webgl2` — everything, headless Chromium + SwiftShader, on
  WebGPURenderer's WebGL 2 backend; `webgpu` — `tests/webgpu.spec.js` on real WebGPU (SwiftShader through Vulkan), **what
  Wallpaper Engine draws with**: a *headed* Chromium (a headless one drops its WebGPU instance), so the suite runs under
  `xvfb-run -a`. Anything that could differ on WebGPU gets a test there.
  `powershell -ExecutionPolicy Bypass -File tools/test.ps1 [file / -g pattern / --project=webgpu]` (Docker, no local
  Node; `$env:SEED = N`); where Node is at hand (a cloud session: Playwright and its Chromium are pre-installed)
  `npm ci`, then `xvfb-run -a npx playwright test --trace off`. CI runs them on every push
  (`.github/workflows/tests.yml`). Run them after a change.
  - The harness (`tests/support/harness.js`): seeded `Math.random`, a fixed date (21 June 2026, 12:00 UTC), no
    `requestAnimationFrame` (time only advances through `wp.sim(sec)` = `step(0.05)` a tick; `wp.sim(sec, 'bass')` feeds
    a spectrum as WE would), Wallpaper Engine mode unless `{ we: false }`, storage cleared at the first load. In the
    page `__t`: `sim`, `props({ camera: 'iso' })`, `render`, `stats` (mean colour, top and bottom thirds, spread),
    `jpeg`, `buffers`; `boot({ gl: 'webgpu' })` for the WebGPU backend. A test fails if the page logged an error.
  - `tests/boot.spec.js`: both cameras draw, day and night, no shader after the start, vertex buffers, the page opened
    from the disk, properties and the address, the settings drawer, `WECACHE`, the music's floors, the frame limit.
  - `tests/sea.spec.js`: the waves of both tables (bounded, level on average, a normal is a normal), a sea a view
    (the table and the mesh change with the camera at once, the isometric one drawn from its seed), the buoy on the
    surface the
    shader draws, a moved world keeps its sea, the bass lifts the swell from its floor, foam by day in both views, no line at the horizon (the mist), the
    sun and the moon in the horizon view's frame, the moon's phase by the date, the `clouds` property, the generated
    textures the same at every start.
  - `tests/ship.spec.js`: the model (whole, the same twice, its budget; the showroom), the hull's formula, how she
    floats on either sea (on its height, her deck dry) and handles, a click's marker (isometric) / the skipper, real mouse events in both views (a move steers nothing), the
    view that follows her (late, never whipping round; the switch; a browser's always follows and its drawer has no
    switch), the compass (a course, the marker's flag, a release, the ship's colour under an order, its property), the scene moved under her (places
    kept, the picture the same), her wake in the picture, lamps, spray.
  - `tests/world.spec.js`: js/world.js run alone (no THREE, DOM, `Date`; `Math.random` throws) — one seed one sea,
    whatever order it is asked in, another seed another; the zones; the start open water with its island and light;
    buoys afloat, bergs in deep water, lights on their islands; the land drawn and the sea's map are the world's
    ground; she keeps off the land and the ice whoever steers (a course onto an island, a marker on it, the skipper
    among skerries for twenty minutes); nothing piles up over a voyage; no shader after the start whatever the world
    shows; the compass names the water; floes shoved aside; ships passing through clear water, let go when far.
  - `tests/fishing.spec.js`: js/fish.js run alone (pure; shoals by seed, place and time, each where it can live; a
    haul's make-up), the skipper's whole round by himself, an order in the middle of it, a click on the compass' fish, the net on her way over the sea
    and under a rebase, the crew on the deck and never through the gear, gulls and leaping fish (pools, floors, the
    lens), the telegraph, the gauges, the card, no shader and no geometry made by the work.
  - `tests/atlas.spec.js`: every species' row and shape, the low ones, the log (marks, a reload, nonsense in the
    storage, another world), the quest, the portraits (drawn, whole, unlike each other, no shader), the book clicked
    through in a wide and a narrow window, a legend on the deck.
  - `tests/harbour.spec.js`: js/world.js run alone (a seed's harbours, deep water, clear ways, villages: their streets,
    houses on dry ground facing a street and on none, a church in most, a tavern in each, one thing of its own, a hamlet
    and a little town),
    the skipper's whole call, the compass' anchor, orders before and during it, the full hold, the lee and a rebase, the
    lights, nothing piled up and no shader made.
  - `tests/weather.spec.js`: js/front.js run alone (no jump, each weather's share, snow, the nights), a storm's light and
    sea, the crests under storm and bass, fog and rain in both views, lightning (never soon again, sooner on a beat), the
    aurora and the glow, the beat, the property, no shader made.
  - `tests/awards.spec.js`: js/awards.js run alone (rows, gifts, every award can be earned, a look of what is open), a
    haul's marks in the log, the slip, the old lake, the yard clicked through and kept, nonsense, ornaments (budget, no
    shader), the view to her side and back, the panel in three windows.
  - `tests/sound.spec.js`: the files listed, there and credited; nothing of it in Wallpaper Engine; nothing asked for before a
    click, then the sea and a shanty the analyzer hears, a storm's after it; the bow heard at the moment it strikes,
    thunder after its flash; the engine by its revolutions, the winch only while it winds, the bell at an order; the situations; the order of the tracks; the settings kept, a copy without the files.
  - `tests/meet.spec.js`: js/meet.js run alone (odds by water, hour and weather; the ghost's hour), the rigs of
    js/world.js (the depth, the same every time, kept off), every ship let in through clear water and none running her
    down, the small boats by an island, the whale, orcas and dolphins (seen, gone, never through her), the ghost, the log's
    marks only in sight, an award, nonsense in the log; the second part: the lot's odds (the kraken in a storm, the
    balloon on a fair day), each by lot seen and noted once, the helicopter in, down and out, no shader made.
  - `tests/app.spec.js`: the manifest and its icons, named on the web (with `?app`) and not in Wallpaper Engine; the
    service worker keeps the page from the first visit (it opens offline, no music kept); the drawer's Install asks once;
    the log as a code (read back the same, nonsense none, Wallpaper Engine's property loads it once), the drawer's HER LOG.
  - `tests/away.spec.js`: an hour out of sight (hauls, never aground, afloat and the land built when seen), what is counted
    and what is not.
  - `tests/phone.spec.js`: a pixel that is not a number, a black picture, a lost device, the band of instruments upright
    and on its side.
  - `tests/webgpu.spec.js`: both cameras draw on WebGPU, **no render pipeline is made after the start** (the world
    too: islands built, the ice, the beams, ships passing; the trawl's every phase; a harbour; the harness
    counts `createRenderPipeline`), a portrait the right way up, vertex buffers.
  - `tests/repo.spec.js`: the cache-buster (all tags equal, matches "Current: `v=N`" here), the load order line above,
    the three.js version, `js/properties.js` regenerated, dropdown labels, no statement behind a comment, formatting.
  - A test's frames are waited for (`__t.render` reads a pixel back): frames drawn without waiting pile up in
    SwiftShader behind the test.
- **Review sheets**: `npx playwright test -c tools/preview.config.js [-g "hours|waves|ship|model|world|fishing|harbour|species|atlas|yard|weather|fleet|meets|wonders|cover|readme|quick"] --trace off` →
  `review/*.jpg` (the hours of the day in each camera; `waves`: both cameras quiet, zoomed in and out, and under heavy
  bass; `ship`: under way by day, dusk and night; `model`: the showroom's views; `world`: the start, an island close and
  its coast from above, the ice, the tropics, a buoy, ships passing, the lights at night (`jumpTo` places found in
  js/world.js); `fishing`: the trawl's phases, shoals, the work by night; `SHOT='?hour=19&cam=iso'` with
  `-g quick` for any one view — `PRE='HELM.leg = { x: SHIP.x + 5000, z: SHIP.z, thr: 1 };'` a line run in the page
  first, `SIMT=45` the seconds simulated before the picture). **Read the
  pictures** — a passing test says nothing about how it looks.
- Console by hand: all globals are reachable; `paused = true`, then `step(dt)` and `renderFrame()`;
  `renderer.info.render.drawCalls`, `renderer.info.memory.geometries` (must plateau over a long run).
