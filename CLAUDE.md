# CLAUDE.md — Fishy Wallpaper (web wallpaper for Wallpaper Engine)

Context for Claude Code when working on this project.

## About the user and communication
- The owner is Vlad. **Reply in Russian.** `README.md`, the WE property labels in `project.json`,
  the browser settings drawer and all code comments are in **English**.
- The user gives visual feedback in iterations. After every visual change, render it and *look* at the
  result (see "Testing") before reporting back.
- Machine-local facts (what is installed, service addresses, measured timings) live in **`CLAUDE_ENV.md`**,
  which is git-ignored. Read it at the start of a session; it is the source of truth for *how* to run
  things here. This file is the source of truth for *what* the project is.

## What it is
A pixel-art fishing scene at a lake, rendered with three.js for Wallpaper Engine (CEF/Chromium);
also previewable in a normal browser and published on the web.

A fisherman with a rod sits in a small boat in the middle of the scene. The environment is built from
parallax layers (sky, far hills, forest, near reeds, water, foreground); water, particles, light and small
props animate procedurally.

Two inputs drive everything:
- **Time of day** from the system clock. The scene crossfades continuously through the day — light,
  sky, palette, sun/moon position, fireflies at night. No hard scene switches, everything interpolates.
- **Music** via the WE audio listener. The band split drives different parts of the world:
  | Band | Drives |
  |---|---|
  | bass | waves, water ripples, boat rocking, large slow motion |
  | mid | rod, line, float, fish movement |
  | high | fireflies, small particles, glints, sparkles |
  | beat / sharp peaks | water splashes, short light changes, discrete events |
  | overall loudness | global animation intensity |

  A **bite** mechanic sits on top: certain combinations of musical peaks make the float twitch, then
  dip under the water.

**The guiding rule: this is not an audio visualiser.** Music must quietly animate a world that already
looks right in silence. If an effect reads as "a bar reacting to sound", it is wrong — scale the
*liveliness* of something that already moves on its own, don't drive it from zero.

## Stack & layout
- Plain JS, **no build step, no npm, no ES modules**. `'use strict'` classic scripts sharing global scope.
  three.js **r149** is vendored as `js/three.min.js` (UMD — WE and `file://` dislike ES modules; newer
  three has no UMD build). Never edit it.
- Art is **generated locally with Stable Diffusion** (see `CLAUDE_ENV.md` for the endpoint) and committed
  as finished sprite sheets / layer PNGs under `assets/`. The wallpaper itself never calls SD —
  generation is an offline authoring step run through `tools/sdgen.py`.
- Layers are composited in three.js as textured planes at different depths (2.5D), not as a flat 2D canvas:
  parallax, lights and the water shader need real depth.

### Planned file layout
> Status: scaffolding. Files are added as they are written; keep this table in sync.

| File | Contents | Status |
|---|---|---|
| `index.html` | script load order, canvas, splash, settings button, WE audio listener at end of body | **done** |
| `README.md` | user-facing docs; its property table mirrors `project.json` — update both together | **done** |
| `preview.jpg` | WE / Workshop cover, 1280x720 like the sibling projects: dusk, a fire carp held up | **done** |
| `js/three.min.js` | vendored three.js r149 UMD | **done** |
| `js/assets.js` | **generated** by `tools/gen_assets.py`: every PNG as a data: URI + `FISH_DATA` — do not edit by hand | **done** |
| `js/core.js` | utils, `asset()` (bundle lookup), `CFG` defaults, day-cycle palettes, `skyBodies()` | **done** |
| `js/render.js` | band pipeline (bg, clouds, lake, boat, near reeds) stacked in pass C with sub-pixel parallax, ortho camera in RT pixel units, grade, `RENDER.resize()` | **done** |
| `js/sky.js` | procedural sky: gradient, hashed stars, sun and moon discs; `HORIZON_UV` | **done** |
| `js/clouds.js` | procedural pixel clouds (canvas textures at start-up), drifting pool in pass A | **done** |
| `js/village.js` | procedural alpine village on a meadow above the railway: three rows of houses, firs, an onion-domed church, three windmills; windows light up one by one at dusk and thin out after midnight | **done** |
| `js/train.js` | lakeside railway: an embankment at the waterline, the SD train every few minutes in its own band, lit windows, steam pool | **done** |
| `tools/farshore.py` | the far shore in two passes: the LoRA txt2img for composition, img2img without the LoRA for detail, sky painted blue to cut it | **done** |
| `tools/boatsprite.py` | the boat from SD: cut, holes closed, levelled, split along the near gunwale into `boat.png` (front) and `boat_back.png` | **done** |
| `tools/trainsprite.py` | composes `assets/sprites/train.png` + `train_lamps.png` + `train.json` from two SD pictures (engine, car): cut, shrink, couple, find the windows | **done** |
| `js/birds.js` | procedural 7x4 bird silhouettes, flocks by day and dusk, fixed pool | **done** |
| `js/layers.js` | parallax rig: `LAYER_DEFS`, fits (`coverW`/`h`/`tile`), depth → slide + haze + order | **done** |
| `js/water.js` | water shader: rtBG reflection, ripples, crests, glitter path, shoreline, splash rings, fish shadows | **done** |
| `js/fisher.js` | boat sitting in the water, the man in four poses by bite state, bending rod, line, float, the hung catch, the stern lantern | **done** |
| `js/main.js` | scene init, WE property listener, URL params, main loop | **done** |
| `js/properties.js` | **generated** from `project.json` — do not edit by hand | **done** |
| `js/settings.js` | browser-only drawer built from `WE_PROPERTIES`, + preview audio sources | **done** |
| `project.json` | WE manifest + 19 user properties | **done** |
| `js/audio.js` | `AudioAnalyzer` — copied verbatim from music-engine; `DemoSource` + `WebAudioSource` | **done** |
| `js/world.js` | audio → `swell`/`rodLife`/`sparkle`/`energy` with non-zero idle floors, tagged beats | **done** |
| `js/fx.js` | `Pool` of instanced quads; fireflies, water glints, splash droplets | **done** |
| `js/catch.js` | 50 species from `assets/fish.json`, bite state machine, log persistence | **done** |
| `js/ui.js` | paged catch-log panel (caught first, rarest first); works inside WE too, unlike `settings.js` | **done** |
| `tools/sdgen.py` | SD asset pipeline: recipe → txt2img → pixel pass → `assets/` | **done** |
| `tools/snap.py` | receiver so the page can hand a rendered frame back to disk | **done** |
| `tools/shot.py` | renders `index.html` over **file://** in headless Chromium (Docker), prints console errors | **done** |
| `tools/gen_assets.py` | regenerates `js/assets.js` from `assets/` | **done** |
| `tools/favicon.py` | draws the favicon (the float on the lake, 16x16 doubled) to `assets/favicon.png` and inlines it into `index.html` as a data: URI | **done** |
| `tools/gen_properties.py` | regenerates `js/properties.js` from `project.json` | **done** |
| `assets/recipes/*.json` | the prompt/LoRA/seed each committed asset came from (reproducibility) | **done** |
| `assets/fish.json` | **one source of truth** for species: `tools/genfish.py` generates sprites from `subject`, `js/catch.js` reads the rest | **done** |
| `tools/reedband.py` | composes a strip from several clumps (`assets/recipes/reeds_band.json`); takes another config as argv[1] | **done** |
| `tools/genfish.py` | expands `assets/fish.json` into sprites through `sdgen` | **done** |
| `tools/poses.py` | the fisherman's poses as hand-written OpenPose skeletons -> `assets/poses/fisher_sheet.png` | **done** |
| `tools/fisherposes.py` | slices the pose-controlled sheet into `fisher_<pose>.png` + joint anchors `fisher_poses.json` | **done** |

## Rules / conventions
- **After changing any JS/CSS file, bump the cache-buster** `?v=N` on every `<script>`/`<link>` in
  `index.html` — WE's CEF caches aggressively.
- **After adding or changing any asset, run `python tools/gen_assets.py`** and bump `?v=N`. The
  runtime never loads a PNG or JSON file: everything comes from the `js/assets.js` bundle as data:
  URIs, through `asset(path)`. Opened from disk (file://) Chrome makes every file its own origin, so
  texture requests and `fetch()` are refused — the wallpaper once showed only the procedural sky —
  and WebGL refuses cross-origin images even when they do load. data: URIs are not cross-origin.
  (This replaced an `ASSET_V` cache-buster for texture URLs; the bundle's own `?v=N` covers it now.)
  The bundle carries every PNG re-encoded as an indexed PNG (all assets have at most 256 colours),
  verified to decode to the same pixels: ~273 KB became ~108 KB. The files in `assets/` stay RGBA.
- **rtBG's alpha is a sky mask**, not transparency: the sky writes 0 and everything in front of it 1.
  Pass C lays the canvas-resolution clouds (rtCloud) in only where it is 0, and the water reflects
  clouds the same way. Anything new in pass A that should hide the sky must write alpha 1. Pass C
  itself must write alpha 1 — passing a mask out to the canvas turned the whole sky black, since it
  composites premultiplied even with `alpha: false`.
- **The other bands are premultiplied**: rtTrain, rtMain (lake, particles), rtBoat and rtNear are cleared to
  transparent and stacked in pass C as `c * (1 - a) + rgb`. Opaque materials write alpha 1, normal
  blending over a transparent clear yields premultiplied colour, additive light keeps alpha 0.
  **The lake is the exception** with the mirror on (`CFG.mirror`): it writes `1 - alpha` = the
  reflection's share and leaves the reflection itself to pass C, which samples the background (and,
  about the boat's own waterline, the boat band) at screen resolution. Anything in the lake shader
  that scales or mixes `col` must scale `rs` the same way, or pass C puts the reflection back wrong.
- **Parallax glides, it does not step** (`render.js` header). Each band is drawn on its own pixel grid
  and only stacked at canvas resolution: the background, the train and the boat move in whole target
  pixels and pass C slides them by the leftover fraction (`RENDER.bgShift`, `trainShift`, `boatShift`;
  the train's includes its own travel, so it glides along the shore too); the near reeds and the
  clouds are drawn at canvas resolution and take exact offsets. Inside one 270-row target the mouse
  parallax moved a whole 3-4 screen-pixel block at a time. Something new that moves with the camera
  goes in the band of its depth — never round its own position into a band that slides.
- **`ShaderMaterial` ignores `texture.repeat`** (and every other map transform). The reed band's
  "tiling" set `repeat` for months of commits while the shader stretched one clump ~7x across the
  frame. Tiling is the `uRepeat` uniform in `LAYER_FRAG` (0 = unset = no tiling, for its other users).
- **Every material on `LAYER_FRAG` passes all its uniforms** — build them through `layerUniforms()`.
  Materials sharing a shader share one GL program, and three.js does not upload a uniform the material
  leaves out: it keeps the last material's value. The boat once inherited the far shore's `uRepeat`
  on ultrawide and its stern smeared into a black bar.
- **Wind** (`WIND` in `world.js`) is the one field for everything that blows: layer `sway` (rows shift
  by whole texels, more towards the top, phase along the columns), cloud speed, a little lake roughness.
- **Translucent meshes ignore `renderOrder` against opaque ones**: three.js draws every opaque mesh
  first, then the transparent ones. Background pieces that must sit *behind* an opaque layer (clouds
  behind the far shore) have to be opaque too — fade them by colour, not alpha.
- **Never add a runtime file load** (`TextureLoader` on a path, `fetch`, `XMLHttpRequest`). The
  sibling projects never hit this because they draw everything procedurally.
- **New WE property**: add it to `project.json`, read it in `applyUserProperties` (`main.js`) into `CFG`,
  then run `python tools/gen_properties.py`. Property `order` groups it in the browser drawer.
- **Settings are reachable outside WE.** The wallpaper is also published on the web, so every WE property
  is mirrored in a settings drawer behind a single ⚙ button, stored in `localStorage`, and overridable by
  URL params. Inside WE the drawer returns early and the button is hidden — WE has its own property UI.
- **No scrolling UI.** WE passes clicks and mouse movement to the wallpaper but **not the wheel**.
  Long content gets paged click targets, never a scroll container.
- Match the existing style of the sibling projects (`carrier-wallpaper`, `music-engine`): dense one-liners,
  short comments, `const` scratch vectors at module level, IIFEs exporting to `window`.
- Sim time advances only in `step(dt)`; real time is read separately (audio arming, beat gaps).
- **Anything that changes the render-target size goes through `relayout()`** (`main.js`): window
  resize *and* the pixel-size property. Everything is laid out in RT pixels, so resizing only the
  target left every layer at its old size — the scene shrank and slid apart. New layout-owning
  modules add their `layout()` there.

## Audio
- `js/audio.js` is a **verbatim copy** of music-engine's `js/core/audio.js`. The WE spectrum format
  is the same and that file carries hard-won fixes (notably the clamps in `_estimateTempo`, without
  which a bad refinement gave a negative BPM and an endless octave-folding loop that hung the page
  inside WE). Fix bugs in both copies; do not diverge it here.
- `js/world.js` is the only place audio becomes scene behaviour. Every parameter is
  `floor + (1 - floor) * music`, with deliberately high floors — in silence the lake still swells
  and the float still plays. Attack is fast and release slow, because water and foliage have mass
  and a quick release reads as flicker.
- Beats are tagged with the band that carried them, so the scene can answer in kind: bass splashes
  out on the open water, mid splashes by the float (rod and splash read as one event), highs drive
  sparkle and never a splash.
- **Nothing is driven from zero.** If an effect reads as "a bar reacting to sound", it is wrong.

## Art direction
- **Pixel art + 2.5D.** Everything must survive being snapped to a pixel grid: no soft gradients that
  turn to mush, no 1px detail that aliases when the camera moves. **The one agreed exception is the
  lake's mirror** (the user chose the picture over the rule, 2026-10-16): it wavers at screen
  resolution and opens into trapezoids towards the viewer, see below.
- Inside a band everything moves in **whole pixels of that band's grid**, otherwise the grid shimmers;
  smooth parallax comes from sliding whole bands (see "Rules"). Textures are `NearestFilter`, no
  mipmaps for sprite layers. The boat's bob on the swell stays in whole pixels on purpose.
- Assets are pixelated for the **270-row** target. At 180 or 360 rows (the pixel-size property)
  layers are resampled by a non-integer factor, so texels come out uneven. Clean support for other
  sizes would mean pixelating each asset per size from the cached raw SD output — not done.
- **Anything lying on the lake lives on the lake plane**: splash rings and fish shadows are laid out
  in plane coordinates and squashed by `LAKE_SQ` (`water.js`) on the way to the screen, and a fish's
  heading is a direction on the water. A fish shape turned in screen space read as something
  spinning on a wall rather than swimming.
- **Slow things move smoothly too.** A train at 10 px/s stepped a whole block ten times a second, so
  it has its own band (rendered before the lake, which reflects it from there). Windmill sails have 24
  frames per quarter turn, each painted by testing pixel centres against the arms: 8 frames drawn by
  stepping along the arms turned in jerks, and the rounding made the arms wobble.
- **The village has no outlines.** The first one was a row of identical white boxes with dark outlines,
  touching, on bare forest — a toy fence. Now the shade side of each wall and the roof's eave carry
  the form, materials vary, houses stand in three rows up a meadow with trees between, and the
  meadow is what grounds it against the forest. A house painted over another clears the lamps under
  it, or back-row windows shone through front walls at night.
- **The train is an SD sprite after all.** It was drawn in code on the theory that SD at this size is
  mush — true at 7 px, but an engine and a car generated *apart* (SD cannot draw a 9:1 train in one
  picture), cut free of the rails and steam it adds, and shrunk to 10 and 8 px read better than the
  hand-placed pixels. Ask for "railroad car" and negate bus/truck/automobile, or every carriage comes
  back as a bus. The light mask is found, not drawn: car windows are the pixels clearly darker than
  the coachwork, in the one band row that has most of them (all dark pixels in the band also lit a
  seam above the windows).
- **The railway runs along the shore**, on an embankment at the waterline in front of the village.
  On the mountains it never sat in the picture: straight across the range it read as a ruler, and
  winding through tunnels and over a viaduct it still looked pasted on. The village stands on the
  rail row (`VILLAGE.layout`), so moving either means moving both.
- **Light on the water is streaks, not dots.** The glitter path was single pixels over a wide band,
  all flipping at 7 Hz together — TV static. Now it is short level streaks (longer up close), each
  twinkling on its own phase, densest in a narrow column under the body, in flat density steps. The
  crests were a smoothstep of the swell and drew soft round ovals in rows; they are short dashes in
  two flat steps. Keep both sparse: a lake covered in dashes reads as rain.
- **Composition clashes are checked against the rod tip.** The village's west mill once stood at the
  very edge of the meadow, right under the tip of his rod, and the line ran through its sails; the
  meadow now starts `M0` in. The line's slack is proportional to its length (a fixed 2-3 px over
  ~80 px read as a wire).
- **The embankment is overgrown.** A bare even stone wall the width of the frame read as a concrete
  dam; a 200 px tile with scrub hanging over the wall, and darker stones, keeps it quiet.
- **Golden hour has its own key frame (18:00).** Between noon blue and the 19:00 dusk only the clouds
  warmed up. Night clouds carry a moonlit crown (`uRim`), or they read as dark plates cut out of the
  stars.
- **The reflection is a mirror, not blocks** (after Kingdom Two Crowns): the background is still its
  own pixel art, but pass C shifts each *screen* row by a fraction of a target pixel, so it wavers
  smoothly instead of tearing in 4 px blocks, and the lake holds more of it (`0.90 - 0.32 near`). The
  boat, the man and the lantern are mirrored by pass C too, about the boat's waterline
  (`uBoatWater`); their 270-row flipped sprites only draw with the mirror off. Towards the viewer
  the mirror is magnified about the middle of the frame and stretched down (`uFan`, 0.3), so its
  texels open into trapezoids as in Two Crowns; the boat's opens about its own centre, from square at
  the waterline. At 0.55 the stern's reflection flared away from the hull. The surface detail —
  crests, glitter, rings, fish — stays on the 270-row grid: crisp pixel highlights on a smooth mirror
  is the look.
- One palette per time-of-day key frame; the day cycle interpolates between palettes, so every layer
  texture is authored **palette-neutral enough to be tinted** rather than baked for one hour.
- SD output is not pixel art by itself. `tools/sdgen.py` does the pixel pass: downscale to the target
  pixel resolution, snap to the grid, quantise to the layer palette, then export at 1:1.

## Asset generation (`tools/sdgen.py`)
The checkpoint is a **Danbooru-tagged anime SDXL** (Illustrious). That decides how prompts must be
written, and getting it wrong looks like a model problem when it is not:

- **Write tags, not prose.** `no humans, simple background, white background, full body, from side,
  centered` isolates a subject perfectly. The same request as an English sentence ("isolated on a
  plain flat white background, nothing else") is ignored — the model paints a full scene, and then
  no amount of alpha work can save it. Prose cost several wasted batches before this was found.
- **The model always composes a scene.** Asking for "a dense wall of trees filling the frame" gives
  a close-up of three trees; a distant treeline only comes out right when the prompt gives a depth
  cue the model understands (across a lake, far shore). Work with that: generate the scene it wants
  and cut the band out, rather than fighting for an isolated element.
- `no humans` does not stop it putting a *creature* in a boat — negative-prompt the animals too.
- **Cutting alpha** (SD cannot output transparency), by `pixel.alpha` in the recipe:
  - `skyline` — scenery bands. Walks each column down from the top against a sky estimate that
    follows the gradient. A flood fill is wrong here: SD skies always carry a vertical gradient, so
    a fill either stops at the first band or leaks into pale foliage.
  - `key` — isolated subjects. Global colour key against the border median, so backdrop *between*
    fins, branches and oars is cut too, which neither a flood fill nor the skyline walk can reach.
  - Both bleed subject colour outwards before the downscale, or the box filter drags backdrop into
    the edge pixels.
- Keep assets **palette-neutral**: prompting a flat overcast sky yields desaturated greys and greens
  that the day cycle can tint. Never bake a time of day into a layer.
- Every committed asset keeps its recipe in `assets/recipes/`, including the LoRA and its weight.
- **The pixel LoRA is too coarse for a big layer.** It draws in ~8 px blocks at 1024 wide; cut down to
  the far shore's height one block was 3-4 rows, so the mountains read three times coarser than the
  rest of the scene. The far shore keeps the LoRA picture for its composition and repaints it with
  img2img *without* the LoRA (`tools/farshore.py`), then the pixel pass makes it exactly its
  on-screen height (`h: 'native'` in `layers.js`: narrower screens crop it, wider ones mirror it —
  a cap that only held from 16:9 up thinned it by a non-integer factor on 16:10 and 4:3).
  `sdgen.py pick far_shore <seed>` hands over to `farshore.py`, so the LoRA-only cut never ships. Small sprites (fish, the train) are fine with the LoRA: there one block is about
  one pixel anyway.
- **Never cut a snowy peak against a white sky.** Snow and overcast white are the same colour: the
  skyline walk ran down into the snow and left slots, and smoothing the slots left a sheer cliff by
  the peak. The far shore's img2img input has its sky painted one flat blue (through the LoRA
  picture's clean cut) and is cut with a tight tolerance. The blue is only for the cut: the prompt
  still asks for overcast, muted light (and the negative no longer bans "overcast"), or the blue sky
  lit the rock cold and saturated and the day cycle could no longer tint it warm at golden hour. It is the one exception to the overcast
  rule above, and it costs a little: the rock comes back cooler and more saturated than the old
  overcast asset. The img2img pass has its own negative — inheriting the txt2img one negated the
  blue sky and the snow it asks for — and blurs the cut's bled colour, never the white sky, or the
  ridges keep a pale outline.

## The catch
- **`assets/fish.json` is the one source of truth** for species. `tools/genfish.py` builds the
  prompt from `subject`; `js/catch.js` reads `tier`, `size`, `night` at runtime. Never duplicate the
  list into JS.
- **The log is keyed by species id, never by index**, and carries a schema version, so adding
  species later cannot corrupt a collection someone spent weeks filling.
- Rarity is tuned against the bite rate, not against intuition: a bite lands about once a minute of
  music, so an 8 h session is several hundred catches. Legendary weight 0.1 puts it near one in two
  thousand — roughly "you will tell someone about it". Re-check the mix after changing bite pacing.
- A bite is earned, not metronomic: `charge` builds while the room is quiet and is spent by a strong
  peak, so bites land just after a lull breaks. Not every nibble is a fish (38 % miss), which is what
  stops it feeling scheduled.
- Generating fish is where the checkpoint fights hardest. `fish` must lead the prompt and be
  repeated, and the limb/bird families must be negated by name — without them a perch came back as a
  legged shark and a pike as a flightless bird (it read "duckbill snout" as a duck). Junk items use
  their own template, because the `fish` anchor fights them.
- Each species records the `seed` it was picked from (`tools/genfish.py --pick id:seed,...`), and may
  carry a `neg` appended to the shared negative — so the whole set regenerates exactly. The first
  full run needed four redos: pike (legs, then a crocodile from "long flat jaws"), the bone fish
  (lizard skeletons), the net (too faint to read) and the tyre — which came back as a yellow car
  every time, then as snakes and mud, and was replaced by a horseshoe.
- **The colour key cuts bellies.** The backdrop is white, and so is a fish's belly or a clock's dial:
  the global key made 45 of 50 sprites see-through in places, up to 40 % of the body. The pixel pass
  now closes every hole the subject encloses with the source's own colour (`fill_holes`), and a
  species whose holes are real — the net, the key's ring, the horseshoe's nail holes, the bone
  fish's ribs — sets `"holes": true` in `fish.json`. All sprites rebuild from the SD cache with
  `tools/genfish.py --pick` and the recorded seeds, without a single new generation.
- **Species ids are permanent once a build ships.** The tyre swap was only safe because no
  collection existed yet; after that, rename `name`, never `id`.
- The caught sprite starts loading on `hooked` (~3 s before it surfaces), and is held out in front
  of the fisherman towards the water — overhead it covered his face, and a horseshoe up there read
  as a pair of horns.

## The fisherman
- **Four pose sprites from one generation**: `sit`, `rise` (the nibble), `fight` (hooked), `show`
  (holding the catch). SD keeps one character consistent only *within* an image, so all poses are
  generated side by side and sliced. Poses are pinned with **ControlNet OpenPose** (`openpose_pre`)
  from skeletons written by hand in `tools/poses.py` — without it the model followed pose prompts
  only loosely (the raised fist kept coming out as an arm at rest).
- Because the skeletons are authored, the **joint positions are known**: `tools/fisherposes.py`
  carries them through the same scale and crop as the pixels into `POSE_DATA`. The game plants the
  feet (or, seated, the hips) and hangs the rod and the catch from the fists by anchor — nothing is
  placed by eye. Moving a joint in `poses.py` means regenerating the sheet.
- **His face must be asked for.** `grey beard, human face` gave a white mask: beard and face one pale
  blob, no skin. `visible face, weathered tan skin, eyes, nose, short grey beard` with `long beard,
  white beard, pale skin` negated draws a face — and `old man, elderly, wrinkles` must stay, or he
  comes back a young man. Some seeds also seat him on a stool or a bucket: skip those.
- Pose prompts must leave the hands empty (`fishing rod, fish, holding object` negated): the rod is
  drawn as a curve so it can bend, and the catch is a separate sprite that changes per species.
- **He sits *in* the boat.** The boat is seen a little from above (`tools/boatsprite.py`, seed 1205),
  so its thwarts and far gunwale show, and it is split along the near gunwale: `boat_back.png` (far
  side and inside) is drawn behind him, `boat.png` (near gunwale and hull) in front, hiding his legs
  below the rim. The first boat was a flat profile with no inside: SD had left the inside as white
  backdrop, the key cut it, and the stern showed the lake through its curl — `fill_holes` could not
  help, the "hole" really was backdrop. Both parts are cut at the waterline (`uCut`); the fractions
  (`gunwale`, `water`, `bench`, `keel`) are measured off the sprite and need measuring again with a
  new one. Ask for "empty boat" and negate skeleton/bones/cargo and stand/legs: "ribs" filled every
  boat with a skeleton, and the model likes to put orbs in it and stand it on legs.
- The catch hangs from the raised fist **by its head**, which needs `face` per species in
  `fish.json` (which end is the head). It was guessed from the silhouette — the taller end is the
  tail fin — and checked by eye; the guess missed 2 of 42.
- The **chest** on the forward thwart is drawn in code (`pixTex`, a dozen pixels is too small for an SD
  sprite) with a separate lid in a pivot at its far hinge. On `stow` the lid opens, the catch is
  carried over and lowered in behind the chest's front wall, and the lid shuts. The fish has its own
  shader that clips below the chest floor in world space: lowered past the waterline it otherwise
  showed in the lake under the boat, where the hull is cut away.
- **Legendary catches are lights**: `glow` (hex) per species in `fish.json`. While held, a posterised
  radial halo (four flat steps, so a light still reads as pixel art) sits around the fish, a squashed
  copy lies on the lake, and the boat, chest and man are tinted towards its colour. Faint by day,
  full at night.
- The held rod is drawn **behind** him (order 38.9 < 39): it runs between his hands, so from the side
  his near fist and body hide the grip. Over him it read as a stick laid across his arm. Its material
  must stay **opaque** — the first fix set the order on a transparent line, which three.js draws after
  every opaque mesh anyway (see "Rules"), so it still showed through his sleeve. Laid on the
  gunwale it goes back in front of the hull, and returns behind him only once it is in his hands.
- **The lantern** hangs from a pole at the stern, behind him (the pole behind the hull like he is). It
  lights from dusk with a slow flicker, never music: a halo and a column on the water in the
  legendary glow's posterised style, and a little warmth in the boat's tint. The halo colour is
  warmer than the flame because the night grade takes saturation out — a paler one read as grey fog.
- **Pose changes are carried, not swapped**: the new sprite starts with its neck where the old pose's
  was and eases home over ~0.3 s (`_ease`, `_ox/_oy`); `joint()` includes that offset so the rod and the
  catch move with the body. The rod's **grip is pinned to his fists** every frame and only its shape
  relative to the grip eases (slowly for 0.4 s after a pose change, then fast enough for the fight's
  shaking): when the whole curve chased its target, the butt trailed his hands on every pose change.
  Laid along the gunwale while the catch is shown, it travels between hands and gunwale in ~0.45 s.
- A zero-size window makes `RENDER.W` NaN, which used to poison every layout until the next resize
  (an old music-engine trap too). `RENDER.resize()` keeps the last good size instead.

## Backlog
Agreed with the user and deferred until the original plan was done (2026-10-10). Everything else
that was listed here has been done; what remains:
- **Pixel size 180/360**: assets are pixelated for 270 rows only (see "Art direction"); the user chose
  to leave it as is for now.

## Performance & memory invariants (the wallpaper never restarts — leaks accumulate for days)
- Never create geometry or textures per spawn and drop them. Particles are pools / `InstancedMesh`;
  anything removed for good must be disposed.
- Spawn rates use time accumulators, never per-frame counts (they must not scale with FPS).
- Shared scratch vectors must not be passed into a function that also writes them.
- The main loop keeps cadence with an FPS limit; simulation runs in capped sub-steps so a stall
  (WE pause, monitor sleep) does not integrate a huge `dt`.

## Soak baseline (2026-10-10, re-run after the backlog)
Three simulated hours through the whole day cycle with a catch every 40 s, splashes every 1.5 s,
the chest hover toggling and the cursor jumping for the parallax: geometries flat at 28, textures
flat at 22 (26/19 before the village, its lights and the cloud target were added). Catching all 50
species with time to decode adds exactly 50 textures (the fish sprite cache) and nothing on a second
round. A full frame is 27 draw calls, ~400 triangles. Re-run after adding anything that spawns.
Re-run 2026-10-10 after the lakeside train, the windmills and the band pipeline: geometries flat at 36,
textures 26-27 (the +1 is the fish sprite cache filling), through catches, cursor jumps, hover and a
relayout. A frame is 30 draw calls, 39 with a train out and its steam rising. With the train band
(and no depth buffers on the canvas-sized targets) geometries are flat at 33, textures at 26; the
lantern adds 5 geometries and 2 textures (38 / 28).

## Testing
See `CLAUDE_ENV.md` for what is actually installed on this machine (npm is broken here; Docker is
available; local GL is software-only). Baseline expectations:
- Browser preview: `python3 tools/serve.py` (what `.claude/launch.json` runs), **not**
  `python -m http.server` — the latter lets the browser cache `index.html`, which then keeps loading
  the old `?v=N` scripts; a fix was once "tested" against pre-fix code that way. URL params select
  hour / zoom / demo audio.
- **`tools/shot.py` after anything that touches loading** — it opens `index.html` over file:// in a
  real headless Chromium, which the in-app browser cannot do (it only snapshots local files), and
  exits 1 on console errors. Its bottom 87 rows are always flat: headless Chromium's viewport is
  shorter than the window it screenshots.
- Verify in the console — all globals are reachable: set the sim paused and drive it with `step(dt)`
  plus an explicit render, check `renderer.info.render.calls` and `renderer.info.memory.geometries`
  (must plateau during long runs).
- WE itself: "Open from File" → `project.json`.
