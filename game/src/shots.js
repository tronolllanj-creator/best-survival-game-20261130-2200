import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN } from "./render.js";

function node(kind, x, y, hp, maxHp, amount, regrow) {
  return { kind, x, y, hp, maxHp, amount, regrow };
}

function wolf(x, y, hp, biteCd, state) {
  return { x, y, hp, biteCd, state };
}

function basePlayer(x, y) {
  return { x, y, vx: 0, vy: 0, facing: 0, health: 100, hunger: 100, torch: false, swing: false, swingTime: 0 };
}

function baseState() {
  return {
    day: 1, timeOfDay: 0, nightFactor: 0, player: basePlayer(0, 0),
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 0, torch: 0, meal: 0 },
    nodes: [], fires: [], walls: [], wolves: [], particles: [], floats: [], events: [],
    score: 0, gatheredTotal: 0, wolvesDriven: 0, structuresBuilt: 0, kills: 0, cooked: 0,
    message: "", messageTime: 0, shake: 0, time: 0, rain: false, dead: false, won: false,
  };
}

function empty(shot, state, screen) {
  state.player = basePlayer(0, 0);
  state.inventory = { wood: 0, stone: 0, fiber: 0, berries: 0, torch: 0, meal: 0 };
  state.nodes = []; state.fires = []; state.walls = []; state.wolves = [];
  state.particles = []; state.floats = []; state.events = [];
  state.score = 0; state.gatheredTotal = 0; state.wolvesDriven = 0; state.structuresBuilt = 0;
  state.kills = 0; state.cooked = 0; state.message = ""; state.messageTime = 0;
  state.shake = 0; state.time = 0; state.rain = false; state.dead = false; state.won = false;
  return { screen, best: 0 };
}

function stageTitle(state) {
  reset(state);
  state.day = 1; state.timeOfDay = 0.05; state.nightFactor = 0;
  const px = 560, py = 640;
  state.player = Object.assign(basePlayer(px, py), { facing: Math.PI, health: 100, hunger: 100, torch: true });
  state.fires.push({ x: px + 70, y: py });
  state.nodes.push(node("tree", 260, 300, 3, 3, 6, 0));
  state.nodes.push(node("tree", 360, 240, 3, 3, 6, 0));
  state.nodes.push(node("tree", 180, 420, 3, 3, 6, 0));
  state.nodes.push(node("tree", 900, 260, 3, 3, 6, 0));
  state.nodes.push(node("tree", 1020, 340, 3, 3, 6, 0));
  state.nodes.push(node("rock", 760, 300, 3, 3, 5, 0));
  state.nodes.push(node("bush", 420, 520, 1, 1, 4, 60));
  state.nodes.push(node("tuft", 700, 560, 1, 1, 3, 0));
  const best = Math.hypot(620 - px, 460 - py);
  return { screen: SCREEN_TITLE, best };
}

function stagePlay(state) {
  reset(state);
  state.day = 1; state.timeOfDay = 0.35; state.nightFactor = 0;
  const px = 640, py = 520;
  state.player = Object.assign(basePlayer(px, py), { facing: -Math.PI / 2, swing: true, swingTime: 0.12 });
  state.inventory = { wood: 8, stone: 4, fiber: 5, berries: 6, torch: 0, meal: 0 };
  state.player.health = 100; state.player.hunger = 82;
  state.nodes.push(node("tree", px, py - 70, 2, 3, 6, 0));
  state.nodes.push(node("bush", px - 120, py - 40, 1, 1, 4, 60));
  state.nodes.push(node("bush", px + 110, py + 30, 1, 1, 4, 60));
  state.nodes.push(node("rock", px + 140, py - 60, 3, 3, 5, 0));
  const best = Math.hypot(640 - px, 480 - py);
  return { screen: SCREEN_PLAY, best };
}

function stageRush(state) {
  reset(state);
  state.day = 3; state.timeOfDay = 0.85; state.nightFactor = 1; state.rain = true;
  const px = 640, py = 520;
  state.player = Object.assign(basePlayer(px, py), { facing: 0, torch: true, health: 71, hunger: 34 });
  state.fires.push({ x: px, y: py });
  state.walls.push({ x: px + 110, y: py - 10, angle: Math.PI / 2, hp: 60 });
  state.walls.push({ x: px - 100, y: py + 20, angle: Math.PI / 2, hp: 60 });
  const R = 150;
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 4 + (i * Math.PI) / 2;
    state.wolves.push(wolf(px + Math.cos(a) * R, py + Math.sin(a) * R, 30, 0, "chase"));
  }
  const best = Math.hypot(640 - px, 470 - py);
  return { screen: SCREEN_PLAY, best };
}

function stageEnd(state) {
  reset(state);
  state.day = 6; state.timeOfDay = 0.05; state.nightFactor = 0; state.won = true;
  const px = 620, py = 540;
  state.player = Object.assign(basePlayer(px, py), { facing: 0, torch: true, health: 96, hunger: 70 });
  state.fires.push({ x: px - 90, y: py }, { x: px + 90, y: py });
  for (let i = 0; i < 10; i++) {
    state.walls.push({ x: px + Math.cos(i / 10 * Math.PI * 2) * 190, y: py + Math.sin(i / 10 * Math.PI * 2) * 190, angle: i / 10 * Math.PI * 2, hp: 60 });
  }
  state.score = 5 * 1000 + 9 * 50 + 6 * 150 + 48 * 5;
  state.gatheredTotal = 48; state.wolvesDriven = 9; state.structuresBuilt = 6; state.kills = 9; state.cooked = 4;
  const best = Math.hypot(640 - px, 470 - py);
  return { screen: SCREEN_WIN, best };
}

function reset(state) {
  state.day = 1; state.timeOfDay = 0.2; state.nightFactor = 0;
  state.player = basePlayer(0, 0);
  state.inventory = { wood: 0, stone: 0, fiber: 0, berries: 0, torch: 0, meal: 0 };
  state.nodes = []; state.fires = []; state.walls = []; state.wolves = [];
  state.particles = []; state.floats = []; state.events = [];
  state.score = 0; state.gatheredTotal = 0; state.wolvesDriven = 0; state.structuresBuilt = 0;
  state.kills = 0; state.cooked = 0; state.message = ""; state.messageTime = 0;
  state.shake = 0; state.time = 0; state.rain = false; state.dead = false; state.won = false;
}

export function stageShot(state, shot, rng) {
  if (rng && typeof rng.next === "function" && typeof rng.range === "function") {
    rng.next(); rng.next(); rng.next();
  }
  switch (shot) {
    case "start": { const r = stageTitle(state); state.message = 'Gather by day. Build by dusk. Outlast five nights.'; return { state, screen: r.screen, best: r.best }; }
    case "play": { const r = stagePlay(state); state.message = 'Day 1 — gather before dark: build a campfire.'; return { state, screen: r.screen, best: r.best }; }
    case "rush": { const r = stageRush(state); state.message = 'Night 3 — hold the firelight. The wolves circle.'; return { state, screen: r.screen, best: r.best }; }
    case "end": { const r = stageEnd(state); state.message = 'Dawn of day 6 — you survived. Emberfall is home.'; return { state, screen: r.screen, best: r.best }; }
    default: { const r = empty(shot, state, SCREEN_PLAY); return { state, screen: r.screen, best: r.best }; }
  }
}
