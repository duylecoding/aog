import { UNIT_ID } from '@/domain/constants';
import { getMoveCost, TERRAIN } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, FloatingText } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { addBattleEvent } from './capture';
import { applyBuffedDamage } from './combat';
import { applySpellDamage, executeTileOrGlobalSpell, inBounds } from './equipment-effects';
import { computeVisibility } from './fog';
import { areAllies, getUnitAt, manhattan, type TileCoord } from './grid';
import { evaluateOutcome } from './state';

function canUseEquipment(state: BattleState, trinketId: number): boolean {
  if (state.status !== 'playing' || state.activePlayer !== 0) return false;
  if (!state.availableEquipment?.includes(trinketId) || state.usedEquipment?.includes(trinketId)) return false;
  const def = getTrinket(trinketId);
  return Boolean(def && state.turn >= def.turnUnlocked);
}

export function getEquipmentTargets(state: BattleState, trinketId: number): TileCoord[] {
  if (!canUseEquipment(state, trinketId)) return [];
  const def = getTrinket(trinketId)!;
  const eff = def.effect;
  const vis = state.fogEnabled ? computeVisibility(state, 0) : null;
  const isVisible = (x: number, y: number) => !vis || vis[y * state.w + x] === 1;
  const allies = state.units.filter((u) => u.hp > 0 && areAllies(state, u.owner, 0));
  const p0Units = allies.filter((u) => u.owner === 0);
  const enemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, 0) && isVisible(u.x, u.y));

  if (eff === 'teleport' || eff === 'teleport_short') {
    const actor = state.selectedUid !== null ? p0Units.find((u) => u.uid === state.selectedUid) : undefined;
    if (!actor) return p0Units.map((u) => ({ x: u.x, y: u.y }));
    const maxD = eff === 'teleport_short' ? 3 : 999;
    const actorDef = getUnitDef(actor.defId);
    const out: TileCoord[] = p0Units.filter((u) => u.uid !== actor.uid).map((u) => ({ x: u.x, y: u.y }));
    for (let y = 0; y < state.h; y++) {
      for (let x = 0; x < state.w; x++) {
        if (isVisible(x, y) && manhattan(actor.x, actor.y, x, y) <= maxD && !getUnitAt(state, x, y) && getMoveCost(actorDef, state.terrain[y * state.w + x], actor.trinket) >= 0) out.push({ x, y });
      }
    }
    return out;
  }
  if (eff === 'fortify' || eff === 'bridger' || eff === 'raise_skeleton' || eff === 'flood') {
    const skelDef = getUnitDef(UNIT_ID.SKELETON);
    const anchors = [...p0Units.map((u) => ({ x: u.x, y: u.y })), ...(state.bones ?? [])];
    const out: TileCoord[] = [];
    for (let i = 0; i < state.terrain.length; i++) {
      const x = i % state.w;
      const y = Math.floor(i / state.w);
      if (!isVisible(x, y)) continue;
      const t = state.terrain[i];
      if (eff === 'fortify' && t === TERRAIN.VILLAGE && state.owners[i] === 0) out.push({ x, y });
      else if (eff === 'bridger' && t === TERRAIN.RIVER && !getUnitAt(state, x, y)) out.push({ x, y });
      else if (eff === 'flood' && (t === TERRAIN.OPEN || t === TERRAIN.TRACK) && !getUnitAt(state, x, y)) out.push({ x, y });
      else if (eff === 'raise_skeleton' && !getUnitAt(state, x, y) && getMoveCost(skelDef, t) >= 0 && (anchors.length === 0 || anchors.some((a) => manhattan(a.x, a.y, x, y) <= 4))) out.push({ x, y });
    }
    return out;
  }
  if (eff === 'fireball' || eff === 'fire_shower' || eff === 'firestorm' || eff === 'earthquake' || eff === 'forestation' || eff === 'quagmire') {
    const rad = def.radius ?? 1;
    const out: TileCoord[] = [];
    for (let y = 0; y < state.h; y++) {
      for (let x = 0; x < state.w; x++) {
        if (!isVisible(x, y)) continue;
        const hitEnemy = enemies.some((e) => Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= rad);
        const nearMtn = eff === 'earthquake' && state.terrain[y * state.w + x] === TERRAIN.MOUNTAIN;
        const nearAlly = (eff === 'forestation' || eff === 'quagmire') && allies.some((a) => manhattan(a.x, a.y, x, y) <= 2);
        if (hitEnemy || nearMtn || nearAlly) out.push({ x, y });
      }
    }
    return out;
  }
  if (def.targetMode === 'self') {
    const pts = p0Units.map((u) => ({ x: u.x, y: u.y }));
    state.terrain.forEach((t, i) => {
      if ((t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[i] === 0) pts.push({ x: i % state.w, y: Math.floor(i / state.w) });
    });
    return pts.length > 0 ? pts : [{ x: 0, y: 0 }];
  }
  if (def.targetMode === 'enemy') return enemies.map((e) => ({ x: e.x, y: e.y }));
  if (eff === 'equip_item' || eff === 'speed_boost' || eff === 'clone' || eff === 'rejuvenate') return p0Units.map((u) => ({ x: u.x, y: u.y }));
  return allies.map((u) => ({ x: u.x, y: u.y }));
}

export function useEquipment(state: BattleState, trinketId: number, targetX: number, targetY: number): BattleState {
  if (!canUseEquipment(state, trinketId) || !inBounds(state, targetX, targetY)) return state;
  const def = getTrinket(trinketId)!;
  const eff = def.effect ?? 'equip_item';

  if (def.targetMode === 'self') {
    const portalIdx = state.terrain.findIndex((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[i] === 0);
    const firstUnit = state.units.find((u) => u.hp > 0 && u.owner === 0);
    if (portalIdx >= 0) {
      targetX = portalIdx % state.w;
      targetY = Math.floor(portalIdx / state.w);
    } else if (firstUnit) {
      targetX = firstUnit.x;
      targetY = firstUnit.y;
    }
  }

  const finalize = (next: BattleState, log: string | null, float?: Omit<FloatingText, 'id' | 'createdAt'>, fromCoord?: TileCoord) => {
    const finished: BattleState = {
      ...next,
      usedEquipment: [...(next.usedEquipment ?? []), trinketId],
      selectedEquipmentId: null,
      undoSnapshot: null,
      lastAction: { type: 'ability', fromX: fromCoord?.x ?? targetX, fromY: fromCoord?.y ?? targetY, toX: targetX, toY: targetY, ts: Date.now() },
    };
    return evaluateOutcome(log || float ? addBattleEvent(finished, log, float) : finished);
  };

  const globalRes = executeTileOrGlobalSpell(state, def, targetX, targetY, finalize);
  if (globalRes) return globalRes;

  const targetUnit = getUnitAt(state, targetX, targetY);
  if (!targetUnit) return state;
  const tName = targetUnit.name || getUnitDef(targetUnit.defId).name;

  if (!areAllies(state, targetUnit.owner, 0)) {
    if (eff === 'magic_barrage') {
      const mainDmg = def.power ?? 10;
      return finalize(applySpellDamage(state, targetX, targetY, 1, (u) => (u.x === targetX && u.y === targetY ? mainDmg : 5), `${def.name} struck ${tName} for ${mainDmg}!`), null);
    }
    if (eff === 'magic_bolt' || eff === 'revolt' || eff === 'mind_warp') {
      const dmg = def.power ?? 6;
      const s1 = applySpellDamage(state, targetX, targetY, 0, dmg, `${def.name} hit ${tName} for ${dmg}!`);
      const units = s1.units.map((u) => (u.uid === targetUnit.uid && u.hp > 0 ? { ...u, cursed: eff !== 'magic_bolt' ? true : u.cursed, entangledTurns: eff === 'mind_warp' ? Math.max(u.entangledTurns ?? 0, 1) : u.entangledTurns } : u));
      return finalize({ ...s1, units }, null);
    }
    if (eff === 'poison') {
      return finalize({ ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, poisoned: true } : u)) }, `${def.name} poisoned ${tName}!`, { x: targetX, y: targetY, text: 'POISONED', kind: 'damage' });
    }
    if (eff === 'entangle') {
      const dmg = def.power ?? 0;
      const units = state.units.map((u) => {
        if (u.uid !== targetUnit.uid) return u;
        const after = dmg > 0 ? applyBuffedDamage(u.hp, u.druidBuff, dmg) : { hp: u.hp, druidBuff: u.druidBuff ?? 0 };
        return { ...u, hp: Math.max(1, after.hp), druidBuff: after.druidBuff, entangledTurns: Math.max(u.entangledTurns ?? 0, 1) };
      });
      return finalize({ ...state, units }, `${def.name} rooted ${tName} for 1 turn!`, { x: targetX, y: targetY, text: 'ENTANGLED', kind: 'buff' });
    }
    if (eff === 'weakness') {
      const dmg = def.power ?? 2;
      const units = state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, hp: Math.max(1, u.hp - dmg), cursed: true, druidBuff: 0 } : u));
      return finalize({ ...state, units }, `${def.name} weakened ${tName}!`, { x: targetX, y: targetY, text: 'WEAKENED', kind: 'damage' });
    }
    return state;
  }

  if (eff === 'rejuvenate') {
    return finalize({ ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, moved: false, acted: false, capturedThisTurn: false } : u)) }, `${def.name} refreshed ${tName}!`, { x: targetX, y: targetY, text: 'REFRESH!', kind: 'buff' });
  }
  if (eff === 'shield') {
    const r = def.radius ?? 0;
    const units = state.units.map((u) => (u.hp > 0 && areAllies(state, u.owner, 0) && Math.max(Math.abs(u.x - targetX), Math.abs(u.y - targetY)) <= r ? { ...u, shielded: true } : u));
    return finalize({ ...state, units }, `${def.name} shielded ${r > 0 ? 'nearby allies' : tName} (-40% dmg)!`, { x: targetX, y: targetY, text: 'SHIELDED', kind: 'buff' });
  }
  if (eff === 'heal_single' || eff === 'heal_aoe' || eff === 'cure_heal') {
    const heal = def.power ?? 6;
    const r = eff === 'heal_aoe' ? (def.radius ?? 1) : 0;
    const units = state.units.map((u) => (u.hp > 0 && areAllies(state, u.owner, 0) && Math.max(Math.abs(u.x - targetX), Math.abs(u.y - targetY)) <= r ? { ...u, hp: Math.min(u.maxHp, u.hp + heal), cursed: false, poisoned: false } : u));
    return finalize({ ...state, units }, `${def.name} restored +${heal} HP!`, { x: targetX, y: targetY, text: `+${heal} HP`, kind: 'heal' });
  }
  if (eff === 'speed_boost') {
    return finalize({ ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, speedBoost: true } : u)) }, `${def.name}: +2 Speed for ${tName}!`, { x: targetX, y: targetY, text: '+2 SPD', kind: 'buff' });
  }
  if (eff === 'str_m' || eff === 'str_l') {
    const bonus = def.power ?? (eff === 'str_l' ? 10 : 5);
    return finalize({ ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, druidBuff: Math.max(u.druidBuff ?? 0, bonus) } : u)) }, `${def.name}: +${bonus} PWR on ${tName}!`, { x: targetX, y: targetY, text: `+${bonus} PWR`, kind: 'buff' });
  }
  if (eff === 'vampiric') {
    return finalize({ ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, vampiric: true } : u)) }, `${def.name}: ${tName} gains Life Drain!`, { x: targetX, y: targetY, text: 'VAMPIRIC', kind: 'buff' });
  }
  if (eff === 'clone') {
    const tier = def.power ?? 1;
    const tDef = getUnitDef(targetUnit.defId);
    const adj = [
      { x: targetX + 1, y: targetY },
      { x: targetX - 1, y: targetY },
      { x: targetX, y: targetY + 1 },
      { x: targetX, y: targetY - 1 },
    ];
    const spot = adj.find(
      (c) => inBounds(state, c.x, c.y) && !getUnitAt(state, c.x, c.y) && getMoveCost(tDef, state.terrain[c.y * state.w + c.x], targetUnit.trinket) >= 0,
    );
    const buffTarget = (u: typeof targetUnit) => {
      if (u.uid !== targetUnit.uid) return u;
      return {
        ...u,
        blessed: tier >= 2 ? true : u.blessed,
        druidBuff: tier >= 3 ? Math.max(u.druidBuff ?? 0, 3) : u.druidBuff,
        shielded: tier >= 4 ? true : u.shielded,
      };
    };
    if (spot) {
      const cloneHp = Math.min(targetUnit.maxHp, Math.max(5, Math.round(targetUnit.hp * (0.4 + tier * 0.15))));
      const cloneUnit = {
        uid: state.nextUid,
        defId: targetUnit.defId,
        owner: targetUnit.owner,
        x: spot.x,
        y: spot.y,
        hp: cloneHp,
        maxHp: cloneHp,
        moved: false,
        acted: false,
        trinket: -1,
        flags: 0,
        name: `Illusion ${tName}`,
        blessed: tier >= 3,
        cursed: false,
        shielded: tier >= 4,
        facing: targetUnit.facing ?? 'ne',
      };
      return finalize(
        { ...state, nextUid: state.nextUid + 1, units: [...state.units.map(buffTarget), cloneUnit] },
        `${def.name} conjured an Illusion ${tName} (${cloneHp} HP)!`,
        { x: spot.x, y: spot.y, text: 'CLONED!', kind: 'buff' },
      );
    }
    return finalize(
      { ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, blessed: true, shielded: true } : u)) },
      `${def.name} empowered ${tName} with an illusion guard!`,
      { x: targetX, y: targetY, text: 'CLONE GUARD', kind: 'buff' },
    );
  }
  if (targetUnit.owner === 0) {
    return finalize({ ...state, units: state.units.map((u) => (u.uid === targetUnit.uid ? { ...u, trinket: trinketId } : u)) }, `${tName} equipped ${def.name}!`, { x: targetX, y: targetY, text: 'EQUIPPED', kind: 'buff' });
  }
  return state;
}
