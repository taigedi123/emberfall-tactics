// Emberfall Tactics — classes, terrain and the three campaign maps.
// Everything the rules need to know about a unit or a tile lives here, so
// board.js, ai.js and render.js all read the same numbers.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 72;

// Terrain: move cost to enter, defence (hit-chance penalty for attackers
// shooting into it), and the words the preview panel uses to explain itself.
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, defence: 0,  blocksSight: false, passable: true },
  'r': { name: 'Old road',   cost: 1, defence: 0,  blocksSight: false, passable: true },
  'f': { name: 'Pinewood',   cost: 2, defence: 20, blocksSight: true,  passable: true },
  'h': { name: 'High ground',cost: 2, defence: 10, blocksSight: false, passable: true, high: true },
  'F': { name: 'Watch fort', cost: 1, defence: 25, blocksSight: false, passable: true, heals: 4 },
  'w': { name: 'River',      cost: 99, defence: 0, blocksSight: false, passable: false },
  'm': { name: 'Cinder rock',cost: 99, defence: 0, blocksSight: true,  passable: false },
};

// Unit classes. range is [min, max] in Manhattan tiles. Every class has one
// signature ability (key 1) plus the shared Attack / Wait actions.
export const CLASSES = {
  knight: { name: 'Knight', hp: 30, atk: 9,  def: 4, move: 4, range: [1, 1], speed: 6,
            colour: '#4f8fe8', dark: '#2b4f86', blurb: 'Armoured anchor. Holds the line.',
            ability: { id: 'guard', name: 'Shield Wall', desc: 'Guard: take half damage until next round. Adjacent allies share it.' } },
  lancer: { name: 'Lancer', hp: 24, atk: 8,  def: 2, move: 6, range: [1, 1], speed: 9,
            colour: '#e8b64f', dark: '#8a6524', blurb: 'Fast rider. Hits harder after a long charge.',
            ability: { id: 'charge', name: 'Ember Charge', desc: 'Strike an adjacent foe: +1 damage per tile moved this turn.' } },
  archer: { name: 'Archer', hp: 20, atk: 8,  def: 1, move: 4, range: [2, 3], speed: 8,
            colour: '#58c98a', dark: '#2c6e4a', blurb: 'Long bow. Deadly from high ground, helpless up close.',
            ability: { id: 'volley', name: 'Sky Volley', desc: 'Rain arrows on a 3x3 area at range 2-4. Half damage, never misses.' } },
  mage:   { name: 'Pyromancer', hp: 18, atk: 10, def: 0, move: 4, range: [1, 2], speed: 7,
            colour: '#e86a4f', dark: '#8a3a28', blurb: 'Glass cannon. Sets the field alight.',
            ability: { id: 'nova', name: 'Ember Nova', desc: 'Blast a tile at range 1-3: full damage to it and half to neighbours, and Burn.' } },
  cleric: { name: 'Cleric', hp: 21, atk: 6,  def: 2, move: 4, range: [1, 2], speed: 7,
            colour: '#f2e6c9', dark: '#9a8a5f', blurb: 'Keeps the company standing.',
            ability: { id: 'mend', name: 'Mend', desc: 'Restore 12 HP to an ally within 3 tiles (or yourself).' } },
  brute:  { name: 'Ash Brute', hp: 34, atk: 10, def: 3, move: 3, range: [1, 1], speed: 4,
            colour: '#b04a5a', dark: '#5e2430', blurb: 'Slow, huge, angry.' },
  skirm:  { name: 'Cinder Skirmisher', hp: 20, atk: 8, def: 1, move: 6, range: [1, 1], speed: 10,
            colour: '#c96a3a', dark: '#6e3a1e', blurb: 'Darts in, cuts, darts out.' },
  hexer:  { name: 'Hexer', hp: 18, atk: 9, def: 0, move: 4, range: [1, 3], speed: 7,
            colour: '#9a5fd0', dark: '#52307a', blurb: 'Curses from the back rank.' },
  wraith: { name: 'Ember Wraith', hp: 16, atk: 9, def: 0, move: 5, range: [1, 1], speed: 11,
            colour: '#7fd4d8', dark: '#3a6e72', blurb: 'Drifts over rivers. Fragile, terrifying.' },
  warlord:{ name: 'Warlord Vex', hp: 46, atk: 12, def: 5, move: 4, range: [1, 1], speed: 6,
            colour: '#d83a4a', dark: '#6e1a24', blurb: 'The ash crown himself. Defeat him to end the war.' },
};

export const HERO_NAMES = { knight: 'Bram', lancer: 'Sella', archer: 'Wren', mage: 'Ivo', cleric: 'Mira' };

// Three maps. Terrain rows top-to-bottom; spawns are [class, x, y].
export const LEVELS = [
  {
    title: 'I. The Ford of Cinders',
    objective: 'Defeat the raiding party holding the ford.',
    terrain: [
      '..ff....ff..',
      '.f..hh....f.',
      '....h..ww...',
      'rr..F..ww.ff',
      'rrrrrrrrrr.r',
      'rr..f..ww.ff',
      '....f..ww...',
      '.ff...hh..f.',
      '..ff....ff..',
    ],
    heroes: [['knight', 1, 4], ['lancer', 0, 6], ['archer', 0, 3], ['mage', 1, 5], ['cleric', 0, 4]],
    foes: [['brute', 9, 4], ['skirm', 10, 3], ['skirm', 10, 6], ['hexer', 11, 4], ['brute', 10, 5]],
  },
  {
    title: 'II. Pinewood Ambush',
    objective: 'Break the ambush. The pines hide their hexers — use them too.',
    terrain: [
      'fff..mm..fff',
      'ff..f..f..ff',
      'f..ffhhff..f',
      '...f....f...',
      '.rr.rrrr.rr.',
      '...f.F..f...',
      'f..ffhhff..f',
      'ff..f..f..ff',
      'fff..mm..fff',
    ],
    heroes: [['knight', 1, 4], ['lancer', 0, 5], ['archer', 1, 3], ['mage', 0, 4], ['cleric', 1, 5]],
    foes: [['skirm', 9, 2], ['hexer', 10, 1], ['brute', 9, 4], ['wraith', 8, 6], ['hexer', 10, 7], ['skirm', 9, 6]],
  },
  {
    title: 'III. The Ash Crown',
    objective: 'Defeat Warlord Vex on his cinder throne.',
    terrain: [
      'm...ff...m..',
      '..f....f.hh.',
      '.hh.ww..h...',
      '....ww..FF..',
      'rr..ww..F...',
      '....ww......',
      '.hh.ww..hh..',
      '..f....f....',
      'm...ff...m..',
    ],
    heroes: [['knight', 1, 4], ['lancer', 0, 6], ['archer', 0, 2], ['mage', 1, 5], ['cleric', 0, 4]],
    foes: [['warlord', 9, 4], ['brute', 8, 3], ['brute', 8, 5], ['hexer', 10, 2], ['wraith', 7, 6], ['skirm', 8, 7]],
  },
];
