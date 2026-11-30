import { CONFIG } from './config.js';

// Keyboard + mouse input controller (ES module, no build step, no network).

const MOVE_KEYS = new Set(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d']);
const ACTION_KEY_MAP = {
  space: 'swing',
  e: 'gather',
  '1': 'buildFire',
  '2': 'buildWall',
  '3': 'craftTorch',
  '4': 'cookMeal',
  q: 'eat',
  enter: 'confirm',
  r: 'restart',
  p: 'pause',
  escape: 'pause',
  m: 'mute'
};
const PREVENT_DEFAULT = new Set([
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
  ' ', 'enter', 'escape', 'r', 'w', 'a', 's', 'd',
  '1', '2', '3', '4', 'q', 'e', 'm', 'p'
]);

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, get left() { return this.down; } };
  const clickQueue = []; // { x, y, t }

  const canvasInGame = (target) => target === canvas || canvas.contains(target);
  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / Math.max(1, rect.width);
    const sy = canvas.height / Math.max(1, rect.height);
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  }

  function keyOf(e) {
    return (e.key || '').toLowerCase();
  }

  function onKeyDown(e) {
    const k = keyOf(e);
    if (!k) return;
    if (PREVENT_DEFAULT.has(k) || MOVE_KEYS.has(k)) e.preventDefault();
    keys.add(k);
    if (e.repeat) return;
    const action = ACTION_KEY_MAP[k];
    if (action) pushAction(action, e.timeStamp);
  }

  function onKeyUp(e) {
    const k = keyOf(e);
    if (k) keys.delete(k);
  }

  function onBlur() {
    keys.clear();
    mouse.down = false;
  }

  function onMouseMove(e) {
    if (!canvasInGame(e.target)) return;
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
  }

  function onMouseDown(e) {
    if (!canvasInGame(e.target)) return;
    e.preventDefault();
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    clickQueue.push({ x: p.x, y: p.y, t: e.timeStamp, button: e.button });
    // Mouse click doubles as primary action on targets; the world consumes
    // the queue each frame (Space also arms a swing, so clicking to attack is
    // optional but supported).
    const action = (e.button === 0) ? 'swing' : null;
    if (action) pushAction(action, e.timeStamp);
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onContextMenu(e) {
    if (canvasInGame(e.target)) e.preventDefault();
  }

  let actionListeners = [];
  function pushAction(name, t) {
    actions._raw.push({ name, t: t != null ? t : performance.timeStamp() });
  }

  // Fixed action surface returned to the game loop.
  const actions = {
    _raw: [], // event queue, drained each frame
    gather: null, swing: null, buildFire: null, buildWall: null,
    craftTorch: null, cookMeal: null, eat: null, confirm: null,
    restart: null, pause: null, mute: null
  };

  function drainActions() {
    const out = { gather: 0, swing: 0, buildFire: 0, buildWall: 0, craftTorch: 0, cookMeal: 0, eat: 0, confirm: 0, restart: 0, pause: 0, mute: 0 };
    const raw = actions._raw;
    for (let i = raw.length - 1; i >= 0; i--) {
      const a = raw[i];
      if (typeof out[a.name] === 'number') out[a.name] += 1;
    }
    raw.length = 0;
    return out;
  }

  function wire() {
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('contextmenu', onContextMenu);
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('contextmenu', onContextMenu);
  }

  wire();

  return {
    keys, mouse, clickQueue,
    get clicks() { return clickQueue.length; },
    takeClicks(limit) {
      const n = Math.min(clickQueue.length, limit > 0 ? limit : clickQueue.length);
      const out = clickQueue.splice(0, n);
      return out;
    },
    clearClicks() { clickQueue.length = 0; },
    drainActions,
    actions,
    reset() { keys.clear(); mouse.down = false; clickQueue.length = 0; },
    // convenience booleans
    isDown(k) { return keys.has((k || '').toLowerCase()); },
    wire,
    dispose
  };
}
