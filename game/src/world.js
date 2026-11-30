// EMBERFALL: LAST LIGHT — world simulation
const DAY_LENGTH = 150;
const HOUR_PHASES = { dawn: 0.1, day: 0.6, dusk: 0.3 }; // fractions of DAY_LENGTH
const DAWN_END = 0.10;
const DAY_START = 0.10, DAY_END = 0.70;
const DUSK_END = 0.80;
const FOOD = {
  tree: { label: 'Wood', base: 6, regen: 240 },
  rock: { label: 'Stone', base: 5, regen: 300 },
  berry: { label: 'Berries', base: 4, regen: 60 },
  fiber: { label: 'Fiber', base: 3, regen: 45 },
};
const K = { DAWN: 'Dawn', DAY: 'Day', DUSK: 'Dusk', NIGHT: 'Night' };

export const EVENT_WOLF_FLEE = 'wolf-flee';
export const EVENT_DEAD = 'dead';
export const EVENT_WIN = 'win';
export const EVENT_DAWN = 'dawn';
export const EVENT_NIGHT = 'night';
export const EVENT_BUILD = 'build';
export const EVENT_CRAFT = 'craft';
export const EVENT_EAT = 'eat';
export const EVENT_GATHER = 'gather';

export const RECIPES = {
  fire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  torch: { wood: 1, fiber: 1 },
  meal: { berries: 2 },
};

const WORLD_W = 2400, WORLD_H = 1800, MARGIN = 200;
const PLAYER_SPEED = 180, FIRE_RADIUS = 260, TORCH_RADIUS = 140, TORCH_KEEP = 80;
const WOLF_SPEED = 150, WOLF_HP = 30, WOLF_BITE = 12, WOLF_BITE_CD = 1.0;
const WOLF_ATTACK_DIST = 34, WOLF_WALL_DIST = 40, WOLF_WALL_DMG = 10;
const AXE_RANGE = 70, AXE_ANGLE = Math.PI / 2, AXE_COOLDOWN = 0.35, AXE_DMG = 15;
const GATHER_RANGE = 110, GATHER_RANGE_SQ = GATHER_RANGE * GATHER_RANGE;
const COOK_RADIUS = 120, COOK_RADIUS_SQ = COOK_RADIUS * COOK_RADIUS;
const FIRE_MIN_SEP = 40, FIRE_MIN_SEP_SQ = FIRE_MIN_SEP * FIRE_MIN_SEP;
const WALL_SIZE = 64, WALL_HALF = WALL_SIZE / 2, WALL_THICK = 16, WALL_HP = 60;
const HUNGER_DRAIN = 100 / 240, STARVE_DMG = 2, COLD_DMG = 1.5;
const NODE_MAX = 40, NODE_RESPAWN = 20, MAX_PARTICLES = 320, MAX_FLOATS = 24, MAX_WOLVES = 24;
const WOOD_FILL = '#6b4a2f', STONE_FILL = '#8d8d94', FIBER_FILL = '#b5c25a', BERRY_FILL = '#d94f6b';

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

// mulberry32 seeded generator
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spawnNode(state, rng, kind, x, y) {
  const f = FOOD[kind];
  state.nodes.push({ kind, x, y, hp: 3, maxHp: 3, amount: (kind === 'berry' || kind === 'fiber' ? f.base : f.base), regrow: 0, deplete: -1 });
}

function makeWorld(rng) {
  const state = {
    day: 1, timeOfDay: 0.2, nightFactor: 0, phase: K.DAY,
    player: { x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0, facing: -Math.PI / 2, health: 100, hunger: 100, torch: 0, swing: 0, swingTime: 0 },
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 0, torch: 0, meal: 0 },
    nodes: [], fires: [], walls: [], wolves: [], particles: [], floats: [], events: [],
    score: 0, gatheredTotal: 0, wolvesDriven: 0, structuresBuilt: 0, kills: 0, cooked: 0,
    message: 'Survive five nights. Reach the dawn of day 6.', messageTime: 6, shake: 0, time: 0, rain: 0, dead: false, won: false,
  };
  const kinds = ['tree', 'tree', 'rock', 'berry', 'fiber'];
  const count = 34;
  let placed = 0, guard = 0;
  while (placed < count && guard < count * 20) {
    guard++;
    const x = 140 + rng.next() * (WORLD_W - 280);
    const y = 140 + rng.next() * (WORLD_H - 280);
    let ok = true;
    if (x > WORLD_W / 2 - 140 && x < WORLD_W / 2 + 140 && y > WORLD_H / 2 - 140 && y < WORLD_H / 2 + 140) ok = false;
    for (const n of state.nodes) if (dist2(n.x, n.y, x, y) < 70 * 70) { ok = false; break; }
    if (ok) { spawnNode(state, rng, kinds[guard % kinds.length], x, y); placed++; }
  }
  return state;
}

export function createWorld(rng) {
  const s = makeWorld(rng);
  s._rng = rng;
  return s;
}

function pushFloat(state, text, sub, x, y, color) {
  if (state.floats.length >= MAX_FLOATS) state.floats.shift();
  state.floats.push({ text, sub, x, y, vy: -34, life: 1.4, max: 1.4, color });
}

function addParticles(state, x, y, n, color, ox, oy, spread, life, speed) {
  const rng = state._rng;
  for (let i = 0; i < n; i++) {
    if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
    const a = rng.next() * Math.PI * 2, s = speed * (0.4 + rng.next() * 0.8);
    state.particles.push({ x: x + (rng.next() - 0.5) * spread, y: y - oy, vx: Math.cos(a) * s + ox, vy: Math.sin(a) * s + oy, life: life * (0.6 + rng.next() * 0.5), max: life, color, size: 2 + rng.next() * 2 });
  }
}

function addEvent(state, type, data) { state.events.push({ type, data: data || null, time: state.time }); }

function msg(state, text, time) { state.message = text; state.messageTime = time; }

function fireInRange(state, x, y, radius) {
  const r2 = radius * radius;
  for (let i = 0; i < state.fires.length; i++) { const f = state.fires[i]; if (dist2(x, y, f.x, f.y) < r2) return i; }
  return -1;
}

function inFireLight(state) {
  if (!state.nightFactor) return false;
  const p = state.player;
  if (p.torch > 0 && dist2(p.x, p.y, p.x, p.y) < TORCH_RADIUS * TORCH_RADIUS) return true;
  return fireInRange(state, p.x, p.y, FIRE_RADIUS) >= 0;
}

function wallAhead(state, p, dirx, diry) {
  const look = 40 + WALL_HALF + 10, fx = p.x + dirx * look, fy = p.y + diry * look;
  for (let i = 0; i < state.walls.length; i++) {
    const w = state.walls[i];
    if (Math.hypot(fx - w.x, fy - w.y) < WALL_HALF + WALL_THICK) return i;
  }
  return -1;
}

function lineWallDist(px, py, dx, dy, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1, wx = px - x1, wy = py - y1;
  const denom = vx * vx + vy * vy || 1, t = clamp((wx * vx + wy * vy) / denom, 0, 1);
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

function canPlaceWall(state, x, y, angle) {
  const p = state.player;
  if (dist2(x, y, p.x, p.y) < 40 * 40) return false;
  const dx = Math.cos(angle) * WALL_HALF, dy = Math.sin(angle) * WALL_HALF;
  const x1 = x - dx, y1 = y - dy, x2 = x + dx, y2 = y + dy;
  for (let i = 0; i < state.walls.length; i++) {
    const w = state.walls[i];
    if (lineWallDist(w.x, w.y, 0, 0, x1, y1, x2, y2) < WALL_THICK + 6) return false;
  }
  for (const f of state.fires) if (lineWallDist(f.x, f.y, 0, 0, x1, y1, x2, y2) < 28) return false;
  for (const wln of state.wolves) if (lineWallDist(wln.x, wln.y, 0, 0, x1, y1, x2, y2) < 24) return false;
  return true;
}

function nodeScreenPos(state, n) {
  const cv = state._view, cx = cv ? cv.x : state.player.x, cy = cv ? cv.y : state.player.y;
  const vx = state.player.x - cx, vy = state.player.y - cy;
  return { x: n.x + vx, y: n.y + vy };
}

// ---------------- building & cooking ----------------
function tryBuildFire(state) {
  const inv = state.inventory, p = state.player;
  if (inv.wood < RECIPES.fire.wood || inv.stone < RECIPES.fire.stone) { msg(state, 'Need 5 wood + 3 stone for a campfire.', 2); return; }
  for (const f of state.fires) if (dist2(p.x, p.y, f.x, f.y) < FIRE_MIN_SEP_SQ) { msg(state, 'Too close to another fire.', 2); return; }
  inv.wood -= RECIPES.fire.wood; inv.stone -= RECIPES.fire.stone;
  state.fires.push({ x: p.x, y: p.y });
  state.structuresBuilt++; addEvent(state, EVENT_BUILD, { kind: 'fire', x: p.x, y: p.y });
  addParticles(state, p.x, p.y, 18, '#ffd94d', 0, -8, 24, 0.9, 60);
  msg(state, 'Campfire lit. Wolves will not enter the light.', 3);
}

function tryBuildWall(state) {
  const inv = state.inventory, p = state.player;
  if (inv.wood < RECIPES.wall.wood) { msg(state, 'Need 4 wood for a wall.', 2); return; }
  const ang = p.facing, x = p.x + Math.cos(ang) * (WALL_HALF + 8), y = p.y + Math.sin(ang) * (WALL_HALF + 8);
  if (!canPlaceWall(state, x, y, ang)) { msg(state, 'No clear space for a wall there.', 2); return; }
  inv.wood -= RECIPES.wall.wood;
  state.walls.push({ x, y, angle: ang, hp: WALL_HP });
  state.structuresBuilt++; addEvent(state, EVENT_BUILD, { kind: 'wall', x, y });
  addParticles(state, x, y, 10, '#a07d4e', 0, -6, 26, 0.6, 40);
  msg(state, 'Palisade wall raised.', 2);
}

function tryCraftTorch(state) {
  const inv = state.inventory;
  if (inv.wood < RECIPES.torch.wood || inv.fiber < RECIPES.torch.fiber) { msg(state, 'Need 1 wood + 1 fiber for a torch.', 2); return; }
  inv.wood -= RECIPES.torch.wood; inv.fiber -= RECIPES.torch.fiber; inv.torch++;
  state.player.torch = 30; addEvent(state, EVENT_CRAFT, { kind: 'torch' });
  addParticles(state, state.player.x, state.player.y, 10, '#ff9a2e', 0, -10, 16, 0.7, 50);
  msg(state, 'Torch crafted. Carried light repels wolves.', 2.5);
}

function tryCookMeal(state) {
  const inv = state.inventory, p = state.player;
  if (inv.berries < RECIPES.meal.berries) { msg(state, 'Need 2 berries to cook a meal.', 2); return; }
  if (fireInRange(state, p.x, p.y, COOK_RADIUS) < 0) { msg(state, 'Cook a meal within 120 px of a campfire.', 2); return; }
  inv.berries -= RECIPES.meal.berries; inv.meal++;
  state.cooked++; addEvent(state, EVENT_CRAFT, { kind: 'meal' });
  addParticles(state, p.x, p.y, 12, '#ffd94d', 0, -12, 18, 0.8, 40);
  msg(state, 'Meal cooked. Eat it to restore health and hunger.', 2.5);
}

function tryEat(state) {
  const inv = state.inventory, p = state.player;
  if (inv.meal > 0) {
    inv.meal--; p.hunger = clamp(p.hunger + 45, 0, 100); p.health = clamp(p.health + 10, 0, 100);
    addEvent(state, EVENT_EAT, { kind: 'meal' });
    addParticles(state, p.x, p.y, 10, '#f0a040', 0, -14, 14, 0.7, 30);
    msg(state, 'You eat a warm meal. +45 hunger, +10 health.', 2);
  } else if (inv.berries > 0) {
    inv.berries--; p.hunger = clamp(p.hunger + 25, 0, 100);
    pushFloat(state, '+25', 'hunger', p.x, p.y - 30, '#f0a040');
    addEvent(state, EVENT_EAT, { kind: 'berry' });
    msg(state, 'You eat a berry. +25 hunger.', 1.5);
  } else {
    msg(state, 'Nothing left to eat. Gather berries or cook a meal.', 2);
  }
}

// ---------------- gathering ----------------
function gatherNode(state, n) {
  const f = FOOD[n.kind];
  if (n.deplete >= 0) { n.deplete = 0; n.regrow = f.regen; }
  const amt = f.base;
  if (n.kind === 'tree') state.inventory.wood += amt;
  else if (n.kind === 'rock') state.inventory.stone += amt;
  else if (n.kind === 'berry') state.inventory.berries += amt;
  else state.inventory.fiber += amt;
  state.gatheredTotal += amt;
  const fill = n.kind === 'tree' ? WOOD_FILL : n.kind === 'rock' ? STONE_FILL : n.kind === 'berry' ? BERRY_FILL : FIBER_FILL;
  addParticles(state, n.x, n.y, 12, fill, 0, -8, 22, 0.7, 70);
  pushFloat(state, '+' + amt, f.label, n.x, n.y - 26, fill);
  addEvent(state, EVENT_GATHER, { kind: n.kind, amount: amt });
  msg(state, 'Gathered ' + amt + ' ' + f.label.toLowerCase() + '.', 1.2);
}

function gatherNearest(state, x, y, range) {
  const r2 = range * range; let best = -1, bd = r2;
  for (let i = 0; i < state.nodes.length; i++) {
    const n = state.nodes[i];
    if (n.deplete >= 0) continue;
    const d = dist2(x, y, n.x, n.y);
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) gatherNode(state, state.nodes[best]);
}

function swingAxe(state) {
  const p = state.player;
  if (p.swing > 0) return;
  p.swing = AXE_COOLDOWN; p.swingTime = 0.22;
  let hitWolf = false;
  for (let i = 0; i < state.wolves.length; i++) {
    const w = state.wolves[i];
    const dx = w.x - p.x, dy = w.y - p.y, d = Math.hypot(dx, dy);
    if (d > AXE_RANGE + 18) continue;
    const ang = Math.atan2(dy, dx), diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > AXE_ANGLE / 2) continue;
    w.hp -= AXE_DMG; hitWolf = true;
    addParticles(state, w.x, w.y, 8, '#ff5a3c', 0, -6, 16, 0.5, 90);
    if (w.hp <= 0) {
      state.wolvesDriven++; state.kills++;
      addEvent(state, EVENT_WOLF_FLEE, { x: w.x, y: w.y });
      addParticles(state, w.x, w.y, 16, '#8d8d99', 0, -8, 26, 0.8, 120);
      pushFloat(state, 'driven off', 'ashwolf', w.x, w.y - 24, '#e8eef2');
      state.wolves[i] = state.wolves[state.wolves.length - 1]; state.wolves.pop();
      i--;
    }
  }
  if (!hitWolf) {
    let hitNode = false;
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      if (n.deplete >= 0) continue;
      const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy);
      if (d > AXE_RANGE + 14) continue;
      const ang = Math.atan2(dy, dx), diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > AXE_ANGLE / 2) continue;
      n.hp--; hitNode = true;
      if (n.hp <= 0) gatherNode(state, n);
      break;
    }
    if (!hitNode) addParticles(state, p.x + Math.cos(p.facing) * 40, p.y + Math.sin(p.facing) * 40, 4, '#c8c2b0', 0, -4, 12, 0.4, 60);
  }
}

// ---------------- wolves ----------------
function spawnWolves(state, count) {
  const rng = state._rng; let spawned = 0, guard = 0;
  while (spawned < count && state.wolves.length < MAX_WOLVES && guard < count * 16) {
    guard++;
    const side = rng.int(4); let x, y;
    if (side === 0) { x = MARGIN + rng.next() * (WORLD_W - MARGIN * 2); y = 60; }
    else if (side === 1) { x = MARGIN + rng.next() * (WORLD_W - MARGIN * 2); y = WORLD_H - 60; }
    else if (side === 2) { x = 60; y = MARGIN + rng.next() * (WORLD_H - MARGIN * 2); }
    else { x = WORLD_W - 60; y = MARGIN + rng.next() * (WORLD_H - MARGIN * 2); }
    if (dist2(x, y, state.player.x, state.player.y) < 400 * 400) continue;
    state.wolves.push({ x, y, hp: WOLF_HP, biteCd: 0.5, state: 'hunt' });
    spawned++;
  }
}

function fleeWolf(state, i) {
  state.wolvesDriven++;
  state.wolves[i] = state.wolves[state.wolves.length - 1]; state.wolves.pop();
}

function updateWolves(state, dt) {
  const p = state.player, torch = p.torch > 0;
  for (let i = 0; i < state.wolves.length; i++) {
    const w = state.wolves[i];
    w.biteCd = Math.max(0, w.biteCd - dt);
    let tx = p.x, ty = p.y, fx = 0, fy = 0, blocked = false;
    for (let j = 0; j < state.fires.length; j++) {
      const f = state.fires[j], dx = w.x - f.x, dy = w.y - f.y, d = Math.hypot(dx, dy);
      if (d < FIRE_RADIUS && d > 0.001) { fx += dx / d; fy += dy / d; blocked = true; }
    }
    if (torch) {
      const dx = w.x - p.x, dy = w.y - p.y, d = Math.hypot(dx, dy);
      if (d < TORCH_KEEP + 8 && d > 0.001) { fx += dx / d; fy += dy / d; blocked = true; tx = 0; ty = 0; }
    }
    if (blocked || (tx === 0 && fx === 0 && fy === 0)) { w.state = 'flee'; continue; }
    const baseAng = Math.atan2(ty - w.y, tx - w.x);
    let ang = baseAng;
    for (let j = 0; j < state.walls.length; j++) {
      const wl = state.walls[j];
      const dx = wl.x - w.x, dy = wl.y - w.y, d = Math.hypot(dx, dy) || 1;
      if (d < WOLF_WALL_DIST + 10 && Math.abs(Math.atan2(dy, dx) - baseAng) < 0.9) {
        if (w.biteCd <= 0) { wl.hp -= WOLF_WALL_DMG; w.biteCd = WOLF_BITE_CD; addParticles(state, wl.x, wl.y, 6, '#7a5c38', 0, -4, 14, 0.5, 80); }
        ang = baseAng + 1.3;
        break;
      }
    }
    w.x += Math.cos(ang) * WOLF_SPEED * dt; w.y += Math.sin(ang) * WOLF_SPEED * dt;
    if (!torch) {
      const dp = Math.hypot(p.x - w.x, p.y - w.y);
      if (dp < WOLF_ATTACK_DIST && w.biteCd <= 0) {
        p.health -= WOLF_BITE; w.biteCd = WOLF_BITE_CD; state.shake = Math.max(state.shake, 10);
        addParticles(state, p.x, p.y, 10, '#e05a4e', 0, -6, 16, 0.5, 90);
        pushFloat(state, '-' + WOLF_BITE, 'health', p.x, p.y - 30, '#e05a4e');
      }
    }
  }
  state.wolves = state.wolves.filter(w => w.hp > 0);
}

function fleeAllWolves(state) {
  const nf = state.nightFactor < 0.5;
  for (let i = state.wolves.length - 1; i >= 0; i--) {
    state.wolvesDriven++;
    addEvent(state, EVENT_WOLF_FLEE, { x: state.wolves[i].x, y: state.wolves[i].y, dawn: !nf });
    state.wolves.splice(i, 1);
  }
}

function cycleTransitions(state, dt, before) {
  const p = state.player;
  state.phase = state.phase; // keep
  if (before < DAWN_END && state.timeOfDay >= DAWN_END) {
    state.phase = K.DAY; msg(state, 'The sun climbs. Gather before dark.', 3);
  } else if (before < DAY_END && state.timeOfDay >= DAY_END) {
    state.phase = K.DUSK; msg(state, 'Dusk falls. Build a campfire before night.', 3);
    addEvent(state, EVENT_NIGHT, { day: state.day });
    spawnWolves(state, 2 + state.day);
  } else if (before < DUSK_END && state.timeOfDay >= DUSK_END) {
    state.phase = K.NIGHT; msg(state, 'Night. ' + state.wolves.length + ' ashwolves hunt the dark.', 3);
    addEvent(state, EVENT_NIGHT, { day: state.day });
    spawnWolves(state, 2 + state.day);
  } else if (before >= DUSK_END && state.timeOfDay < 0.02) {
    if (state.day >= 6) {
      state.won = true; addEvent(state, EVENT_WIN, { day: state.day });
      msg(state, 'The dawn of day 6. You survived.', 6);
    } else {
      state.day++; fleeAllWolves(state);
      addEvent(state, EVENT_DAWN, { day: state.day });
      state.phase = K.DAWN;
      msg(state, 'Day ' + state.day + '. The grey light returns. Survive five nights to win.', 3);
    }
    return;
  }
  if (before >= 0.98 && state.timeOfDay < 0.02) {
    if (state.day < 6) {
      state.day++; const nf = true;
      if (nf) fleeAllWolves(state);
      addEvent(state, EVENT_DAWN, { day: state.day });
      state.phase = K.DAWN;
      msg(state, 'Day ' + state.day + '. The grey light returns. Survive five nights to win.', 3);
    } else {
      state.won = true; addEvent(state, EVENT_WIN, { day: state.day });
    }
  }
}

function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const a = state.particles[i];
    a.life -= dt; if (a.life <= 0) { state.particles[i] = state.particles[state.particles.length - 1]; state.particles.pop(); continue; }
    a.x += a.vx * dt; a.y += a.vy * dt; a.vy += 40 * dt; a.vx *= 0.98;
  }
}

function updateFloats(state, dt) {
  for (let i = state.floats.length - 1; i >= 0; i--) {
    const a = state.floats[i]; a.life -= dt; a.y += a.vy * dt;
    if (a.life <= 0) { state.floats[i] = state.floats[state.floats.length - 1]; state.floats.pop(); }
  }
}

function updateNodes(state, dt, rng) {
  for (let i = state.nodes.length - 1; i >= 0; i--) {
    const n = state.nodes[i];
    if (n.deplete >= 0) {
      n.regrow -= dt;
      if (n.regrow <= 0) { n.deplete = -1; n.hp = n.maxHp; n.amount = FOOD[n.kind].base; }
    }
  }
  state._nodeTimer = (state._nodeTimer || 0) - dt;
  if (state._nodeTimer <= 0) {
    if (state.nodes.length < NODE_MAX) {
      const kinds = ['tree', 'tree', 'rock', 'berry', 'fiber'];
      const x = 120 + rng.next() * (WORLD_W - 240), y = 120 + rng.next() * (WORLD_H - 240);
      let ok = dist2(x, y, state.player.x, state.player.y) > 300 * 300;
      if (ok) for (const n of state.nodes) if (dist2(n.x, n.y, x, y) < 80 * 80) { ok = false; break; }
      if (ok) spawnNode(state, rng, kinds[rng.int(5)], x, y);
    }
    state._nodeTimer = NODE_RESPAWN;
  }
}

function computeScore(state) {
  return state.day * 1000 + state.wolvesDriven * 50 + state.structuresBuilt * 150 + state.gatheredTotal * 5;
}

export function step(state, input, dt) {
  state._rng = state._rng || mulberry32(1);
  if (state.dead || state.won) { updateParticles(state, dt); updateFloats(state, dt); return; }
  const p = state.player;
  // time + night factor
  const beforeT = state.timeOfDay;
  state.time += dt;
  const prevT = state.timeOfDay;
  state.timeOfDay = (prevT + dt / DAY_LENGTH) % 1;
  const t = state.timeOfDay;
  const nf = t > DUSK_END ? 1 : (t > DAY_END ? (t - DAY_END) / (DUSK_END - DAY_END) : (t < DAY_START ? 1 - t / DAY_START : 0));
  state.nightFactor = clamp(nf, 0, 1);
  state.rain = (state.day >= 3 && state.nightFactor > 0.4) ? state.nightFactor : 0;
  // fire embers / particles from fires
  for (const f of state.fires) {
    if (state._fEmbers === undefined) state._fEmbers = 0;
    if (state._rng.next() < dt * 6) addParticles(state, f.x, f.y - 6, 1, '#ffd94d', 0, -10, 10, 0.9, 30);
  }
  // movement
  const mv = input.move || { x: 0, y: 0 }, mag = Math.hypot(mv.x, mv.y);
  let ux = 0, uy = 0;
  if (mag > 0.01) { ux = mv.x / mag; uy = mv.y / mag; p.facing = Math.atan2(uy, ux); }
  p.x += ux * PLAYER_SPEED * dt; p.y += uy * PLAYER_SPEED * dt;
  p.x = clamp(p.x, 40, WORLD_W - 40); p.y = clamp(p.y, 40, WORLD_H - 40);
  // wall collision (player)
  for (const w of state.walls) {
    const dx = p.x - w.x, dy = p.y - w.y, d = Math.hypot(dx, dy);
    const min = WALL_THICK / 2 + 14;
    if (d < min && d > 0.001) { p.x = w.x + dx / d * min; p.y = w.y + dy / d * min; }
  }
  // swing
  if (p.swing > 0) p.swing -= dt;
  if (p.swingTime > 0) p.swingTime -= dt;
  if (input.swing) swingAxe(state);
  // gathering
  if (input.gather) {
    if (input.click) {
      const ppos = nodeScreenPos(state, null);
      const wx = (input.click.x - 640) + p.x, wy = (input.click.y - 360) + p.y;
      gatherNearest(state, wx, wy, GATHER_RANGE);
    } else gatherNearest(state, p.x + Math.cos(p.facing) * 40, p.y + Math.sin(p.facing) * 40, GATHER_RANGE);
  }
  // building / cooking / eating
  if (input.buildFire) tryBuildFire(state);
  if (input.buildWall) tryBuildWall(state);
  if (input.craftTorch) tryCraftTorch(state);
  if (input.cookMeal) tryCookMeal(state);
  if (input.eat) tryEat(state);
  // torch burn
  if (p.torch > 0) p.torch = Math.max(0, p.torch - dt);
  // survival
  p.hunger = clamp(p.hunger - HUNGER_DRAIN * dt, 0, 100);
  if (p.hunger <= 0) p.health -= STARVE_DMG * dt;
  if (state.nightFactor > 0.2 && !inFireLight(state)) p.health -= COLD_DMG * state.nightFactor * dt;
  p.health = clamp(p.health, 0, 100);
  if (p.health <= 0 && !p.dead) { p.dead = true; state.dead = true; state.score = computeScore(state); addEvent(state, EVENT_DEAD, { day: state.day, score: state.score }); }
  // nodes / wolves / fx
  updateNodes(state, dt, state._rng);
  if (state.wolves.length) updateWolves(state, dt);
  cycleTransitions(state, dt, prevT);
  updateParticles(state, dt); updateFloats(state, dt);
  state.messageTime = Math.max(0, state.messageTime - dt);
  state.shake = Math.max(0, state.shake - dt * 30);
  state.score = computeScore(state);
}
