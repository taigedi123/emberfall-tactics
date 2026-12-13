// Enemy planning. For each foe we score every reachable tile by the best
// strike it enables (expected damage, kills first), a pull toward the
// nearest hero so the fight always closes, cover, and not standing where
// three heroes can hit back. Hexers keep their distance; brutes do not.

import { CLASSES } from './config.js';
import { movementRange, canAttackFrom, forecast, terrainAt, manhattan } from './board.js';

export function planEnemyMove(level, units, foe) {
  const heroes = units.filter((u) => u.side === 'hero' && u.hp > 0);
  if (!heroes.length) return null;
  const tiles = movementRange(level, units, foe);
  let best = null;
  for (const tile of tiles.values()) {
    let score = -tile.cost * 0.4;
    const nearest = Math.min(...heroes.map((h) => manhattan(tile, h)));
    score -= nearest * 2.2;                                   // close the distance
    score += terrainAt(level, tile.x, tile.y).defence * 0.12; // prefer cover
    if (CLASSES[foe.cls].range[1] > 1 && nearest <= 1) score -= 14; // ranged foes back off
    let target = null, targetScore = -Infinity;
    const ghost = { ...foe, x: tile.x, y: tile.y };
    for (const hero of heroes) {
      if (!canAttackFrom(level, foe, tile, hero)) continue;
      const f = forecast(level, ghost, hero);
      let s = f.damage * (f.hit / 100) * 10;
      if (f.lethal) s += 90;                                 // finish the wounded
      if (hero.cls === 'cleric' || hero.cls === 'mage') s += 12; // hunt the back rank
      s -= hero.hp * 0.15;
      if (s > targetScore) { targetScore = s; target = hero; }
    }
    if (target) score += targetScore;
    // Danger: tiles several heroes can reach next turn are worth less.
    let danger = 0;
    for (const hero of heroes) {
      if (manhattan(tile, hero) <= CLASSES[hero.cls].move + CLASSES[hero.cls].range[1]) danger++;
    }
    score -= Math.max(0, danger - 1) * 5;
    if (!best || score > best.score) best = { tile, target, score };
  }
  return best;
}
