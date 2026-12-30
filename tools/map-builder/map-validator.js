import { TERRAIN, getMoveCost } from '../data/terrain.js';
import { UNITS, UNIT } from '../data/units.js';

/**
 * Validates structural and pathfinding invariants on an AOGv2 map.
 * Ensures no stranded units, valid dimensions, valid owners, and ground connectivity.
 */
export function validateMap(map, mission = {}) {
  const errors = [];
  if (map.w < 16 || map.w > 45 || map.h < 16 || map.h > 45) {
    errors.push(`Invalid map dimensions ${map.w}x${map.h} (expected 16..45 per axis)`);
  }
  if (map.tiles.length !== map.w * map.h) {
    errors.push(`Tile count ${map.tiles.length} !== ${map.w * map.h}`);
  }

  let player0Portals = 0, enemyPortals = 0, player0Units = 0, enemyUnits = 0;
  const startSeeds = [];
  const enemyTargets = [];

  for (let i = 0; i < map.tiles.length; i++) {
    const t = map.tiles[i];
    const x = i % map.w, y = Math.floor(i / map.w);
    if (t.type === TERRAIN.PORTAL) {
      if (t.own === 0) { player0Portals++; startSeeds.push([x, y]); }
      else if (t.own > 0) { enemyPortals++; enemyTargets.push([x, y]); }
    }
    if (t.type === TERRAIN.TOWER && x + 1 < map.w && y - 1 >= 0) {
      const behind = map.tiles[(y - 1) * map.w + (x + 1)].type;
      if (behind === TERRAIN.WALL || behind === TERRAIN.DESTROYED_WALL) {
        errors.push(`Watchtower at (${x},${y}) sits directly in front of Wall at (${x + 1},${y - 1}) in isometric projection`);
      }
    }
    if (t.unit) {
      if (t.unit.x !== x || t.unit.y !== y) {
        errors.push(`Unit at tile (${x},${y}) has mismatched unit coords (${t.unit.x},${t.unit.y})`);
      }
      const uDef = UNITS[t.unit.c];
      if (!uDef) {
        errors.push(`Unknown unit ID ${t.unit.c} at (${x},${y})`);
      } else {
        const mc = getMoveCost(uDef, t.type);
        if (mc < 0) errors.push(`Unit ${uDef.name} at (${x},${y}) placed on impassable terrain ${t.type}`);
      }
      if (t.unit.o === 0) { player0Units++; startSeeds.push([x, y]); }
      else if (t.unit.o > 0) { enemyUnits++; enemyTargets.push([x, y]); }
    }
  }

  if (player0Portals === 0 && player0Units === 0) errors.push('Player 0 has no portals and no units');
  if (enemyPortals === 0 && enemyUnits === 0) errors.push('No enemies or enemy portals on map');

  // BFS connectivity check for standard melee unit (Goblin/Ork) from player 0 start to at least one enemy/objective
  if (startSeeds.length > 0 && enemyTargets.length > 0) {
    const sampleGround = UNITS[UNIT.ORK];
    const visited = new Uint8Array(map.w * map.h);
    const queue = [];
    for (const [sx, sy] of startSeeds) {
      const si = sy * map.w + sx;
      if (!visited[si]) { visited[si] = 1; queue.push([sx, sy]); }
    }
    let head = 0;
    while (head < queue.length) {
      const [cx, cy] = queue[head++];
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        const ni = ny * map.w + nx;
        if (visited[ni]) continue;
        if (getMoveCost(sampleGround, map.tiles[ni].type) > 0) {
          visited[ni] = 1;
          queue.push([nx, ny]);
        }
      }
    }
    const reachableEnemies = enemyTargets.filter(([tx, ty]) => visited[ty * map.w + tx]).length;
    if (reachableEnemies === 0) {
      errors.push('No enemy unit or enemy portal is reachable by ground units from Player 0 start');
    }
  }

  if (mission.w && mission.w !== map.w) errors.push(`Mission w=${mission.w} !== map.w=${map.w}`);
  if (mission.h && mission.h !== map.h) errors.push(`Mission h=${mission.h} !== map.h=${map.h}`);

  return { valid: errors.length === 0, errors, stats: { player0Portals, enemyPortals, player0Units, enemyUnits } };
}
