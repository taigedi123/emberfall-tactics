// All drawing: the board and its terrain, unit figures (a distinct
// silhouette per class), movement / attack / ability overlays that never
// hide the board, the turn-order strip, the side panel with the damage
// forecast, combat log, banners and end screens. Pure presentation —
// it reads game state and never changes it.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, CLASSES } from './config.js';
import { key } from './board.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const PANEL_X = 812;
const PANEL_W = 444;

const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0; h = (h ^ (h >> 13)) >>> 0; return (h % 1000) / 1000; };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, colour, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function wrap(ctx, s, x, y, maxW, size, colour, lineH = size + 5) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, colour, 'left', 500); yy += lineH; line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, colour, 'left', 500);
  return yy + lineH;
}

// ---------------------------------------------------------------- terrain
function drawTile(ctx, ch, x, y, px, py) {
  const even = (x + y) % 2 === 0;
  const base = { '.': even ? '#5d7d43' : '#55753d', r: '#b39a68', f: '#3d6034', h: '#8a7a4a',
                 F: '#7d7f88', w: '#2e6b9e', m: '#5a5a63' }[ch];
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  // speckles
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + 6 + hash(x, y, i) * 52, py + 6 + hash(y, x, i + 9) * 52, 3, 2);
  if (ch === 'f') {
    for (const [ox, oy, s] of [[18, 40, 15], [40, 30, 18], [28, 50, 13]]) {
      ctx.fillStyle = '#274a26';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - s * 1.7); ctx.lineTo(px + ox - s * 0.62, py + oy); ctx.lineTo(px + ox + s * 0.62, py + oy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#356b33';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - s * 1.7); ctx.lineTo(px + ox - s * 0.4, py + oy - s * 0.45); ctx.lineTo(px + ox + s * 0.4, py + oy - s * 0.45); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a4030'; ctx.fillRect(px + ox - 2, py + oy, 4, 6);
    }
  } else if (ch === 'h') {
    ctx.strokeStyle = 'rgba(60,45,20,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + 32, py + 46, 20, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + 32, py + 46, 11, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#e8d9a0'; ctx.beginPath(); ctx.moveTo(px + 32, py + 8); ctx.lineTo(px + 38, py + 20); ctx.lineTo(px + 26, py + 20); ctx.closePath(); ctx.fill();
  } else if (ch === 'w') {
    ctx.strokeStyle = 'rgba(190,230,255,0.75)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 16 + hash(x, y, i) * 5;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) ctx.lineTo(px + 8 + s * 12, wy + Math.sin(s * 1.7 + i) * 3);
      ctx.stroke();
    }
  } else if (ch === 'm') {
    ctx.fillStyle = '#46464f';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 56); ctx.lineTo(px + 24, py + 14); ctx.lineTo(px + 36, py + 30); ctx.lineTo(px + 46, py + 10); ctx.lineTo(px + 58, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#83838f';
    ctx.beginPath(); ctx.moveTo(px + 24, py + 14); ctx.lineTo(px + 30, py + 26); ctx.lineTo(px + 20, py + 28); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px + 46, py + 10); ctx.lineTo(px + 51, py + 22); ctx.lineTo(px + 42, py + 24); ctx.closePath(); ctx.fill();
  } else if (ch === 'F') {
    ctx.fillStyle = '#9a9ca6'; ctx.fillRect(px + 8, py + 14, 48, 42);
    ctx.fillStyle = '#6e707c';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 13, py + 6, 8, 10);
    ctx.fillStyle = '#4a4c56'; ctx.fillRect(px + 26, py + 34, 12, 22);
    ctx.fillStyle = '#e8b64f'; ctx.beginPath(); ctx.moveTo(px + 32, py + 6); ctx.lineTo(px + 32, py - 2); ctx.lineTo(px + 44, py + 2); ctx.lineTo(px + 32, py + 6); ctx.fill();
  } else if (ch === 'r') {
    ctx.fillStyle = 'rgba(90,70,40,0.35)';
    for (let i = 0; i < 4; i++) ctx.beginPath(), ctx.ellipse(px + 12 + hash(x, y, i + 3) * 40, py + 12 + hash(y, x, i) * 40, 5, 3, 0, 0, 7), ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,26,18,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ------------------------------------------------------------------- units
export function drawFigure(ctx, u, cx, cy, scale = 1, time = 0) {
  const c = CLASSES[u.cls];
  const dir = u.side === 'hero' ? 1 : -1;
  const bob = Math.sin(time / 480 + u.id * 1.7) * 1.6;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(dir * scale, scale);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 24 - bob, 17, 5.5, 0, 0, 7); ctx.fill();
  if (u.cls === 'wraith') ctx.globalAlpha = 0.82;
  const big = u.cls === 'brute' || u.cls === 'warlord' ? 1.18 : 1;
  ctx.scale(big, big);
  // cloak / body
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(-13, 22); ctx.lineTo(-9, -8); ctx.quadraticCurveTo(0, -14, 9, -8); ctx.lineTo(13, 22);
  if (u.cls === 'wraith') { ctx.lineTo(7, 16); ctx.lineTo(2, 23); ctx.lineTo(-3, 16); ctx.lineTo(-8, 23); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.colour;
  ctx.beginPath();
  ctx.moveTo(-9, 22); ctx.lineTo(-6, -7); ctx.quadraticCurveTo(0, -11, 6, -7); ctx.lineTo(9, 22); ctx.closePath(); ctx.fill();
  // belt
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-8, 8, 16, 4);
  // head
  const skin = u.side === 'hero' ? '#f0c8a0' : '#c9a184';
  ctx.fillStyle = u.cls === 'wraith' ? '#dff6f7' : skin;
  ctx.beginPath(); ctx.arc(0, -16, 8, 0, 7); ctx.fill();
  // eyes
  ctx.fillStyle = u.cls === 'wraith' ? '#123a3e' : '#20242e';
  ctx.beginPath(); ctx.arc(3, -16, 1.4, 0, 7); ctx.fill();
  ctx.strokeStyle = c.dark; ctx.lineWidth = 4; ctx.lineCap = 'round';

  switch (u.cls) {
    case 'knight': {
      ctx.fillStyle = '#c8ccd6'; ctx.beginPath(); ctx.arc(0, -18, 9, Math.PI, 0); ctx.fill();
      ctx.fillRect(-9, -18, 18, 4);
      ctx.strokeStyle = '#e84f6a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-2, -27); ctx.quadraticCurveTo(-12, -24, -13, -14); ctx.stroke();
      // shield
      ctx.fillStyle = '#e8ecf4'; rr(ctx, 6, -6, 15, 22, 4); ctx.fill();
      ctx.strokeStyle = '#2b4f86'; ctx.lineWidth = 2; rr(ctx, 6, -6, 15, 22, 4); ctx.stroke();
      ctx.fillStyle = '#2b4f86'; ctx.fillRect(11.5, -3, 4, 16); ctx.fillRect(8, 2, 11, 4);
      // sword
      ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-19, -14); ctx.stroke();
      break;
    }
    case 'lancer': {
      ctx.fillStyle = '#8a6524'; ctx.beginPath(); ctx.arc(0, -19, 8.5, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-4, 16); ctx.lineTo(20, -26); ctx.stroke();
      ctx.fillStyle = '#e8ecf4'; ctx.beginPath(); ctx.moveTo(20, -26); ctx.lineTo(14, -24); ctx.lineTo(19, -18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e84f6a'; ctx.beginPath(); ctx.moveTo(17, -21); ctx.lineTo(4, -17); ctx.lineTo(16, -14); ctx.closePath(); ctx.fill();
      break;
    }
    case 'archer': {
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(-10, -10); ctx.lineTo(10, -10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(14, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
      const bx = 14 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(6, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(26, -2); ctx.stroke();
      break;
    }
    case 'mage': case 'hexer': {
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.moveTo(2, -38); ctx.lineTo(-11, -14); ctx.lineTo(11, -14); ctx.closePath(); ctx.fill();
      ctx.fillRect(-13, -16, 26, 4);
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(16, -18); ctx.stroke();
      const glow = 0.6 + 0.4 * Math.sin(time / 220 + u.id);
      ctx.fillStyle = u.cls === 'mage' ? `rgba(255,140,60,${glow})` : `rgba(190,120,255,${glow})`;
      ctx.beginPath(); ctx.arc(16, -22, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(16, -22, 2.4, 0, 7); ctx.fill();
      break;
    }
    case 'cleric': {
      ctx.strokeStyle = '#e8d9a0'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -19, 9, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.strokeStyle = '#9a8a5f'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(13, -20); ctx.stroke();
      ctx.strokeStyle = '#f2c94f'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(13, -26); ctx.lineTo(13, -12); ctx.moveTo(6, -20); ctx.lineTo(20, -20); ctx.stroke();
      break;
    }
    case 'brute': {
      ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-7, -22); ctx.quadraticCurveTo(-16, -26, -15, -17); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -22); ctx.quadraticCurveTo(15, -27, 15, -18); ctx.stroke();
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(22, -16); ctx.stroke();
      ctx.fillStyle = '#7a5a38'; ctx.beginPath(); ctx.arc(23, -18, 6, 0, 7); ctx.fill();
      break;
    }
    case 'skirm': {
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(-10, -11); ctx.lineTo(10, -11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#20242e'; ctx.fillRect(-7, -18, 14, 5); // mask
      ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(8, 4); ctx.lineTo(20, -4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-18, 12); ctx.stroke();
      break;
    }
    case 'wraith': {
      ctx.fillStyle = '#bfeef0';
      ctx.beginPath(); ctx.arc(0, -17, 9.5, Math.PI * 0.9, Math.PI * 2.1); ctx.lineTo(9, -8); ctx.lineTo(-9, -8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0e2e33';
      ctx.beginPath(); ctx.arc(2.5, -16, 1.8, 0, 7); ctx.arc(7, -16, 1.8, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(160,230,235,0.8)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.quadraticCurveTo(18, 2, 20, -8); ctx.stroke();
      break;
    }
    case 'warlord': {
      ctx.fillStyle = '#f2c94f';
      ctx.beginPath();
      ctx.moveTo(-10, -20); ctx.lineTo(-10, -30); ctx.lineTo(-5, -23); ctx.lineTo(0, -32); ctx.lineTo(5, -23); ctx.lineTo(10, -30); ctx.lineTo(10, -20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a1f2e';
      ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(-22, 24); ctx.lineTo(-8, 24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(24, -18); ctx.stroke();
      ctx.strokeStyle = '#f2c94f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(13, 8); ctx.stroke();
      break;
    }
  }
  if (u.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, u.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -4, 24, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawUnit(ctx, game, u, time) {
  const cx = u.px + TILE / 2, cy = u.py + TILE / 2 + 4;
  const spent = u.side === 'hero' && u.moved && u.acted && game.phase === 'player';
  if (game.selectedId === u.id) {
    const pulse = 3 + Math.sin(time / 180) * 2;
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 24 + pulse, 9 + pulse * 0.4, 0, 0, 7); ctx.stroke();
  }
  if (u.guarding) {
    ctx.strokeStyle = 'rgba(140,200,255,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 27, 0, 7); ctx.stroke();
  }
  ctx.save();
  if (spent) ctx.globalAlpha = 0.45;
  drawFigure(ctx, u, cx, cy, 1.14, time);
  ctx.restore();
  // HP bar + number
  const w = 48, x = cx - w / 2, y = u.py + 3;
  ctx.fillStyle = 'rgba(10,12,16,0.78)'; rr(ctx, x - 1, y - 1, w + 2, 11, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? '#58c98a' : '#e8b64f') : '#e84f6a';
  if (frac > 0) { rr(ctx, x, y, w * frac, 9, 3); ctx.fill(); }
  text(ctx, `${u.hp}`, cx, y + 5, 10, '#ffffff', 'center', 800);
  // class letter chip
  const letter = { knight: 'K', lancer: 'L', archer: 'A', mage: 'P', cleric: 'C', brute: 'B', skirm: 'S', hexer: 'H', wraith: 'W', warlord: 'V' }[u.cls];
  ctx.fillStyle = CLASSES[u.cls].dark;
  ctx.beginPath(); ctx.arc(u.px + TILE - 10, u.py + TILE - 10, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  text(ctx, letter, u.px + TILE - 10, u.py + TILE - 9.5, 11, '#fff', 'center', 800);
  if (u.burn > 0) text(ctx, '🔥', u.px + 11, u.py + TILE - 10, 13, '#ffb060', 'center');
  if (u.side === 'hero' && game.phase === 'player' && !(u.moved && u.acted)) {
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.arc(u.px + 10, u.py + 18, 4, 0, 7); ctx.fill();
  }
}

// ------------------------------------------------------------------- panel
function drawPanel(ctx, game, time) {
  const x = PANEL_X, w = PANEL_W;
  ctx.fillStyle = 'rgba(18,22,32,0.94)'; rr(ctx, x, 64, w, 584, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,79,0.45)'; ctx.lineWidth = 1.5; rr(ctx, x, 64, w, 584, 14); ctx.stroke();
  text(ctx, game.level.title, x + 20, 88, 21, '#f2e6c9', 'left', 800);
  text(ctx, `Round ${game.round}`, x + w - 20, 88, 17, '#e8b64f', 'right', 800);
  wrap(ctx, 'Objective: ' + game.level.objective, x + 20, 112, w - 40, 14.5, '#b9c2d4', 19);

  const sel = game.units.find((u) => u.id === game.selectedId && u.hp > 0);
  let y = 152;
  if (sel) {
    const c = CLASSES[sel.cls];
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(ctx, x + 14, y, w - 28, 104, 10); ctx.fill();
    drawFigure(ctx, { ...sel, px: 0, py: 0 }, x + 52, y + 56, 1.25, time);
    text(ctx, `${sel.name} — ${c.name}`, x + 92, y + 24, 20, '#ffffff', 'left', 800);
    const range = c.range[0] === c.range[1] ? `${c.range[0]}` : `${c.range[0]}-${c.range[1]}`;
    text(ctx, `HP ${sel.hp}/${sel.maxHp}   ATK ${c.atk}   DEF ${c.def}   MOVE ${c.move}   RANGE ${range}`,
         x + 92, y + 48, 15, '#ffe27a', 'left', 700);
    wrap(ctx, c.blurb + (sel.burn ? '  Burning!' : '') + (sel.guarding ? '  Guarding.' : ''), x + 92, y + 70, w - 120, 13.5, '#b9c2d4', 17);
    const state = sel.side === 'hero'
      ? `${sel.moved ? 'Moved ✓' : 'Can move'} · ${sel.acted ? 'Acted ✓' : 'Can act'}`
      : 'Enemy — click with a hero selected to preview the strike.';
    text(ctx, state, x + 20, y + 94, 13.5, '#8fd8a8', 'left', 700);
    y += 116;
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(ctx, x + 14, y, w - 28, 104, 10); ctx.fill();
    text(ctx, 'Your company', x + 20, y + 24, 19, '#ffffff', 'left', 800);
    wrap(ctx, 'Click a hero (gold dot = still to act). Blue tiles are movement, red rings are targets. Hover any enemy for the exact damage forecast before you commit.',
         x + 20, y + 50, w - 40, 14, '#b9c2d4', 19);
    y += 116;
  }

  // forecast box
  if (game.preview) {
    const p = game.preview;
    ctx.fillStyle = p.lethal ? 'rgba(140,30,40,0.85)' : 'rgba(90,60,18,0.88)';
    rr(ctx, x + 14, y, w - 28, 76, 10); ctx.fill();
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 1.5; rr(ctx, x + 14, y, w - 28, 76, 10); ctx.stroke();
    text(ctx, p.title, x + 26, y + 20, 17, '#ffffff', 'left', 800);
    text(ctx, p.main, x + 26, y + 44, 16, '#ffe27a', 'left', 800);
    if (p.sub) text(ctx, p.sub, x + 26, y + 64, 13, '#f2e6c9', 'left', 600);
    y += 86;
  }

  // buttons (laid out by main.js)
  for (const b of game.buttons) {
    const hot = game.hoverButton === b.id && !b.disabled;
    ctx.fillStyle = b.disabled ? 'rgba(70,76,92,0.55)' : b.primary ? (hot ? '#c94f3a' : '#a83e2c') : hot ? '#3a4666' : '#2a3350';
    rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = b.active ? '#ffe27a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = b.active ? 2.5 : 1.2; rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + (b.sub ? b.h / 2 - 9 : b.h / 2), b.primary ? 19 : 15.5,
         b.disabled ? '#8a92a6' : '#ffffff', 'center', 800);
    if (b.sub) text(ctx, b.sub, b.x + b.w / 2, b.y + b.h / 2 + 12, 11.5, b.disabled ? '#767e92' : '#c8d2e6', 'center', 600);
  }

  // combat log
  const logY = 540;
  text(ctx, 'Battle log', x + 20, logY, 14, '#e8b64f', 'left', 800);
  game.log.slice(-5).forEach((line, i) => {
    text(ctx, line, x + 20, logY + 22 + i * 19, 13.5, i === game.log.slice(-5).length - 1 ? '#f2e6c9' : '#98a2b8', 'left', 500);
  });
}

// ------------------------------------------------------------- top + frame
function drawTopBar(ctx, game, time) {
  ctx.fillStyle = 'rgba(13,16,23,0.95)'; ctx.fillRect(0, 0, VIEW_W, 58);
  ctx.fillStyle = '#e8b64f'; ctx.fillRect(0, 58, VIEW_W, 2);
  text(ctx, '⚔ EMBERFALL TACTICS', 24, 30, 21, '#f2e6c9', 'left', 800);
  const phaseLabel = { title: 'A turn-based tactics campaign', player: 'YOUR TURN', enemy: 'ENEMY TURN',
                       won: 'VICTORY', lost: 'DEFEAT', campaign: 'THE WAR IS WON' }[game.phase] || '';
  text(ctx, phaseLabel, 330, 30, 17, game.phase === 'enemy' ? '#ff8a9a' : '#8fd8a8', 'left', 800);
  // turn order: living units by speed, heroes gold-ringed, spent dimmed
  const order = game.units.filter((u) => u.hp > 0).slice()
    .sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed || a.id - b.id);
  text(ctx, 'TURN ORDER', 560, 14, 10.5, '#98a2b8', 'left', 800);
  order.forEach((u, i) => {
    const cx = 566 + i * 46, cy = 38;
    ctx.fillStyle = u.side === 'hero' ? '#24344f' : '#4f2430';
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = game.selectedId === u.id ? '#ffe27a' : u.side === 'hero' ? '#e8b64f' : '#e84f6a';
    ctx.lineWidth = game.selectedId === u.id ? 3 : 1.6; ctx.stroke();
    ctx.save();
    if (u.side === 'hero' && u.moved && u.acted) ctx.globalAlpha = 0.4;
    drawFigure(ctx, u, cx, cy + 4, 0.42, time);
    ctx.restore();
    const frac = u.hp / u.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx - 14, cy + 15, 28, 4);
    ctx.fillStyle = frac > 0.35 ? '#58c98a' : '#e84f6a'; ctx.fillRect(cx - 14, cy + 15, 28 * frac, 4);
  });
  text(ctx, `Score ${game.score}`, VIEW_W - 24, 30, 17, '#ffe27a', 'right', 800);
}

export function draw(ctx, game, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#161c2a'); g.addColorStop(1, '#0d1017');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);

  // board frame + tiles
  ctx.fillStyle = '#0a0d13'; rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,79,0.5)'; ctx.lineWidth = 2;
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12); ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    drawTile(ctx, game.level.terrain[y][x], x, y, BOARD_X + x * TILE, BOARD_Y + y * TILE);
  }

  // movement overlay (translucent, board stays readable)
  if (game.moveTiles) {
    for (const t of game.moveTiles.values()) {
      if (t.cost === 0) continue;
      ctx.fillStyle = 'rgba(80,160,255,0.34)';
      ctx.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(210,235,255,0.95)';
      ctx.beginPath(); ctx.arc(BOARD_X + t.x * TILE + TILE / 2, BOARD_Y + t.y * TILE + TILE / 2, 4, 0, 7); ctx.fill();
    }
  }
  // ability area overlay
  if (game.abilityTiles) {
    for (const k of game.abilityTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = game.mode === 'mend' ? 'rgba(90,220,150,0.36)' : 'rgba(255,130,60,0.40)';
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // path preview to hovered move tile
  if (game.hoverPath && game.hoverPath.length > 1) {
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 4; ctx.setLineDash([2, 9]); ctx.lineCap = 'round';
    ctx.beginPath();
    game.hoverPath.forEach(([x, y], i) => {
      const cx = BOARD_X + x * TILE + TILE / 2, cy = BOARD_Y + y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // attackable targets: pulsing red rings
  for (const id of game.targetIds) {
    const u = game.units.find((v) => v.id === id);
    if (!u || u.hp <= 0) continue;
    const cx = BOARD_X + u.x * TILE + TILE / 2, cy = BOARD_Y + u.y * TILE + TILE / 2;
    const pulse = 26 + Math.sin(time / 160) * 3;
    ctx.strokeStyle = '#ff4f5e'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ff4f5e';
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (pulse + 7), cy + Math.sin(a) * (pulse + 7));
      ctx.lineTo(cx + Math.cos(a + 0.18) * (pulse - 2), cy + Math.sin(a + 0.18) * (pulse - 2));
      ctx.lineTo(cx + Math.cos(a - 0.18) * (pulse - 2), cy + Math.sin(a - 0.18) * (pulse - 2));
      ctx.closePath(); ctx.fill();
    }
  }
  // hover / keyboard cursor
  const cur = game.hover || game.cursor;
  if (cur && game.phase === 'player') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD_X + cur.x * TILE + 2, BOARD_Y + cur.y * TILE + 2, TILE - 4, TILE - 4);
  }

  // units, back row first
  const sorted = game.units.filter((u) => u.hp > 0 || u.dying > 0).slice().sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    ctx.save();
    if (u.dying > 0) ctx.globalAlpha = Math.max(0, u.dying);
    drawUnit(ctx, game, u, time);
    ctx.restore();
  }

  // particles + floating combat text
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `800 ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,10,14,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.colour; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawTopBar(ctx, game, time);
  drawPanel(ctx, game, time);

  // bottom hint strip
  ctx.fillStyle = 'rgba(13,16,23,0.92)'; ctx.fillRect(0, VIEW_H - 40, VIEW_W, 40);
  text(ctx, game.hint, 24, VIEW_H - 20, 14.5, '#c8d2e6', 'left', 600);
  text(ctx, 'Tab cycle hero · Arrows+Enter aim · 1 ability · E end turn · H help · M mute',
       VIEW_W - 24, VIEW_H - 20, 13, '#767e92', 'right', 600);

  // phase banner
  if (game.banner && time < game.banner.until) {
    const a = Math.min(1, (game.banner.until - time) / 400);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,12,18,0.72)'; ctx.fillRect(0, 268, 800, 118);
    ctx.fillStyle = '#e8b64f'; ctx.fillRect(0, 268, 800, 3); ctx.fillRect(0, 383, 800, 3);
    text(ctx, game.banner.text, 400, 316, 46, '#f2e6c9', 'center', 800);
    if (game.banner.sub) text(ctx, game.banner.sub, 400, 356, 18, '#c8d2e6', 'center', 600);
    ctx.globalAlpha = 1;
  }

  if (game.phase === 'title') drawTitle(ctx, game, time);
  if (game.phase === 'won' || game.phase === 'lost' || game.phase === 'campaign') drawEnd(ctx, game, time);
  if (game.help) drawHelp(ctx);
}

function drawTitle(ctx, game, time) {
  ctx.fillStyle = 'rgba(8,10,16,0.66)'; ctx.fillRect(0, 58, 800, VIEW_H - 98);
  text(ctx, 'EMBERFALL', 400, 168, 74, '#f2e6c9', 'center', 800);
  text(ctx, 'T A C T I C S', 400, 222, 34, '#e8b64f', 'center', 800);
  wrap(ctx, 'Five heroes. Three battlefields. One ash-crowned warlord. Move on the grid, ' +
            'read the damage forecast, combine abilities — and mind the pinewood.',
       170, 272, 460, 17, '#d6deee', 24);
  // hero line-up
  game.units.filter((u) => u.side === 'hero').forEach((u, i) => {
    const cx = 190 + i * 105;
    drawFigure(ctx, u, cx, 392, 1.5, time);
    text(ctx, u.name, cx, 448, 16, '#ffffff', 'center', 800);
    text(ctx, CLASSES[u.cls].name, cx, 470, 13, '#e8b64f', 'center', 700);
  });
  const pulse = 0.75 + 0.25 * Math.sin(time / 300);
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Click START BATTLE  (or press Enter)', 400, 540, 22, '#8fd8a8', 'center', 800);
  ctx.globalAlpha = 1;
  text(ctx, 'Knight guards · Lancer charges · Archer volleys · Pyromancer burns · Cleric mends',
       400, 584, 15, '#98a2b8', 'center', 600);
}

function drawEnd(ctx, game, time) {
  ctx.fillStyle = 'rgba(8,10,16,0.72)'; ctx.fillRect(0, 58, 800, VIEW_H - 98);
  const won = game.phase !== 'lost';
  text(ctx, game.phase === 'campaign' ? 'THE WAR IS WON' : won ? 'VICTORY' : 'DEFEAT',
       400, 210, 64, won ? '#ffe27a' : '#ff8a9a', 'center', 800);
  const lines = game.phase === 'campaign'
    ? ['Warlord Vex falls, and the cinders cool at last.', 'The company of five walks home under a clear sky.']
    : won ? [`${game.level.title} is yours in ${game.round} rounds.`, 'The road onward burns a little less bright.']
          : ['The company falls among the cinders…', 'But every defeat teaches the next battle.'];
  lines.forEach((l, i) => text(ctx, l, 400, 268 + i * 30, 18, '#d6deee', 'center', 600));
  const stats = [
    ['Score', game.score], ['Foes defeated', game.kills], ['Heroes fallen', game.losses],
    ['Rounds', game.round], ['Map', `${game.levelIdx + 1} of 3`],
  ];
  stats.forEach(([k, v], i) => {
    const y = 356 + i * 34;
    text(ctx, k, 300, y, 17, '#98a2b8', 'right', 700);
    text(ctx, `${v}`, 330, y, 19, '#ffffff', 'left', 800);
  });
  const pulse = 0.75 + 0.25 * Math.sin(time / 300);
  ctx.globalAlpha = pulse;
  text(ctx, game.phase === 'campaign' ? '▶  Play the campaign again (Enter)'
        : won ? '▶  March to the next map (Enter)' : '▶  Try this battle again (Enter)',
       400, 566, 21, '#8fd8a8', 'center', 800);
  ctx.globalAlpha = 1;
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,10,16,0.88)'; rr(ctx, 120, 96, 560, 520, 16); ctx.fill();
  ctx.strokeStyle = '#e8b64f'; ctx.lineWidth = 2; rr(ctx, 120, 96, 560, 520, 16); ctx.stroke();
  text(ctx, 'How to play', 400, 134, 30, '#f2e6c9', 'center', 800);
  const rows = [
    ['Select', 'Click a hero with a gold dot (or Tab to cycle).'],
    ['Move', 'Blue tiles are reachable; the dashed line previews the path.'],
    ['Attack', 'Red-ringed foes are in range. Hover one: the panel shows'],
    ['', 'exact damage, hit % and WHY (cover, high ground, guard).'],
    ['Ability', 'Each hero has one signature skill (button or key 1).'],
    ['Terrain', 'Pinewood: +20% cover, blocks sight. High ground: +2 damage.'],
    ['', 'Fort: +25% cover and heals 4 HP a round. Rivers block all'],
    ['', 'but wraiths. Roads and grass are open ground.'],
    ['Counter', 'A surviving defender in range strikes back — plan for it.'],
    ['End turn', 'Button or E. Then the enemy plans its own move.'],
    ['Win', 'Defeat every foe on all three maps. Lose if all heroes fall.'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 182 + i * 34;
    if (k) text(ctx, k, 260, y, 16, '#e8b64f', 'right', 800);
    text(ctx, v, 282, y, 15.5, '#d6deee', 'left', 500);
  });
  text(ctx, 'Press H or click to close', 400, 584, 15, '#8fd8a8', 'center', 700);
}
