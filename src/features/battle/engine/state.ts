import { GAME_RULES, MOD_FLAGS } from '@/domain/constants';
import { getGodInfo } from '@/domain/gods';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, CampaignData, MissionDef, UnitFacing, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { addBattleEvent } from './capture';
import { manhattan } from './grid';
import { checkMissionOutcome, formatObjectiveText, resolveMissionObjective } from './objectives';
import { createInitialFactionRanks } from './ranks';

export function facingFromDelta(
  fromX: number, fromY: number, toX: number, toY: number, fallback: UnitFacing = 'se',
): UnitFacing {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (dx === 0 && dy === 0) return fallback;
  // Match iso.ts projection: isoX = (tx + ty) * hw, isoY = (ty - tx) * hh
  // +x -> NE (up-right), -x -> SW (down-left), +y -> SE (down-right), -y -> NW (up-left)
  const isoDx = dx + dy;
  const isoDy = dy - dx;
  if (isoDy >= 0) return isoDx >= 0 ? 'se' : 'sw';
  return isoDx >= 0 ? 'ne' : 'nw';
}

export function createBattleState(
  campaign: CampaignData, mission: MissionDef, unlockedUnits: number[] = [], unlockedTrinkets?: number[],
): BattleState {
  const { map } = mission;
  const owners = new Array<number>(map.w * map.h).fill(-1);
  for (const [x, y, own] of map.owners) {
    if (x >= 0 && y >= 0 && x < map.w && y < map.h) owners[y * map.w + x] = own;
  }
  let nextUid = 1;
  const units: UnitInstance[] = map.units.map((u) => {
    const baseMax = getUnitDef(u.c).maxStr;
    const maxHp = u.max > 0 ? u.max : (u.str > baseMax ? u.str : baseMax);
    const hp = u.str > 0 ? Math.min(u.str, maxHp) : maxHp;
    return {
      uid: nextUid++, defId: u.c, owner: u.o, x: u.x, y: u.y, hp, maxHp,
      moved: false, acted: false, trinket: u.tnk ?? -1, flags: u.mf ?? 0, name: u.nm,
      blessed: false, cursed: false, abilityCooldown: 0,
    };
  });
  const numPlayers = Math.max(map.numPlayers, ...units.map((u) => u.owner + 1), ...owners.map((o) => o + 1), 2);
  const teams = Array.from({ length: numPlayers }, (_, i) => mission.team?.[i] ?? i);

  for (const u of units) {
    let bestDist = Infinity;
    let nearest: UnitInstance | null = null;
    for (const o of units) {
      if ((teams[o.owner] ?? o.owner) === (teams[u.owner] ?? u.owner)) continue;
      const d = manhattan(u.x, u.y, o.x, o.y);
      if (d < bestDist) { bestDist = d; nearest = o; }
    }
    const defaultFace: UnitFacing = (teams[u.owner] ?? u.owner) === (teams[0] ?? 0) ? 'ne' : 'sw';
    u.facing = nearest ? facingFromDelta(u.x, u.y, nearest.x, nearest.y, defaultFace) : defaultFace;
  }

  const roster = new Set<number>([...campaign.startingUnits, ...unlockedUnits, ...units.filter((u) => u.owner === 0).map((u) => u.defId)]);
  const enemyRosters: Record<number, number[]> = {};
  const factionNames: Record<number, string> = { 0: campaign.leader || getGodInfo(campaign.godId).name };
  mission.participants.forEach((facId, pIdx) => {
    if (pIdx === 0 || facId < 0) return;
    const fac = campaign.factions.find((f) => f.id === facId);
    if (fac) {
      factionNames[pIdx] = fac.name;
      enemyRosters[pIdx] = [...fac.units];
    }
  });

  const sortedRoster = [...roster].sort((a, b) => getUnitDef(a).level - getUnitDef(b).level || getUnitDef(a).cost - getUnitDef(b).cost);
  const factionRanks = createInitialFactionRanks(numPlayers, sortedRoster, enemyRosters);
  const objective = resolveMissionObjective(mission, units, map.terrain, owners, teams);
  const objectiveText = formatObjectiveText({ w: map.w, mods: map.mods, units, terrain: map.terrain, owners, teams, objective });

  const baseEquip = unlockedTrinkets ?? [];
  const equipSet = new Set<number>(baseEquip.filter((id) => id >= 0));
  const availableEquipment = [...equipSet].sort((a, b) => (getTrinket(a)?.turnUnlocked ?? 1) - (getTrinket(b)?.turnUnlocked ?? 1) || a - b);

  const fogOfWar = (mission.flags & 1) !== 0;
  const boneSeen = new Set<string>();
  const bones: { x: number; y: number }[] = [];
  for (const mod of map.mods ?? []) {
    if ((mod.mf & MOD_FLAGS.BONES) === 0 || mod.x < 0 || mod.y < 0 || mod.x >= map.w || mod.y >= map.h) continue;
    const key = `${mod.x},${mod.y}`;
    if (!boneSeen.has(key)) {
      boneSeen.add(key);
      bones.push({ x: mod.x, y: mod.y });
    }
  }

  return {
    campaignId: campaign.id, missionId: mission.id, missionName: mission.name, missionDesc: mission.desc,
    godId: campaign.godId, w: map.w, h: map.h, theme: map.theme, terrain: [...map.terrain], owners, captureHp: {},
    mods: map.mods, bones, units, nextUid, turn: 1, activePlayer: 0, numPlayers, teams,
    // Official FunOrb campaigns mark portal-enabled missions (Brothers - Bridge the Lum, End of an Age) with flags bit 1;
    // only treat (mission.flags & 2) as fixedArmy for non-official/custom missions.
    fixedArmy: !campaign.official && (mission.flags & 2) !== 0, fogEnabled: fogOfWar, fogOfWar,
    gold: new Array<number>(numPlayers).fill(GAME_RULES.STARTING_MANA),
    godPower: GAME_RULES.STARTING_GOD_POWER,
    availableEquipment, usedEquipment: [], selectedEquipmentId: null, smokeTiles: {},
    factionRanks, playerRoster: sortedRoster, enemyRosters, factionNames, selectedUid: null, selectedPortal: null,
    undoSnapshot: null, lastAction: null, activeWalk: null, lastClash: null, status: 'playing',
    objective, objectiveText,
    damageTaken: 0, damageDealt: 0, unitsLost: 0, enemiesDefeated: 0,
    log: [{ id: 1, turn: 1, text: `Battle started: ${mission.name}` }], floating: [], nextEventId: 2,
  };
}

export function evaluateOutcome(state: BattleState): BattleState {
  if (state.status !== 'playing') return state;
  const objectiveText = formatObjectiveText(state);
  const res = checkMissionOutcome(state);
  if (res.status !== 'playing') {
    return addBattleEvent(
      { ...state, status: res.status, objectiveText, selectedUid: null, selectedPortal: null },
      res.reason ?? (res.status === 'victory' ? 'Victory!' : 'Defeat.'),
    );
  }
  return objectiveText !== state.objectiveText ? { ...state, objectiveText } : state;
}

export function isHumanPlayer(state: Pick<BattleState, 'humanPlayers'>, playerIdx: number): boolean {
  return state.humanPlayers && state.humanPlayers.length > 0
    ? state.humanPlayers.includes(playerIdx)
    : playerIdx === 0;
}

export function undoLastMove(state: BattleState): BattleState {
  return state.status === 'playing' && isHumanPlayer(state, state.activePlayer) && state.undoSnapshot
    ? { ...state.undoSnapshot, undoSnapshot: null }
    : state;
}
