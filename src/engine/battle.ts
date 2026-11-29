import { getGodInfo } from '../data/gods';
import { getMoveCost, TERRAIN } from '../data/terrain';
import { getUnitDef, UNIT_FLAGS } from '../data/units';
import type { BattleState, CampaignData, MissionDef, UnitInstance } from '../types/game';
import { addBattleEvent, applyCaptureStructure, applySupportAbility, canCaptureHere, executeSpecialAction, getAvailableSpecialActions, getBreachWallTargets } from './abilities';
import { previewCombat } from './combat';
import { computeVisibility } from './fog';
import { areAllies, computeWalkingGrid, coordKey, getAttackableTargets, getPortalSpawnTiles, getSupportTargets, getUnitAt, manhattan, reconstructPath } from './grid';
import { applySummonRankUp, canSummonUnitByRank, createInitialFactionRanks } from './ranks';
import { applyAuthenticTurnStart } from './turn-effects';

function facingFromDelta(fromX: number, fromY: number, toX: number, toY: number, fallback: 'left' | 'right' = 'right'): 'left' | 'right' {
  const screenDx = (toX - toY) - (fromX - fromY);
  if (screenDx < 0) return 'left';
  if (screenDx > 0) return 'right';
  return fallback;
}

function buildObjectiveText(units: UnitInstance[], terrain: number[], owners: number[], teams: number[]): string {
  const isEnemy = (o: number) => o >= 0 && (teams[o] ?? o) !== (teams[0] ?? 0);
  const leaders = units.filter((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (leaders.length === 1) return `Defeat ${leaders[0].name || getUnitDef(leaders[0].defId).name} to win the battle.`;
  if (leaders.length > 1) return `Defeat ${leaders.map((l) => l.name || getUnitDef(l.defId).name).join(' & ')} to claim victory.`;
  return terrain.some((t, i) => t === TERRAIN.PORTAL && isEnemy(owners[i]))
    ? 'Eliminate all enemy forces or capture their Portal.'
    : 'Defeat all enemy forces on the battlefield.';
}

export function createBattleState(campaign: CampaignData, mission: MissionDef, unlockedUnits: number[] = []): BattleState {
  const { map } = mission;
  const owners = new Array<number>(map.w * map.h).fill(-1);
  for (const [x, y, own] of map.owners) {
    if (x >= 0 && y >= 0 && x < map.w && y < map.h) owners[y * map.w + x] = own;
  }
  let nextUid = 1;
  const units: UnitInstance[] = map.units.map((u) => {
    const maxHp = u.str > 0 ? u.str : getUnitDef(u.c).maxStr;
    return {
      uid: nextUid++, defId: u.c, owner: u.o, x: u.x, y: u.y, hp: maxHp, maxHp,
      moved: false, acted: false, trinket: u.tnk ?? -1, flags: u.mf ?? 0, name: u.nm,
      blessed: false, cursed: false, abilityCooldown: 0,
    };
  });
  const numPlayers = Math.max(map.numPlayers, ...units.map((u) => u.owner + 1), ...owners.map((o) => o + 1), 2);
  const teams = Array.from({ length: numPlayers }, (_, i) => mission.team?.[i] ?? i);
  // Orient every unit to face its nearest enemy in isometric screen space at battle start
  for (const u of units) {
    let bestDist = Infinity;
    let nearest: UnitInstance | null = null;
    for (const o of units) {
      if ((teams[o.owner] ?? o.owner) === (teams[u.owner] ?? u.owner)) continue;
      const d = manhattan(u.x, u.y, o.x, o.y);
      if (d < bestDist) { bestDist = d; nearest = o; }
    }
    const defaultFace: 'left' | 'right' = (teams[u.owner] ?? u.owner) === (teams[0] ?? 0) ? 'right' : 'left';
    u.facing = nearest ? facingFromDelta(u.x, u.y, nearest.x, nearest.y, defaultFace) : defaultFace;
  }
  const roster = new Set<number>([...campaign.startingUnits, ...unlockedUnits, ...units.filter((u) => u.owner === 0).map((u) => u.defId)]);
  const enemyRosters: Record<number, number[]> = {};
  const factionNames: Record<number, string> = { 0: campaign.leader || getGodInfo(campaign.godId).name };
  mission.participants.forEach((facId, pIdx) => {
    if (pIdx === 0 || facId < 0) return;
    const fac = campaign.factions.find((f) => f.id === facId);
    if (fac) { factionNames[pIdx] = fac.name; enemyRosters[pIdx] = fac.units.length > 0 ? fac.units : [8, 16]; }
  });

  const sortedRoster = [...roster].sort((a, b) => getUnitDef(a).level - getUnitDef(b).level || getUnitDef(a).cost - getUnitDef(b).cost);
  const factionRanks = createInitialFactionRanks(numPlayers, sortedRoster, enemyRosters);

  return {
    campaignId: campaign.id, missionId: mission.id, missionName: mission.name, missionDesc: mission.desc,
    godId: campaign.godId, w: map.w, h: map.h, theme: map.theme, terrain: [...map.terrain], owners, captureHp: {},
    mods: map.mods, bones: [], units, nextUid, turn: 1, activePlayer: 0, numPlayers, teams,
    fixedArmy: (mission.flags & 1) !== 0, fogEnabled: false,
    gold: new Array<number>(numPlayers).fill(250), godPower: 25, factionRanks,
    playerRoster: sortedRoster,
    enemyRosters, factionNames, selectedUid: null, selectedPortal: null,
    undoSnapshot: null, lastAction: null, activeWalk: null, lastClash: null, status: 'playing',
    objectiveText: buildObjectiveText(units, map.terrain, owners, teams),
    damageTaken: 0, damageDealt: 0, unitsLost: 0, enemiesDefeated: 0,
    log: [{ id: 1, turn: 1, text: `Battle started: ${mission.name}` }], floating: [], nextEventId: 2,
  };
}

export function evaluateOutcome(state: BattleState): BattleState {
  if (state.status !== 'playing') return state;
  const alive = state.units.filter((u) => u.hp > 0);
  const p0Units = alive.filter((u) => u.owner === 0);
  const p0Portals = state.terrain.filter((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[i] === 0);
  if (p0Units.length === 0 && (state.fixedArmy || p0Portals.length === 0 || state.gold[0] < 50)) {
    return addBattleEvent({ ...state, status: 'defeat', selectedUid: null, selectedPortal: null }, 'Defeat — your forces have fallen.');
  }
  const isEnemy = (o: number) => o >= 0 && !areAllies(state, o, 0);
  const hadObj = state.units.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  const aliveObj = alive.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (hadObj && !aliveObj) return addBattleEvent({ ...state, status: 'victory', selectedUid: null, selectedPortal: null }, 'Victory! Enemy commander defeated.');
  const enemyUnits = alive.filter((u) => isEnemy(u.owner));
  const enemyPortals = state.terrain.filter((t, i) => t === TERRAIN.PORTAL && isEnemy(state.owners[i]));
  if ((enemyUnits.length === 0 && enemyPortals.length === 0) || (!hadObj && enemyUnits.length === 0)) {
    return addBattleEvent({ ...state, status: 'victory', selectedUid: null, selectedPortal: null }, 'Victory! All enemy forces routed.');
  }
  return state;
}

export function moveUnit(state: BattleState, uid: number, tx: number, ty: number): BattleState {
  const unit = state.units.find((u) => u.uid === uid && u.hp > 0);
  if (!unit || unit.owner !== state.activePlayer || unit.moved || unit.acted) return state;
  const grid = computeWalkingGrid(state, unit);
  if (!grid.costs.has(coordKey(tx, ty))) return state;
  const walkPath = reconstructPath(grid, tx, ty);

  const snapshot = state.activePlayer === 0 ? { ...state, undoSnapshot: null } : null;
  const oldIdx = unit.y * state.w + unit.x;
  const captureHp = { ...(state.captureHp ?? {}) };
  if (captureHp[oldIdx] !== undefined) delete captureHp[oldIdx]; // Moving off resets partial capture!

  const lastStepFrom = walkPath.length >= 2 ? walkPath[walkPath.length - 2] : { x: unit.x, y: unit.y };
  const nextFacing = facingFromDelta(lastStepFrom.x, lastStepFrom.y, tx, ty, unit.facing ?? 'right');
  const movedUnit: UnitInstance = { ...unit, x: tx, y: ty, moved: true, facing: nextFacing };
  let next: BattleState = {
    ...state, captureHp, selectedPortal: null, undoSnapshot: snapshot,
    units: state.units.map((u) => (u.uid === uid ? movedUnit : u)),
    lastAction: { type: 'move', fromX: unit.x, fromY: unit.y, toX: tx, toY: ty, ts: Date.now() },
    activeWalk: walkPath.length >= 2 ? { uid, path: walkPath, startedAt: Date.now() } : null,
  };
  const canFollowUp = getAttackableTargets(next, movedUnit).length > 0 || getSupportTargets(next, movedUnit).targets.length > 0 || getAvailableSpecialActions(next, movedUnit).length > 0;
  if (!canFollowUp) next = { ...next, units: next.units.map((u) => (u.uid === uid ? { ...u, acted: true } : u)), selectedUid: unit.owner === 0 ? uid : null };
  return evaluateOutcome(next);
}

export function captureStructure(state: BattleState, uid: number): BattleState {
  return evaluateOutcome(applyCaptureStructure(state, uid));
}

/**
 * Automatically applies capture progress for any unacted capturing units of `playerIdx`
 * standing on an enemy/neutral structure at the end of their turn (so moving onto a house/portal
 * and ending turn always advances capture even if the player didn't manually click Capture).
 */
export function autoCapturePendingForPlayer(state: BattleState, playerIdx: number): BattleState {
  let next = state;
  if (next.status !== 'playing' || next.activePlayer !== playerIdx) return next;
  const pending = next.units.filter((u) => u.hp > 0 && u.owner === playerIdx && canCaptureHere(next, u));
  for (const u of pending) {
    if (next.status !== 'playing') break;
    next = captureStructure(next, u.uid);
  }
  return next;
}

export function undoLastMove(state: BattleState): BattleState {
  return state.status === 'playing' && state.activePlayer === 0 && state.undoSnapshot ? { ...state.undoSnapshot, undoSnapshot: null } : state;
}

export function attackUnit(state: BattleState, attackerUid: number, defenderUid: number): BattleState {
  const attacker = state.units.find((u) => u.uid === attackerUid && u.hp > 0);
  const defender = state.units.find((u) => u.uid === defenderUid && u.hp > 0);
  if (!attacker || !defender || attacker.owner !== state.activePlayer || attacker.acted) return state;
  if (!getAttackableTargets(state, attacker).some((t) => t.uid === defenderUid)) return state;

  const p = previewCombat(state, attacker, defender);
  const newDefHp = Math.max(0, defender.hp - p.damageToDefender);
  const lifeDrain = p.attackerHeal ?? 0;
  const rawAtkHp = Math.max(0, attacker.hp - p.damageToAttacker);
  const killBonus = rawAtkHp > 0 && newDefHp <= 0 ? 1 : 0; // Authentic AoG: +1 permanent maxStr & str on killing blow!
  const newAtkMaxHp = attacker.maxHp + killBonus;
  const newAtkHp =
    rawAtkHp > 0
      ? Math.min(Math.max(newAtkMaxHp, attacker.hp), rawAtkHp + lifeDrain + killBonus)
      : 0;
  const isSplash = attacker.defId === 29 || attacker.defId === 74;
  const splashDmg = isSplash ? Math.max(1, Math.round(p.damageToDefender * 0.2)) : 0;
  const splashHits: UnitInstance[] = [];
  const bones = [...(state.bones ?? [])];
  const dropBones = (bx: number, by: number) => {
    if (!bones.some((b) => b.x === bx && b.y === by)) bones.push({ x: bx, y: by });
  };
  let extraDefeated = 0;
  let extraLost = 0;
  let extraDmg = 0;

  const captureHp = { ...(state.captureHp ?? {}) };
  if (newDefHp <= 0) { dropBones(defender.x, defender.y); delete captureHp[defender.y * state.w + defender.x]; }
  if (newAtkHp <= 0) { dropBones(attacker.x, attacker.y); delete captureHp[attacker.y * state.w + attacker.x]; }

  const atkFacing = facingFromDelta(attacker.x, attacker.y, defender.x, defender.y, attacker.facing ?? 'right');
  const defFacing = facingFromDelta(defender.x, defender.y, attacker.x, attacker.y, defender.facing ?? 'left');

  const units = state.units.map((u) => {
    if (u.uid === defenderUid) return { ...u, hp: newDefHp, facing: defFacing };
    if (u.uid === attackerUid) return { ...u, hp: newAtkHp, maxHp: newAtkMaxHp, moved: true, acted: true, facing: atkFacing };
    if (isSplash && u.hp > 0 && !areAllies(state, u.owner, attacker.owner) && manhattan(u.x, u.y, defender.x, defender.y) === 1) {
      const nextHp = Math.max(0, u.hp - splashDmg);
      splashHits.push(u);
      if (attacker.owner === 0) extraDmg += splashDmg;
      if (!areAllies(state, u.owner, 0) && nextHp <= 0) extraDefeated++;
      if (u.owner === 0 && nextHp <= 0) extraLost++;
      if (nextHp <= 0) { dropBones(u.x, u.y); delete captureHp[u.y * state.w + u.x]; }
      return { ...u, hp: nextHp };
    }
    return u;
  });

  const atkName = attacker.name || getUnitDef(attacker.defId).name;
  const defName = defender.name || getUnitDef(defender.defId).name;
  const isRanged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  let next: BattleState = {
    ...state, units, bones, captureHp, selectedUid: null, selectedPortal: null, undoSnapshot: null, activeWalk: null,
    lastAction: { type: 'attack', fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y, ts: Date.now() },
    lastClash: {
      id: state.nextEventId,
      theme: state.theme,
      attackerDefId: attacker.defId,
      attackerName: atkName,
      attackerOwner: attacker.owner,
      attackerHpBefore: attacker.hp,
      attackerHpAfter: newAtkHp,
      attackerMaxHp: newAtkMaxHp,
      defenderDefId: defender.defId,
      defenderName: defName,
      defenderOwner: defender.owner,
      defenderHpBefore: defender.hp,
      defenderHpAfter: newDefHp,
      defenderMaxHp: defender.maxHp,
      damageToDefender: p.damageToDefender,
      damageToAttacker: p.damageToAttacker,
      canCounter: p.canCounter,
      isRanged,
      ts: Date.now(),
    },
    godPower: Math.min(100, state.godPower + (attacker.owner === 0 ? 10 + (p.defenderDies ? 10 : 0) : 5)),
    damageDealt: state.damageDealt + (attacker.owner === 0 ? p.damageToDefender : 0) + extraDmg,
    damageTaken: state.damageTaken + (defender.owner === 0 ? p.damageToDefender : p.damageToAttacker),
    enemiesDefeated: state.enemiesDefeated + (!areAllies(state, defender.owner, 0) && newDefHp <= 0 ? 1 : 0) + extraDefeated,
    unitsLost: state.unitsLost + (attacker.owner === 0 && newAtkHp <= 0 ? 1 : 0) + (defender.owner === 0 && newDefHp <= 0 ? 1 : 0) + extraLost,
  };
  next = addBattleEvent(
    next,
    `${atkName} hit ${defName} for ${p.damageToDefender}${p.defenderDies ? ' (KO! +1 Max Str)' : p.canCounter ? ` (counter: ${p.damageToAttacker})` : ''}`,
    { x: defender.x, y: defender.y, text: `-${p.damageToDefender}`, kind: 'damage' },
  );
  if (p.canCounter && p.damageToAttacker > 0) next = addBattleEvent(next, null, { x: attacker.x, y: attacker.y, text: `-${p.damageToAttacker}`, kind: 'damage' });
  if (rawAtkHp > 0 && lifeDrain > 0) next = addBattleEvent(next, null, { x: attacker.x, y: attacker.y, text: `+${lifeDrain}`, kind: 'heal' });
  for (const s of splashHits) next = addBattleEvent(next, null, { x: s.x, y: s.y, text: `-${splashDmg}`, kind: 'damage' });
  return evaluateOutcome(next);
}

export function useSupportAbility(state: BattleState, actorUid: number, targetUid: number): BattleState {
  return applySupportAbility(state, actorUid, targetUid);
}

export function summonUnitAtPortal(state: BattleState, px: number, py: number, defId: number): BattleState {
  if (state.fixedArmy) return state;
  const p = state.activePlayer;
  const idx = py * state.w + px;
  const tile = state.terrain[idx];
  if ((tile !== TERRAIN.PORTAL && tile !== TERRAIN.TEMP_PORTAL) || state.owners[idx] !== p) return state;
  const def = getUnitDef(defId);
  if (!canSummonUnitByRank(state, p, defId)) return state;
  const spawns = getPortalSpawnTiles(state, px, py, defId);
  if (state.gold[p] < def.cost || spawns.length === 0) return state;

  const spot = spawns[0];
  const gold = [...state.gold];
  gold[p] -= def.cost;
  const { nextRanks, rankedUpTo } = applySummonRankUp(state.factionRanks, p, defId);
  const newUnit: UnitInstance = {
    uid: state.nextUid, defId, owner: p, x: spot.x, y: spot.y, hp: def.maxStr, maxHp: def.maxStr,
    moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0,
  };
  const rankNote = rankedUpTo ? ` (${getGodInfo(def.god).name} Ranked Up → Lv ${rankedUpTo}!)` : '';
  return addBattleEvent(
    {
      ...state, gold, factionRanks: nextRanks, nextUid: state.nextUid + 1, units: [...state.units, newUnit],
      selectedPortal: null, selectedUid: p === 0 ? newUnit.uid : null, undoSnapshot: null,
      lastAction: { type: 'summon', fromX: px, fromY: py, toX: spot.x, toY: spot.y, ts: Date.now() },
    },
    `${state.factionNames[p] || 'Army'} summoned ${def.name}.${rankNote}`,
    { x: spot.x, y: spot.y, text: rankedUpTo ? `RANK ${rankedUpTo}!` : `-${def.cost}★`, kind: rankedUpTo ? 'buff' : 'gold' },
  );
}

export function castGodPower(state: BattleState): BattleState {
  if (state.status !== 'playing' || state.activePlayer !== 0 || state.godPower < 100) return state;
  const god = getGodInfo(state.godId);
  const gold = [...state.gold];
  if (state.godId === 2) gold[0] += 150;
  let refreshedOne = false;
  const units = state.units.map((u) => {
    if (u.hp <= 0) return u;
    if (areAllies(state, u.owner, 0)) {
      const heal = state.godId === 2 ? 6 : state.godId === 0 ? 5 : 4;
      const refresh = state.godId === 4 && !refreshedOne && u.acted && u.owner === 0;
      if (refresh) refreshedOne = true;
      return { ...u, hp: Math.min(u.maxHp, u.hp + heal), blessed: true, cursed: false, moved: refresh ? false : u.moved, acted: refresh ? false : u.acted };
    }
    if (state.godId === 1) return { ...u, hp: Math.max(1, u.hp - 4) };
    return state.godId === 5 ? { ...u, cursed: true } : u;
  });
  return addBattleEvent({ ...state, units, gold, godPower: 0, undoSnapshot: null }, `God Power unleashed: ${god.powerName}!`);
}

export function startTurnForPlayer(state: BattleState, nextPlayer: number): BattleState {
  return applyAuthenticTurnStart(state, nextPlayer);
}

export function selectTile(state: BattleState, x: number, y: number): BattleState {
  if (state.status !== 'playing' || state.activePlayer !== 0 || x < 0 || y < 0 || x >= state.w || y >= state.h) return state;
  const rawClicked = getUnitAt(state, x, y);
  const vis = state.fogEnabled ? computeVisibility(state, state.teams?.[0] ?? 0) : null;
  const clickedUnit = rawClicked && (!vis || areAllies(state, rawClicked.owner, 0) || vis[y * state.w + x] === 1) ? rawClicked : undefined;
  const selected = state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) : undefined;

  if (selected && selected.owner === 0) {
    if (clickedUnit && !areAllies(state, clickedUnit.owner, 0)) {
      if (getAttackableTargets(state, selected).some((t) => t.uid === clickedUnit.uid)) return attackUnit(state, selected.uid, clickedUnit.uid);
      const sup = getSupportTargets(state, selected);
      if (sup.mode === 'curse' && sup.targets.some((t) => t.uid === clickedUnit.uid)) return useSupportAbility(state, selected.uid, clickedUnit.uid);
    }
    if (clickedUnit && clickedUnit.uid === selected.uid && canCaptureHere(state, selected)) {
      return captureStructure(state, selected.uid);
    }
    if (clickedUnit && areAllies(state, clickedUnit.owner, 0) && clickedUnit.uid !== selected.uid) {
      const sup = getSupportTargets(state, selected);
      if (sup.mode === 'heal' && sup.targets.some((t) => t.uid === clickedUnit.uid)) return useSupportAbility(state, selected.uid, clickedUnit.uid);
    }
    const idx = y * state.w + x;
    if (!clickedUnit && !selected.acted && state.terrain[idx] === TERRAIN.WALL && getMoveCost(getUnitDef(selected.defId), TERRAIN.WALL) < 0 && getBreachWallTargets(state, selected).some((t) => t.x === x && t.y === y)) {
      return executeSpecialAction(state, selected.uid, x, y);
    }
    if (!clickedUnit && !selected.moved && !selected.acted && computeWalkingGrid(state, selected).costs.has(coordKey(x, y))) {
      return moveUnit(state, selected.uid, x, y);
    }
  }
  if (clickedUnit) return { ...state, selectedUid: clickedUnit.uid, selectedPortal: null };
  const idx = y * state.w + x;
  if (!state.fixedArmy && (state.terrain[idx] === TERRAIN.PORTAL || state.terrain[idx] === TERRAIN.TEMP_PORTAL) && state.owners[idx] === 0) {
    return { ...state, selectedUid: null, selectedPortal: { x, y } };
  }
  return { ...state, selectedUid: null, selectedPortal: null };
}
