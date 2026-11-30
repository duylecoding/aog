import { GAME_RULES, UNIT_ID } from '@/domain/constants';
import { getMoveCost, getStructureMaxHp, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import type { BattleState, FloatingText, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES } from '@/domain/units';
import { addBattleEvent, applyCaptureStructure, canCaptureHere } from './capture';
import { getUnitAt, manhattan } from './grid';
import { getSupportTargets } from './targeting';

export type SpecialActionId =
  | 'capture_structure' | 'raise_skeleton' | 'temp_portal' | 'deploy_cannon' | 'pack_cannon'
  | 'breach_wall' | 'support_heal' | 'support_curse';

export interface SpecialActionTarget { x: number; y: number; }

export interface SpecialActionInfo {
  id: SpecialActionId;
  name: string;
  desc: string;
  requiresTarget: boolean;
  targets: SpecialActionTarget[];
  goldCost: number;
  cooldown: number;
}

const ADJ: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function isSiegeUnit(defId: number): boolean {
  const def = getUnitDef(defId);
  return (
    def.role === ROLES.TITAN ||
    defId === UNIT_ID.RED_DRAGON ||
    defId === UNIT_ID.KING_BLACK_DRAGON ||
    defId === UNIT_ID.BLUE_DRAGON ||
    defId === UNIT_ID.DWARF_CANNON_DEPLOYED
  );
}

function adjacentEmptyTiles(state: BattleState, unit: UnitInstance, pred: (terrain: number) => boolean): SpecialActionTarget[] {
  const targets: SpecialActionTarget[] = [];
  for (const [dx, dy] of ADJ) {
    const nx = unit.x + dx;
    const ny = unit.y + dy;
    if (nx >= 0 && ny >= 0 && nx < state.w && ny < state.h && !getUnitAt(state, nx, ny) && pred(state.terrain[ny * state.w + nx])) {
      targets.push({ x: nx, y: ny });
    }
  }
  return targets;
}

export function getBreachWallTargets(state: BattleState, unit: UnitInstance): SpecialActionTarget[] {
  if (!isSiegeUnit(unit.defId) || unit.acted || unit.hp <= 0) return [];
  const def = getUnitDef(unit.defId);
  const targets: SpecialActionTarget[] = [];
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      if (state.terrain[y * state.w + x] !== TERRAIN.WALL) continue;
      const dist = manhattan(unit.x, unit.y, x, y);
      if (dist >= def.minRange && dist <= def.maxRange) targets.push({ x, y });
    }
  }
  return targets;
}

export function getAvailableSpecialActions(state: BattleState, unit: UnitInstance): SpecialActionInfo[] {
  if (state.status !== 'playing' || unit.hp <= 0 || unit.acted) return [];
  const actions: SpecialActionInfo[] = [];
  const cd = unit.abilityCooldown ?? 0;

  if (canCaptureHere(state, unit)) {
    const idx = unit.y * state.w + unit.x;
    const maxHp = getStructureMaxHp(state.terrain[idx]);
    const rem = state.captureHp?.[idx] ?? maxHp;
    const turns = Math.ceil(rem / Math.max(1, unit.hp));
    actions.push({
      id: 'capture_structure',
      name: `Capture (-${unit.hp} HP · ${rem}/${maxHp})`,
      desc: `Deals ${unit.hp} capture progress to this ${TERRAIN_NAMES[state.terrain[idx]] ?? 'structure'} (${turns} turn${turns === 1 ? '' : 's'} left).`,
      requiresTarget: false, targets: [{ x: unit.x, y: unit.y }], goldCost: 0, cooldown: 0,
    });
  }

  if ((unit.defId === UNIT_ID.NECROMANCER || unit.defId === UNIT_ID.ZEMOUREGAL) && cd === 0 && (state.gold[unit.owner] ?? 0) >= GAME_RULES.RAISE_SKELETON_COST) {
    const skelDef = getUnitDef(UNIT_ID.SKELETON);
    const targets = adjacentEmptyTiles(state, unit, (t) => getMoveCost(skelDef, t) >= 0);
    if (targets.length > 0) {
      actions.push({
        id: 'raise_skeleton', name: 'Raise Skeleton', requiresTarget: true, targets,
        goldCost: GAME_RULES.RAISE_SKELETON_COST, cooldown: GAME_RULES.RAISE_SKELETON_COOLDOWN,
        desc: 'Summons a friendly Skeleton on an adjacent tile (50★ Mana, 2-turn CD).',
      });
    }
  }
  if (unit.defId === UNIT_ID.PORTAL_MAGE && cd === 0) {
    const targets = adjacentEmptyTiles(state, unit, (t) => t === TERRAIN.OPEN || t === TERRAIN.TRACK);
    if (targets.length > 0) {
      actions.push({
        id: 'temp_portal', name: 'Conjure Temp Portal', requiresTarget: true, targets,
        goldCost: 0, cooldown: GAME_RULES.TEMP_PORTAL_COOLDOWN,
        desc: 'Converts an adjacent Open/Road tile into an owned Temp Portal.',
      });
    }
  }
  if (unit.defId === UNIT_ID.DWARF_CANNON || unit.defId === UNIT_ID.DWARF_CANNON_DEPLOYED) {
    const deploy = unit.defId === UNIT_ID.DWARF_CANNON;
    actions.push({
      id: deploy ? 'deploy_cannon' : 'pack_cannon',
      name: deploy ? 'Deploy Cannon' : 'Pack Up Cannon',
      desc: deploy ? 'Anchor cannon in place (immobile artillery, range 2–7).' : 'Pack cannon for movement (mobile, range 1).',
      requiresTarget: false, targets: [{ x: unit.x, y: unit.y }], goldCost: 0, cooldown: 0,
    });
  }
  const wallTargets = getBreachWallTargets(state, unit);
  if (wallTargets.length > 0) {
    actions.push({
      id: 'breach_wall', name: 'Breach Wall', requiresTarget: true, targets: wallTargets, goldCost: 0, cooldown: 0,
      desc: 'Smashes a Fortress Wall in range into passable rubble.',
    });
  }
  const sup = getSupportTargets(state, unit);
  if (sup.mode && sup.targets.length > 0) {
    actions.push({
      id: sup.mode === 'heal' ? 'support_heal' : 'support_curse',
      name: sup.mode === 'heal' ? 'Heal & Bless' : 'War Curse',
      desc: sup.mode === 'heal' ? 'Restores +7 HP and blesses an ally within range 2.' : 'Curses an enemy within range 2 (-defense).',
      requiresTarget: true, targets: sup.targets.map((t) => ({ x: t.x, y: t.y })), goldCost: 0, cooldown: 0,
    });
  }
  return actions;
}

export function getAvailableSpecialAction(state: BattleState, unit: UnitInstance): SpecialActionInfo | null {
  return getAvailableSpecialActions(state, unit)[0] ?? null;
}

export function applySupportAbility(state: BattleState, actorUid: number, targetUid: number): BattleState {
  const actor = state.units.find((u) => u.uid === actorUid && u.hp > 0);
  const target = state.units.find((u) => u.uid === targetUid && u.hp > 0);
  if (!actor || !target || actor.owner !== state.activePlayer || actor.acted) return state;

  const { mode, targets } = getSupportTargets(state, actor);
  if (!mode || !targets.some((t) => t.uid === targetUid)) return state;

  const units = state.units.map((u) => {
    if (u.uid === actorUid) return { ...u, moved: true, acted: true };
    if (u.uid === targetUid) {
      return mode === 'heal'
        ? { ...u, hp: Math.min(u.maxHp, u.hp + GAME_RULES.SUPPORT_HEAL_HP), blessed: true, cursed: false }
        : { ...u, cursed: true, blessed: false };
    }
    return u;
  });
  const actorName = actor.name || getUnitDef(actor.defId).name;
  const targetName = target.name || getUnitDef(target.defId).name;
  return addBattleEvent(
    {
      ...state, units, selectedUid: null, selectedPortal: null, undoSnapshot: null,
      lastAction: { type: 'ability', fromX: actor.x, fromY: actor.y, toX: target.x, toY: target.y, ts: Date.now() },
    },
    mode === 'heal' ? `${actorName} healed & blessed ${targetName}!` : `${actorName} cursed ${targetName} (-defense)!`,
    { x: target.x, y: target.y, text: mode === 'heal' ? '+7 BLESS' : 'CURSED', kind: mode === 'heal' ? 'heal' : 'buff' },
  );
}

export function executeSpecialAction(state: BattleState, unitUid: number, targetX?: number, targetY?: number): BattleState {
  if (state.status !== 'playing') return state;
  const unit = state.units.find((u) => u.uid === unitUid && u.hp > 0);
  if (!unit || unit.owner !== state.activePlayer || unit.acted) return state;

  const unitName = unit.name || getUnitDef(unit.defId).name;
  const hasCoord = targetX !== undefined && targetY !== undefined;
  if (!hasCoord && canCaptureHere(state, unit)) return applyCaptureStructure(state, unitUid);

  const finish = (next: BattleState, toX: number, toY: number, msg: string, txt: string, kind: FloatingText['kind']) =>
    addBattleEvent(
      { ...next, selectedUid: null, selectedPortal: null, undoSnapshot: null, lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX, toY, ts: Date.now() } },
      msg, { x: toX, y: toY, text: txt, kind },
    );

  const walls = getBreachWallTargets(state, unit);
  if (walls.length > 0 && ((hasCoord && walls.some((t) => t.x === targetX && t.y === targetY)) || (!hasCoord && unit.defId !== UNIT_ID.DWARF_CANNON_DEPLOYED))) {
    const spot = hasCoord ? { x: targetX!, y: targetY! } : walls[0];
    const terrain = [...state.terrain];
    const owners = [...state.owners];
    terrain[spot.y * state.w + spot.x] = TERRAIN.DESTROYED_WALL;
    owners[spot.y * state.w + spot.x] = -1;
    const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true } : u));
    return finish({ ...state, terrain, owners, units }, spot.x, spot.y, `${unitName} breached the Fortress Wall!`, 'BREACHED!', 'damage');
  }

  if (unit.defId === UNIT_ID.DWARF_CANNON || unit.defId === UNIT_ID.DWARF_CANNON_DEPLOYED) {
    const nextDefId = unit.defId === UNIT_ID.DWARF_CANNON ? UNIT_ID.DWARF_CANNON_DEPLOYED : UNIT_ID.DWARF_CANNON;
    const newDef = getUnitDef(nextDefId);
    const hp = Math.max(1, Math.round((unit.hp / Math.max(1, unit.maxHp)) * newDef.maxStr));
    const units = state.units.map((u) => (u.uid === unitUid ? { ...u, defId: nextDefId, hp, maxHp: newDef.maxStr, moved: true, acted: true } : u));
    return finish(
      { ...state, units }, unit.x, unit.y,
      nextDefId === UNIT_ID.DWARF_CANNON_DEPLOYED ? `${unitName} deployed for long-range siege!` : `${unitName} packed up for movement.`,
      nextDefId === UNIT_ID.DWARF_CANNON_DEPLOYED ? 'DEPLOYED' : 'PACKED UP', 'buff',
    );
  }

  if (hasCoord) {
    const targetUnit = getUnitAt(state, targetX!, targetY!);
    if (targetUnit && getSupportTargets(state, unit).targets.some((t) => t.uid === targetUnit.uid)) {
      return applySupportAbility(state, unitUid, targetUnit.uid);
    }
  }

  if ((unit.defId === UNIT_ID.NECROMANCER || unit.defId === UNIT_ID.ZEMOUREGAL) && (unit.abilityCooldown ?? 0) === 0 && (state.gold[unit.owner] ?? 0) >= GAME_RULES.RAISE_SKELETON_COST) {
    const skelDef = getUnitDef(UNIT_ID.SKELETON);
    const valid = adjacentEmptyTiles(state, unit, (t) => getMoveCost(skelDef, t) >= 0);
    const spot = hasCoord ? valid.find((t) => t.x === targetX && t.y === targetY) : valid[0];
    if (spot) {
      const gold = [...state.gold];
      gold[unit.owner] -= GAME_RULES.RAISE_SKELETON_COST;
      const skeleton: UnitInstance = {
        uid: state.nextUid, defId: UNIT_ID.SKELETON, owner: unit.owner, x: spot.x, y: spot.y,
        hp: skelDef.maxStr, maxHp: skelDef.maxStr, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false,
      };
      const units = [...state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true, abilityCooldown: GAME_RULES.RAISE_SKELETON_COOLDOWN } : u)), skeleton];
      return finish({ ...state, gold, nextUid: state.nextUid + 1, units }, spot.x, spot.y, `${unitName} raised a Skeleton!`, 'RAISE!', 'buff');
    }
  }

  if (unit.defId === UNIT_ID.PORTAL_MAGE && (unit.abilityCooldown ?? 0) === 0) {
    const valid = adjacentEmptyTiles(state, unit, (t) => t === TERRAIN.OPEN || t === TERRAIN.TRACK);
    const spot = hasCoord ? valid.find((t) => t.x === targetX && t.y === targetY) : valid[0];
    if (spot) {
      const terrain = [...state.terrain];
      const owners = [...state.owners];
      terrain[spot.y * state.w + spot.x] = TERRAIN.TEMP_PORTAL;
      owners[spot.y * state.w + spot.x] = unit.owner;
      const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true, abilityCooldown: GAME_RULES.TEMP_PORTAL_COOLDOWN } : u));
      return finish({ ...state, terrain, owners, units }, spot.x, spot.y, `${unitName} conjured a Temp Portal!`, 'PORTAL!', 'buff');
    }
  }

  const sup = getSupportTargets(state, unit);
  return sup.mode && sup.targets.length > 0 && !hasCoord ? applySupportAbility(state, unitUid, sup.targets[0].uid) : state;
}
