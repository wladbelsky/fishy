'use strict';
/* ===== Awards, and what they unlock =====
   **Pure**: no THREE, no DOM, no clock, no Math.random. It is given the ship's log (js/log.js, `LOG.d`) and says what of
   the list has been earned, how far the rest have come, and which paints and ornaments that opens.
   - `LIST`: a row an award — what it is called, what it is for (`how`), a number to reach (`of`) and where the log has it
     (`get`), its medal's picture and metal (`tier`: 1 bronze, 2 silver, 3 gold). `hidden`: not told until it is earned.
   - `PAINT`: the colours of the four parts of her that are painted (`PARTS`); `EXTRAS`: what she can carry; each is there
     from the start or `by` an award. Her name is the user's
     (`called`: how it is painted).
   A new award, paint or ornament is a row (an ornament also wants its mesh: js/rig.js). An id is in people's logs: it is
   never changed, nor given to something else. */
/* what of a kind the log has met (an older log has no such field) */
const met = (d, id) => (d.met && d.met[id]) || 0;
/* s she has sailed, the page in sight, in a feast's days */
const fest = (d, id) => (d.fest && d.fest[id]) || 0;
const AWARDS = {
  LIST: [
    { id: 'haul1', name: 'First haul', how: 'Bring up a haul', of: 1, get: d => d.hauls, pic: 'net', tier: 1 },
    { id: 'haul25', name: 'Steady hands', how: 'Bring up 25 hauls', of: 25, get: d => d.hauls, pic: 'net', tier: 1 },
    { id: 'haul100', name: 'Old salt', how: 'Bring up 100 hauls', of: 100, get: d => d.hauls, pic: 'net', tier: 2 },
    {
      id: 'haul500',
      name: 'Master of the trawl',
      how: 'Bring up 500 hauls',
      of: 500,
      get: d => d.hauls,
      pic: 'net',
      tier: 3,
    },
    { id: 'big', name: 'A full cod end', how: 'One haul of 700 kg', of: 700, get: d => d.big, pic: 'scales', tier: 2 },
    {
      id: 'land1',
      name: 'Home is the sailor',
      how: 'Land a catch at a harbour',
      of: 1,
      get: d => d.landings,
      pic: 'anchor',
      tier: 1,
    },
    {
      id: 'land50',
      name: 'Heavy scales',
      how: 'Land 50 tonnes in all',
      of: 50,
      get: d => d.landed / 1000,
      pic: 'scales',
      tier: 2,
    },
    {
      id: 'land250',
      name: 'The village eats',
      how: 'Land 250 tonnes in all',
      of: 250,
      get: d => d.landed / 1000,
      pic: 'scales',
      tier: 3,
    },
    {
      id: 'port3',
      name: 'Three harbours',
      how: 'Land at 3 different harbours',
      of: 3,
      get: d => AWARDS.count(d.ports),
      pic: 'anchor',
      tier: 1,
    },
    {
      id: 'port10',
      name: 'Known along the coast',
      how: 'Land at 10 different harbours',
      of: 10,
      get: d => AWARDS.count(d.ports),
      pic: 'anchor',
      tier: 3,
    },
    {
      id: 'kind10',
      name: 'Curious',
      how: 'Find 10 species',
      of: 10,
      get: d => AWARDS.count(d.kinds),
      pic: 'book',
      tier: 1,
    },
    {
      id: 'kind20',
      name: 'Naturalist',
      how: 'Find 20 species',
      of: 20,
      get: d => AWARDS.count(d.kinds),
      pic: 'book',
      tier: 1,
    },
    {
      id: 'kind40',
      name: 'Walking atlas',
      how: 'Find 40 species',
      of: 40,
      get: d => AWARDS.count(d.kinds),
      pic: 'book',
      tier: 2,
    },
    {
      id: 'kind60',
      name: 'The whole book',
      how: 'Find every species',
      of: 60,
      get: d => AWARDS.count(d.kinds),
      pic: 'book',
      tier: 3,
    },
    {
      id: 'arctic',
      name: 'Ice on the rail',
      how: 'A haul in Arctic waters',
      of: 1,
      get: d => d.waters['Arctic waters'],
      pic: 'snow',
      tier: 2,
    },
    {
      id: 'tropic',
      name: 'Warm hands',
      how: 'A haul in tropical waters',
      of: 1,
      get: d => d.waters['Tropical waters'],
      pic: 'sun',
      tier: 2,
    },
    {
      id: 'waters',
      name: 'All five waters',
      how: 'A haul in every water, Arctic to tropical',
      of: 5,
      get: d => AWARDS.count(d.waters),
      pic: 'compass',
      tier: 3,
    },
    {
      id: 'rare',
      name: 'Not seen every day',
      how: 'Catch a rare fish',
      of: 1,
      get: d => AWARDS.rare(d, 'r'),
      pic: 'fish',
      tier: 1,
    },
    {
      id: 'legend',
      name: 'They won’t believe it',
      how: 'Catch a legend',
      of: 1,
      get: d => AWARDS.rare(d, 'l'),
      pic: 'star',
      tier: 2,
    },
    {
      id: 'legends',
      name: 'Four true stories',
      how: 'Catch all four legends',
      of: 4,
      get: d => AWARDS.rare(d, 'l'),
      pic: 'star',
      tier: 3,
    },
    {
      id: 'giant',
      name: 'The one that stayed',
      how: 'A single fish of 150 kg',
      of: 150,
      get: d => Object.values(d.kinds).reduce((m, q) => Math.max(m, q.best), 0),
      pic: 'fish',
      tier: 2,
    },
    { id: 'night', name: 'Night shift', how: '10 hauls in the dark', of: 10, get: d => d.nights, pic: 'moon', tier: 1 },
    {
      id: 'dawn',
      name: 'Before breakfast',
      how: '5 hauls at sunrise',
      of: 5,
      get: d => d.dawns,
      pic: 'sun',
      tier: 1,
    },
    {
      id: 'moon',
      name: 'By the full moon',
      how: 'A haul at night under a full moon',
      of: 1,
      get: d => d.moons,
      pic: 'moon',
      tier: 2,
    },
    {
      id: 'deep',
      name: 'Over the deep',
      how: 'A haul where it is 500 m deep',
      of: 500,
      get: d => d.deep,
      pic: 'deep',
      tier: 2,
    },
    {
      id: 'mile100',
      name: 'A hundred miles',
      how: 'Sail 100 nautical miles',
      of: 100,
      get: d => d.sailed / AWARDS.MILE,
      pic: 'compass',
      tier: 1,
    },
    {
      id: 'mile1000',
      name: 'A thousand miles',
      how: 'Sail 1000 nautical miles',
      of: 1000,
      get: d => d.sailed / AWARDS.MILE,
      pic: 'compass',
      tier: 3,
    },
    {
      id: 'storm',
      name: 'Ridden out',
      how: 'Be at sea in a storm',
      of: 180,
      get: d => d.stormy,
      pic: 'bolt',
      tier: 2,
    },
    // (the user, 2026-12-21: what opens the searchlight)
    {
      id: 'nightstorm',
      name: 'Dark and stormy',
      how: 'Ride out a storm at night',
      of: 180,
      get: d => d.nightstorm,
      pic: 'beam',
      tier: 3,
    },
    {
      id: 'aurora',
      name: 'Under the lights',
      how: 'See the aurora over a cold sea',
      of: 60,
      get: d => d.aurora,
      pic: 'lights',
      tier: 2,
    },
    {
      id: 'glow',
      name: 'The sea was lit',
      how: 'Sail a warm sea that glows at night',
      of: 60,
      get: d => d.glow,
      pic: 'wave',
      tier: 2,
    },
    // what is met at sea (js/meet.js; the log notes it only with somebody to see it)
    {
      id: 'dolphins',
      name: 'Good company',
      how: 'Have dolphins at her bow',
      of: 1,
      get: d => met(d, 'dolphins'),
      pic: 'dolphin',
      tier: 1,
    },
    {
      id: 'whale',
      name: 'There she blows',
      how: 'Meet a whale',
      of: 1,
      get: d => met(d, 'whale'),
      pic: 'whale',
      tier: 2,
    },
    {
      id: 'orcas',
      name: 'Black and white',
      how: 'Meet a pod of orcas',
      of: 1,
      get: d => met(d, 'orcas'),
      pic: 'fin',
      tier: 2,
    },
    { id: 'rig', name: 'Black gold', how: 'Sail past an oil rig', of: 1, get: d => met(d, 'rig'), pic: 'rig', tier: 1 },
    {
      id: 'ghost',
      name: 'The Flying Dutchman',
      how: 'Meet a ship with no one aboard',
      of: 1,
      get: d => met(d, 'ghost'),
      pic: 'ghost',
      tier: 3,
    },
    // (a nod to the user's own Carrier Strike Group wallpaper)
    {
      id: 'carrier',
      name: 'Strike group',
      how: 'Meet a carrier and her escorts',
      of: 1,
      get: d => met(d, 'carrier'),
      pic: 'jet',
      tier: 2,
    },
    // (stage 14: what is met far off in a storm, very seldom; not told until it is)
    {
      id: 'kraken',
      name: 'Here be monsters',
      how: 'See what lives in the storm',
      of: 1,
      get: d => met(d, 'kraken'),
      pic: 'kraken',
      tier: 3,
      hidden: true,
    },
    // the feasts (the user, 2026-12-21): ten minutes at sea in their days (`FESTS`)
    {
      id: 'xmas',
      name: 'Christmas at sea',
      how: 'Sail between 25 December and 10 January',
      of: 600,
      get: d => fest(d, 'xmas'),
      pic: 'tree',
      tier: 2,
      fest: true,
    },
    {
      id: 'halloween',
      name: 'Hallowe’en',
      how: 'Sail between 25 October and 2 November',
      of: 600,
      get: d => fest(d, 'halloween'),
      pic: 'pumpkin',
      tier: 2,
      fest: true,
    },
    {
      id: 'valentine',
      name: 'Sweetheart',
      how: 'Sail between 10 and 16 February',
      of: 600,
      get: d => fest(d, 'valentine'),
      pic: 'heart',
      tier: 2,
      fest: true,
    },
    /* (as the man in a rowing boat did, on the lake this wallpaper was before; the engine's order is held far longer than
       that — `HELM.COURSE_HOLD` — and a little less is asked) */
    {
      id: 'lake',
      name: 'The old lake',
      how: 'Stop the engine and just enjoy the view',
      of: 580,
      get: d => d.still,
      pic: 'boat',
      tier: 3,
      hidden: true,
    },
  ],
  MILE: 1852, // m

  PARTS: [
    ['hull', 'Hull'],
    ['house', 'House'],
    ['trim', 'Trim'],
    ['band', 'Funnel band'],
  ],
  PAINT: {
    hull: [
      { id: 'red', name: 'Signal red', c: 0xb23a2c },
      { id: 'blue', name: 'Harbour blue', c: 0x27609a },
      { id: 'green', name: 'Bottle green', c: 0x1f5a3c },
      { id: 'black', name: 'Coal black', c: 0x1d1f23, by: 'haul25' },
      { id: 'orange', name: 'Buoy orange', c: 0xd9611f, by: 'port3' },
      { id: 'white', name: 'Arctic white', c: 0xdfe7ea, by: 'arctic' },
      { id: 'turquoise', name: 'Lagoon', c: 0x1b9c9a, by: 'tropic' },
      { id: 'grey', name: 'Morning mist', c: 0x7c8890, by: 'dawn' },
      { id: 'violet', name: 'Moonlit violet', c: 0x574788, by: 'moon' },
      { id: 'abyss', name: 'Abyss', c: 0x0f2a3c, by: 'deep' },
      { id: 'mackerel', name: 'Mackerel', c: 0x3b7280, by: 'kind20' },
      { id: 'gold', name: 'Old gold', c: 0xb98a2c, by: 'legends' },
      { id: 'storm', name: 'Storm', c: 0x3a4550, by: 'storm' },
      { id: 'aurora', name: 'Aurora', c: 0x2fa877, by: 'aurora' },
      { id: 'glow', name: 'Sea fire', c: 0x2b8fd6, by: 'glow' },
      // (with its white patches: js/rig.js)
      { id: 'orca', name: 'Orca', c: 0x131519, by: 'orcas' },
      { id: 'haze', name: 'Haze grey', c: 0x666c6f, by: 'carrier' },
    ],
    house: [
      { id: 'white', name: 'White', c: 0xe9e5d8 },
      { id: 'cream', name: 'Cream', c: 0xe9d9ae },
      { id: 'sky', name: 'Sky', c: 0xa9cbe2, by: 'land1' },
      { id: 'mint', name: 'Mint', c: 0xafd6bf, by: 'kind10' },
      { id: 'lemon', name: 'Lemon', c: 0xeccd62, by: 'land50' },
      { id: 'shrimp', name: 'Shrimp', c: 0xe6a48c, by: 'rare' },
      { id: 'slate', name: 'Slate', c: 0x5a6873, by: 'night' },
      // (it was `teak`, a brown the user did not like, 2026-12-21: that id is not used again; who wore it is in white)
      { id: 'lavender', name: 'Lavender', c: 0xc7bce0, by: 'haul100' },
      { id: 'rig', name: 'Rig orange', c: 0xe06a24, by: 'rig' },
    ],
    trim: [
      { id: 'yellow', name: 'Yellow', c: 0xe0a526 },
      { id: 'white', name: 'White', c: 0xeeebe0 },
      { id: 'red', name: 'Red', c: 0xbe3526, by: 'haul1' },
      { id: 'black', name: 'Black', c: 0x222428, by: 'haul25' },
      { id: 'sea', name: 'Sea green', c: 0x2f9a78, by: 'waters' },
      { id: 'copper', name: 'Copper', c: 0xb9683a, by: 'giant' },
      { id: 'rose', name: 'Rose', c: 0xd27a90, by: 'mile100' },
      { id: 'brass', name: 'Brass', c: 0xd9b65c, by: 'port10' },
    ],
    band: [
      { id: 'blue', name: 'Blue', c: 0x1f4e79 },
      { id: 'red', name: 'Red', c: 0xb5342a },
      { id: 'green', name: 'Green', c: 0x2a7048, by: 'land1' },
      { id: 'black', name: 'Black', c: 0x1e2024, by: 'big' },
      { id: 'white', name: 'White', c: 0xeeebe0, by: 'kind10' },
      { id: 'orange', name: 'Orange', c: 0xe0702a, by: 'mile100' },
      { id: 'violet', name: 'Violet', c: 0x6a55a0, by: 'legend' },
      { id: 'gold', name: 'Gold', c: 0xd6a935, by: 'kind60' },
    ],
  },
  EXTRAS: [
    { id: 'cat', name: 'Ship’s cat', by: 'land1' },
    { id: 'eyes', name: 'Painted eyes', by: 'kind20' },
    { id: 'lights', name: 'String of lights', by: 'night' },
    { id: 'garden', name: 'Geraniums', by: 'kind40' },
    { id: 'flags', name: 'Bunting', by: 'haul500' },
    { id: 'dolphin', name: 'Brass dolphin', by: 'land250' },
    { id: 'wheel', name: 'Captain’s wheel', by: 'mile1000' },
    { id: 'boat', name: 'The old rowing boat', by: 'lake' },
    { id: 'leaper', name: 'Painted dolphin', by: 'dolphins' },
    { id: 'flukes', name: 'Whale’s tail', by: 'whale' },
    { id: 'lantern', name: 'Ghost’s lantern', by: 'ghost' },
    { id: 'bz', name: 'Bravo Zulu', by: 'carrier' },
    { id: 'tree', name: 'Christmas tree', by: 'xmas' },
    { id: 'garland', name: 'Garland', by: 'xmas' },
    { id: 'pumpkin', name: 'Jack-o’-lanterns', by: 'halloween' },
    { id: 'heart', name: 'Heart balloon', by: 'valentine' },
    { id: 'kraken', name: 'Painted kraken', by: 'kraken' },
    { id: 'searchlight', name: 'Searchlight', by: 'nightstorm' },
  ],
  /* the feasts' days, by the calendar of the PC she runs on: [month, day] from, to (over a new year too) */
  FESTS: [
    { id: 'xmas', from: [12, 25], to: [1, 10] },
    { id: 'halloween', from: [10, 25], to: [11, 2] },
    { id: 'valentine', from: [2, 10], to: [2, 16] },
  ],
  /* the feast of a day (month 1–12), or null */
  fest(m, day) {
    const k = m * 100 + day;
    for (const f of this.FESTS) {
      const a = f.from[0] * 100 + f.from[1],
        b = f.to[0] * 100 + f.to[1];
      if (a <= b ? k >= a && k <= b : k >= a || k <= b) return f.id;
    }
    return null;
  },
  NAME: 'FISHY', // what she is called until the user names her (the property `shipname`)
  NAME_MAX: 18, // letters

  count: o => Object.keys(o || {}).length,
  rare: (d, r) => FISH.KINDS.filter(k => k.rare === r && d.kinds[k.id]).length,
  row(id) {
    return this.LIST.find(a => a.id === id) || null;
  },
  /* how far one has come: a number, never more than what it takes */
  far(a, d) {
    const v = Number(a.get(d)) || 0;
    return Math.max(0, Math.min(a.of, v));
  },
  /* the awards the log has come to and not yet been given */
  due(d) {
    return this.LIST.filter(a => !d.awards[a.id] && this.far(a, d) >= a.of);
  },
  /* may this paint or ornament be used? */
  open: (it, d) => !it.by || !!d.awards[it.by],
  /* what an award opens: [{ part, it }] */
  gifts(id) {
    const out = [];
    for (const [part] of this.PARTS) for (const it of this.PAINT[part]) if (it.by === id) out.push({ part, it });
    for (const it of this.EXTRAS) if (it.by === id) out.push({ part: 'extra', it });
    return out;
  },
  /* a look that may be worn: what is unknown or not earned gives way to what she had from the start */
  look(o, d) {
    const l = { extras: [] },
      from = o || {};
    for (const [part] of this.PARTS) {
      const it = this.PAINT[part].find(q => q.id === from[part]);
      l[part] = it && this.open(it, d) ? it.id : this.PAINT[part][0].id;
    }
    if (Array.isArray(from.extras))
      for (const it of this.EXTRAS) if (from.extras.includes(it.id) && this.open(it, d)) l.extras.push(it.id);
    return l;
  },
  colour(part, id) {
    return (this.PAINT[part].find(q => q.id === id) || this.PAINT[part][0]).c;
  },
  /* a name as it is painted: in capitals, one line, no longer than there is room for (cut by letters, not by halves
     of one: an emoji at the end was painted as a broken sign) */
  called(s) {
    return Array.from(
      String(s || '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
    )
      .slice(0, this.NAME_MAX)
      .join('');
  },
};
