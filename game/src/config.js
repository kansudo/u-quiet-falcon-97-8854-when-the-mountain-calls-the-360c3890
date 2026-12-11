// Every tuning number, name and data table in one place. The game is data-driven: the
// regions, gear, enemies and quests below are tables the generator reads, so a seed picks a
// different mountain from the same tables instead of a hand-built level.

/** Map size in character cells; regions are a 3x3 grid of 18x10 blocks. */
export const MAP_W = 54;
export const MAP_H = 30;
export const REGION_W = 18;
export const REGION_H = 10;

/** Logical canvas size; the renderer scales it to the window. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const PLAYER_MAX_HP = 12;
export const PLAYER_BASE_DMG = 3;

export const REGIONS = [
  { name: 'Foxtail Meadow', terrain: 'meadow', blurb: 'Grass, foxgloves, the trailhead cairn.' },
  { name: 'Broken Stair', terrain: 'stairs', blurb: 'Cracked steps climb between boulders.' },
  { name: "Hermit's Shelf", terrain: 'shelf', blurb: 'A hermit keeps a fire here. He knows the pass.' },
  { name: 'Wolfwood', terrain: 'woods', blurb: 'Pines crowd the trail. Something moves.' },
  { name: 'The Dark Hollow', terrain: 'cave', blurb: 'A cave mouth swallows the light.' },
  { name: 'Cursed Shrine', terrain: 'shrine', blurb: 'Old stones hum. The air tastes of iron.' },
  { name: 'Icefall Steps', terrain: 'ice', blurb: 'Blue ice over black rock. Mind your feet.' },
  { name: 'Snowfield', terrain: 'snow', blurb: 'White to the horizon. The wind erases tracks.' },
  { name: 'The Summit Shrine', terrain: 'summit', blurb: 'Prayer flags snap in the thin air.' },
];

/** Terrain glyphs: what the map shows, what it costs, what it needs. */
export const TERRAIN = {
  floor: { glyph: '.', color: '#8b93a3', walk: true },
  grass: { glyph: ',', color: '#6da86a', walk: true },
  tree: { glyph: 'T', color: '#4d8a4a', walk: false },
  rock: { glyph: '^', color: '#9a938a', walk: false },
  boulder: { glyph: 'O', color: '#7d7468', walk: false },
  wall: { glyph: '#', color: '#5a6272', walk: false },
  water: { glyph: '~', color: '#4f8fc7', walk: false },
  snow: { glyph: '*', color: '#cfd8e3', walk: true, slow: true },
  ice: { glyph: '=', color: '#8fd3e8', walk: true, slippery: true },
  cave: { glyph: ' ', color: '#3a3f4a', walk: true, dark: true },
  chasm: { glyph: '≈', color: '#3d6b8e', walk: false, needs: 'rope' },
  shrine: { glyph: '†', color: '#c9a227', walk: true, cursed: true },
  rubble: { glyph: '%', color: '#8a7a63', walk: false },
  path: { glyph: ',', color: '#a08c5a', walk: true },
  stairs: { glyph: '>', color: '#b0a58a', walk: true },
};

/** Gear: every item in the pass, its map letter, what it opens and what it does. */
export const GEAR = {
  rope: { name: 'Rope', glyph: 'R', color: '#e0a458', desc: 'Cross chasms' },
  lantern: { name: 'Lantern', glyph: 'L', color: '#f2c94c', desc: 'Enter the dark hollow' },
  crampons: { name: 'Crampons', glyph: 'C', color: '#8fd3e8', desc: 'No slipping on ice' },
  herbs: { name: 'Herb Pouch', glyph: 'H', color: '#6da86a', desc: 'Lure beasts, heal 3 (3 uses)' },
  ward: { name: 'Ward Charm', glyph: 'W', color: '#b48ce8', desc: 'Safe at cursed shrines' },
  pickaxe: { name: 'Pickaxe', glyph: 'P', color: '#d8d3c3', desc: 'Clear rockfall rubble' },
  snowshoes: { name: 'Snowshoes', glyph: 'S', color: '#cfd8e3', desc: 'Walk snow at full speed' },
  bell: { name: 'Bell', glyph: 'B', color: '#f2d06b', desc: 'Drive out the beast' },
  blade: { name: 'Trail Blade', glyph: 'T', color: '#e5534b', desc: '+1 damage in a fight' },
};
export const GEAR_KEYS = Object.keys(GEAR);

/** Enemies: glyph, hit points, damage, chase radius, behaviour and the choice they force. */
export const ENEMIES = {
  crow: { name: 'Crow', glyph: 'c', color: '#3a3f4a', hp: 2, dmg: 1, chase: 4, move: 'wander', note: 'Pecks and flees' },
  bat: { name: 'Cave Bat', glyph: 'v', color: '#8a7a9a', hp: 2, dmg: 1, chase: 4, move: 'wander', note: 'Flits in the dark' },
  goat: { name: 'Wild Goat', glyph: 'g', color: '#c9b48a', hp: 3, dmg: 1, chase: 4, move: 'guard', note: 'Charges if cornered' },
  wolf: { name: 'Grey Wolf', glyph: 'w', color: '#9aa3b0', hp: 4, dmg: 1, chase: 5, move: 'chase', note: 'Prowls the narrow passes' },
  sprite: { name: 'Ice Sprite', glyph: 'i', color: '#8fd3e8', hp: 4, dmg: 2, chase: 5, move: 'chase', note: 'Freezes the unwary' },
  bandit: { name: 'Pass Bandit', glyph: 'b', color: '#d8a03c', hp: 5, dmg: 2, chase: 5, move: 'guard', note: 'Demands tribute' },
  wraith: { name: 'Shrine Wraith', glyph: 'W', color: '#b48ce8', hp: 6, dmg: 2, chase: 5, move: 'chase', note: 'Bound to the curse' },
  troll: { name: 'Rock Troll', glyph: 'T', color: '#8a7a63', hp: 8, dmg: 2, chase: 4, move: 'guard', note: 'Blocks the narrow way' },
  beast: { name: 'The Beast', glyph: 'B', color: '#e5534b', hp: 12, dmg: 3, chase: 6, move: 'chase', note: 'Fight it, or ring the bell' },
};
export const ENEMY_KEYS = Object.keys(ENEMIES);

/** The three quests a seed can set. Each names its goal, its region and the gear it needs. */
export const QUESTS = {
  relic: {
    name: 'Recover the Relic',
    goal: 'Take the Sun Relic from the Dark Hollow (Region 5) — bring a lantern — then return to the trailhead.',
    targetRegion: 5,
    needsGear: 'lantern',
    targetGlyph: '♦',
    targetName: 'Sun Relic',
  },
  curse: {
    name: 'Break the Curse',
    goal: 'Shatter the 3 curse-stones (Regions 4, 6, 8) with the Ward Charm, then return.',
    targetRegion: 6,
    needsGear: 'ward',
    targetGlyph: '◊',
    targetName: 'Curse-stone',
  },
  beast: {
    name: 'Drive Out the Beast',
    goal: 'Drive the Beast from the Summit Shrine with the Bell, then return.',
    targetRegion: 9,
    needsGear: 'bell',
    targetGlyph: 'B',
    targetName: 'The Beast',
  },
};
export const QUEST_KEYS = Object.keys(QUESTS);

/** Rumours carved on stones: some true, some false. The hermit always tells the truth. */
export const RUMOURS = [
  { text: 'The relic sleeps in the Summit Shrine, Region 9.', trueFor: null },
  { text: 'The Beast fears fire, not bells.', trueFor: null },
  { text: 'The curse-stones crumble to any blade.', trueFor: null },
  { text: 'Snowshoes are useless — the snow is shallow.', trueFor: null },
  { text: 'The relic sleeps in the Dark Hollow, Region 5.', trueFor: 'relic' },
  { text: 'A bell will send the Beast back down the pass.', trueFor: 'beast' },
  { text: 'Only a Ward Charm stills the curse-stones.', trueFor: 'curse' },
  { text: 'The Hollow is pitch dark — bring a lantern.', trueFor: 'relic' },
];

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#161a23',
  panelEdge: '#2c3444',
  text: '#e8e4d8',
  muted: '#8b93a3',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#6da86a',
  blue: '#4f8fc7',
  purple: '#b48ce8',
  player: '#ffd75e',
  title: '#f2c94c',
};

export const FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
export const BEST_KEY = 'mountain-calls.best';
