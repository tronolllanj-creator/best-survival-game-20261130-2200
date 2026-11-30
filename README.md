# EMBERFALL: LAST LIGHT

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/tronolllanj-creator/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/tronolllanj-creator/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

EMBERFALL: LAST LIGHT is an original top-down 2D canvas survival game. It is plain ES modules — no build step, no library, no network — as static files under `game/`. It is not a copy of any commercial game and is not the paddle-dodging kit starter.

## What it is

You are a hooded keeper stranded on a small island. By day you gather wood, stone, berries and fiber. Each night the ashwolves come. Build campfires for light and heat, stake palisade walls, and carry a torch to keep them at bay. Cook berries into meals at your fire. Survive all five nights and reach the dawn of day 6 to win.

Everything renders to a single `<canvas>` with a fixed logical viewport of 1280×720 that scales to the window. The world is a 2400×1800 island the camera follows. The simulation steps at a fixed 1/60 s and uses a single seeded mulberry32 generator for node placement, wolf spawns and weather — no `Date`, no `Math.random` in the sim.

## How it plays

The sun runs on a 150 s cycle (dawn 15 s, day 75 s, dusk 15 s, night 45 s). While your hunger is full you are safe by day. It drains to zero over 240 s and, once at 0, your health falls. At night, standing outside any firelight, the cold chips at your health. Ashwolves spawn at nightfall (2 + the day number), hunt you, and bite for 12 health. A wolf can be driven off with the axe; at 0 hp it flees and any remaining wolves flee at dawn.

- **Gather by day** — chop trees, mine rocks, pick berries and pull fiber.
- **Build** — campfires, palisade walls and torches.
- **Cook meals** at a campfire to restore more health and hunger than raw berries.
- **Survive 5 nights: survive to dawn of day 6** against the ashwolves.
- **Win at the dawn of day 6.**

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Move |
| Mouse | Aim; click a node to gather or a wolf to attack |
| Space | Swing the axe (chop node / hit wolf) |
| E | Gather nearest node in range |
| 1 | Build campfire (5 wood + 3 stone) |
| 2 | Build palisade wall (4 wood) |
| 3 | Craft torch (1 wood + 1 fiber) |
| 4 | Cook meal at a campfire (2 berries) |
| Q | Eat berry |
| Enter | Confirm |
| R | Restart |
| P / Esc | Pause |
| M | Mute |

## Crafting recipes

| Slot | Item | Cost | Effect |
| --- | --- | --- | --- |
| 1 | Campfire | 5 wood + 3 stone | Placed at your position. 260 px light, wolves will not enter, cook within 120 px, burns forever. |
| 2 | Palisade wall | 4 wood | Placed in front of you. 64×16 px, 60 hp, blocks wolves and you; wolves bite it (10 damage) when it blocks them. |
| 3 | Torch | 1 wood + 1 fiber | Carried light, 160 px; wolves keep 80 px away; lasts the rest of the run. |
| 4 | Cooked meal | 2 berries at a fire (within 120 px) | Eating: +45 hunger, +10 health. |
| Q | Raw berry | 1 berry | Eating: +25 hunger. |

Bonus — raw resources you can collect: trees yield 6 wood over 3 axe hits, rocks yield 5 stone over 3 hits, a bush gives 4 berries (regrows after 60 s), and a grass tuft gives 3 fiber.

## Scoring

```
score = daysSurvived*1000 + wolvesDriven*50 + structuresBuilt*150 + gatheredTotal*5
```

- `daysSurvived` — full nights you have lived through.
- `wolvesDriven` — wolves you drove off (axe to 0 hp).
- `structuresBuilt` — campfires, walls and torches placed.
- `gatheredTotal` — every resource you collected.

## Run instructions

There is no build step. Serve the `game/` folder over HTTP and open `game/index.html`. Any static file server works:

```bash
# from the repository root
python3 -m http.server 8000
# then visit http://localhost:8000/game/
```

Or with Node:

```bash
npx serve game
```

Open the served `game/index.html` in a modern browser. Screenshot staging is also available via query string: `index.html?shot=start|play|rush|end&seed=N`, which runs a deterministic scene, paints it, sets `window.__shotReady` and freezes the sim (`window.__shotError` is set by `window.onerror`).

## Source layout

```
game/
  index.html
  main.js
  src/
    config.js    CONFIG, PALETTE, RECIPES
    random.js    createRng(seed) -> {next, range, pick, int}, mulberry32(seed)
    world.js     createWorld(rng), step(state, input, dt), RECIPES + EVENT_* constants
    render.js    createRenderer(canvas), draw(state, screen, best), SCREEN_* constants
    input.js     createInput(canvas) -> {keys, mouse, clickQueue, actions}
    audio.js     createAudio() -> WebAudio procedural SFX, setMuted/muted/setNight
    shots.js     stageShot(state, shot, rng) -> {screen, best}
```

All modules are plain ES modules that import only the game's own `./src` files — no fetch, no network, no `Date`, no `Math.random` in the sim.
