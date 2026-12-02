import { GAME_RULES, UNIT_ID } from '@/domain/constants';
import { getGodInfo } from '@/domain/gods';
import { getMoveCost, TERRAIN } from '@/domain/terrain';
import type { TrinketDef } from '@/domain/trinkets';
import type { BattleState, FloatingText, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { addBattleEvent } from './capture';
import { applyBuffedDamage } from './combat';
import { areAllies, getUnitAt, manhattan, type TileCoord } from './grid';
import { facingFromDelta } from './state';

export function inBounds(state: BattleState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.w && y < state.h;
}

export function applySpellDamage(
  state: BattleState, cx: number, cy: number, radius: number, dmg: number | ((u: UnitInstance) => number), label: string,
): BattleState {
  const bones = [...(state.bones ?? [])];
  const captureHp = { ...(state.captureHp ?? {}) };
  const floats: Omit<FloatingText, 'id' | 'createdAt'>[] = [];
  let dealt = 0;
  let defeated = 0;
  let lost = 0;

  const units = state.units.map((u) => {
    if (u.hp <= 0 || areAllies(state, u.owner, 0) || Math.max(Math.abs(u.x - cx), Math.abs(u.y - cy)) > radius) return u;
    const hitDmg = typeof dmg === 'function' ? dmg(u) : dmg;
    const after = applyBuffedDamage(u.hp, u.druidBuff, hitDmg);
    dealt += hitDmg;
    if (after.hp <= 0) {
      if (!bones.some((b) => b.x === u.x && b.y === u.y)) bones.push({ x: u.x, y: u.y });
      delete captureHp[u.y * state.w + u.x];
      defeated++;
    }
    floats.push({ x: u.x, y: u.y, text: `-${hitDmg}`, kind: 'damage' });
    return { ...u, hp: after.hp, druidBuff: after.druidBuff };
  });

  let next: BattleState = {
    ...state, units, bones, captureHp,
    damageDealt: state.damageDealt + dealt,
    enemiesDefeated: state.enemiesDefeated + defeated,
    unitsLost: state.unitsLost + lost,
  };
  next = addBattleEvent(next, label || null, floats[0] ?? (label ? { x: cx, y: cy, text: 'CAST!', kind: 'damage' } : undefined));
  for (let i = 1; i < floats.length; i++) next = addBattleEvent(next, null, floats[i]);
  return next;
}

export function executeTileOrGlobalSpell(
  state: BattleState, def: TrinketDef, targetX: number, targetY: number,
  finalize: (next: BattleState, log: string | null, float?: Omit<FloatingText, 'id' | 'createdAt'>, fromCoord?: TileCoord) => BattleState,
): BattleState | null {
  const eff = def.effect;
  const targetIdx = targetY * state.w + targetX;
  const targetUnit = getUnitAt(state, targetX, targetY);

  if (eff === 'teleport' || eff === 'teleport_short') {
    if (targetUnit && targetUnit.owner === 0 && state.selectedUid !== targetUnit.uid) return { ...state, selectedUid: targetUnit.uid };
    const actor = (state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.owner === 0 && u.hp > 0) : undefined)
      ?? state.units.find((u) => u.owner === 0 && u.hp > 0);
    if (!actor || targetUnit || getMoveCost(getUnitDef(actor.defId), state.terrain[targetIdx], actor.trinket) < 0) return state;
    if (eff === 'teleport_short' && manhattan(actor.x, actor.y, targetX, targetY) > 3) return state;
    const captureHp = { ...(state.captureHp ?? {}) };
    delete captureHp[actor.y * state.w + actor.x];
    const facing = facingFromDelta(actor.x, actor.y, targetX, targetY, actor.facing ?? 'se');
    const units = state.units.map((u) => (u.uid === actor.uid ? { ...u, x: targetX, y: targetY, facing } : u));
    return finalize({ ...state, units, captureHp, selectedUid: actor.uid }, `${def.name} warped ${actor.name || getUnitDef(actor.defId).name}!`, { x: targetX, y: targetY, text: 'WARP!', kind: 'buff' }, { x: actor.x, y: actor.y });
  }
  if (eff === 'mana_burst') {
    const amt = def.power ?? 200;
    const gold = [...state.gold];
    gold[0] += amt;
    return finalize({ ...state, gold }, `${def.name}: +${amt}★ Mana channeled!`, { x: targetX, y: targetY, text: `+${amt}★`, kind: 'gold' });
  }
  if (eff === 'shrine') {
    const gid = def.shrineGodId ?? state.godId;
    const ranks = { ...(state.factionRanks ?? {}) };
    const p0 = { ...(ranks[0] ?? {}) };
    const cur = p0[gid] ?? 1;
    if (cur < GAME_RULES.MAX_FACTION_RANK) {
      p0[gid] = cur + 1;
      ranks[0] = p0;
      return finalize({ ...state, factionRanks: ranks }, `${def.name}: ${getGodInfo(gid).name} Rank Up → Lv ${cur + 1}!`, { x: targetX, y: targetY, text: `RANK ${cur + 1}!`, kind: 'buff' });
    }
    const gold = [...state.gold];
    gold[0] += 100;
    return finalize({ ...state, gold }, `${def.name} overflow: +100★ Mana!`, { x: targetX, y: targetY, text: '+100★', kind: 'gold' });
  }
  if (eff === 'draconic_chant') {
    const dragons = state.units.filter((u) => u.hp > 0 && areAllies(state, u.owner, 0) && (u.defId === UNIT_ID.RED_DRAGON || u.defId === UNIT_ID.BLUE_DRAGON || u.defId === UNIT_ID.KING_BLACK_DRAGON));
    const ids = new Set((dragons.length > 0 ? dragons : state.units.filter((u) => u.hp > 0 && u.owner === 0)).map((u) => u.uid));
    if (ids.size === 0) return state;
    const units = state.units.map((u) => (ids.has(u.uid) ? { ...u, blessed: true, druidBuff: Math.max(u.druidBuff ?? 0, 5) } : u));
    return finalize({ ...state, units }, `${def.name}: Allies blessed with +5 PWR!`, { x: targetX, y: targetY, text: '+5 PWR', kind: 'buff' });
  }
  if (eff === 'fortify') {
    if (state.terrain[targetIdx] !== TERRAIN.VILLAGE || state.owners[targetIdx] !== 0) return state;
    const terrain = [...state.terrain];
    terrain[targetIdx] = TERRAIN.TOWER;
    return finalize({ ...state, terrain }, `${def.name}: Village fortified into a Watchtower!`, { x: targetX, y: targetY, text: 'FORTIFY!', kind: 'buff' });
  }
  if (eff === 'bridger') {
    if (state.terrain[targetIdx] !== TERRAIN.RIVER || targetUnit) return state;
    const terrain = [...state.terrain];
    terrain[targetIdx] = TERRAIN.BRIDGE;
    return finalize({ ...state, terrain }, `${def.name}: Constructed a stone Bridge!`, { x: targetX, y: targetY, text: 'BRIDGE!', kind: 'buff' });
  }
  if (eff === 'flood') {
    if ((state.terrain[targetIdx] !== TERRAIN.OPEN && state.terrain[targetIdx] !== TERRAIN.TRACK) || targetUnit) return state;
    const terrain = [...state.terrain];
    terrain[targetIdx] = TERRAIN.RIVER;
    return finalize({ ...state, terrain }, `${def.name}: Flooded tile into River!`, { x: targetX, y: targetY, text: 'FLOOD!', kind: 'buff' });
  }
  if (eff === 'forestation' || eff === 'quagmire') {
    const nextTile = eff === 'forestation' ? TERRAIN.FOREST : TERRAIN.SWAMP;
    const terrain = [...state.terrain];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = targetX + dx;
        const ny = targetY + dy;
        if (inBounds(state, nx, ny) && (terrain[ny * state.w + nx] === TERRAIN.OPEN || terrain[ny * state.w + nx] === TERRAIN.TRACK)) {
          terrain[ny * state.w + nx] = nextTile;
        }
      }
    }
    return finalize({ ...state, terrain }, `${def.name} reshaped the terrain!`, { x: targetX, y: targetY, text: def.name.toUpperCase(), kind: 'buff' });
  }
  if (eff === 'earthquake') {
    const terrain = [...state.terrain];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = targetX + dx;
        const ny = targetY + dy;
        if (inBounds(state, nx, ny) && terrain[ny * state.w + nx] === TERRAIN.MOUNTAIN) terrain[ny * state.w + nx] = TERRAIN.OPEN;
      }
    }
    return finalize(applySpellDamage({ ...state, terrain }, targetX, targetY, 1, def.power ?? 4, `${def.name} shattered Mountains & dealt ${def.power ?? 4} dmg!`), null);
  }
  if (eff === 'fireball' || eff === 'fire_shower' || eff === 'firestorm') {
    const dmg = def.power ?? 6;
    return finalize(applySpellDamage(state, targetX, targetY, def.radius ?? 1, dmg, `${def.name} scorched the area for ${dmg} dmg!`), null);
  }
  if (eff === 'raise_skeleton') {
    const skelDef = getUnitDef(UNIT_ID.SKELETON);
    const count = def.power ?? 1;
    const spots: TileCoord[] = [];
    for (const c of [{ x: targetX, y: targetY }, { x: targetX + 1, y: targetY }, { x: targetX - 1, y: targetY }, { x: targetX, y: targetY + 1 }, { x: targetX, y: targetY - 1 }]) {
      if (spots.length >= count) break;
      if (inBounds(state, c.x, c.y) && !getUnitAt(state, c.x, c.y) && getMoveCost(skelDef, state.terrain[c.y * state.w + c.x]) >= 0) spots.push(c);
    }
    if (spots.length === 0) return state;
    let nextUid = state.nextUid;
    const added: UnitInstance[] = spots.map((s) => ({
      uid: nextUid++, defId: UNIT_ID.SKELETON, owner: 0, x: s.x, y: s.y, hp: skelDef.maxStr, maxHp: skelDef.maxStr,
      moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'ne',
    }));
    return finalize({ ...state, nextUid, units: [...state.units, ...added] }, `${def.name} raised ${added.length} Skeleton${added.length > 1 ? 's' : ''}!`, { x: targetX, y: targetY, text: 'RAISED!', kind: 'buff' });
  }
  return null;
}
