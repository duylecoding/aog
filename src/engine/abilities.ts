import { CAPTURABLE_TERRAINS, getMoveCost, getStructureMaxHp, TERRAIN, TERRAIN_NAMES } from '../data/terrain';
import { canUnitCapture, getUnitDef, ROLES } from '../data/units';
import type { BattleState, FloatingText, UnitInstance } from '../types/game';
import { areAllies, getSupportTargets, getUnitAt, manhattan } from './grid';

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

export function addBattleEvent(
  state: BattleState,
  logText: string | null,
  floatData?: Omit<FloatingText, 'id' | 'createdAt'>,
): BattleState {
  const id = state.nextEventId;
  const log = logText ? [{ id, turn: state.turn, text: logText }, ...state.log].slice(0, 40) : state.log;
  const floating = floatData ? [...state.floating.slice(-14), { id, ...floatData, createdAt: Date.now() }] : state.floating;
  return { ...state, nextEventId: id + 1, log, floating };
}

export function isSiegeUnit(defId: number): boolean {
  const def = getUnitDef(defId);
  return def.role === ROLES.TITAN || defId === 4 || defId === 74 || defId === 81 || defId === 75;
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

export function canCaptureHere(state: BattleState, unit: UnitInstance): boolean {
  if (unit.acted || unit.hp <= 0 || !canUnitCapture(unit.defId)) return false;
  const idx = unit.y * state.w + unit.x;
  const t = state.terrain[idx];
  if (!CAPTURABLE_TERRAINS.has(t)) return false;
  const own = state.owners[idx];
  return own < 0 || !areAllies(state, own, unit.owner);
}

export function applyCaptureStructure(state: BattleState, unitUid: number): BattleState {
  if (state.status !== 'playing') return state;
  const unit = state.units.find((u) => u.uid === unitUid && u.hp > 0);
  if (!unit || unit.owner !== state.activePlayer || !canCaptureHere(state, unit)) return state;

  const idx = unit.y * state.w + unit.x;
  const terrainType = state.terrain[idx];
  const maxHp = getStructureMaxHp(terrainType);
  const curHp = state.captureHp?.[idx] ?? maxHp;
  const remaining = Math.max(0, curHp - Math.max(1, unit.hp));
  const captureHp = { ...(state.captureHp ?? {}) };
  const owners = [...state.owners];
  const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true } : u));
  const unitName = unit.name || getUnitDef(unit.defId).name;
  const structName = TERRAIN_NAMES[terrainType] ?? 'Structure';

  if (remaining <= 0) {
    owners[idx] = unit.owner;
    delete captureHp[idx];
    return addBattleEvent(
      {
        ...state, owners, captureHp, units, selectedUid: null, selectedPortal: null, undoSnapshot: null,
        godPower: Math.min(100, state.godPower + (unit.owner === 0 ? 12 : 0)),
        lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX: unit.x, toY: unit.y, ts: Date.now() },
      },
      `${unitName} captured ${structName}!`,
      { x: unit.x, y: unit.y, text: 'CAPTURED!', kind: 'capture' },
    );
  }

  captureHp[idx] = remaining;
  return addBattleEvent(
    {
      ...state, captureHp, units, selectedUid: null, selectedPortal: null, undoSnapshot: null,
      lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX: unit.x, toY: unit.y, ts: Date.now() },
    },
    `${unitName} is capturing ${structName} (${remaining}/${maxHp} HP left).`,
    { x: unit.x, y: unit.y, text: `CAPTURE ${remaining}/${maxHp}`, kind: 'capture' },
  );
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
      requiresTarget: false,
      targets: [{ x: unit.x, y: unit.y }],
      goldCost: 0,
      cooldown: 0,
    });
  }

  if ((unit.defId === 21 || unit.defId === 88) && cd === 0 && (state.gold[unit.owner] ?? 0) >= 50) {
    const skelDef = getUnitDef(20);
    const targets = adjacentEmptyTiles(state, unit, (t) => getMoveCost(skelDef, t) >= 0);
    if (targets.length > 0) {
      actions.push({
        id: 'raise_skeleton', name: 'Raise Skeleton', requiresTarget: true, targets, goldCost: 50, cooldown: 2,
        desc: 'Summons a friendly Skeleton on an adjacent tile (50★ Mana, 2-turn CD).',
      });
    }
  }
  if (unit.defId === 7 && cd === 0) {
    const targets = adjacentEmptyTiles(state, unit, (t) => t === TERRAIN.OPEN || t === TERRAIN.TRACK);
    if (targets.length > 0) {
      actions.push({
        id: 'temp_portal', name: 'Conjure Temp Portal', requiresTarget: true, targets, goldCost: 0, cooldown: 2,
        desc: 'Converts an adjacent Open/Road tile into an owned Temp Portal.',
      });
    }
  }
  if (unit.defId === 34 || unit.defId === 75) {
    const deploy = unit.defId === 34;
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
        ? { ...u, hp: Math.min(u.maxHp, u.hp + 7), blessed: true, cursed: false }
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
  if (!hasCoord && canCaptureHere(state, unit)) {
    return applyCaptureStructure(state, unitUid);
  }
  const finish = (next: BattleState, toX: number, toY: number, msg: string, txt: string, kind: FloatingText['kind']) =>
    addBattleEvent(
      {
        ...next, selectedUid: null, selectedPortal: null, undoSnapshot: null,
        lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX, toY, ts: Date.now() },
      },
      msg, { x: toX, y: toY, text: txt, kind },
    );

  const walls = getBreachWallTargets(state, unit);
  if (walls.length > 0 && ((hasCoord && walls.some((t) => t.x === targetX && t.y === targetY)) || (!hasCoord && unit.defId !== 75))) {
    const spot = hasCoord ? { x: targetX!, y: targetY! } : walls[0];
    const terrain = [...state.terrain];
    const owners = [...state.owners];
    terrain[spot.y * state.w + spot.x] = TERRAIN.DESTROYED_WALL;
    owners[spot.y * state.w + spot.x] = -1;
    const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true } : u));
    return finish({ ...state, terrain, owners, units }, spot.x, spot.y, `${unitName} breached the Fortress Wall!`, 'BREACHED!', 'damage');
  }

  if (unit.defId === 34 || unit.defId === 75) {
    const nextDefId = unit.defId === 34 ? 75 : 34;
    const newDef = getUnitDef(nextDefId);
    const hp = Math.max(1, Math.round((unit.hp / Math.max(1, unit.maxHp)) * newDef.maxStr));
    const units = state.units.map((u) =>
      u.uid === unitUid ? { ...u, defId: nextDefId, hp, maxHp: newDef.maxStr, moved: true, acted: true } : u,
    );
    return finish(
      { ...state, units }, unit.x, unit.y,
      nextDefId === 75 ? `${unitName} deployed for long-range siege!` : `${unitName} packed up for movement.`,
      nextDefId === 75 ? 'DEPLOYED' : 'PACKED UP', 'buff',
    );
  }

  if (hasCoord) {
    const targetUnit = getUnitAt(state, targetX!, targetY!);
    if (targetUnit && getSupportTargets(state, unit).targets.some((t) => t.uid === targetUnit.uid)) {
      return applySupportAbility(state, unitUid, targetUnit.uid);
    }
  }

  if ((unit.defId === 21 || unit.defId === 88) && (unit.abilityCooldown ?? 0) === 0 && (state.gold[unit.owner] ?? 0) >= 50) {
    const skelDef = getUnitDef(20);
    const valid = adjacentEmptyTiles(state, unit, (t) => getMoveCost(skelDef, t) >= 0);
    const spot = hasCoord ? valid.find((t) => t.x === targetX && t.y === targetY) : valid[0];
    if (spot) {
      const gold = [...state.gold];
      gold[unit.owner] -= 50;
      const skeleton: UnitInstance = {
        uid: state.nextUid, defId: 20, owner: unit.owner, x: spot.x, y: spot.y,
        hp: skelDef.maxStr, maxHp: skelDef.maxStr, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false,
      };
      const units = [...state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true, abilityCooldown: 2 } : u)), skeleton];
      return finish({ ...state, gold, nextUid: state.nextUid + 1, units }, spot.x, spot.y, `${unitName} raised a Skeleton!`, 'RAISE!', 'buff');
    }
  }

  if (unit.defId === 7 && (unit.abilityCooldown ?? 0) === 0) {
    const valid = adjacentEmptyTiles(state, unit, (t) => t === TERRAIN.OPEN || t === TERRAIN.TRACK);
    const spot = hasCoord ? valid.find((t) => t.x === targetX && t.y === targetY) : valid[0];
    if (spot) {
      const terrain = [...state.terrain];
      const owners = [...state.owners];
      terrain[spot.y * state.w + spot.x] = TERRAIN.TEMP_PORTAL;
      owners[spot.y * state.w + spot.x] = unit.owner;
      const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true, abilityCooldown: 2 } : u));
      return finish({ ...state, terrain, owners, units }, spot.x, spot.y, `${unitName} conjured a Temp Portal!`, 'PORTAL!', 'buff');
    }
  }

  const sup = getSupportTargets(state, unit);
  return sup.mode && sup.targets.length > 0 && !hasCoord ? applySupportAbility(state, unitUid, sup.targets[0].uid) : state;
}
