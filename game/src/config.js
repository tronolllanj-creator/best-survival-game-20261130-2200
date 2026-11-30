// config.js — shared tuning constants, palette and recipes for EMBERFALL: LAST LIGHT.
// Every module reads these instead of hard-coding values so the whole run
// stays consistent. Values are plain numbers/strings; the seeded generator
// in random.js is the only source of randomness in the sim.

// Fixed logical viewport. The canvas is scaled to fit the window; all game
// math happens in this 1280 x 720 space so rendering and picking agree.
export const CONFIG = {
  // Logical render surface (the camera window).
  FIELD_W: 1280,
  FIELD_H: 720,
  // Full island is larger than the view; the camera follows the player.
  WORLD_W: 2400,
  WORLD_H: 1800,
  // One full day/night cycle in seconds, split into four phases.
  DAY_LENGTH: 150,
  day: { len: 150, dawnStart: 0, dayStart: 0.1, duskStart: 0.6, nightStart: 0.7 },
  DAWN: 15,
  DAY: 75,
  DUSK: 15,
  NIGHT: 45,
  // Movement speeds in px/s. The player is a touch faster than the wolves.
  SPEED: 180,
  WOLF_SPEED: 150,
  // Damage values. A bite hurts; the axe is the only real threat to wolves.
  BITE: 12,
  AXE: 15,
  // Light radii in px. Fire is the safe zone; a torch is a smaller halo.
  FIRE_LIGHT: 260,
  TORCH_LIGHT: 160,
  // Survive to the dawn of this day to win (i.e. five full nights).
  WIN_DAY: 6,
  // Hunger drains 100 over 240 s; at zero it starts eating health.
  HUNGER_RATE: 100 / 240,
  STARVE_DPS: 2,
  COLD_DPS: 1.5,
  // Wolf bite cooldown per wolf, in seconds.
  WOLF_BITE_CD: 1,
  // Axe swing cooldown and reach.
  SWING_COOLDOWN: 0.35,
  SWING_RANGE: 70,
  SWING_ARC: (60 * Math.PI) / 180,
  // Gather reach for click / E.
  GATHER_RANGE: 110,
  // Cook range from a campfire.
  COOK_RANGE: 120,
  // Wall footprint and toughness.
  WALL_W: 64,
  WALL_H: 16,
  WALL_HP: 60,
  WALL_BITE: 10,
  // Wolf stats.
  WOLF_HP: 30,
  // Node respawning: one per N seconds, capped at M total.
  NODE_RESPAWN_EVERY: 20,
  NODE_MAX: 40,
  // Bush regrow delay in seconds.
  BUSH_REGROW: 60,
  // Resource amounts per full interaction.
  TREE_WOOD: 6,
  ROCK_STONE: 5,
  BUSH_BERRIES: 4,
  TUFT_FIBER: 3,
  TREE_HITS: 3,
  ROCK_HITS: 3,
  // Eating yields.
  BERRY_HUNGER: 25,
  MEAL_HUNGER: 45,
  MEAL_HP: 10,
  // Torch keeps wolves this far away (carried light).
  TORCH_AVOID: 80,
  // Grass/shadow sampling density, purely decorative.
  TUFTS: 340
};

// Exact hexes shared with render.js. Kept as one object so the HUD panels,
// terrain tinting and sprites all pull from an identical source of truth.
export const PALETTE = {
  grassDay: '#6da344',
  grassNight: '#1d3320',
  grassDry: '#a8a35a',
  dirt: '#8a6b46',
  dirtDark: '#6b4f33',
  water: '#3d7ea6',
  waterNight: '#16324a',
  tree: '#2f6b2f',
  treeDark: '#1e4a22',
  trunk: '#6b4a2f',
  rock: '#8d8d94',
  rockDark: '#5f5f66',
  bush: '#3f7d3a',
  berry: '#d94f6b',
  grassTuft: '#b5c25a',
  fire: '#ff9a2e',
  fireCore: '#ffd94d',
  ember: '#ff6b1a',
  wall: '#7a5c38',
  wallTop: '#a07d4e',
  playerCloak: '#c96b2e',
  playerSkin: '#e8b98a',
  playerHood: '#7a3b1e',
  wolf: '#4a4a55',
  wolfEye: '#ff5a3c',
  wolfBelly: '#8d8d99',
  moon: '#e8eef2',
  star: '#ffffff',
  hudText: '#f2ede4',
  hudDim: '#b8ad9a',
  panel: '#12100db3',
  panelBorder: '#5a4a33',
  hpGreen: '#59d867',
  hpRed: '#e05a4e',
  hungerAmber: '#f0a040',
  skyDawn: '#f7c873',
  skyDay: '#8ec4e8',
  skyDusk: '#e87a4a',
  skyNight: '#0e1626'
};

// Crafting costs. Keys map to the build/craft actions in input.js.
// Each recipe is a flat bag of resources; world.js checks the inventory
// against it before allowing the action and deducts on success.
export const RECIPES = {
  // Key 1: a permanent safe-light that also lets you cook meals nearby.
  campfire: { wood: 5, stone: 3 },
  // Key 2: a blocking log barrier placed ahead of the keeper.
  wall: { wood: 4 },
  // Key 3: a carried light that keeps wolves at bay for the rest of the run.
  torch: { wood: 1, fiber: 1 },
  // Implicit craft (key 4): two berries cooked over any campfire -> one meal.
  meal: { berries: 2 }
};

// Convenience: total resource count for a recipe, used for ghost-preview
// affordability flashes. Returns 0 for an always-available action.
export function recipeCost(recipe) {
  let n = 0;
  for (const v of Object.values(recipe || {})) n += v;
  return n;
}

// Human-readable resource summary, e.g. "5W+3S", for the context prompt.
export function recipeLabel(rec) {
  const order = ['wood', 'stone', 'fiber', 'berries'];
  const abbr = { wood: 'W', stone: 'S', fiber: 'F', berries: 'B' };
  const parts = [];
  for (const k of order) {
    if (rec && rec[k]) parts.push(rec[k] + abbr[k]);
  }
  return parts.join('+');
}

// Score weights. The sim accumulates raw counters; the final score combines
// them with these multipliers so long survival and smart building pay off.
export const SCORE = {
  DAY: 1000,
  WOLF: 50,
  STRUCT: 150,
  GATHER: 5
};

// Phase names in time order, matching the DAWN/DAY/DUSK/NIGHT split above.
export const PHASES = ['DAWN', 'DAY', 'DUSK', 'NIGHT'];

// Screen names shared by main.js (imports from here) and render.js.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// Convenience event-name constants so world.js and main.js stay in sync.
export const EV = {
  WOLF_FLEE: 'wolf_flee',
  DEAD: 'dead',
  WIN: 'win',
  DAWN: 'dawn',
  NIGHT: 'night',
  BUILD: 'build',
  CRAFT: 'craft',
  EAT: 'eat',
  GATHER: 'gather'
};
