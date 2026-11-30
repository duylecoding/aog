import { GAME_RULES, UNIT_ID } from '@/domain/constants';
import { getGodInfo } from '@/domain/gods';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData, MissionDef, UnitInstance } from '@/domain/types';
import { getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { addBattleEvent } from './capture';
import { areAllies, manhattan } from './grid';
import { createInitialFactionRanks } from './ranks';

export function facingFromDelta(
  fromX: number, fromY: number, toX: number, toY: number, fallback: 'left' | 'right' = 'right',
): 'left' | 'right' {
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
    if (fac) {
      factionNames[pIdx] = fac.name;
      enemyRosters[pIdx] = fac.units.length > 0 ? fac.units : [UNIT_ID.PALADIN, UNIT_ID.SARADOMIN_RANGER];
    }
  });

  const sortedRoster = [...roster].sort((a, b) => getUnitDef(a).level - getUnitDef(b).level || getUnitDef(a).cost - getUnitDef(b).cost);
  const factionRanks = createInitialFactionRanks(numPlayers, sortedRoster, enemyRosters);

  return {
    campaignId: campaign.id, missionId: mission.id, missionName: mission.name, missionDesc: mission.desc,
    godId: campaign.godId, w: map.w, h: map.h, theme: map.theme, terrain: [...map.terrain], owners, captureHp: {},
    mods: map.mods, bones: [], units, nextUid, turn: 1, activePlayer: 0, numPlayers, teams,
    fixedArmy: (mission.flags & 1) !== 0, fogEnabled: false,
    gold: new Array<number>(numPlayers).fill(GAME_RULES.STARTING_MANA),
    godPower: GAME_RULES.STARTING_GOD_POWER, factionRanks,
    playerRoster: sortedRoster, enemyRosters, factionNames, selectedUid: null, selectedPortal: null,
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

export function undoLastMove(state: BattleState): BattleState {
  return state.status === 'playing' && state.activePlayer === 0 && state.undoSnapshot
    ? { ...state.undoSnapshot, undoSnapshot: null }
    : state;
}
