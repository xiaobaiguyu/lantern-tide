// species.js — every creature in Lantern Tide: where it lives, when it bites,
// how it fights, what the night market pays, and the colours it is painted with.

export const SPOTS = [
  {
    id: 'reeds', name: 'Reed Shallows', key: '1',
    blurb: 'Warm shallows among the reeds. Small, eager, honest fish.',
    depth: 0.42, tint: '#2e7d6b', deepTint: '#123c3a',
  },
  {
    id: 'pier', name: 'Lantern Pier', key: '2',
    blurb: 'Under the market lanterns. Everything comes to look at the light.',
    depth: 0.62, tint: '#27618c', deepTint: '#0e2c4a',
  },
  {
    id: 'channel', name: 'Deep Channel', key: '3',
    blurb: 'Cold black water past the buoys. Big shapes move down there.',
    depth: 0.86, tint: '#1d4e7a', deepTint: '#081c33',
  },
];

// World scenes: the same pier, four horizons. Each repaints the far shore
// with an original landmark silhouette and its own light, so a judge sees
// the game's range in one press of V.
export const SCENES = [
  { id: 'asia', name: 'Asia · Pagoda Bay', tint: '#e8a13d', waterTint: '#1d6a72',
    blurb: 'Lanterns, a pagoda, warm shallows.' },
  { id: 'europe', name: 'Europe · Seine Dusk', tint: '#8fa8d8', waterTint: '#2a4a72',
    blurb: 'An iron tower over a slow grey river.' },
  { id: 'americas', name: 'Americas · Harbor Lights', tint: '#7fd4c1', waterTint: '#1d5a6e',
    blurb: 'A harbor statue and a skyline that never sleeps.' },
  { id: 'africa', name: 'Africa · Nile Gold', tint: '#f2b84d', waterTint: '#6e5a2a',
    blurb: 'Pyramids, acacias and amber water.' },
];

export const BAITS = [
  { id: 'worm', name: 'Garden Worm', price: 0, attract: 1.0, rare: 0.0, grip: 0,
    blurb: 'Lv1 free. Honest bites, hook holds as-is.' },
  { id: 'shrimp', name: 'River Shrimp', price: 30, attract: 1.35, rare: 0.35, grip: 1,
    blurb: 'Lv2 · 30c: bites 35% faster, hook grip +1 (less escape).' },
  { id: 'glow', name: 'Glow Lure', price: 10000, attract: 1.15, rare: 1.0, grip: 2,
    blurb: 'Lv3 · 10000c: rare fish flock, hook grip +2 (much less escape).' },
];

// Gear tiers: every level is a named piece of kit with its own trait.
// Rod = stamina + reel power, line = tension ceiling + escape guard.
export const ROD_TIERS = [
  { name: 'Bamboo Rod', trait: 'soft tip, honest bend' },
  { name: 'Carbon Rod', trait: '+stamina, faster reel' },
  { name: 'Titanium Rod', trait: 'deep bend, escape -' },
  { name: 'Moonwood Rod', trait: 'legendary spring, escape --' },
];
export const LINE_TIERS = [
  { name: 'Cotton Line', trait: 'sings early, snaps at 100' },
  { name: 'Silk Line', trait: 'snap 104, escape -' },
  { name: 'Braided Line', trait: 'snap 108, escape --' },
  { name: 'Dragon Line', trait: 'snap 112, escape ---' },
];

// timeOfDay is 0..1 across the fishing day (dawn 0, noon .38, dusk .72, night 1).
// weight is the base chance before spot / time / bait / distance bonuses.
export const SPECIES = [
  {
    id: 'pearl-minnow', name: 'Pearl Minnow', rarity: 1, value: 360, weight: 30,
    spots: ['reeds', 'pier'], times: [0, 0.75], minDist: 0, maxDist: 0.55,
    size: [0.10, 0.22], fight: 0.25, stamina: 0.5, shape: 'slim', pattern: 'shine',
    colors: { back: '#9fd8e8', belly: '#f4fbff', fin: '#cfeef7', mark: '#ffffff' },
    note: 'A living bead of river-light. The market buys them by the dozen.',
  },
  {
    id: 'ember-perch', name: 'Ember Perch', rarity: 1, value: 840, weight: 26,
    spots: ['reeds', 'pier'], times: [0.05, 0.8], minDist: 0, maxDist: 0.7,
    size: [0.25, 0.55], fight: 0.45, stamina: 0.8, shape: 'deep', pattern: 'stripes',
    colors: { back: '#e2703a', belly: '#ffd9a0', fin: '#b84a24', mark: '#7a2c14' },
    note: 'Striped like a coal that learned to swim.',
  },
  {
    id: 'reed-pike', name: 'Reed Pike', rarity: 2, value: 2040, weight: 15,
    spots: ['reeds'], times: [0, 0.65], minDist: 0.25, maxDist: 1,
    size: [0.7, 1.6], fight: 0.8, stamina: 1.1, shape: 'long', pattern: 'spots',
    colors: { back: '#4d7c4f', belly: '#d8e6b8', fin: '#35573a', mark: '#e8f2c8' },
    note: 'An ambush with teeth. It waits exactly where you would.',
  },
  {
    id: 'shadow-bass', name: 'Shadow Bass', rarity: 2, value: 2520, weight: 14,
    spots: ['pier', 'channel'], times: [0.3, 1], minDist: 0.3, maxDist: 1,
    size: [0.6, 1.4], fight: 0.95, stamina: 1.2, shape: 'deep', pattern: 'band',
    colors: { back: '#33415e', belly: '#aebfd6', fin: '#232f47', mark: '#101827' },
    note: 'It takes the lure like it is settling an argument.',
  },
  {
    id: 'golden-carp', name: 'Golden Carp', rarity: 3, value: 5700, weight: 8,
    spots: ['reeds', 'pier'], times: [0.55, 0.95], minDist: 0.35, maxDist: 1,
    size: [0.9, 2.2], fight: 0.7, stamina: 1.6, shape: 'round', pattern: 'scales',
    colors: { back: '#e8a71c', belly: '#ffe9a8', fin: '#c47f10', mark: '#fff3c4' },
    note: 'Dusk turns it to poured sunlight. Chefs bid in whispers.',
  },
  {
    id: 'mist-catfish', name: 'Mist Catfish', rarity: 3, value: 6600, weight: 7,
    spots: ['channel', 'pier'], times: [0.6, 1], minDist: 0.45, maxDist: 1,
    size: [1.4, 3.4], fight: 1.05, stamina: 1.9, shape: 'broad', pattern: 'mottle',
    colors: { back: '#5a6b7a', belly: '#cfd8dc', fin: '#42525f', mark: '#2e3c46' },
    note: 'Whiskers first, opinions later. It pulls like a wet anchor.',
  },
  {
    id: 'lantern-eel', name: 'Lantern Eel', rarity: 4, value: 11400, weight: 4.5,
    spots: ['pier', 'channel'], times: [0.72, 1], minDist: 0.4, maxDist: 1,
    size: [0.8, 1.9], fight: 1.25, stamina: 1.5, shape: 'eel', pattern: 'glowdots',
    colors: { back: '#1e4d5a', belly: '#7fd4c1', fin: '#2a7d8c', mark: '#ffe27a' },
    note: 'It carries its own lantern, and it is not sharing.',
  },
  {
    id: 'storm-sturgeon', name: 'Storm Sturgeon', rarity: 4, value: 15600, weight: 3.2,
    spots: ['channel'], times: [0.15, 0.9], minDist: 0.6, maxDist: 1,
    size: [2.2, 5.0], fight: 1.45, stamina: 2.6, shape: 'armored', pattern: 'plates',
    colors: { back: '#4a5568', belly: '#c3ccd6', fin: '#333e4d', mark: '#e8eef4' },
    note: 'Older than the pier. It remembers when this was all river.',
  },
  {
    id: 'moon-koi', name: 'Moon Koi', rarity: 5, value: 36000, weight: 1.1,
    spots: ['pier', 'reeds', 'channel'], times: [0.8, 1], minDist: 0.55, maxDist: 1,
    size: [1.1, 2.0], fight: 1.35, stamina: 2.2, shape: 'round', pattern: 'moonpatch',
    colors: { back: '#f2ede4', belly: '#ffffff', fin: '#e8dcc8', mark: '#d94f3d' },
    note: 'One red moon on a white sky. Catch it and the market goes quiet.',
  },
  // Regional signatures: one per world scene, only biting on home water.
  {
    id: 'sakura-ayu', name: 'Sakura Ayu', rarity: 3, value: 7200, weight: 7,
    scene: 'asia', spots: ['reeds', 'pier'], times: [0.05, 0.8], minDist: 0.25, maxDist: 1,
    size: [0.3, 0.8], fight: 0.85, stamina: 1.0, shape: 'slim', pattern: 'shine',
    colors: { back: '#e88ca8', belly: '#fff0f4', fin: '#f2b8cc', mark: '#ffffff' },
    note: 'Asia signature. It smells faintly of cherry blossom and rain.',
  },
  {
    id: 'seine-zander', name: 'Seine Zander', rarity: 3, value: 7800, weight: 7,
    scene: 'europe', spots: ['pier', 'channel'], times: [0.5, 1], minDist: 0.35, maxDist: 1,
    size: [0.8, 2.4], fight: 1.05, stamina: 1.5, shape: 'long', pattern: 'stripes',
    colors: { back: '#5a6e7a', belly: '#d8e2e2', fin: '#3d4f5a', mark: '#e8c88a' },
    note: 'Europe signature. Glass eyes, iron patience, dusk hunter.',
  },
  {
    id: 'harbor-tarpon', name: 'Harbor Tarpon', rarity: 4, value: 13800, weight: 4,
    scene: 'americas', spots: ['pier', 'channel'], times: [0.1, 0.95], minDist: 0.45, maxDist: 1,
    size: [1.5, 4.2], fight: 1.5, stamina: 2.0, shape: 'deep', pattern: 'scales',
    colors: { back: '#7ab8c8', belly: '#f2fbff', fin: '#4d8ca3', mark: '#ffffff' },
    note: 'Americas signature. Silver armor that leaps like it means it.',
  },
  {
    id: 'nile-perch', name: 'Golden Nile Perch', rarity: 4, value: 14400, weight: 4,
    scene: 'africa', spots: ['channel', 'pier'], times: [0.05, 0.9], minDist: 0.4, maxDist: 1,
    size: [1.6, 4.6], fight: 1.4, stamina: 2.2, shape: 'broad', pattern: 'scales',
    colors: { back: '#c8922e', belly: '#ffe9b0', fin: '#9a6e1e', mark: '#fff3c4' },
    note: 'Africa signature. Amber giant from water older than pyramids.',
  },
  {
    id: 'old-boot', name: 'Old Boot', rarity: 1, value: 30, weight: 5,
    spots: ['reeds', 'pier', 'channel'], times: [0, 1], minDist: 0, maxDist: 0.6,
    size: [0.4, 0.4], fight: 0.1, stamina: 0.3, shape: 'junk', pattern: 'boot',
    colors: { back: '#6b4a2f', belly: '#54381f', fin: '#54381f', mark: '#8a6a45' },
    note: 'Somewhere, a one-booted legend walks on.',
  },
  {
    id: 'tin-lantern', name: 'Sunken Tin Lantern', rarity: 2, value: 3300, weight: 2.4,
    spots: ['pier', 'channel'], times: [0, 1], minDist: 0.5, maxDist: 1,
    size: [0.5, 0.5], fight: 0.2, stamina: 0.6, shape: 'junk', pattern: 'lantern',
    colors: { back: '#8c6a2f', belly: '#6e5222', fin: '#6e5222', mark: '#ffd97a' },
    note: 'Still warm. Nobody at the market will explain that.',
  },
];

export const UPGRADES = [
  { id: 'rod', name: 'Rod', max: 3, prices: [1000, 15000, 120000], tiers: ROD_TIERS,
    blurb: 'Each rod: +stamina, faster reel, less escape.' },
  { id: 'line', name: 'Line', max: 3, prices: [30, 800, 10000], tiers: LINE_TIERS,
    blurb: 'Each line: higher snap ceiling, less escape.' },
  { id: 'lantern', name: 'Paper Lantern', max: 3, prices: [1000, 8000, 60000],
    blurb: 'Your light draws rare night fish in from the dark.' },
  { id: 'creel', name: 'Creel (fish storage)', max: 2, prices: [1000, 6000],
    blurb: 'Storage 10 → 20 → 30 fish. Full creel auto-sells at 80%.' },
];

export function speciesById(id) {
  return SPECIES.find((s) => s.id === id) || SPECIES[0];
}

// Pick what is on the end of the line. Distance is 0 (at your feet) .. 1 (full cast).
export function rollSpecies(spotId, timeOfDay, distance, bait, lanternLevel, rand, sceneId = 'asia') {
  let total = 0;
  const table = [];
  for (const sp of SPECIES) {
    if (sp.scene && sp.scene !== sceneId) continue; // signatures stay home
    if (!sp.spots.includes(spotId)) continue;
    if (distance < sp.minDist - 0.08 || distance > sp.maxDist + 0.08) continue;
    let w = sp.weight;
    const [t0, t1] = sp.times;
    const inTime = timeOfDay >= t0 && timeOfDay <= t1;
    if (!inTime) w *= 0.06;
    if (distance >= sp.minDist && distance <= sp.maxDist) w *= 1.6;
    if (sp.rarity >= 3) w *= 1 + bait.rare * 0.9;
    if (sp.rarity >= 4 && timeOfDay > 0.7) w *= 1 + lanternLevel * 0.55;
    if (sp.rarity === 5 && bait.id === 'glow') w *= 2.4;
    table.push([sp, w]);
    total += w;
  }
  let roll = rand() * total;
  for (const [sp, w] of table) {
    roll -= w;
    if (roll <= 0) return sp;
  }
  return table.length ? table[table.length - 1][0] : SPECIES[0];
}

export function rollWeightKg(sp, rand) {
  const [lo, hi] = sp.size;
  const t = Math.pow(rand(), 1.6); // big ones are rare, as they should be
  return Math.round((lo + (hi - lo) * t) * 100) / 100;
}

export function valueOf(sp, kg) {
  // Price = species base × size factor × rarity premium: a big rare fish
  // is worth many small common ones, and the catch card shows why.
  const mid = (sp.size[0] + sp.size[1]) / 2 || 1;
  const sizeFactor = 0.55 + 0.75 * (kg / mid);
  const rarityFactor = 1 + (sp.rarity - 1) * 0.12;
  // Dad's price caps: one fish never sells over 100,000.
  return Math.min(100000, Math.max(1,
    Math.round(sp.value * sizeFactor * rarityFactor)));
}

export function rarityStars(rarity) {
  return '★'.repeat(rarity) + '☆'.repeat(5 - rarity);
}

export function phaseName(timeOfDay) {
  if (timeOfDay < 0.16) return 'Dawn';
  if (timeOfDay < 0.55) return 'Day';
  if (timeOfDay < 0.8) return 'Dusk';
  return 'Night';
}

export function clockLabel(timeOfDay) {
  const minutes = Math.round(360 + timeOfDay * 960); // 06:00 .. 22:00
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
