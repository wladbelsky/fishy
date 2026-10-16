# Fishy — pixel-art lake for Wallpaper Engine

A fisherman in a rowboat on a quiet lake, in pixel art. The scene follows your PC clock through the
whole day, and the music playing on your PC quietly animates the world around him. Now and then
something bites — one of fifty fish, from perch to things that should not live in a lake — and the
chest on the boat keeps a log of everything he has landed.

![preview](preview.jpg)

## Install

From source: in Wallpaper Engine choose **Open Wallpaper → Open from File** and pick `project.json`,
or copy the folder into `...\Steam\steamapps\common\wallpaper_engine\projects\myprojects\`.

- Music reaction needs audio recording enabled in the WE settings (on by default).
- The catch log and the mouse parallax need mouse input enabled in WE. WE does not pass the mouse
  wheel to wallpapers, so the log is paged rather than scrolled.

## Day and night

The time of day comes from your PC clock (or a fixed hour, or a fast cycle — see the properties). Sky,
light, water and every layer move continuously between ten palettes round the clock; there are no
hard scene switches. The sun and the moon each follow their own arc, so at dawn and dusk both can be
in the sky. Stars come out at night, the lantern on the boat's stern is lit, fireflies drift over the shore, birds cross the sky by day and
clouds drift across it at all hours. A village with three windmills stands on the far shore, and every few
minutes a steam train with passenger cars runs along the water's edge in front of it; after dark its
windows are lit. Moving the mouse shifts the layers against each other: the reeds
in front move most, the far shore hardly at all.

## Music

This is not an audio visualiser. Everything already moves in silence; music decides how *lively* the
world is, never whether it moves at all.

| Part of the sound | What it moves |
|---|---|
| Bass | the swell, the boat rocking, splash rings out on the open water |
| Mids | the float and the rod, the fish under the surface |
| Highs | fireflies, glints on the water |
| Beats | splashes and droplets — by the float on a mid-range beat, out on the lake on a bass one |
| Loudness | how strongly all of the above respond |

Every reaction has a resting level it never drops below, so a quiet track only calms the scene down.
"How much music moves the world" scales the whole effect, down to none at all.

## Fishing

A bite builds while the room is quiet and is set off by a strong beat, so it tends to come just as a
lull breaks — and a fish shadow drifts to the float beforehand. The fisherman half rises on the nibble;
not every nibble is a fish. When one is hooked he stands and fights it with the rod bent, holds the
catch up, and puts it in the chest.

Fifty species in five tiers:

| Tier | Share of catches | |
|---|---|---|
| Common | ~64 % | perch, roach, crucian carp, bream… |
| Uncommon | ~22 % | pike, zander, wels catfish, eel… |
| Junk | ~11 % | an old boot, a message bottle, a rusty horseshoe… |
| Rare | ~3 % | brown trout, sturgeon, taimen… |
| Legendary | ~1 in 2000 | fish that are not from this lake — they glow, and at night they light up the boat |

Night fish really do bite at night, and the bigger fish come up more when the music is loud.

**Catch log**: click the boat — the chest lid lifts when you hover it. It lists every species with how many you caught, your record size and
the date of the first one; species you have not caught yet show as silhouettes. The log is kept in the
wallpaper's local storage — in WE that storage is per monitor and is wiped in screensaver mode.

## Properties

| Property | Key | Default |
|---|---|---|
| Time of day | `timemode` | PC system clock |
| Fixed hour | `fixedhour` | 18 (0–24) |
| Minutes per full day | `cycleminutes` | 20 (1–120) |
| Pixel size | `pixelheight` | Classic 16-bit (480x270) |
| Audio sensitivity, % | `audiosensitivity` | 100 (20–300) |
| How much music moves the world, % | `audioreactivity` | 100 (0–200) |
| Fish bite | `bite` | on |
| Bite frequency | `bitefrequency` | 5 (1–10) |
| Catch log (click the chest on the boat) | `showcatchlog` | on |
| Remember the catch between sessions | `savecatch` | on |
| Fireflies at night | `fireflies` | 100 (0–200) |
| Clouds | `clouds` | 100 (0–200) |
| Birds | `birds` | on |
| Lakeside train | `train` | on |
| Water reflections | `reflections` | on |
| Mirror-smooth reflections | `mirror` | on |
| Mouse parallax, % | `parallax` | 100 (0–200) |
| FPS limit | `fpslimit` | 30 (15–60) |

The scheme colour is WE's own UI accent and does not change the scene.

## Browser preview

Open `index.html` directly from disk — no server needed (all art is bundled into `js/assets.js`). The
**⚙** button in the corner (browser only, hidden inside WE) mirrors every property above and keeps
them in the browser's local storage; it also lets you feed the scene a synthetic track, an audio file
or the microphone. URL parameters override settings, e.g. `index.html?hour=22&pixelheight=180`.

## For developers

Plain JavaScript and three.js r149, no build step. The art is generated offline with a local Stable
Diffusion through `tools/sdgen.py` and its recipes in `assets/recipes/`; the fisherman's poses are
pinned with ControlNet OpenPose (`tools/poses.py`, `tools/fisherposes.py`) and the fish come from
`assets/fish.json` via `tools/genfish.py`. After changing any asset run `python tools/gen_assets.py`;
after changing `project.json` run `python tools/gen_properties.py`. Architecture, conventions and the
pitfalls already found are in `CLAUDE.md`.
