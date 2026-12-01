// Ember Isle （余烬岛）: tuning numbers and colours in one place.
// Top-down survival on a 2560x1600 island, shown through a 1280x720 camera.
// A full day lasts DAY_SECONDS; hunger, wolves and building all key off it.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1600 };
export const STEP = 1 / 60;

// Day 0.00-0.55, dusk 0.55-0.65, night 0.65-0.95, dawn 0.95-1.00.
export const DAY_SECONDS = 90;
export const WIN_DAY = 4; // survive 3 full nights, wake on day 4: you win.

export const PLAYER = {
  radius: 16,
  speed: 230,
  maxHp: 100,
  maxHunger: 100,
  // Hunger drains from full to empty in about four minutes of play.
  hungerPerSecond: 100 / 240,
  starveHpPerSecond: 2.5,
  campfireHealPerSecond: 3,
  swingSeconds: 0.32,
  swingRange: 96,
  swingDamage: 34,
  gatherSeconds: 0.45,
  invulnerableSeconds: 0.8,
};

export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 3, stone: 0 },
  workbench: { wood: 4, stone: 2 },
};

export const BUILD = {
  campfire: { radius: 26, light: 260, healRadius: 170 },
  wall: { radius: 22 },
  workbench: { radius: 26 },
};

export const WOLF = {
  radius: 15,
  speed: 165,
  damage: 9,
  hp: 60,
  attackCooldown: 1.0,
  attackRange: 34,
  // Wolves keep this far from a burning campfire.
  campfireKeepOut: 150,
};

export const BERRY_FOOD = 26;
export const BERRY_HEAL = 6;

export const SCORE = { perDay: 100, perGather: 5, perKill: 25, perBuild: 15 };

export const PALETTE = {
  grassA: '#5d8a48',
  grassB: '#59834a',
  grassC: '#67994f',
  sand: '#c9b078',
  water: '#3f7fa8',
  waterDeep: '#2f6a92',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2a',
  treeLeaf2: '#3f7d33',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#c94f6d',
  bush: '#3a7a34',
  player: '#e8b64c',
  playerShirt: '#4c7ec2',
  wolf: '#7a7f8a',
  wolfDark: '#565b66',
  fire: '#ff9a3c',
  fireCore: '#ffd23c',
  wall: '#8a6a42',
  bench: '#a97e4f',
  night: 'rgba(8, 12, 34, 0.62)',
  dusk: 'rgba(214, 110, 44, 0.18)',
  hud: 'rgba(16, 20, 26, 0.72)',
  text: '#f2f0e6',
  muted: '#c9c4b2',
  hp: '#e5534b',
  hunger: '#f2a33c',
  danger: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'ember-isle.best';
