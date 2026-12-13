// Emberfall Tactics — game state and turn flow. A five-hero company fights
// three grid battlefields: select a hero, move along the previewed path,
// read the exact damage forecast, attack or use a signature ability, then
// end the turn and watch the enemy AI answer. Rendering lives in render.js,
// grid maths in board.js, enemy planning in ai.js, data in config.js.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, CLASSES, HERO_NAMES, LEVELS } from './config.js';
import { key, inBounds, manhattan, movementRange, canAttackFrom, forecast, terrainAt, unitAt } from './board.js';
import { planEnemyMove } from './ai.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { sfx } from './audio.js';
import { makeRng, seedFromQuery } from './rng.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const rng = makeRng(seedFromQuery());

const game = {
  levelIdx: 0, level: LEVELS[0], units: [], round: 1, phase: 'title',
  selectedId: null, mode: 'normal', hover: null, cursor: { x: 1, y: 4 },
  moveTiles: null, targetIds: new Set(), abilityTiles: null, hoverPath: null,
  preview: null, log: [], floaters: [], particles: [], buttons: [],
  hoverButton: null, banner: null, score: 0, kills: 0, losses: 0,
  shake: 0, busy: false, help: false, muted: false, hint: '', fast: params.has('test'),
};
let nextId = 1;

const sleep = (ms) => new Promise((r) => setTimeout(r, game.fast ? Math.min(ms, 12) : ms));
const heroes = () => game.units.filter((u) => u.side === 'hero' && u.hp > 0);
const foes = () => game.units.filter((u) => u.side === 'foe' && u.hp > 0);
const selected = () => game.units.find((u) => u.id === game.selectedId && u.hp > 0) || null;
const tilePx = (x, y) => ({ px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE });

function makeUnit(cls, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side, x, y, ...tilePx(x, y),
    name: side === 'hero' ? HERO_NAMES[cls] : c.name,
    hp: c.hp, maxHp: c.hp, moved: false, acted: false,
    guarding: false, burn: 0, tilesMoved: 0, flash: 0, dying: 0,
  };
}

function loadLevel(idx, keepScore = true) {
  game.levelIdx = idx;
  game.level = LEVELS[idx];
  game.round = 1;
  game.units = [
    ...game.level.heroes.map(([cls, x, y]) => makeUnit(cls, 'hero', x, y)),
    ...game.level.foes.map(([cls, x, y]) => makeUnit(cls, 'foe', x, y)),
  ];
  game.selectedId = null; game.mode = 'normal'; game.preview = null;
  game.moveTiles = null; game.abilityTiles = null; game.targetIds = new Set();
  game.floaters = []; game.particles = [];
  if (!keepScore) { game.score = 0; game.kills = 0; game.losses = 0; }
  log(`${game.level.title} — ${game.level.objective}`);
  setHint('Click a hero to select them. Blue = movement, red rings = targets in range.');
}

function log(line) {
  game.log.push(line);
  if (game.log.length > 30) game.log.shift();
  statusEl.textContent = line;
}
function setHint(s) { game.hint = s; }
function banner(text, sub = '', ms = 1500) {
  game.banner = { text, sub, until: performance.now() + ms };
}
function floater(x, y, text, colour, size = 24) {
  game.floaters.push({ x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + 8, text, colour, size, life: 1.4 });
}
function burst(x, y, colour, n = 16) {
  const cx = BOARD_X + x * TILE + TILE / 2, cy = BOARD_Y + y * TILE + TILE / 2;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 40 + rng() * 130;
    game.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: 2 + rng() * 3.5, colour, life: 0.7 + rng() * 0.5 });
  }
}

// ------------------------------------------------------------ overlays
function abilityCentres(u) {
  const tiles = new Set();
  const id = CLASSES[u.cls].ability?.id;
  if (!id) return tiles;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (id === 'volley' && d >= 2 && d <= 4) tiles.add(key(x, y));
    if (id === 'nova' && d >= 1 && d <= 3) tiles.add(key(x, y));
    if (id === 'mend' && d <= 3) { const t = unitAt(game.units, x, y); if (t && t.side === 'hero') tiles.add(key(x, y)); }
    if (id === 'charge' && d === 1) { const t = unitAt(game.units, x, y); if (t && t.side === 'foe') tiles.add(key(x, y)); }
  }
  return tiles;
}

function refreshOverlays() {
  const u = selected();
  game.moveTiles = null; game.abilityTiles = null; game.targetIds = new Set(); game.hoverPath = null;
  if (!u || u.side !== 'hero' || game.phase !== 'player' || game.busy) { updatePreview(); return; }
  if (game.mode === 'ability') {
    const centres = abilityCentres(u);
    const id = CLASSES[u.cls].ability.id;
    if ((id === 'volley' || id === 'nova') && game.hover && centres.has(key(game.hover.x, game.hover.y))) {
      const area = new Set();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = game.hover.x + dx, y = game.hover.y + dy;
        if (inBounds(x, y)) area.add(key(x, y));
      }
      game.abilityTiles = area;
    } else game.abilityTiles = centres;
  } else {
    if (!u.moved) game.moveTiles = movementRange(game.level, game.units, u);
    if (!u.acted) {
      for (const f of foes()) if (canAttackFrom(game.level, u, u, f)) game.targetIds.add(f.id);
    }
    if (game.hover && game.moveTiles?.has(key(game.hover.x, game.hover.y))) {
      game.hoverPath = game.moveTiles.get(key(game.hover.x, game.hover.y)).path;
    }
  }
  updatePreview();
}

function updatePreview() {
  game.preview = null;
  const u = selected();
  if (!u || u.side !== 'hero' || !game.hover || game.phase !== 'player') return;
  const t = unitAt(game.units, game.hover.x, game.hover.y);
  const id = CLASSES[u.cls].ability?.id;
  if (game.mode === 'ability' && abilityCentres(u).has(key(game.hover.x, game.hover.y))) {
    if (id === 'mend' && t) {
      game.preview = { title: `Mend ${t.name}`, main: `Restore ${Math.min(12, t.maxHp - t.hp)} HP`, sub: 'Never misses. Uses Mira\'s action.', lethal: false };
    } else if (id === 'charge' && t) {
      const f = forecast(game.level, u, t, u.tilesMoved);
      game.preview = { title: `Ember Charge → ${t.name}`, main: `${f.damage} damage · ${f.hit}% hit · ${f.crit}% crit`,
                       sub: (f.reasons.join(' · ') || 'Clean strike') + (f.lethal ? ' · LETHAL' : ''), lethal: f.lethal };
    } else if (id === 'volley' || id === 'nova') {
      const caught = foes().filter((f) => Math.abs(f.x - game.hover.x) <= 1 && Math.abs(f.y - game.hover.y) <= 1);
      game.preview = {
        title: `${CLASSES[u.cls].ability.name} — 3×3 blast`,
        main: caught.length ? `Catches ${caught.length} foe${caught.length > 1 ? 's' : ''} in the blast` : 'Catches nobody — pick a busier tile',
        sub: id === 'volley' ? 'Half damage, never misses.' : 'Full damage centre, half + Burn around it.',
        lethal: false,
      };
    }
    return;
  }
  if (t && t.side === 'foe') {
    if (game.targetIds.has(t.id)) {
      const f = forecast(game.level, u, t);
      const counter = canAttackFrom(game.level, t, t, u) ? forecast(game.level, t, u) : null;
      game.preview = {
        title: `${u.name} → ${t.name} (${t.hp} HP)`,
        main: `${f.damage} damage · ${f.hit}% hit · ${f.crit}% crit${f.lethal ? ' · LETHAL' : ''}`,
        sub: (f.reasons.length ? f.reasons.join(' · ') + '  ·  ' : '') +
             (counter && !f.lethal ? `Counter: ${counter.damage} dmg at ${counter.hit}%` : 'No counterattack'),
        lethal: f.lethal,
      };
    } else if (!u.acted) {
      const [lo, hi] = CLASSES[u.cls].range;
      const d = manhattan(u, t);
      game.preview = {
        title: `${t.name} (${t.hp} HP) — out of reach`,
        main: d < lo ? `Too close: ${u.name} needs range ${lo}-${hi}. Step back first.`
             : d > hi ? `Move within range ${lo}-${hi}, then strike.` : 'No line of sight — pinewood blocks the shot.',
        sub: `Stands on ${terrainAt(game.level, t.x, t.y).name.toLowerCase()}.`, lethal: false,
      };
    }
  }
}

// ------------------------------------------------------------ combat
async function animateMove(u, path) {
  game.busy = true;
  if (!game.muted) sfx.move();
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i];
    const from = { px: u.px, py: u.py }, to = tilePx(x, y);
    const steps = game.fast ? 1 : 7;
    for (let s = 1; s <= steps; s++) {
      u.px = from.px + (to.px - from.px) * (s / steps);
      u.py = from.py + (to.py - from.py) * (s / steps) - Math.sin((s / steps) * Math.PI) * 7;
      await sleep(16);
    }
    u.x = x; u.y = y; u.px = to.px; u.py = to.py;
  }
  u.tilesMoved = Math.max(0, path.length - 1);
  game.busy = false;
}

function hurt(u, amount, colour = '#ffd27a') {
  u.hp -= amount; u.flash = 1;
  floater(u.x, u.y, `-${amount}`, colour, amount >= 12 ? 30 : 24);
  burst(u.x, u.y, colour, 14);
  if (u.hp <= 0) {
    u.hp = 0; u.dying = 1;
    burst(u.x, u.y, CLASSES[u.cls].colour, 30);
    if (!game.muted) sfx.death();
    if (u.side === 'foe') { game.kills++; game.score += 100; log(`${u.name} is defeated! +100`); }
    else { game.losses++; log(`${u.name} has fallen!`); }
  }
}

async function strike(attacker, defender, bonus = 0, opts = {}) {
  const f = forecast(game.level, attacker, defender, bonus);
  if (!game.muted) sfx.swing();
  // lunge toward the target
  const dx = Math.sign(defender.x - attacker.x) * 14, dy = Math.sign(defender.y - attacker.y) * 10;
  const ox = attacker.px, oy = attacker.py;
  attacker.px += dx; attacker.py += dy;
  await sleep(150);
  attacker.px = ox; attacker.py = oy;
  const roll = rng() * 100;
  if (roll >= f.hit) {
    floater(defender.x, defender.y, 'MISS', '#c8d2e6', 22);
    log(`${attacker.name} misses ${defender.name} (${f.hit}% — ${terrainAt(game.level, defender.x, defender.y).name.toLowerCase()} cover).`);
    if (!game.muted) sfx.miss();
  } else {
    const crit = rng() * 100 < f.crit;
    const dmg = crit ? Math.ceil(f.damage * 1.6) : f.damage;
    if (attacker.side === 'hero') game.score += dmg * 2;
    hurt(defender, dmg, crit ? '#ff9a4f' : '#ffd27a');
    if (crit) floater(defender.x, defender.y, 'CRIT!', '#ff9a4f', 26);
    log(`${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
    if (!game.muted) (crit ? sfx.crit : sfx.hit)();
    game.shake = crit ? 9 : 5;
  }
  await sleep(320);
  game.shake = 0;
  if (!opts.noCounter && defender.hp > 0 && attacker.hp > 0 &&
      canAttackFrom(game.level, defender, defender, attacker)) {
    log(`${defender.name} counterattacks!`);
    await strike(defender, attacker, 0, { noCounter: true });
  }
}

async function castArea(u, centre, kind) {
  if (!game.muted) sfx.nova();
  game.shake = 10;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = centre.x + dx, y = centre.y + dy;
    if (inBounds(x, y)) burst(x, y, kind === 'nova' ? '#ff8a4f' : '#bfe8a8', 12);
  }
  floater(centre.x, centre.y, kind === 'nova' ? 'EMBER NOVA' : 'SKY VOLLEY', '#ffb060', 26);
  await sleep(300);
  game.shake = 0;
  const victims = game.units.filter((v) => v.hp > 0 && Math.abs(v.x - centre.x) <= 1 && Math.abs(v.y - centre.y) <= 1);
  for (const v of victims) {
    const centreHit = v.x === centre.x && v.y === centre.y;
    let dmg;
    if (kind === 'volley') {
      if (v.side === 'hero') continue; // Wren aims around her friends
      dmg = Math.max(1, Math.ceil((CLASSES.archer.atk - CLASSES[v.cls].def) / 2));
    } else {
      const full = Math.max(1, CLASSES.mage.atk - CLASSES[v.cls].def);
      dmg = centreHit ? full : Math.max(1, Math.ceil(full / 2));
      if (v.side === 'foe') v.burn = 2;
    }
    if (u.side === 'hero' && v.side === 'foe') game.score += dmg * 2;
    hurt(v, dmg, '#ffb060');
    log(`${CLASSES[u.cls].ability.name} catches ${v.name} for ${dmg}${kind === 'nova' && v.side === 'foe' ? ' and sets them burning' : ''}.`);
    await sleep(180);
  }
  if (!victims.some((v) => v.side === 'foe')) log(`${CLASSES[u.cls].ability.name} scorches empty ground.`);
}

function checkEnd() {
  if (foes().length === 0 && game.phase !== 'won' && game.phase !== 'campaign') {
    const bonus = Math.max(100, 600 - game.round * 40);
    game.score += bonus;
    game.phase = game.levelIdx >= LEVELS.length - 1 ? 'campaign' : 'won';
    banner(game.phase === 'campaign' ? 'THE WAR IS WON' : 'VICTORY', `Map cleared · bonus +${bonus}`, 2600);
    log(`Victory on ${game.level.title}! Bonus +${bonus}.`);
    if (!game.muted) sfx.win();
    return true;
  }
  if (heroes().length === 0 && game.phase !== 'lost') {
    game.phase = 'lost';
    banner('DEFEAT', 'The company has fallen', 2600);
    if (!game.muted) sfx.lose();
    return true;
  }
  return false;
}

function afterAction(u) {
  game.mode = 'normal';
  if (checkEnd()) { refreshOverlays(); return; }
  if (u && u.side === 'hero' && u.moved && u.acted) {
    const next = heroes().find((h) => !(h.moved && h.acted));
    if (next) { selectUnit(next, false); setHint(`${next.name} is ready. ${heroes().filter((h) => !(h.moved && h.acted)).length} hero(es) still to act — or press E to end the turn.`); }
    else setHint('Every hero has acted. Press END TURN (E) and brace for the enemy.');
  }
  refreshOverlays();
}

function selectUnit(u, sound = true) {
  game.selectedId = u ? u.id : null;
  game.mode = 'normal';
  if (u) game.cursor = { x: u.x, y: u.y };
  if (sound && !game.muted) sfx.select();
  if (u && u.side === 'hero') {
    const c = CLASSES[u.cls];
    setHint(u.moved && u.acted ? `${u.name} has acted. Tab for the next hero, E to end turn.`
      : `${u.name} the ${c.name}: click a blue tile to move, a red-ringed foe to attack, or use ${c.ability.name} (1).`);
  }
  refreshOverlays();
}

// ------------------------------------------------------------ player acts
async function clickTile(x, y) {
  if (game.help) { game.help = false; return; }
  if (game.phase !== 'player' || game.busy) return;
  const u = selected();
  const t = unitAt(game.units, x, y);
  if (u && u.side === 'hero' && game.mode === 'ability') {
    const id = CLASSES[u.cls].ability.id;
    if (abilityCentres(u).has(key(x, y))) {
      game.busy = true;
      if (id === 'mend' && t) {
        const healed = Math.min(12, t.maxHp - t.hp);
        t.hp += healed; floater(t.x, t.y, `+${healed}`, '#8fd8a8', 26);
        burst(t.x, t.y, '#8fd8a8', 18);
        log(`Mira mends ${t.name} for ${healed} HP.`);
        if (!game.muted) sfx.heal();
        await sleep(350);
      } else if (id === 'charge' && t) {
        await strike(u, t, u.tilesMoved);
      } else if (id === 'volley' || id === 'nova') {
        await castArea(u, { x, y }, id);
      }
      u.acted = true; game.busy = false;
      afterAction(u);
      return;
    }
    game.mode = 'normal'; refreshOverlays(); return; // clicked away: cancel ability
  }
  if (t && t.side === 'hero') { selectUnit(t); return; }
  if (t && t.side === 'foe') {
    if (u && u.side === 'hero' && game.targetIds.has(t.id)) {
      game.busy = true;
      await strike(u, t);
      u.acted = true; game.busy = false;
      afterAction(u);
    } else {
      selectUnit(t);
      setHint(`${t.name}: ${CLASSES[t.cls].blurb} Select a hero to see the forecast against them.`);
    }
    return;
  }
  if (u && u.side === 'hero' && game.moveTiles?.has(key(x, y)) && !(x === u.x && y === u.y)) {
    const tile = game.moveTiles.get(key(x, y));
    await animateMove(u, tile.path);
    u.moved = true;
    log(`${u.name} moves to the ${terrainAt(game.level, x, y).name.toLowerCase()}.`);
    setHint(u.acted ? `${u.name} has acted. Tab for the next hero.`
      : `Now strike: red-ringed foes are in ${u.name}'s range. Hover for the forecast.`);
    refreshOverlays();
  }
}

async function useAbility() {
  const u = selected();
  if (!u || u.side !== 'hero' || u.acted || game.phase !== 'player' || game.busy) return;
  const ability = CLASSES[u.cls].ability;
  if (ability.id === 'guard') {
    u.guarding = true; u.acted = true;
    for (const h of heroes()) if (manhattan(h, u) === 1) h.guarding = true;
    floater(u.x, u.y, 'SHIELD WALL', '#8cc8ff', 24);
    burst(u.x, u.y, '#8cc8ff', 16);
    log(`${u.name} raises the Shield Wall — half damage for him and adjacent allies.`);
    if (!game.muted) sfx.turn();
    afterAction(u);
    return;
  }
  game.mode = game.mode === 'ability' ? 'normal' : 'ability';
  setHint(game.mode === 'ability' ? `${ability.name}: ${ability.desc} Click a highlighted tile (Esc cancels).`
                                  : `${u.name} ready.`);
  if (!game.muted) sfx.select();
  refreshOverlays();
}

function waitUnit() {
  const u = selected();
  if (!u || u.side !== 'hero' || game.phase !== 'player' || game.busy) return;
  u.moved = true; u.acted = true;
  log(`${u.name} holds position.`);
  afterAction(u);
}

// ------------------------------------------------------------ enemy turn
async function endTurn() {
  if (game.phase !== 'player' || game.busy) return;
  game.phase = 'enemy'; game.mode = 'normal'; game.preview = null;
  game.moveTiles = null; game.abilityTiles = null; game.targetIds = new Set();
  banner('ENEMY TURN', 'The ash host advances…', 1300);
  setHint('Enemy turn — watch their plan unfold.');
  if (!game.muted) sfx.turn();
  await sleep(1100);
  // burning foes suffer first
  for (const f of foes()) {
    if (f.burn > 0) { f.burn--; hurt(f, 3, '#ff8a4f'); log(`${f.name} burns for 3.`); await sleep(280); }
  }
  if (checkEnd()) return;
  const order = foes().sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed);
  for (const foe of order) {
    if (foe.hp <= 0 || heroes().length === 0) continue;
    game.selectedId = foe.id;
    const plan = planEnemyMove(game.level, game.units, foe);
    if (!plan) continue;
    if (plan.tile.x !== foe.x || plan.tile.y !== foe.y) {
      await animateMove(foe, plan.tile.path);
      log(`${foe.name} advances to the ${terrainAt(game.level, foe.x, foe.y).name.toLowerCase()}.`);
    }
    await sleep(220);
    if (plan.target && plan.target.hp > 0 && canAttackFrom(game.level, foe, foe, plan.target)) {
      game.busy = true;
      await strike(foe, plan.target);
      game.busy = false;
    }
    if (checkEnd()) return;
    await sleep(260);
  }
  // new round
  game.round++;
  for (const h of heroes()) {
    h.moved = false; h.acted = false; h.guarding = false; h.tilesMoved = 0;
    if (h.burn > 0) { h.burn--; hurt(h, 3, '#ff8a4f'); log(`${h.name} burns for 3.`); }
    if (terrainAt(game.level, h.x, h.y).heals && h.hp > 0) {
      const healed = Math.min(terrainAt(game.level, h.x, h.y).heals, h.maxHp - h.hp);
      if (healed > 0) { h.hp += healed; floater(h.x, h.y, `+${healed}`, '#8fd8a8', 20); log(`${h.name} rests at the fort (+${healed} HP).`); }
    }
  }
  if (checkEnd()) return;
  game.phase = 'player';
  banner(`ROUND ${game.round}`, 'Your move, commander', 1200);
  if (!game.muted) sfx.turn();
  const first = heroes()[0];
  if (first) selectUnit(first, false);
  setHint(`Round ${game.round}. Gold dots mark heroes still to act.`);
  refreshOverlays();
}

// ------------------------------------------------------------ buttons
function layoutButtons() {
  const x = 826, w = 416;
  const u = selected();
  const ability = u && u.side === 'hero' ? CLASSES[u.cls].ability : null;
  const primary = {
    title: ['▶ START BATTLE', 'Map I: The Ford of Cinders'],
    player: ['END TURN  (E)', heroes().some((h) => !(h.moved && h.acted)) ? 'Some heroes can still act' : 'All heroes have acted'],
    enemy: ['ENEMY TURN…', 'Hold the line'],
    won: ['▶ NEXT MAP', LEVELS[game.levelIdx + 1]?.title || ''],
    lost: ['▶ RETRY THIS BATTLE', 'Same map, wiser commander'],
    campaign: ['▶ PLAY AGAIN', 'A new campaign from Map I'],
  }[game.phase];
  game.buttons = [
    { id: 'ability', x, y: 366, w: 272, h: 46, active: game.mode === 'ability',
      label: ability ? `⚡ ${ability.name} (1)` : '⚡ Ability (1)',
      sub: ability ? ability.desc.slice(0, 44) + (ability.desc.length > 44 ? '…' : '') : 'Select a hero first',
      disabled: !ability || u.acted || game.phase !== 'player' || game.busy },
    { id: 'wait', x: x + 284, y: 366, w: 132, h: 46, label: 'Wait', sub: 'Hold position',
      disabled: !u || u.side !== 'hero' || game.phase !== 'player' || game.busy },
    { id: 'primary', x, y: 422, w, h: 54, primary: true, label: primary[0], sub: primary[1],
      disabled: game.phase === 'enemy' || game.busy },
    { id: 'help', x, y: 486, w: 132, h: 38, label: '? Help (H)', disabled: false },
    { id: 'restart', x: x + 142, y: 486, w: 132, h: 38, label: '↺ Restart map', disabled: game.busy },
    { id: 'mute', x: x + 284, y: 486, w: 132, h: 38, label: game.muted ? '🔇 Muted (M)' : '🔊 Sound (M)', disabled: false },
  ];
}

async function pressButton(id) {
  if (id === 'help') { game.help = !game.help; return; }
  if (id === 'mute') { game.muted = !game.muted; return; }
  if (id === 'restart' && !game.busy) {
    loadLevel(game.levelIdx); game.phase = 'player';
    banner(game.level.title.toUpperCase(), game.level.objective, 1600);
    selectUnit(heroes()[0], false); return;
  }
  if (id === 'ability') return useAbility();
  if (id === 'wait') return waitUnit();
  if (id === 'primary') {
    if (game.phase === 'title') {
      game.phase = 'player';
      banner(game.level.title.toUpperCase(), game.level.objective, 1800);
      if (!game.muted) sfx.turn();
      selectUnit(heroes()[0], false);
    } else if (game.phase === 'player') return endTurn();
    else if (game.phase === 'won') {
      loadLevel(game.levelIdx + 1); game.phase = 'player';
      banner(game.level.title.toUpperCase(), game.level.objective, 1800);
      selectUnit(heroes()[0], false);
    } else if (game.phase === 'lost') {
      loadLevel(game.levelIdx); game.phase = 'player';
      banner(game.level.title.toUpperCase(), 'Try again, commander', 1600);
      selectUnit(heroes()[0], false);
    } else if (game.phase === 'campaign') {
      loadLevel(0, false); game.phase = 'player';
      banner(game.level.title.toUpperCase(), game.level.objective, 1800);
      selectUnit(heroes()[0], false);
    }
  }
}

// ------------------------------------------------------------ input
function toView(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (VIEW_W / r.width), y: (e.clientY - r.top) * (VIEW_H / r.height) };
}
function tileAtPoint(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE), y = Math.floor((p.y - BOARD_Y) / TILE);
  return inBounds(x, y) ? { x, y } : null;
}

canvas.addEventListener('pointermove', (e) => {
  const p = toView(e);
  game.hover = tileAtPoint(p);
  if (game.hover) game.cursor = game.hover;
  const b = game.buttons.find((v) => p.x >= v.x && p.x <= v.x + v.w && p.y >= v.y && p.y <= v.y + v.h);
  game.hoverButton = b ? b.id : null;
  refreshOverlays();
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toView(e);
  const b = game.buttons.find((v) => p.x >= v.x && p.x <= v.x + v.w && p.y >= v.y && p.y <= v.y + v.h);
  if (b && !b.disabled) { pressButton(b.id); return; }
  const t = tileAtPoint(p);
  if (t) clickTile(t.x, t.y);
  else if (game.help) game.help = false;
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'h') { game.help = !game.help; return; }
  if (k === 'm') { game.muted = !game.muted; return; }
  if (k === 'enter' && game.phase !== 'player') { pressButton('primary'); return; }
  if (game.phase !== 'player' || game.busy) return;
  if (k === 'tab') {
    e.preventDefault();
    const ready = heroes().filter((h) => !(h.moved && h.acted));
    const pool = ready.length ? ready : heroes();
    const idx = pool.findIndex((h) => h.id === game.selectedId);
    selectUnit(pool[(idx + 1) % pool.length]);
  } else if (k === 'e') endTurn();
  else if (k === '1') useAbility();
  else if (k === 'escape') { game.mode = 'normal'; game.help = false; refreshOverlays(); }
  else if (k.startsWith('arrow')) {
    e.preventDefault();
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    game.cursor = { x: Math.max(0, Math.min(COLS - 1, game.cursor.x + d[0])),
                    y: Math.max(0, Math.min(ROWS - 1, game.cursor.y + d[1])) };
    game.hover = game.cursor;
    refreshOverlays();
  } else if (k === 'enter' || k === ' ') {
    e.preventDefault();
    clickTile(game.cursor.x, game.cursor.y);
  }
});

function fitCanvas() {
  if (params.has('shot')) { // screenshots: fill the 1280x720 frame exactly
    canvas.style.width = '100%'; canvas.style.height = '100%';
    canvas.style.left = '0'; canvas.style.top = '0';
    return;
  }
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${VIEW_W * scale}px`;
  canvas.style.height = `${VIEW_H * scale}px`;
  canvas.style.left = `${(window.innerWidth - VIEW_W * scale) / 2}px`;
  canvas.style.top = `${(window.innerHeight - VIEW_H * scale) / 2}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ------------------------------------------------------------ staged shots
// ?shot=cover|volley|boss|victory|title stages a real mid-battle state with
// the game's own rules (positions, HP, overlays, forecast) so screenshots
// show actual gameplay, deterministically.
function place(u, x, y, hp) { u.x = x; u.y = y; Object.assign(u, tilePx(x, y)); if (hp) u.hp = hp; }
function stageShot(name) {
  if (name === 'title') return;
  game.phase = 'player';
  if (name === 'cover') {
    loadLevel(1); game.phase = 'player'; game.round = 4; game.score = 1240; game.kills = 2;
    const [knight, lancer, archer, mage, cleric] = heroes();
    const [skirm, hexer, brute, wraith] = foes();
    place(knight, 5, 4, 22); knight.guarding = true;
    place(lancer, 4, 6, 18); place(archer, 4, 3, 20); place(mage, 3, 5, 14); place(cleric, 3, 4, 21);
    place(brute, 6, 4, 19); place(skirm, 7, 6, 12); place(hexer, 8, 2, 18); place(wraith, 6, 6, 16);
    foes().slice(4).forEach((f, i) => place(f, 9, 3 + i * 3));
    game.log = ['Round 4 — the ambush breaks cover!', 'Bram raises the Shield Wall.', 'Wren lines up a shot on the Ash Brute…'];
    selectUnit(archer, false);
    game.hover = { x: brute.x, y: brute.y }; game.cursor = game.hover;
    setHint('Wren the Archer: blue = movement, red ring = in range. Forecast is exact — click the Brute to loose!');
  } else if (name === 'volley') {
    loadLevel(0); game.phase = 'player'; game.round = 3; game.score = 860; game.kills = 1;
    const [knight, lancer, archer, mage, cleric] = heroes();
    const [brute, skirm1, skirm2, hexer] = foes();
    place(knight, 6, 4, 24); place(lancer, 5, 6, 24); place(archer, 4, 2, 17);
    place(mage, 5, 4, 18); place(cleric, 4, 5, 21);
    place(brute, 8, 4, 26); place(skirm1, 8, 3, 20); place(skirm2, 8, 5, 15); place(hexer, 9, 4, 18);
    foes().slice(4).forEach((f) => place(f, 10, 6));
    game.log = ['The raiders bunch up at the ford…', 'Ivo gathers emberlight between his palms.'];
    selectUnit(mage, false);
    game.mode = 'ability';
    game.hover = { x: 8, y: 4 }; game.cursor = game.hover;
    setHint('Ember Nova: the orange 3×3 catches four foes — centre takes full damage and burns.');
  } else if (name === 'boss') {
    loadLevel(2); game.phase = 'player'; game.round = 7; game.score = 2980; game.kills = 11; game.losses = 0;
    const [knight, lancer, archer, mage, cleric] = heroes();
    const [warlord, brute1, brute2, hexer, wraith] = foes();
    place(knight, 7, 4, 16); place(lancer, 6, 6, 12); place(archer, 5, 2, 20);
    place(mage, 5, 5, 9); place(cleric, 6, 4, 15);
    place(warlord, 8, 4, 21); place(brute1, 8, 3, 14); place(brute2, 8, 5, 30);
    place(hexer, 10, 2, 18); place(wraith, 7, 7, 8);
    foes().slice(5).forEach((f) => place(f, 9, 7));
    game.log = ['Warlord Vex: "Come and take the crown, then."', 'Mira mends Bram for 12 HP.', 'Bram steps onto the fort and faces the Warlord.'];
    selectUnit(knight, false);
    game.hover = { x: warlord.x, y: warlord.y }; game.cursor = game.hover;
    setHint('The final duel: Bram vs Warlord Vex. The forecast shows the counter — is the trade worth it?');
  } else if (name === 'victory') {
    loadLevel(2); game.round = 9; game.score = 3410; game.kills = 16; game.losses = 1;
    heroes().forEach((h, i) => place(h, [8, 7, 9, 7, 8][i], [4, 6, 3, 5, 3][i], [14, 9, 20, 6, 15][i]));
    foes().forEach((f) => { f.hp = 0; f.dying = 0; });
    game.phase = 'campaign';
    game.log = ['Warlord Vex falls!', 'The cinders cool. The company stands.'];
    setHint('Campaign complete — all three maps cleared.');
  }
  refreshOverlays();
}

// ------------------------------------------------------------ self-test
async function selfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  try {
    await pressButton('primary'); // title -> battle
    check('battle starts', game.phase === 'player' && heroes().length === 5 && foes().length === 5);
    const knight = heroes()[0];
    selectUnit(knight, false);
    check('movement range computed', game.moveTiles && game.moveTiles.size > 8);
    const dest = [...game.moveTiles.values()].find((t) => t.x === 4 && t.y === 4) || [...game.moveTiles.values()][5];
    await clickTile(dest.x, dest.y);
    check('hero moves along path', knight.x === dest.x && knight.y === dest.y && knight.moved);
    // teleport a foe into archer range and shoot it through the real click path
    const archer = heroes().find((h) => h.cls === 'archer');
    const foe = foes()[0];
    place(foe, archer.x + 3, archer.y);
    selectUnit(archer, false);
    check('target ring + forecast', game.targetIds.has(foe.id));
    game.hover = { x: foe.x, y: foe.y }; refreshOverlays();
    check('damage forecast shown', !!game.preview && /damage/.test(game.preview.main));
    const hpBefore = foe.hp;
    await clickTile(foe.x, foe.y);
    check('attack resolves (hit or miss logged)', archer.acted && game.log.length > 2);
    // cleric mend through ability mode
    const cleric = heroes().find((h) => h.cls === 'cleric');
    knight.hp = 10; place(cleric, knight.x, knight.y + 1);
    selectUnit(cleric, false);
    await useAbility();
    check('mend targeting mode', game.mode === 'ability' && game.abilityTiles.size > 0);
    await clickTile(knight.x, knight.y);
    check('mend heals', knight.hp > 10 && cleric.acted);
    // knight guard
    knight.acted = false; selectUnit(knight, false);
    await useAbility();
    check('shield wall guards', knight.guarding && knight.acted);
    // enemy turn runs and hands back
    const roundBefore = game.round;
    await endTurn();
    check('enemy turn completes, round advances', game.phase === 'player' && game.round === roundBefore + 1);
    check('heroes refreshed', heroes().every((h) => !h.moved && !h.acted));
    // win path
    foes().forEach((f) => { f.hp = 0; });
    checkEnd();
    check('victory detected', game.phase === 'won');
    await pressButton('primary');
    check('next map loads', game.levelIdx === 1 && game.phase === 'player' && foes().length === 6);
  } catch (err) {
    results.push('FAIL exception: ' + err.message);
  }
  const summary = results.join(' | ');
  window.__TEST_RESULT__ = summary;
  document.title = 'TEST: ' + summary;
  statusEl.textContent = summary;
  console.log('[emberfall self-test]', summary);
}

// ------------------------------------------------------------ boot + loop
loadLevel(0, false);
const shot = params.get('shot');
if (shot) stageShot(shot);
window.__EMBERFALL__ = { game, clickTile, selectUnit, endTurn, useAbility, pressButton, heroes, foes };
if (params.has('test')) selfTest();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const f of game.floaters) { f.y -= 42 * dt; f.life -= dt; }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  for (const p of game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt; }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const u of game.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
    if (u.dying > 0) u.dying = Math.max(0, u.dying - dt * 0.9);
  }
  layoutButtons();
  draw(ctx, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
