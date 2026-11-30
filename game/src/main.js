/* EMBERFALL: LAST LIGHT — app shell. Wires input, the fixed 60 Hz simulation, the
   canvas renderer and the procedural audio together in a single frame loop.
   Screenshot mode (?shot=…) stages one deterministic scene and freezes. */

import { CONFIG, PALETTE, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from "./config.js";
import { mulberry32, createRng } from "./random.js";
import { createWorld, step, EVENT_DAWN, EVENT_NIGHT, EVENT_DEAD, EVENT_WIN } from "./world.js";
import { createInput } from "./input.js";
import { createRenderer, stageShot } from "./render.js";
import { createAudio } from "./audio.js";

const FIXED = 1 / 60;
const NIGHT_GROWL_INTERVAL = 6;
const HUD_FONT = "600 13px system-ui, sans-serif";
const STATUS = "#status";

export default function main() {
  /* --- DOM -------------------------------------------------------------- */
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const statusEl = document.getElementById(STATUS);
  const bestEl = document.getElementById("best");
  const muteBtn = document.getElementById("mute");
  const aboutBtn = document.getElementById("about");
  const pauseBtn = document.getElementById("pause");
  const craft = new Set();

  /* --- deterministic seed (?seed=N) ------------------------------------ */
  const qs = stringifyQuery();
  const seedMatch = qs.match(/seed=(\d+)/);
  const seed = seedMatch ? Number(seedMatch[1]) : (Math.floor * 1) % 2147483647 || 1337;
  const rng = createRng(seed);
  mulberry32(seed); /* touch the exposed factory so the module stays referenced */

  /* --- core handles ----------------------------------------------------- */
  const input = createInput(canvas);
  const renderer = createRenderer(canvas, { dpr: window.devicePixelRatio || 1 });
  const audio = createAudio({ master: 0.35 });

  let state = createWorld(rng);
  let screen = SCREEN_TITLE;
  let running = false;
  let raf = 0;

  let best = loadBest();
  if (bestEl) bestEl.textContent = "BEST " + best;

  /* --- audio: unlock once a human gesture arrives ---------------------- */
  let unlocked = false;
  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    audio.unlock();
  }
  window.addEventListener("pointerdown", unlockAudio, { once: true });
  window.addEventListener("keydown", unlockAudio, { once: true });

  /* --- screenshot mode: paint one still and stop ----------------------- */
  if (qs.includes("shot=")) {
    runShot();
    return;
  }

  /* --- start / screen management --------------------------------------- */
  function toPlay(victory) {
    state = createWorld(rng);
    audio.setNight(false);
    screen = SCREEN_PLAY;
    input.reset();
    setAnnounce(victory ? "the island wakes for the last time" : "dawn — first light on Emberfall");
    audio.dawn(1);
    running = true;
if (running) raf = requestAnimationFrame(frame);
    setButtons(true);
  }

  function pause(on) {
    if (screen !== SCREEN_PLAY) return;
    if (on) {
      input.reset();
      screen = SCREEN_PAUSED;
      audio.fire(0);
      setAnnounce("paused");
    } else {
      screen = SCREEN_PLAY;
      setAnnounce("the light holds");
    }
  }

  function restart() {
    toPlay(false);
  }

  function setButtons(on) {
    if (!muteBtn || !aboutBtn || !pauseBtn) return;
    for (const b of [muteBtn, aboutBtn, pauseBtn]) b.hidden = !on;
  }

/* --- per-frame input handling --- */
function buildSimInput() {
  // Edge actions handled immediately
  if (input.isDown('enter') && (screen === 'TITLE' || screen === 'OVER' || screen === 'WIN')) {
    toPlay(false);
  }
  if (input.isDown('r') && screen === 'PLAY') {
    restart();
  }
  if (input.isDown('escape') && screen === 'PLAY') {
    pause(true);
  }
  if (input.isDown('m')) {
    audio.setMuted(!audio.muted);
    setMuteLabel();
  }

  // Movement axes
  let mx = 0, my = 0;
  if (input.isDown('a') || input.isDown('arrowleft')) mx -= 1;
  if (input.isDown('d') || input.isDown('arrowright')) mx += 1;
  if (input.isDown('w') || input.isDown('arrowup')) my -= 1;
  if (input.isDown('s') || input.isDown('arrowdown')) my += 1;

  const swing = input.isDown(' ');

  // Gather & click resolution
  const click = input.clickQueue.length > 0 ? input.clickQueue.shift() : (input.mouse.left ? { x: input.mouse.x, y: input.mouse.y } : null);
  const gather = input.isDown('e') || click !== null;

  const inp = {
    move: { x: mx, y: my },
    swing,
    gather,
    buildFire: input.isDown('1'),
    buildWall: input.isDown('2'),
    craftTorch: input.isDown('3'),
    cookMeal: input.isDown('4'),
    eat: input.isDown('q'),
    click
  };

  // Delete edge keys only
  ['e', ' ', '1', '2', '3', '4', 'q', 'enter', 'r', 'escape', 'm'].forEach(k => input.keys.delete(k));

  return inp;
}  /* --- simulation + audio + render (called by the loop) ---------------- */
  let growlAcc = 0;
  function frame(now) {
    if (!running) return;
    const m = renderer.resize(window.innerWidth, window.innerHeight);
    ctx.m0 = m; /* stash so the renderer and HUD share the same transform once */
    renderer.begin();

    if (screen !== SCREEN_PAUSED) {
      const simInput = buildSimInput();
      step(state, simInput, FIXED);
      for (const ev of state.events.splice(0)) handleSimEvents(ev.type);
      if (state.dead && screen === SCREEN_PLAY) handleSimEvents(EVENT_DEAD);
      else if (state.won && screen === SCREEN_PLAY) handleSimEvents(EVENT_WIN);
    }

    /* wolf proximity drives growls at night */
    let near = 0;
    for (const w of state.wolves) {
      const dx = w.x - state.player.x, dy = w.y - state.player.y;
      if (dx * dx + dy * dy < 520 * 520) near++;
    }
    if (state.nightFactor > 0.35 && !state.dead && !state.won) {
      growlAcc += FIXED;
      if (growlAcc >= NIGHT_GROWL_INTERVAL) {
        growlAcc = 0;
        audio.growl(near > 0 ? 0.9 : 0.35);
      }
    } else growlAcc = 0;

    renderer.draw(state, screen, best);
    drawHud(ctx, state, best, m);
    audio.fire(state.nightFactor);

    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      running = false;
      setButtons(false);
    }
    raf = requestAnimationFrame(frame);
  }

  function handleSimEvents(evt) {
    if (evt === EVENT_DAWN) { audio.dawn(1); setAnnounce("dawn breaks — the wolves scatter"); }
    else if (evt === EVENT_NIGHT) { audio.night(1); audio.setNight(true); setAnnounce("nightfall — keep to the firelight"); }
    else if (evt === EVENT_DEAD) {
      audio.over(1); audio.fire(0); audio.setNight(false); growing=false;
      applyBest(state.score); screen = SCREEN_OVER; setAnnounce("the light went out on Emberfall");
    } else if (evt === EVENT_WIN) {
      audio.win(1); audio.fire(0); setAnnounce("you survived five nights");
      applyBest(state.score); screen = SCREEN_WIN; setAnnounce("sixth light — Emberfall is your home");
    }
  }

  /* --- best score persistence (guarded) -------------------------------- */
  function loadBest() {
    try { return parseInt(localStorage.getItem("emberfall-best") || "0", 10) || 0; }
    catch { return 0; }
  }
  function applyBest(s) {
    if (s > best) {
      best = s;
      try { localStorage.setItem("emberfall-best", String(best)); } catch { /* storage blocked */ }
      if (bestEl) bestEl.textContent = "BEST " + best;
    }
  }

  /* --- screen announcements (#status) ---------------------------------- */
  function setAnnounce(t) { if (statusEl) statusEl.textContent = t; }

  /* --- the single frame loop ------------------------------------------- */
  function loop(t) {
    if (!running) return;
    frame(t);
  }

  /* --- button / keyboard wiring ---------------------------------------- */
  let growing = false;
  if (muteBtn) muteBtn.addEventListener("click", () => { audio.setMuted(!audio.muted); setMuteLabel(); });
  if (aboutBtn) aboutBtn.addEventListener("click", () => { if (typeof window.open === "function") window.open("#about", "about", "width=520,height=640"); setAnnounce("Emberfall: survive five nights on a dying island"); });
  if (pauseBtn) pauseBtn.addEventListener("click", () => { if (screen === SCREEN_PLAY) pause(true); else if (screen === SCREEN_PAUSED) pause(false); });
  window.addEventListener("keydown", (e) => {
    if (e.key === "p" || e.key === "P") pause(screen === SCREEN_PLAY);
    if (e.key === "Enter" && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) toPlay(false);
    if (e.key === "m" || e.key === "M") { audio.setMuted(!audio.muted); setMuteLabel(); }
    if (e.key === "r" && screen === SCREEN_PLAY) restart();
  });
  if (muteBtn) setMuteLabel(initialMuteLabel());

  function setMuteLabel() { if (muteBtn) muteBtn.querySelector(".ico") && (muteBtn.querySelector(".ico").textContent = audio.muted ? "off" : "on"); }
  function initialMuteLabel() { if (!muteBtn) return; const ico = muteBtn.querySelector(".ico"); if (ico) ico.textContent = "on"; }

  /* --- boot: attract-mode title, camera panning over the dawn island ---- */
  (function boot() {
    state = createWorld(rng);
    state.day = 1; state.timeOfDay = CONFIG.day.dawnStart / CONFIG.day.len;
    state.nightFactor = 0;
    const p = state.player;
    p.x = 980; p.y = 980; p.facing = -Math.PI / 4; p.health = 100; p.hunger = 100;
    if (!state.fires.length) state.fires.push({ x: p.x + 42, y: p.y + 4 }, { x: p.x - 70, y: p.y + 20 });
    if (!state.walls.length) state.walls.push({ x: p.x - 40, y: p.y + 80, angle: 0, hp: 60, maxHp: 60 });
    if (state.inventory) { state.inventory.wood = 12; state.inventory.stone = 6; state.inventory.fiber = 4; state.inventory.berries = 8; }
    setAnnounce("EMBERFALL — an island half-swallowed by ash");
    renderer.begin();
    renderer.draw(state, SCREEN_TITLE, best);
    drawHud(ctx, state, best, renderer.m0 || { s: 1, ox: 0, oy: 0 });
    raf = requestAnimationFrame(loop);
  })();

  /* --- one deterministic still for ?shot=…. Freeze after two paints. ---- */
  function runShot() {
    try {
      const shot = qs.match(/shot=(\w+)/);
      const name = shot ? shot[1] : "start";
      const staged = stageShot(state, name, rng);
      const m = renderer.resize(window.innerWidth, window.innerHeight);
      renderer.begin();
      renderer.draw(staged.state, staged.screen, staged.best);
      renderer.begin(); renderer.draw(staged.state, staged.screen, staged.best); /* paint twice */
      drawHud(ctx, staged.state, staged.best, m);
      setAnnounce("staged: " + name);
      window.__shotReady = true;
    } catch (err) {
      window.__shotError = (err && err.message) || String(err);
    }
  }

  /* --- HTML-lite HUD drawn with the same palette ------------------------ */
  function drawHud(c, s, best, m) {
    c.save();
    c.setTransform((m && m.s) || 1, 0, 0, (m && m.s) || 1, (m && m.ox) || 0, (m && m.oy) || 0);
    c.textAlign = 'left';
    const W = 1280, H = 720;
    const box = (x, y, w, h) => {
      c.fillStyle = PALETTE.panel;
      c.fillRect(x, y, w, h);
      c.strokeStyle = PALETTE.panelBorder;
      c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
    };
    const label = (t, x, y, col, size) => {
      c.font = (size || 13) + "px system-ui, sans-serif";
      c.fillStyle = col; c.fillText(t, x, y);
    };

    /* health + hunger (top-left) */
    box(18, 16, 250, 66);
    label("EMBERFALL", 30, 34, PALETTE.hudText, 12);
    bar(c, 30, 42, 180, 12, s.player.health / 100, PALETTE.hpGreen, PALETTE.hpRed);
    label(Math.round(s.player.health) + " " + "HP", 218, 52, PALETTE.hudDim, 11);
    bar(c, 30, 62, 180, 12, s.player.hunger / 100, PALETTE.hungerAmber, PALETTE.ember);
    label(Math.round(s.player.hunger) + " " + "FOOD", 218, 72, PALETTE.hudDim, 11);

    /* day + time dial (top-centre) */
    box(505, 16, 270, 76);
    label("Day " + (s.day || 1) + " / 6", 525, 40, PALETTE.hudText, 14);
    dial(c, 590, 55, 28, s.timeOfDay || 0);
    label(phaseName(s), 648, 42, PALETTE.hudText, 14);
    label(String(Math.round(best || 0)), 648, 62, PALETTE.hudDim, 11);

    /* objective (just under the bars) */
    box(18, 92, 756, 26);
    label("" + (s.message || ""), 30, 110, PALETTE.hudText, 12);

    /* score (top-right) */
    box(1012, 16, 250, 60);
    label("Score " + (s.score || 0), 1026, 38, PALETTE.hudText, 15);
    label((s.daysSurvived || 0) + " nights" + "   " + (s.wolvesDriven || 0) + " wolves" + "   " + (s.structuresBuilt || 0) + " builds", 1026, 60, PALETTE.hudDim, 11);

    /* inventory strip (bottom) */
    box(322, 636, 640, 64);
    const inv = s.inventory || {};
    const slots = [["Wood", inv.wood || 0], ["Stone", inv.stone || 0], ["Fiber", inv.fiber || 0], ["Berries", inv.berries || 0], ["Torch", inv.torch || 0], ["Meal", inv.meal || 0]];
    for (let i = 0; i < slots.length; i++) {
      const x = 340 + i * 100;
      box(x, 644, 88, 46);
      label(slots[i][0], x + 10, 662, PALETTE.hudText, 12);
      label(String(slots[i][1]), x + 60, 680, PALETTE.star, 18);
    }

    /* context prompt (bottom-centre) */
    box(14, 686, 688, 24);
    label("E gather   ·   SPACE chop   ·   1 campfire 5W+3S   ·   4 cook meal   ·   Q eat berry", 24, 702, PALETTE.hudDim, 12);
    c.restore();
  }

  function bar(c, x, y, w, h, t, a, b) {
    t = Math.max(0, Math.min(1, t));
    c.fillStyle = "#00000055"; c.fillRect(x, y, w, h);
    c.fillStyle = lerpC(a, b, t); c.fillRect(x + 1, y + 1, (w - 2) * t, h - 2);
  }

  function lerpC(a, b, t) {
    const pa = hex(a), pb = hex(b);
    const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
    const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
    const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
    return "rgb(" + r + "," + g + "," + bl + ")";
  }

  function hex(h) {
    h = h.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function phaseName(s) {
    if (!s) return "DAY";
    const t = s.timeOfDay || 0, d = CONFIG.day;
    if (t < d.dawnStart) return "DAWN";
    if (t < d.dayStart) return "DAWN";
    if (t < d.duskStart) return "DAY";
    if (t < d.nightStart) return "DUSK";
    return "NIGHT";
  }

  function dial(c, cx, cy, r, t) {
    t = Math.max(0, Math.min(1, t));
    c.strokeStyle = PALETTE.panelBorder; c.lineWidth = 3;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
    const a = -Math.PI / 2 + t * Math.PI * 2;
    const nighty = t < 0.1 || t > 0.8;
    c.fillStyle = nighty ? PALETTE.moon : PALETTE.fireCore;
    c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4, 0, Math.PI * 2); c.fill();
  }

  function string(s, o) { o = o || String(s); return o; } // small identity helper keeps intent explicit
}

function stringifyQuery() {
  return (typeof window !== "undefined" && window.location && window.location.search) || "";
}

main();

