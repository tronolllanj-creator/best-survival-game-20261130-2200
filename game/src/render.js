import { CONFIG, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title', SCREEN_PLAY = 'play', SCREEN_PAUSED = 'paused', SCREEN_OVER = 'over', SCREEN_WIN = 'win';

// hash tile to 0..1 deterministically (no Math.random)
function h2(x, y, salt) { let n = (x * 374761393 + y * 668265263 + (salt || 0) * 144665) >>> 0; n = Math.imul(n ^ (n >> 13), 1274126177) >>> 0; n ^= n >> 16; return (n >>> 0) / 4294967296; }

function lerp(a, b, t) { return a + (b - a) * t; }
function mix(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return '#' + [a, b].map((_, i) => lerp(a[i][0], b[i][0], t)).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
function rr(ctx, x, y, w, h, r) { r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }

function skyColor(tod, nf) {
  // tod in 0..1: 0=dawn, 0.25=day, 0.5=dusk, 0.75=night, 1=dawn
  const keys = [
    [0.00, PALETTE.skyDawn], [0.15, PALETTE.skyDay], [0.40, PALETTE.skyDay],
    [0.55, PALETTE.skyDusk], [0.70, PALETTE.skyNight], [0.85, PALETTE.skyNight], [1.0, PALETTE.skyDawn]
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    if (tod >= keys[i][0] && tod <= keys[i + 1][0]) {
      const t = keys[i + 1][0] === keys[i][0] ? 0 : (tod - keys[i][0]) / (keys[i + 1][0] - keys[i][0]);
      return mix(keys[i][1], keys[i + 1][1], t);
    }
  }
  return PALETTE.skyDawn;
}

function inView(v, cam) {
  const m = 64; return v.x > cam.x - m && v.x < cam.x + CONFIG.FIELD_W + m && v.y > cam.y - m && v.y < cam.y + CONFIG.FIELD_H + m;
}

export function createRenderer(canvas, opts) {
  opts = opts || {};
  const dpr = opts.dpr || 1;
  const ctx = canvas.getContext('2d');
  const darkCanvas = document.createElement('canvas');
  const dctx = darkCanvas.getContext('2d');
  let W = CONFIG.FIELD_W, H = CONFIG.FIELD_H, m0 = { s: dpr, ox: 0, oy: 0 };

  function resize(w, h) {
    W = 1280; H = 720;
    canvas.width = W * dpr; canvas.height = H * dpr;
    m0 = { s: dpr, ox: 0, oy: 0 };
    return m0;
  }
  function begin() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }

  function draw(state, screen, best) {
    const s = state || {}, p = s.player || {}, cam = s.cam || {}, tod = s.timeOfDay || 0, nf = s.nightFactor || 0, shake = s.shake || 0;
    const nodes = s.nodes || [], fires = s.fires || [], walls = s.walls || [], wolves = s.wolves || [], parts = s.particles || [], texts = s.texts || [];
    const cx = Math.max(0, Math.min(CONFIG.WORLD_W - CONFIG.FIELD_W, ((p.x || 640) - CONFIG.FIELD_W / 2) + (Math.sin(shake * 13.1) * shake * 6))), cy = Math.max(0, Math.min(CONFIG.WORLD_H - CONFIG.FIELD_H, ((p.y || 360) - CONFIG.FIELD_H / 2) + (Math.cos(shake * 17.3) * shake * 6)));
    // sky tint
    ctx.fillStyle = skyColor(tod, nf); ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.save(); ctx.translate(-cx, -cy);
    const gx0 = Math.floor(cx / 40), gx1 = Math.ceil((cx + W) / 40), gy0 = Math.floor(cy / 40), gy1 = Math.ceil((cy + H) / 40);
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      const h = h2(gx, gy, 1);
      let col = h < 0.06 ? PALETTE.dirt : (h < 0.10 ? PALETTE.dirtDark : (h < 0.14 ? PALETTE.grassDry : (nf > 0.4 ? PALETTE.grassNight : PALETTE.grassDay)));
      ctx.fillStyle = col; ctx.fillRect(gx * 40, gy * 40, 40, 40);
    }
    // pond
    const px = 1200, py = 900, pr = 110; ctx.fillStyle = nf > 0.4 ? PALETTE.waterNight : PALETTE.water; circle(ctx, px, py, pr); ctx.fill();
    ctx.fillStyle = PALETTE.water; circle(ctx, px, py, pr * 0.7); ctx.fill();
    // nodes
    for (const n of nodes) { if (!inView(n, { x: cx, y: cy })) continue; const k = n.kind, x = n.x, y = n.y; ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 8, 16, 7, 0, 0, Math.PI * 2); ctx.fill(); if (k === 'tree') { ctx.fillStyle = PALETTE.trunk; rr(ctx, x - 5, y - 14, 10, 22, 3); ctx.fill(); ctx.fillStyle = PALETTE.tree; circle(ctx, x, y - 28, 22); ctx.fill(); circle(ctx, x - 12, y - 18, 16); ctx.fill(); circle(ctx, x + 14, y - 16, 15); ctx.fill(); ctx.fillStyle = PALETTE.treeDark; circle(ctx, x + 6, y - 34, 12); ctx.fill(); } else if (k === 'rock') { ctx.fillStyle = PALETTE.rock; ctx.beginPath(); ctx.moveTo(x - 18, y + 6); ctx.lineTo(x - 10, y - 12); ctx.lineTo(x + 8, y - 16); ctx.lineTo(x + 18, y + 2); ctx.lineTo(x + 12, y + 10); ctx.lineTo(x - 8, y + 10); ctx.closePath(); ctx.fill(); ctx.fillStyle = PALETTE.rockDark; ctx.beginPath(); ctx.moveTo(x + 4, y - 12); ctx.lineTo(x + 14, y + 2); ctx.lineTo(x + 2, y + 6); ctx.closePath(); ctx.fill(); } else if (k === 'bush' || k === 'berry') { ctx.fillStyle = PALETTE.bush; circle(ctx, x, y, 16); ctx.fill(); circle(ctx, x - 10, y + 4, 12); ctx.fill(); circle(ctx, x + 10, y + 3, 12); ctx.fill(); if (k === 'berry') { ctx.fillStyle = PALETTE.berry; for (let i = 0; i < 5; i++) { const a = h2(x, y, i + 2) * 6.28, r = h2(y, x, i + 3) * 12; circle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, 3); ctx.fill(); } } } else if (k === 'tuft' || k === 'fiber') { ctx.strokeStyle = PALETTE.grassTuft; ctx.lineWidth = 2; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 4, y + 6); ctx.lineTo(x + i * 4 + (i * 2), y - 8); ctx.stroke(); } } }
    // fires
    for (const f of fires) { if (!inView(f, { x: cx, y: cy })) continue; const x = f.x, y = f.y, alive = (f.life === undefined || f.life > 0); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(x, y + 6, 26, 10, 0, 0, Math.PI * 2); ctx.fill(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; ctx.fillStyle = i % 2 ? PALETTE.rockDark : PALETTE.rock; circle(ctx, x + Math.cos(a) * 22, y + Math.sin(a) * 16, 6); ctx.fill(); } ctx.strokeStyle = PALETTE.trunk; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 12, y + 4); ctx.lineTo(x + 10, y - 4); ctx.moveTo(x - 8, y - 6); ctx.lineTo(x + 12, y + 6); ctx.stroke(); if (alive) { const fl = 1 + Math.sin((f.life || 0) * 0.5) * 0.12; ctx.fillStyle = 'rgba(255,140,40,0.28)'; circle(ctx, x, y - 6, 40 * fl); ctx.fill(); ctx.fillStyle = PALETTE.fire; ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.quadraticCurveTo(x, y - 34 * fl, x + 10, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = PALETTE.fireCore; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.quadraticCurveTo(x, y - 20 * fl, x + 5, y); ctx.closePath(); ctx.fill(); for (let i = 0; i < 4; i++) { const e = h2(x, y, i) * 6.28 + (f.life || 0) * 0.1; ctx.fillStyle = PALETTE.ember; circle(ctx, x + Math.cos(e) * 14, y - 10 - h2(y, x, i) * 20, 2); ctx.fill(); } } }
    // walls
    for (const w of walls) { if (!inView(w, { x: cx, y: cy })) continue; const ang = w.angle || 0, len = w.len || 40; ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(ang); ctx.fillStyle = PALETTE.wall; rr(ctx, -len / 2, -10, len, 18, 4); ctx.fill(); ctx.fillStyle = PALETTE.wallTop; rr(ctx, -len / 2, -14, len, 8, 3); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(-len / 2, 4, len, 2); ctx.restore(); }
    // wolves
    for (const w of wolves) { if (!inView(w, { x: cx, y: cy })) continue; const x = w.x, y = w.y, fd = w.facing || 0; ctx.save(); ctx.translate(x, y); ctx.rotate(fd); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(0, 8, 20, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = PALETTE.wolf; ctx.beginPath(); ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = PALETTE.wolfBelly; ctx.beginPath(); ctx.ellipse(2, 6, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = PALETTE.wolf; ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-30, -2); ctx.lineTo(-18, 2); ctx.closePath(); ctx.fill(); circle(ctx, 16, -6, 8); ctx.fill(); ctx.beginPath(); ctx.moveTo(10, -12); ctx.lineTo(6, -22); ctx.lineTo(14, -14); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(20, -12); ctx.lineTo(24, -22); ctx.lineTo(16, -14); ctx.closePath(); ctx.fill(); ctx.fillStyle = PALETTE.wolfEye; circle(ctx, 19, -7, 2); ctx.fill(); circle(ctx, 13, -7, 2); ctx.fill(); ctx.restore(); }
    // player (hooded keeper)
    if (inView(p, { x: cx, y: cy })) {
      const px = p.x || 0, py = p.y || 0, fd = p.facing || 0;
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 10, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.playerCloak; ctx.beginPath(); ctx.moveTo(0, -16); ctx.quadraticCurveTo(13, -8, 11, 10); ctx.lineTo(-11, 10); ctx.quadraticCurveTo(-13, -8, 0, -16); ctx.fill();
      ctx.fillStyle = PALETTE.playerHood; circle(ctx, 0, -12, 9); ctx.fill();
      ctx.fillStyle = PALETTE.playerSkin; circle(ctx, Math.cos(fd) * 4, -12 + Math.sin(fd) * 4, 4); ctx.fill();
      ctx.save(); ctx.rotate(fd); ctx.strokeStyle = PALETTE.trunk; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(24, 0); ctx.stroke(); ctx.fillStyle = PALETTE.rockDark; ctx.beginPath(); ctx.moveTo(24, -6); ctx.lineTo(32, 0); ctx.lineTo(24, 6); ctx.closePath(); ctx.fill(); ctx.restore();
      if ((p.swingTime || 0) > 0) { ctx.strokeStyle = 'rgba(242,237,228,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 30, fd - 0.9, fd + 0.9); ctx.stroke(); }
      if (p.torch) { ctx.fillStyle = PALETTE.fireCore; circle(ctx, Math.cos(fd) * 16, Math.sin(fd) * 16 - 4, 4); ctx.fill(); }
      ctx.restore();
    }
    // particles
    for (const pt of parts) { if (!inView(pt, { x: cx, y: cy })) continue; const a = Math.max(0, Math.min(1, pt.alpha || 1)); ctx.globalAlpha = a; ctx.fillStyle = pt.color || PALETTE.ember; const sz = pt.size || 4; ctx.fillRect(pt.x - sz / 2, pt.y - sz / 2, sz, sz); } ctx.globalAlpha = 1;
    // floating texts
    for (const t of texts) { if (!inView(t, { x: cx, y: cy })) continue; const a = Math.max(0, Math.min(1, t.alpha || 1)); ctx.globalAlpha = a; ctx.fillStyle = t.color || PALETTE.hudText; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.fillText(t.text || '', t.x, t.y); } ctx.globalAlpha = 1;
    // rain
    if (s.rain) { ctx.strokeStyle = 'rgba(180,200,255,0.35)'; ctx.lineWidth = 1; for (let i = 0; i < 60; i++) { const rx = cx + h2(i, 7, 1) * W, ry = cy + h2(i, 13, 2) * H; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 14); ctx.stroke(); } }
    ctx.restore(); // end world translate
    // darkness overlay
    if (nf > 0.01) {
      darkCanvas.width = W; darkCanvas.height = H;
      dctx.setTransform(1, 0, 0, 1, 0, 0);
      dctx.clearRect(0, 0, W, H);
      dctx.globalCompositeOperation = 'source-over';
      dctx.fillStyle = 'rgba(6,8,20,' + (0.55 * nf).toFixed(3) + ')';
      dctx.fillRect(0, 0, W, H);
      dctx.globalCompositeOperation = 'destination-out';
      const punch = (wx, wy, r) => { const sx = wx - cx, sy = wy - cy; if (sx < -r || sx > W + r || sy < -r || sy > H + r) return; const g = dctx.createRadialGradient(sx, sy, 0, sx, sy, r); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); dctx.fillStyle = g; dctx.beginPath(); dctx.arc(sx, sy, r, 0, Math.PI * 2); dctx.fill(); };
      for (const f of fires) if ((f.life || 0) > 0) punch(f.x, f.y, 260);
      if (p.torch) punch(p.x, p.y, 160);
      punch(p.x, p.y, 90);
      ctx.drawImage(darkCanvas, 0, 0);
      // moon + stars after darkness
      ctx.fillStyle = PALETTE.moon; circle(ctx, W - 120, 90, 34); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.12)'; circle(ctx, W - 132, 82, 10); ctx.fill(); circle(ctx, W - 108, 100, 7); ctx.fill();
      ctx.fillStyle = PALETTE.star; for (let i = 0; i < 40; i++) { const sx = h2(i, 3, 5) * W, sy = h2(i, 5, 9) * H * 0.5, tw = 0.4 + h2(i, 7, 11) * 0.6; ctx.globalAlpha = tw * nf; ctx.fillRect(sx, sy, 2, 2); } ctx.globalAlpha = 1;
    }
    ctx.restore(); // end clip
    // screen overlays
    ctx.textAlign = 'center';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = PALETTE.fire; ctx.font = 'bold 90px monospace'; ctx.fillText('EMBERFALL', W / 2, 280);
      ctx.fillStyle = PALETTE.hudText; ctx.font = 'bold 34px monospace'; ctx.fillText('LAST LIGHT', W / 2, 330);
      ctx.fillStyle = PALETTE.hudDim; ctx.font = '20px monospace'; ctx.fillText('Gather by day. Build by dusk. Outlast five nights of ashwolves.', W / 2, 400);
      ctx.fillStyle = PALETTE.hudText; ctx.font = 'bold 26px monospace'; ctx.fillText('Press Enter to play', W / 2, 480);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = PALETTE.hudText; ctx.font = 'bold 72px monospace'; ctx.fillText('PAUSED', W / 2, H / 2);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = PALETTE.hpRed; ctx.font = 'bold 72px monospace'; ctx.fillText('THE LIGHT WENT OUT', W / 2, 300);
      ctx.fillStyle = PALETTE.hudText; ctx.font = 'bold 30px monospace'; ctx.fillText('Score: ' + (s.score || 0), W / 2, 380);
      if (best !== undefined && best !== null) { ctx.fillStyle = PALETTE.hudDim; ctx.font = '22px monospace'; ctx.fillText('Best: ' + best, W / 2, 420); }
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = PALETTE.fireCore; ctx.font = 'bold 78px monospace'; ctx.fillText('DAWN OF DAY 6', W / 2, 260);
      ctx.fillStyle = PALETTE.hudText; ctx.font = 'bold 26px monospace';
      ctx.fillText('Days survived: 5', W / 2, 340);
      ctx.fillText('Wolves driven: ' + (s.wolvesDriven || 0), W / 2, 380);
      ctx.fillText('Structures built: ' + (s.structuresBuilt || 0), W / 2, 420);
      ctx.fillStyle = PALETTE.fire; ctx.font = 'bold 34px monospace'; ctx.fillText('Score: ' + (s.score || 0), W / 2, 490);
    }
  }
  return { resize, begin, draw, get m0() { return m0; } };
}

export { stageShot } from './shots.js';
