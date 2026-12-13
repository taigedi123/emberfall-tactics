// Grid rules: terrain lookup, Dijkstra movement ranges with paths,
// line of sight, and the combat maths both sides share (so the damage
// preview the player sees is exactly what the enemy AI plans with).

import { COLS, ROWS, TERRAIN, CLASSES } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(level, x, y) {
  return TERRAIN[level.terrain[y][x]];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Every tile `unit` can reach this turn, with the cheapest path to each.
// Allies can be passed through but not stopped on; enemies block entirely.
// Wraiths drift: every tile costs them 1, even the river.
export function movementRange(level, units, unit) {
  const budget = CLASSES[unit.cls].move;
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const cameFrom = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(level, nx, ny);
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      if (!t.passable && unit.cls !== 'wraith') continue;
      const step = unit.cls === 'wraith' ? 1 : t.cost;
      const nc = c + step;
      if (nc > budget) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        cameFrom.set(key(nx, ny), [x, y]);
        queue.push([nc, nx, ny]);
      }
    }
  }
  const tiles = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(units, x, y) && !(x === unit.x && y === unit.y)) continue; // cannot stop on anyone
    const path = [];
    let cur = [x, y];
    while (cur) { path.unshift(cur); cur = cameFrom.get(key(cur[0], cur[1])); }
    tiles.set(k, { x, y, cost: c, path });
  }
  return tiles;
}

// Bresenham line; pinewood and cinder rock block sight for ranged shots.
export function hasLineOfSight(level, a, b) {
  let [x0, y0] = [a.x, a.y];
  const [x1, y1] = [b.x, b.y];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (!(x0 === a.x && y0 === a.y) && !(x0 === x1 && y0 === y1)) {
      if (terrainAt(level, x0, y0).blocksSight) return false;
    }
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function canAttackFrom(level, attacker, from, target) {
  const [lo, hi] = CLASSES[attacker.cls].range;
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  if (d < lo || d > hi) return false;
  if (d > 1 && !hasLineOfSight(level, from, target)) return false;
  return true;
}

// The one source of truth for a strike: damage, hit chance, crit chance,
// and the human-readable reasons the preview panel shows.
export function forecast(level, attacker, defender, bonusDamage = 0) {
  const a = CLASSES[attacker.cls], d = CLASSES[defender.cls];
  const aTile = terrainAt(level, attacker.x, attacker.y);
  const dTile = terrainAt(level, defender.x, defender.y);
  const reasons = [];
  let damage = a.atk + bonusDamage - d.def;
  if (aTile.high && !dTile.high) { damage += 2; reasons.push('+2 high ground'); }
  if (bonusDamage) reasons.push(`+${bonusDamage} charge`);
  damage = Math.max(1, damage);
  let hit = 90;
  if (dTile.defence) { hit -= dTile.defence; reasons.push(`-${dTile.defence}% ${dTile.name.toLowerCase()} cover`); }
  if (defender.guarding) { damage = Math.max(1, Math.ceil(damage / 2)); reasons.push('halved by Shield Wall'); }
  const crit = attacker.cls === 'skirm' || attacker.cls === 'archer' ? 20 : 10;
  return { damage, hit: Math.max(35, Math.min(100, hit)), crit, reasons, lethal: damage >= defender.hp };
}
