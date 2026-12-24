'use strict';
/* ===== Fish: where they are, and what a haul is made of =====
   **A pure file**, like js/world.js, which it asks for the depth and the warmth: no THREE, no DOM, no Date, no
   Math.random — the time is given to it (seconds), a stream of chance too.
   - **Shoals** (`near`): each cell of `CELL` m holds none, one or two, for `SPAN` s; then they are gone and others
     stand elsewhere. A shoal comes together and thins out (`k` 0 … 1), drifts some hundred metres in its time, and is
     of a kind that lives in that water at that depth. The cells' times are staggered: the sea never changes at once.
   - **A haul** (`haul`): the shoal's kind above all, and what else lives on that ground.
   `KINDS`: sixty species, agreed with the user (2026-12-20). A row is all there is of a fish — where it lives, how
   large it grows, how it looks; js/fishgen.js draws it from these numbers:
     id, name, Latin name; `z`: its page of the atlas (ZONES); `fam`: its family of shape;
     the warmth it lives in (js/world.js: −1 the ice … +1 the tropics), the depth of the water it is caught over;
     how common: c, u (uncommon), r (rare), l (a legend); kg: [usual, the largest];
     its colours: back, belly, the pattern's; the pattern; what of its shape is not its family's;
     `top`: it schools near the surface (gulls find it, it leaps).
   Who hunts alone (`lone`: sharks, rays, the rare, some more) forms no shoals: one comes up with another's haul. */
const FISH = (() => {
  const ss = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const LONE = ['shark', 'ray'],
    ALONE = ['conger', 'moray', 'barracuda', 'lumpfish', 'johndory', 'wolffish', 'triggerfish'],
    /* how often a kind is chosen among those that live in a place */
    WEIGHT = { c: 1, u: 0.3, r: 0.06, l: 0.015 };
  const K = (id, name, latin, z, fam, t, d, rare, kg, [back, belly, accent], pat, g, top) => ({
    id,
    name,
    latin,
    z,
    fam,
    t,
    d,
    rare,
    w: WEIGHT[rare],
    kg,
    back,
    belly,
    accent,
    pat,
    g,
    top: !!top,
    lone: rare === 'r' || rare === 'l' || ALONE.includes(id) || (LONE.includes(fam) && id !== 'dogfish'),
  });
  const F = {
    CELL: 1250, // m
    SPAN: 2400, // s: how long a shoal stands
    EDGE: 0.1, // of that time it gathers, and as much it thins out
    DRIFT: 320, // m it moves in its time, at most
    START_CLEAR: 700, // m round the world's start without any: the first minutes are the sea's
    MAX: 900, // kg: what the richest shoal gives a full tow
    /* the atlas' pages */
    ZONES: [
      ['cold', 'Cold waters'],
      ['mild', 'Mild waters'],
      ['warm', 'Warm waters'],
      ['deep', 'The deeps'],
      ['legend', 'Legends'],
    ],
    // (a species a row, whatever its length: it is a table)
    // prettier-ignore
    KINDS: [
      // ---- cold water
      K('cod', 'Atlantic cod', 'Gadus morhua', 'cold', 'cod', [-1, 0.15], [40, 420], 'c', [4, 45], [0x7d7a52, 0xe6e0cb, 0x5c5532], 'spots', {}),
      K('haddock', 'Haddock', 'Melanogrammus aeglefinus', 'cold', 'cod', [-0.9, 0.2], [40, 260], 'c', [1.3, 9], [0x5f6670, 0xe4e4e0, 0x23262c], 'thumb', { h: 0.22, barb: 0.4, fork: 0.35 }),
      K('saithe', 'Saithe', 'Pollachius virens', 'cold', 'cod', [-0.8, 0.2], [60, 400], 'c', [3.5, 28], [0x3c4a45, 0xcfd6d2, 0xe9efe9], 'line', { h: 0.215, barb: 0, fork: 0.6 }),
      K('polarcod', 'Polar cod', 'Boreogadus saida', 'cold', 'cod', [-1, -0.45], [20, 600], 'c', [0.05, 0.2], [0x6b6258, 0xd8d8d2, 0x8f7fa0], 'spots', { h: 0.165, barb: 0.2, fork: 0.8, eye: 0.036 }),
      K('capelin', 'Capelin', 'Mallotus villosus', 'cold', 'herring', [-1, -0.3], [20, 600], 'c', [0.03, 0.05], [0x5d7f5a, 0xd9e2e4, 0x9fb8a0], 'silver', { h: 0.135, fork: 0.7 }, 1),
      K('redfish', 'Golden redfish', 'Sebastes norvegicus', 'cold', 'perch', [-1, -0.1], [150, 600], 'c', [1, 9], [0xd8492f, 0xf1a08a, 0x8f2417], 'plain', { h: 0.34, eye: 0.05, spiny: 1 }),
      K('ghalibut', 'Greenland halibut', 'Reinhardtius hippoglossoides', 'cold', 'flat', [-1, -0.2], [200, 600], 'c', [4, 38], [0x4a4742, 0x6d6860, 0x2c2a27], 'plain', { h: 0.36, fork: 0.35 }),
      K('blueling', 'Blue ling', 'Molva dypterygia', 'cold', 'eel', [-0.8, 0.1], [250, 600], 'u', [4, 28], [0x5a6470, 0xc9ccca, 0x39424d], 'plain', { h: 0.115, barb: 1, round: 1, blunt: 0.6 }),
      K('wolffish', 'Atlantic wolffish', 'Anarhichas lupus', 'cold', 'eel', [-1, -0.1], [40, 450], 'u', [5, 22], [0x59636a, 0x9aa0a0, 0x262c33], 'bars', { h: 0.19, blunt: 0.36, round: 1, fin: 0.07 }),
      K('lumpfish', 'Lumpfish', 'Cyclopterus lumpus', 'cold', 'perch', [-0.9, 0], [20, 300], 'u', [2.5, 9], [0x5b7c86, 0xc46a4e, 0x35505a], 'knobs', { h: 0.52, w: 0.85, blunt: 0.4, hump: 1, spiny: 0, tail: 0.15 }),
      K('salmon', 'Atlantic salmon', 'Salmo salar', 'cold', 'tuna', [-0.7, 0.1], [20, 600], 'u', [5, 35], [0x4c6a7c, 0xe2e6e6, 0x1f2a33], 'specks', { h: 0.225, w: 0.6, ped: 0.07, trout: 1, square: 1 }),
      K('thorny', 'Thorny skate', 'Amblyraja radiata', 'cold', 'ray', [-1, 0], [40, 500], 'u', [3, 11], [0x7d6b52, 0xd9d2c2, 0x4f4130], 'blotch', { span: 1.02, nose: 0.12, tail: 0.45, thorns: 1 }),
      K('halibut', 'Atlantic halibut', 'Hippoglossus hippoglossus', 'cold', 'flat', [-0.9, 0], [60, 600], 'r', [40, 280], [0x5c5640, 0x8d866c, 0x36321f], 'marble', { h: 0.4, fork: 0.5 }),
      K('greenshark', 'Greenland shark', 'Somniosus microcephalus', 'cold', 'shark', [-1, -0.3], [150, 600], 'r', [400, 1000], [0x5e615c, 0x7b7d76, 0x44463f], 'marble', { h: 0.2, blunt: 0.6, d1: 0.06, d2: 0.05, hetero: 0.6 }),
      // ---- mild water
      K('herring', 'Atlantic herring', 'Clupea harengus', 'mild', 'herring', [-0.7, 0.3], [20, 600], 'c', [0.25, 0.8], [0x3f6285, 0xdfe8ee, 0x8fb2c8], 'silver', {}, 1),
      K('whiting', 'Whiting', 'Merlangius merlangus', 'mild', 'cod', [-0.3, 0.4], [20, 220], 'c', [0.4, 2.8], [0x8c8a6c, 0xeceae0, 0x2e2c28], 'line', { h: 0.2, barb: 0, pointed: 1 }),
      K('hake', 'European hake', 'Merluccius merluccius', 'mild', 'cod', [-0.15, 0.65], [70, 600], 'c', [2.4, 14], [0x6d7076, 0xdedfdd, 0x45484e], 'line', { h: 0.165, barb: 0, long: 1, pointed: 1 }),
      K('mackerel', 'Atlantic mackerel', 'Scomber scombrus', 'mild', 'tuna', [-0.3, 0.5], [20, 600], 'c', [0.6, 3], [0x2f6b6a, 0xe2ebe8, 0x10262c], 'waves', { h: 0.19, w: 0.72 }, 1),
      K('horsemack', 'Atlantic horse mackerel', 'Trachurus trachurus', 'mild', 'tuna', [-0.1, 0.7], [30, 300], 'c', [0.4, 2], [0x5f7f80, 0xdde4e0, 0x8f9f88], 'scutes', { h: 0.225, w: 0.55, eye: 0.042, long: 1 }, 1),
      K('gurnard', 'Red gurnard', 'Chelidonichthys cuculus', 'mild', 'perch', [-0.2, 0.5], [20, 250], 'c', [0.4, 2], [0xc2432f, 0xf0c3b0, 0x7e2418], 'plain', { h: 0.215, w: 0.75, hx: 0.22, wings: 0.22, steep: 1 }),
      K('plaice', 'European plaice', 'Pleuronectes platessa', 'mild', 'flat', [-0.45, 0.35], [18, 130], 'c', [0.7, 6.5], [0x7a5b36, 0x9a7a4c, 0xe0702a], 'dots', { h: 0.54 }),
      K('dogfish', 'Spiny dogfish', 'Squalus acanthias', 'mild', 'shark', [-0.6, 0.5], [20, 500], 'c', [3, 10], [0x6a6f70, 0xdcdcd4, 0xe8e8e0], 'dots', { h: 0.13, d1: 0.075, d2: 0.055, hetero: 0.7, noanal: 1 }),
      K('squid', 'European squid', 'Loligo vulgaris', 'mild', 'squid', [-0.2, 0.7], [20, 400], 'c', [0.6, 2.3], [0xc98a80, 0xf0dcd2, 0x8e3f3c], 'specks', { h: 0.17, fins: 0.5, finw: 0.2 }, 1),
      K('garfish', 'Garfish', 'Belone belone', 'mild', 'eel', [-0.2, 0.6], [18, 200], 'u', [0.4, 1.3], [0x3f7a72, 0xe4ece8, 0x2a564f], 'silver', { h: 0.065, beak: 0.16, fork: 0.7, back: 1 }, 1),
      K('seabass', 'European seabass', 'Dicentrarchus labrax', 'mild', 'perch', [-0.1, 0.6], [18, 100], 'u', [1.5, 11], [0x6a7780, 0xe6e8e4, 0x475058], 'line', { h: 0.245, two: 1, fork: 0.5 }),
      K('johndory', 'John Dory', 'Zeus faber', 'mild', 'perch', [-0.1, 0.7], [30, 400], 'u', [1.2, 8], [0xa08d5a, 0xcfc59c, 0x2b281c], 'eyespot', { h: 0.56, w: 0.22, spines: 0.3, round: 1, steep: 1 }),
      K('sole', 'Common sole', 'Solea solea', 'mild', 'flat', [-0.15, 0.6], [18, 150], 'u', [0.4, 2.6], [0x6e5a40, 0x80694c, 0x3f3322], 'marble', { h: 0.36, blunt: 0.4 }),
      K('conger', 'European conger', 'Conger conger', 'mild', 'eel', [-0.2, 0.6], [20, 400], 'u', [8, 65], [0x55585c, 0xb9b8b0, 0x2f3236], 'plain', { h: 0.085 }),
      K('thornback', 'Thornback ray', 'Raja clavata', 'mild', 'ray', [-0.2, 0.6], [18, 300], 'u', [3.5, 18], [0x8a7350, 0xe0d8c6, 0x4d3c25], 'marble', { span: 1.1, nose: 0.2, tail: 0.5, thorns: 1 }),
      K('monkfish', 'Monkfish', 'Lophius piscatorius', 'mild', 'ray', [-0.3, 0.5], [40, 600], 'u', [6, 57], [0x6d5a41, 0xd8ccb4, 0x3d3021], 'marble', { span: 0.6, nose: 0.03, tail: 0.55, thick: 2.2, lure: 1, fat: 1 }),
      K('cuttlefish', 'Common cuttlefish', 'Sepia officinalis', 'mild', 'squid', [-0.1, 0.7], [18, 150], 'u', [1, 4], [0x8a7256, 0xe2d4bc, 0x4a3826], 'bars', { h: 0.3, fins: 1, finw: 0.07, arms: 0.22 }),
      K('bluefin', 'Atlantic bluefin tuna', 'Thunnus thynnus', 'mild', 'tuna', [-0.3, 0.6], [50, 600], 'r', [200, 650], [0x1f2f4c, 0xd5dbde, 0xd9b23a], 'plain', { h: 0.29, w: 0.8, finlets: 2 }, 1),
      // ---- warm water and the tropics
      K('sardine', 'European pilchard', 'Sardina pilchardus', 'warm', 'herring', [0.1, 0.8], [20, 600], 'c', [0.08, 0.2], [0x3b6f86, 0xe4ebee, 0x20404f], 'thumb', { h: 0.19, row: 1 }, 1),
      K('anchovy', 'European anchovy', 'Engraulis encrasicolus', 'warm', 'herring', [0.15, 0.9], [18, 250], 'c', [0.02, 0.05], [0x4a7d78, 0xe6eceb, 0xd8e6ea], 'band', { h: 0.15, under: 1 }, 1),
      K('bream', 'Gilt-head bream', 'Sparus aurata', 'warm', 'perch', [0.15, 0.8], [18, 160], 'c', [0.9, 8], [0x77838a, 0xdfe3e2, 0xe0b040], 'brow', { h: 0.41, fork: 0.7, steep: 1 }),
      K('mullet', 'Red mullet', 'Mullus surmuletus', 'warm', 'perch', [0.1, 0.8], [18, 180], 'c', [0.3, 1.2], [0xc9553f, 0xf0b8a2, 0xe6b43c], 'band', { h: 0.245, two: 1, barb: 1.6, fork: 0.6, steep: 1, hx: 0.28 }),
      K('skipjack', 'Skipjack tuna', 'Katsuwonus pelamis', 'warm', 'tuna', [0.4, 1], [40, 600], 'c', [4, 30], [0x28405f, 0xdde2e4, 0x2a3440], 'bellylines', { h: 0.265, w: 0.82, finlets: 1 }, 1),
      K('mahi', 'Mahi-mahi', 'Coryphaena hippurus', 'warm', 'tuna', [0.45, 1], [30, 600], 'c', [8, 32], [0x2f9a63, 0xe3cf4a, 0x2a6fb8], 'specks', { h: 0.215, w: 0.35, hx: 0.12, blunt: 0.36, sail: 0.095, ped: 0.04 }, 1),
      K('snapper', 'Northern red snapper', 'Lutjanus campechanus', 'warm', 'perch', [0.45, 1], [18, 250], 'c', [3, 20], [0xc43a35, 0xefb0a4, 0x8d1f20], 'plain', { h: 0.37, fork: 0.35, steep: 1 }),
      K('parrotfish', 'Queen parrotfish', 'Scarus vetula', 'warm', 'perch', [0.55, 1], [18, 80], 'c', [1.2, 5], [0x2a9c9a, 0x58c08f, 0xe8785f], 'scales', { h: 0.35, blunt: 0.6, steep: 0.55, eye: 0.024, low: 1, plates: 0.02, square: 1 }),
      K('flyingfish', 'Tropical two-wing flyingfish', 'Exocoetus volitans', 'warm', 'herring', [0.45, 1], [40, 600], 'u', [0.15, 0.4], [0x2c4f80, 0xe2e8ec, 0x1d3458], 'silver', { h: 0.165, wings: 0.5, lower: 1, back: 1 }, 1),
      K('yellowfin', 'Yellowfin tuna', 'Thunnus albacares', 'warm', 'tuna', [0.4, 1], [40, 600], 'u', [32, 160], [0x233a5c, 0xd9dfe2, 0xf0c82c], 'plain', { h: 0.265, w: 0.78, finlets: 2, scythe: 1 }, 1),
      K('barracuda', 'Great barracuda', 'Sphyraena barracuda', 'warm', 'eel', [0.45, 1], [18, 200], 'u', [7, 45], [0x5f7478, 0xdde3e0, 0x2c3b40], 'sidebars', { h: 0.12, w: 0.75, fork: 0.8, two: 1, hx: 0.34, blunt: 0.92, eye: 0.016 }),
      K('triggerfish', 'Queen triggerfish', 'Balistes vetula', 'warm', 'perch', [0.5, 1], [18, 250], 'u', [1.5, 5.5], [0x7d7f4f, 0xd8a24a, 0x2f7fc4], 'facelines', { h: 0.47, w: 0.3, trigger: 1, lunate: 1 }),
      K('moray', 'Green moray', 'Gymnothorax funebris', 'warm', 'eel', [0.5, 1], [18, 80], 'u', [6, 28], [0x6f8a2e, 0x8ea24a, 0x47591b], 'plain', { h: 0.125, w: 0.55, nopec: 1, fin: 0.055, blunt: 0.6 }),
      K('blueshark', 'Blue shark', 'Prionace glauca', 'warm', 'shark', [0, 0.9], [100, 600], 'u', [45, 200], [0x2f5c94, 0xe6ebee, 0x21406a], 'plain', { h: 0.13, long: 1, d1: 0.085, pec: 0.25 }),
      K('eagleray', 'Spotted eagle ray', 'Aetobatus narinari', 'warm', 'ray', [0.5, 1], [18, 100], 'u', [40, 230], [0x2b3542, 0xeceeea, 0xf0f2f0], 'rings', { span: 1.75, nose: 0.2, tail: 1.5, wing: 1, snout: 1 }),
      K('swordfish', 'Swordfish', 'Xiphias gladius', 'warm', 'tuna', [0, 1], [150, 600], 'r', [90, 500], [0x3a3f4c, 0xb9bcbe, 0x262a34], 'plain', { h: 0.185, w: 0.8, bill: 0.32, high: 0.15, eye: 0.026 }),
      K('marlin', 'Blue marlin', 'Makaira nigricans', 'warm', 'tuna', [0.5, 1], [100, 600], 'r', [140, 700], [0x1d3a70, 0xdadfe2, 0x7fb4dc], 'bars', { h: 0.195, w: 0.6, bill: 0.2, high: 0.12, sail: 0.04 }, 1),
      K('grouper', 'Goliath grouper', 'Epinephelus itajara', 'warm', 'perch', [0.5, 1], [18, 200], 'r', [60, 350], [0x6f6446, 0xa89a70, 0x2e2918], 'spots', { h: 0.36, w: 0.72, round: 1, blunt: 0.55, pecround: 1 }),
      K('sunfish', 'Ocean sunfish', 'Mola mola', 'warm', 'perch', [0.1, 1], [60, 600], 'r', [250, 1200], [0x7c858c, 0xc9cdcc, 0x565e66], 'marble', { h: 0.68, w: 0.3, mola: 1, blunt: 0.5, eye: 0.022 }),
      K('hammerhead', 'Scalloped hammerhead', 'Sphyrna lewini', 'warm', 'shark', [0.5, 1], [30, 400], 'r', [70, 150], [0x77705f, 0xe4e1d6, 0x4f4a3e], 'plain', { h: 0.15, hammer: 0.15, d1: 0.15 }),
      // ---- the deeps
      K('grenadier', 'Roundnose grenadier', 'Coryphaenoides rupestris', 'deep', 'eel', [-0.6, 0.4], [300, 600], 'u', [0.8, 1.7], [0x6d5f58, 0x8f8078, 0x40362f], 'plain', { h: 0.175, hx: 0.15, w: 0.7, blunt: 0.42, eye: 0.04, whip: 1, high: 0.09 }),
      K('lanternfish', 'Lanternfish', 'Myctophum punctatum', 'deep', 'herring', [-0.5, 1], [300, 600], 'u', [0.01, 0.03], [0x27303e, 0x55677a, 0x8ff0ff], 'lights', { h: 0.21, eye: 0.06, blunt: 0.45 }),
      K('roughy', 'Orange roughy', 'Hoplostethus atlanticus', 'deep', 'perch', [-0.4, 0.6], [300, 600], 'u', [1.5, 6.5], [0xd24a2a, 0xe8825e, 0x8e2a16], 'plain', { h: 0.42, w: 0.42, eye: 0.05, fork: 0.7, blunt: 0.45, short: 1 }),
      K('scabbard', 'Black scabbardfish', 'Aphanopus carbo', 'deep', 'eel', [-0.1, 0.7], [250, 600], 'u', [1.6, 5], [0x23211f, 0x3d3a36, 0x8c6a3a], 'plain', { h: 0.072, w: 0.4, fork: 0.8, eye: 0.02, snout: 0.06, fin: 0.035 }),
      // ---- the legends
      K('oarfish', 'Giant oarfish', 'Regalecus glesne', 'legend', 'eel', [-0.2, 1], [300, 600], 'l', [60, 270], [0xaab6c0, 0xdfe6ea, 0xe0392c], 'specks', { h: 0.075, w: 0.3, crest: 0.16, redfin: 1, blunt: 0.4, oars: 1, nofan: 1 }),
      K('coelacanth', 'Coelacanth', 'Latimeria chalumnae', 'legend', 'perch', [0.5, 1], [120, 600], 'l', [40, 95], [0x2f4468, 0x516a8e, 0xe8ecf2], 'blotch', { h: 0.28, w: 0.62, lobes: 1, blunt: 0.6, tail: 0.24 }),
      K('frilled', 'Frilled shark', 'Chlamydoselachus anguineus', 'legend', 'shark', [-0.4, 0.6], [200, 600], 'l', [8, 20], [0x4b3a34, 0x66524a, 0x8a2f2a], 'plain', { h: 0.095, frill: 1, d1: 0, d2: 0.05, dx: 0.72, hetero: 0.35, blunt: 0.6 }),
      K('giantsquid', 'Giant squid', 'Architeuthis dux', 'legend', 'squid', [-0.7, 0.6], [300, 600], 'l', [120, 275], [0xa53c34, 0xd98d7c, 0x6d1d1c], 'marble', { h: 0.12, fins: 0.3, finw: 0.12, arms: 0.4, whips: 1 }),
    ],
    kind(id) {
      return this.KINDS.find(k => k.id === id);
    },

    /* what lives where the sea is so deep and so warm, each with its weight */
    living(depth, temp) {
      return this.KINDS.filter(k => temp >= k.t[0] && temp <= k.t[1] && depth >= k.d[0] && depth <= k.d[1]);
    },
    choose(list, r) {
      let s = 0;
      for (const k of list) s += k.w;
      s *= r;
      for (const k of list) if ((s -= k.w) <= 0) return k;
      return list[list.length - 1] || null;
    },

    memo: new Map(),
    seed: null,
    /* the shoals of a cell in its time `e`: their middles half way through it, their drift */
    cell(i, j, e) {
      if (this.seed !== WORLD.SEED || this.memo.size > 900) {
        this.memo.clear();
        this.seed = WORLD.SEED;
      }
      const key = i + ',' + j + ',' + e;
      let c = this.memo.get(key);
      if (c) return c;
      c = [];
      const r = WORLD.stream(i, j, 5000 + e),
        p = r(),
        n = p < 0.28 ? 0 : p < 0.8 ? 1 : 2;
      for (let q = 0; q < n; q++) {
        const x = (i + 0.1 + 0.8 * r()) * this.CELL,
          z = (j + 0.1 + 0.8 * r()) * this.CELL,
          a = r() * Math.PI * 2,
          l = r() * this.DRIFT,
          R = 50 + r() * 70,
          rich = 0.35 + 0.65 * r(),
          pickR = r(),
          deepR = r(),
          dR = r();
        if (Math.hypot(x, z) < this.START_CLEAR) continue;
        const g = WORLD.depth(x, z);
        // (too shoal for a net; and over the deeps there are fewer than on the banks)
        if (g < 18 || (g > 220 && deepR < 0.3)) continue;
        const k = this.choose(
          this.living(g, WORLD.temp(x, z)).filter(q => !q.lone),
          pickR
        );
        if (!k) continue;
        c.push({
          id: key + ',' + q,
          x0: x,
          z0: z,
          dx: Math.cos(a) * l,
          dz: Math.sin(a) * l,
          R,
          rich,
          kind: k,
          d: k.top ? 4 + dR * Math.min(16, g * 0.4) : g * (0.74 + 0.18 * dR),
        });
      }
      this.memo.set(key, c);
      return c;
    },
    /* the shoals within R m of (x, z) of the world at the time t (s), the nearest first: { id, x, z, R, k, d, rich,
       kind, dist } */
    near(x, z, R, t) {
      const C = this.CELL,
        m = R + this.DRIFT,
        out = [];
      for (let i = Math.floor((x - m) / C); i <= Math.floor((x + m) / C); i++)
        for (let j = Math.floor((z - m) / C); j <= Math.floor((z + m) / C); j++) {
          const u = t / this.SPAN + WORLD.hash(i, j, 77),
            e = Math.floor(u),
            f = u - e;
          for (const s of this.cell(i, j, e)) {
            const sx = s.x0 + s.dx * (f - 0.5),
              sz = s.z0 + s.dz * (f - 0.5),
              dist = Math.hypot(sx - x, sz - z);
            if (dist > R) continue;
            const k = ss(0, this.EDGE, f) * ss(1, 1 - this.EDGE, f);
            out.push({ id: s.id, x: sx, z: sz, R: s.R, k, d: s.d, rich: s.rich, kind: s.kind, dist });
          }
        }
      return out.sort((a, b) => a.dist - b.dist);
    },

    /* what comes up: `main` the shoal's kind (null: none was met), `got` 0 … 1 how much of it the net took, over such a
       ground; `rnd` a stream → { kg, rows: [{ kind, kg, n, best }] the heaviest first, top: the row of its finest fish } */
    haul({ main, rich = 0.5, got = 0, depth, temp }, rnd) {
      const rows = [],
        add = (k, kg) => {
          const n = Math.max(1, Math.round(kg / k.kg[0])),
            // (one by itself may be a small one; the best of many is better than the best of few, a record is rare)
            usual = k.kg[0] * (n === 1 ? 0.6 + 0.6 * rnd() : 1),
            best = usual + (k.kg[1] - usual) * Math.min(1, 0.12 + Math.log(1 + n) / 9) * Math.pow(rnd(), 1.6);
          rows.push({ kind: k, n, best, kg: n === 1 ? best : Math.max(kg, best) });
        };
      const here = this.living(depth, temp).filter(k => k !== main);
      if (main && got > 0.02) add(main, this.MAX * rich * got * (0.85 + 0.3 * rnd()));
      const others = Math.min(here.length, main ? 1 + Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * 2));
      for (let i = 0; i < others; i++) {
        const k = this.choose(here, rnd());
        here.splice(here.indexOf(k), 1);
        add(k, (6 + 46 * rnd() * rnd()) * (0.6 + 0.8 * got));
      }
      rows.sort((a, b) => b.kg - a.kg);
      let top = rows[0] || null;
      // the finest: the nearest to the largest of its kind — a fish to speak of before a sprat
      const fine = w => (w.best / w.kind.kg[1]) * (w.kind.kg[0] < 0.4 ? 0.4 : 1);
      for (const w of rows) if (fine(w) > fine(top)) top = w;
      return { kg: rows.reduce((s, w) => s + w.kg, 0), rows, top };
    },
  };
  return F;
})();
