# Fishy — a trawler at sea, for Wallpaper Engine

A live wallpaper: a trawler at work on an endless sea, drawn in procedural 3D. The scene follows your PC clock through
the whole day, and the music playing on your PC quietly animates the world around her.

![The trawler at dusk, her lights on](preview.gif)

**[Get it on the Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3860411189)** for Wallpaper
Engine, or **[watch it in a browser](https://wladbelsky.github.io/fishy/)** — nothing to install.

- **She fishes by herself**: finds a shoal, shoots her trawl, tows it, hauls it, and lands the catch in a harbour. After a
  few hauls the skipper goes looking for other waters.
- **Or you take the helm**, with the compass or a marker on the water. Leave it alone, and the skipper sails her.
- **An endless sea**: ice to the north, turquoise shallows to the south, islands with lighthouses and villages, ships
  passing on the horizon.
- **The weather comes and goes**, with storms, fog and snow, an aurora on some nights in the north and a glowing sea on
  some in the south.
- **A collection, not a game to manage**: an atlas of sixty species, 42 awards that open paints and ornaments for her.
- **Music moves the world, it does not draw it.** Everything already moves in silence; music decides how lively it is.
- **In a browser she has a sound of her own**: the sea, the weather, gulls, and shanties without words.

<p>
  <img src="docs/day.jpg" width="49%" alt="Under way off an island with a lighthouse, by day">
  <img src="docs/haul.jpg" width="49%" alt="The cod end coming up in the evening, gulls round her">
  <img src="docs/harbour.jpg" width="49%" alt="Alongside a village pier at night, the crane landing the catch">
  <img src="docs/underway.jpg" width="49%" alt="Under way at sea, in the view from above">
  <img src="docs/storm.jpg" width="49%" alt="A storm at dusk, rain and lightning">
  <img src="docs/aurora.jpg" width="49%" alt="An aurora over a cold sea, her searchlight sweeping the water">
</p>

(Until December 2026 Fishy was a pixel-art fisherman on a lake. He is in the repository's history.)

## Install

From the Workshop: open [its page](https://steamcommunity.com/sharedfiles/filedetails/?id=3860411189) and press
**Subscribe**; Wallpaper Engine downloads it and puts it among your wallpapers.

From source: in Wallpaper Engine choose **Open Wallpaper → Open from File** and pick `project.json`, or copy the folder
into `...\Steam\steamapps\common\wallpaper_engine\projects\myprojects\`.

- Music reaction needs audio recording enabled in the WE settings (on by default).
- Steering needs mouse input enabled in WE.

In a browser: open [wladbelsky.github.io/fishy](https://wladbelsky.github.io/fishy/), or
serve the folder yourself (`python3 tools/serve.py`) and open `http://localhost:8765/`. The ⚙ button mirrors every
Wallpaper Engine property; any of them can also be given in the address (`?camera=iso&hour=22`). The site installs as an
app (the browser's own Install, or the drawer's) and opens without the network once it has been seen (the music is not kept).

**Moving her log** (the atlas, the awards, the paint, where she is) between a browser, a phone and Wallpaper Engine:
**Save code** at the foot of the awards copies it as one line; put it in on the other — in a browser the drawer's
*Her log*, in Wallpaper Engine the property *Save code*. The other's log is then replaced by it (the one replaced is
kept aside in that browser's storage).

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
| Save code | a code copied by *Save code* elsewhere: her log here is replaced by it, once. In a browser: the drawer's *Her log* |
| Graphics quality | *Auto* picks by the graphics card (and measures one it does not know), *Low* (30 fps, lighter picture), *High* |
| Bloom | a glow round what is brighter than white |

The frame rate is Wallpaper Engine's own limit (Settings → Performance).

## Steering

- **The isometric view: a click on the sea** drops a marker buoy: she sails to it and takes it up.
- **A click on the compass, in either view,** sets a course. The compass is the view seen from above — its top is where the camera
  looks — so a click to the right of its middle sends her to the right of the picture. A click on the little ship in
  its middle hands her back to the skipper: it is amber while she is under your order, ivory when she is his.
- **A click on the little fish on the compass** sends her to the nearest shoal, to fish it.
- **A click on the little anchor on the compass** sends her to the nearest harbour.
- **The engine telegraph** beside the compass is the throttle: click an order from STOP to FULL, or drag its lever. She
  keeps to it for half an hour whoever steers; a click on its hub gives the engine back to the skipper.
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

Most islands have a village with a pier, each of its own size: a street along the shore, the road up from the pier to a
square and its church, streets above it, the houses in rows facing them — timber ones with porches and dormers in the
north, white ones under tiles or with flat roofs, shutters and awnings in the south. A tavern and a shop, gardens,
washing on the line, firewood, a net loft and boats drawn up on the beach, racks of drying fish in the north and a market
in the south; smoke from the chimneys, the windows and street lamps lit in the evening. And each
has something of its own: a windmill, a cannery's chimney, a wireless mast or a boatyard. When her hold is nearly full the skipper makes for the nearest. From the sea buoy on a pilot brings
her in between the marks and alongside; a crane lifts the catch out of the hold, and the tally goes up on a slate. Then
she puts to sea again. An order given meanwhile is carried out once she is out.

## At sea

Now and then she has company, by the water she is in, the hour and the weather: a humpback that blows, shows its back and
goes down with its flukes in the air (and once in a while leaps clear out), orcas in cold water, dolphins riding her bow in
warm, a ferry with rows of lights, a container ship, a tug with its barge, an icebreaker in the ice, yachts, small boats at
work off the islands, a tall ship now and then, a lifeboat putting out in a storm, and once in a long while a carrier
group on the horizon — a nod to its sibling, the Carrier Strike Group wallpaper. Oil rigs stand where the water is right,
their flares burning day and night. And deep in the night or in a thick fog, very seldom, a ship that is not there.
And more besides: seals and walrus hauled out on the floes, sharks' fins astern while the catch is on her deck, jellyfish
glowing round her on a warm night, a helicopter flying out to a rig, a hot-air balloon on a fair day, a shooting star, a
lost container drifting, a submarine that comes up and goes down again — and, in a storm, very seldom, something very
large far off.
Some of them are worth an award: a painted dolphin on her bows, a whale's tail on her funnel, an orca's black and white,
and for the carrier group the signal flags Bravo Zulu, “well done”.

## Sound

In a browser only: in Wallpaper Engine the music is your own. It begins with your first click on the page, since browsers
allow none before it. The shanties, the sea and her machinery (the engine, the winch and the bell) each have a switch and a volume at
the top of the ⚙ drawer.

- **The sea, the weather and the gulls** come from what is on the screen. The water runs along her side by her speed, and
  you hear her bow when it strikes a wave. Her engine hums as hard as it works, and falls silent when you ring it to stop;
  the winch runs while the net goes out or comes in. Her bell answers when you give her a course, and lower when you hand her back; the telegraph rings as you move its lever. Thunder follows its lightning, the gulls cry from where they fly, and there is
  surf by the coasts.
- **The shanties** go by what is happening: morning, day, evening, night, fog, a storm, a haul, a harbour. Between two of
  them there is only the sea. They stir the waves as any music does.
- Your own audio file (⚙, at the bottom) takes the shanties' place.

## On a phone

The instruments are a band along the top: a small compass and the telegraph's orders in a row. If the picture stays
black, the page tries another way of drawing by itself.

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

There are 42 awards: for hauls and landings, for species, for the ice and the tropics, for nights, dawns and a full
moon, for storms (and one by night: a searchlight that sweeps the sea), for miles sailed, for what she has met at sea, and for being at sea on a feast — Christmas and the
new year (25 December to 10 January: a tree on her gantry and a garland round the wheelhouse), Hallowe'en (25 October
to 2 November: jack-o'-lanterns) and St Valentine's (10 to 16 February: a heart balloon), by the calendar of your PC. They open paints for her hull, house, trim and funnel, and things to carry: a ship's cat, a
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

## Credits

The browser's sounds (`assets/audio/`; the list is `tracks.js`) are cut, levelled, filtered and mixed out of these
recordings:

- The sea, the storm, the bow and part of the water along her side: "Oceanwavescrushing" by Luftrum
  ([Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Oceanwavescrushing.ogg)),
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Changes made: looped, slowed down, filtered, single waves cut
  out, synthesized wind and hull added. `sea`, `storm`, `bow` and `hull` stay under CC BY 3.0.
- The surf, the colony by the ice (South Marble Island, recorded by H. Lentfer), a thunder and a stream: the US National
  Park Service, public domain.
- The engine: "H.C. Ørsted engine running" and "Seffle boat engine"; the winch: "Hoist" — all three by Work With Sounds /
  Torsten Nilsson — and "Crane" by Work With Sounds / Technical Museum of Slovenia, Dušan Oblak
  ([Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Audio_files_from_Work_With_Sounds)),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes made: cut, slowed down, filtered, driven, mixed, looped; the winch's
  whine and its pawl are synthesized.
- The rain and the other thunder: "Rain on a veranda and thunder" and "Rain thunder steps" by ezwa, public domain.
- The gulls: XC707075 by Sonothèque ADVL (xeno-canto), CC0; "Gulls above the street at dawn" by earthcalling, public
  domain.
- The shanties were made for this wallpaper with [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT).

three.js is MIT (`js/three.LICENSE.txt`).

## Licence

Copyright (c) 2026 wladbelsky. [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0)
(`LICENSE.md`): free to use, change and share for any noncommercial purpose; any commercial use needs the author's
permission. The parts by others keep their own licences (above). Versions published before the sound was added stay under
the GPL, version 3.
