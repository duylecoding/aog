import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import guthixRaw from '../../../../public/data/campaign-guthix.json';
import saradominRaw from '../../../../public/data/campaign-saradomin.json';
import zamorakRaw from '../../../../public/data/campaign-zamorak.json';
import { MOD_FLAGS, UNIT_ID } from '@/domain/constants';
import { getTerrainIncome, TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { endPlayerTurn, executeAiTurnActions, TACTICAL_WEIGHTS } from '../ai';
import { pickTileOrUnitAtScreen, tileToScreen } from '../renderer';
import {
  applySummonRankUp, attackUnit, canCaptureHere, checkMissionOutcome, createBattleState,
  executeSpecialAction, getAoGClassPct, getAvailableSpecialActions, getPlayerManaIncome, getSupportTargets,
  isTileSmoked, previewCombat, startTurnForPlayer, useEquipment, willSummonRankUp,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;
const SARADOMIN = saradominRaw as unknown as CampaignData;
const GUTHIX = guthixRaw as unknown as CampaignData;
const ZAMORAK = zamorakRaw as unknown as CampaignData;

function makeSandbox(overrides?: Partial<BattleState>): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [0, 8, 16, 32]);
  return {
    ...base,
    w: 12, h: 12,
    terrain: new Array<number>(144).fill(TERRAIN.OPEN),
    owners: new Array<number>(144).fill(-1),
    mods: [], captureHp: {}, bones: [], smokeTiles: {},
    gold: [500, 500, 500, 500], units: [], nextUid: 10, turn: 1,
    activePlayer: 0, numPlayers: 2, teams: [0, 1], objective: { kind: 'eliminate_all' },
    ...overrides,
  };
}

function mkUnit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('Core Engine, Combat, Objectives & Abilities Parity Fixes', () => {
  it('1-2. swaps UNIT_FLAGS, protects allied VIPs, fixes portal false defeat, counts TEMP_PORTAL, and respects MOD_FLAGS.OBJECTIVE', () => {
    expect(UNIT_FLAGS.OBJECTIVE).toBe(1);
    expect(UNIT_FLAGS.NAMED).toBe(4);

    const exodus = SARADOMIN.missions.find((m) => m.name === 'Exodus')!;
    let exState = createBattleState(SARADOMIN, exodus);
    expect(exState.objectiveText).toContain('Elf Songstress');
    exState = { ...exState, units: exState.units.map((u) => (u.owner === 2 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? { ...u, hp: 0 } : u)) };
    expect(checkMissionOutcome(exState).status).toBe('defeat');

    const evacuate = GUTHIX.missions.find((m) => m.name === 'Evacuate!')!;
    let evState = createBattleState(GUTHIX, evacuate);
    evState = { ...evState, units: evState.units.map((u) => (u.owner === 2 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? { ...u, hp: 0 } : u)) };
    expect(checkMissionOutcome(evState).status).toBe('defeat');

    const portalSurvive = makeSandbox({
      fixedArmy: false,
      playerRoster: [UNIT_ID.PALADIN],
      gold: [30, 100],
      terrain: Object.assign(new Array<number>(144).fill(TERRAIN.OPEN), { 0: TERRAIN.PORTAL }),
      owners: Object.assign(new Array<number>(144).fill(-1), { 0: 0 }),
      units: [mkUnit(1, UNIT_ID.GOBLIN, 1, 8, 8, 5)],
    });
    expect(checkMissionOutcome(portalSurvive).status).toBe('playing');

    const tempPortalState = makeSandbox({
      objective: { kind: 'capture_portal' },
      terrain: Object.assign(new Array<number>(144).fill(TERRAIN.OPEN), { 10: TERRAIN.TEMP_PORTAL }),
      owners: Object.assign(new Array<number>(144).fill(-1), { 10: 1 }),
      units: [mkUnit(1, UNIT_ID.PALADIN, 0, 1, 1, 10), mkUnit(2, UNIT_ID.GOBLIN, 1, 8, 8, 5)],
    });
    expect(checkMissionOutcome(tempPortalState).status).toBe('playing');

    const mortMyre = ZAMORAK.missions.find((m) => m.name === 'Mort Myre Swamp')!;
    const mmState = createBattleState(ZAMORAK, mortMyre);
    const nonObjIdx = 21 * mmState.w + 26;
    expect(checkMissionOutcome({ ...mmState, owners: mmState.owners.map((o, i) => (i === nonObjIdx ? 0 : o)) }).status).toBe('playing');
    const objMod = mortMyre.map.mods.find((m) => (m.mf & MOD_FLAGS.OBJECTIVE) !== 0)!;
    const objIdx = objMod.y * mmState.w + objMod.x;
    expect(checkMissionOutcome({ ...mmState, owners: mmState.owners.map((o, i) => (i === objIdx ? 0 : o)) }).status).toBe('victory');
  });

  it('3-4. absorbs damage via druidBuff first, prevents 3/4-way damageTaken corruption, and blocks Pyrelord splash on Flying', () => {
    const s = makeSandbox({
      numPlayers: 3, teams: [0, 1, 2], activePlayer: 1,
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 11, 11, 10),
        mkUnit(2, UNIT_ID.ORK, 1, 2, 2, 30),
        mkUnit(3, 23, 2, 3, 2, 25),
      ],
    });
    expect(attackUnit(s, 2, 3).damageTaken).toBe(0);

    const s2 = makeSandbox({
      availableEquipment: [0],
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 4, 3, 10),
        mkUnit(2, UNIT_ID.OGRE, 1, 5, 3, 5, { druidBuff: 5 }), // 6 dmg absorbed (5 buff + 1 hp -> 4 hp) -> survives & counters!
        mkUnit(3, UNIT_ID.PYRELORD, 0, 4, 5, 50),
        mkUnit(4, UNIT_ID.ORK, 1, 5, 5, 30),
        mkUnit(5, 1, 1, 6, 5, 20), // Flying adjacent to Ork!
        mkUnit(6, UNIT_ID.GOBLIN, 1, 8, 8, 10, { druidBuff: 5 }),
      ],
    });
    const p = previewCombat(s2, s2.units[0], s2.units[1]);
    expect(p.defenderDies).toBe(false);
    expect(p.canCounter).toBe(true);
    const afterPaladin = attackUnit(s2, 1, 2);
    expect(afterPaladin.units.find((u) => u.uid === 2)).toMatchObject({ hp: 5, druidBuff: 0 });
    const afterPyre = attackUnit(afterPaladin, 3, 4);
    expect(afterPyre.units.find((u) => u.uid === 5)?.hp).toBe(20);
    const afterBolt = useEquipment(afterPyre, 0, 8, 8);
    expect(afterBolt.units.find((u) => u.uid === 6)).toMatchObject({ hp: 10, druidBuff: 1 });

    // Pyrelord enemy splash hitting P0 unit increments damageTaken
    const splashTaken = makeSandbox({
      activePlayer: 1,
      units: [
        mkUnit(1, UNIT_ID.PYRELORD, 1, 4, 4, 50),
        mkUnit(2, UNIT_ID.PALADIN, 0, 5, 4, 20),
        mkUnit(3, UNIT_ID.PALADIN, 0, 6, 4, 20),
      ],
    });
    const splashPrev = previewCombat(splashTaken, splashTaken.units[0], splashTaken.units[1]);
    const expectedSplash = Math.max(1, Math.round(splashPrev.damageToDefender * 0.2));
    expect(attackUnit(splashTaken, 1, 2).damageTaken).toBe(splashPrev.damageToDefender + expectedSplash);
  });

  it('5-6. blocks Entangled capture/support/specials/AI, clears lastAction on turn start, and runs symmetric Smoke Cloud', () => {
    const tTerrain = new Array<number>(144).fill(TERRAIN.OPEN);
    tTerrain[2 * 12 + 2] = TERRAIN.VILLAGE;
    let s = makeSandbox({
      numPlayers: 3, teams: [0, 1, 2],
      lastAction: { type: 'attack', fromX: 1, fromY: 1, toX: 2, toY: 2, ts: 123 },
      units: [
        mkUnit(1, UNIT_ID.BARBARIAN, 0, 2, 2, 5, { entangledTurns: 1 }),
        mkUnit(2, UNIT_ID.MONK, 0, 3, 2, 10, { entangledTurns: 1 }),
        mkUnit(3, UNIT_ID.PALADIN, 0, 3, 3, 5, { maxHp: 10 }),
        mkUnit(4, UNIT_ID.OGRE_SHAMAN, 1, 8, 8, 20),
        mkUnit(5, UNIT_ID.GOBLIN, 2, 10, 10, 5),
      ],
      terrain: tTerrain,
    });
    expect(canCaptureHere(s, s.units[0])).toBe(false);
    expect(getSupportTargets(s, s.units[1]).targets).toHaveLength(0);
    expect(getAvailableSpecialActions(s, s.units[0])).toHaveLength(0);
    expect(getAvailableSpecialActions(s, s.units[1])).toHaveLength(0);
    expect(executeSpecialAction(s, 1)).toBe(s);
    expect(executeAiTurnActions({ ...s, units: [s.units[0], s.units[3]] }, 0, TACTICAL_WEIGHTS).owners[2 * 12 + 2]).toBe(-1);

    s = startTurnForPlayer(s, 1);
    expect(s.lastAction).toBeNull();
    s = executeSpecialAction(s, 4, 8, 8);
    expect(isTileSmoked(s, 8, 8)).toBe(true);
    for (const p of [2, 0, 1, 2, 0]) {
      s = startTurnForPlayer(s, p);
      expect(isTileSmoked(s, 8, 8)).toBe(true);
    }
    s = startTurnForPlayer(s, 1);
    expect(isTileSmoked(s, 8, 8)).toBe(false);
  });

  it('8. fixes Dwarf Cannon, Mummy, Necromancer bones, Priest, Songstress, Jade Vine, Shadow Cloak, Sea Slug, Elemental, Dragonfire, skipped ranks & AI priority', () => {
    expect(getUnitDef(UNIT_ID.DWARF_CANNON_DEPLOYED).role).toBe(ROLES.RANGED);
    expect(getUnitDef(UNIT_ID.JADE_VINE)).toMatchObject({ role: ROLES.SUPPORT, minRange: 1, maxRange: 2, abilityName: 'Root Snare' });
    expect(getUnitDef(UNIT_ID.SHADOW_CREATURE).abilityName).toBe('Shadow Cloak');
    expect(getUnitDef(UNIT_ID.SEA_SLUG).abilityName).toBe('Brainwash');
    expect(getUnitDef(UNIT_ID.ELEMENTAL_OF_ELIDINIS).abilityName).toBe('Tidal Grace');
    expect(getUnitDef(66).abilityName).toBe('Desert Swarm');

    let s = makeSandbox({
      terrain: Object.assign(new Array<number>(144).fill(TERRAIN.OPEN), {
        [6 * 12 + 6]: TERRAIN.MOUNTAIN,
        [10 * 12 + 10]: TERRAIN.RIVER,
        [1 * 12 + 1]: TERRAIN.TOWER,
      }),
      units: [
        mkUnit(1, UNIT_ID.DWARF_CANNON, 0, 2, 2, 12, { maxHp: 12 }),
        mkUnit(2, UNIT_ID.MUMMY, 0, 4, 4, 35),
        mkUnit(3, UNIT_ID.NECROMANCER, 0, 6, 5, 10),
        mkUnit(4, UNIT_ID.PRIEST, 0, 8, 2, 20),
        mkUnit(5, UNIT_ID.PALADIN, 0, 9, 2, 6, { maxHp: 10, cursed: true, poisoned: true }),
        mkUnit(6, UNIT_ID.ELF_SONGSTRESS, 0, 9, 3, 20),
        mkUnit(7, UNIT_ID.ELEMENTAL_OF_ELIDINIS, 0, 10, 10, 40, { maxHp: 45 }),
        mkUnit(8, UNIT_ID.JADE_VINE, 0, 3, 5, 5),
        mkUnit(9, UNIT_ID.SEA_SLUG, 0, 5, 5, 10),
        mkUnit(10, UNIT_ID.RED_DRAGON, 0, 1, 2, 40),
        mkUnit(11, UNIT_ID.SHADOW_CREATURE, 0, 1, 0, 25),
        mkUnit(20, UNIT_ID.ORK, 1, 3, 6, 30),
        mkUnit(21, UNIT_ID.GOBLIN, 1, 5, 6, 4),
        mkUnit(22, UNIT_ID.PALADIN, 1, 1, 1, 10),
        mkUnit(23, UNIT_ID.GOBLIN, 1, 4, 5, 4, { flags: UNIT_FLAGS.OBJECTIVE }), // Boss <=4 HP immune to Brainwash!
      ],
      bones: [{ x: 6, y: 6 }],
    });

    s = executeSpecialAction(s, 1);
    expect(s.units.find((u) => u.uid === 1)?.maxHp).toBe(22);
    expect(previewCombat(s, s.units.find((u) => u.uid === 10)!, s.units.find((u) => u.uid === 22)!).terrainDefensePct).toBe(0);
    expect(previewCombat(s, s.units.find((u) => u.uid === 11)!, s.units.find((u) => u.uid === 22)!).terrainDefensePct).toBe(17);

    s = attackUnit(s, 8, 20);
    expect(s.units.find((u) => u.uid === 20)?.entangledTurns).toBe(1);
    s = attackUnit(s, 9, 21);
    expect(s.units.find((u) => u.uid === 21)?.owner).toBe(0);
    const sBossTest = attackUnit({ ...s, units: s.units.map((u) => (u.uid === 9 ? { ...u, acted: false } : u)) }, 9, 23);
    expect(sBossTest.units.find((u) => u.uid === 23)?.owner).toBe(1);

    s = startTurnForPlayer(s, 0);
    expect(s.units.find((u) => u.uid === 2)?.hp).toBe(34);
    expect(s.units.some((u) => u.defId === UNIT_ID.SKELETON)).toBe(false);
    expect(s.units.find((u) => u.uid === 5)).toMatchObject({ hp: 8, cursed: false, poisoned: false, blessed: true });
    expect(s.units.find((u) => u.uid === 7)?.hp).toBe(43);

    const skipped = { factionRanks: { 0: { 1: 3 } }, playerRoster: [19, 23, 24] };
    expect(willSummonRankUp(skipped, 0, 23)).toBe(true);
    expect(applySummonRankUp(skipped.factionRanks, 0, 23, skipped.playerRoster).rankedUpTo).toBe(4);

    // Support/passive Monk acts cleanly before Melee attacks without fake active spells
    const supOrder: number[] = [];
    const aiState = makeSandbox({
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 4, 4, 8, { maxHp: 10 }),
        mkUnit(2, UNIT_ID.MONK, 0, 3, 4, 10),
        mkUnit(3, UNIT_ID.GOBLIN, 1, 5, 4, 5),
      ],
    });
    executeAiTurnActions(aiState, 0, TACTICAL_WEIGHTS, (step) => {
      if (step.lastAction?.type === 'attack') supOrder.push(2);
    });
    expect(supOrder).toEqual([2]);
    expect(endPlayerTurn(s, TACTICAL_WEIGHTS).turn).toBe(3);
  });

  it('9. authentic AoG parity: Flying vs Ranged, GUARD holds post, wounded starting maxHp, 25/50/75 income, empty roster, and flying torso hitbox', () => {
    // 1) Flying -> Ranged is 50% Neutral (Icyene 40 HP deals 20 dmg to 20 HP Zamorak Ranger); Ranged -> Flying stays 90% Strong; Flying -> Titan stays 25% Weak
    const icyeneDef = getUnitDef(18);
    const zamRangerDef = getUnitDef(25);
    const titanDef = getUnitDef(UNIT_ID.PYRELORD);
    expect(getAoGClassPct(icyeneDef, zamRangerDef)).toBe(0.5);
    expect(getAoGClassPct(zamRangerDef, icyeneDef)).toBe(0.9);
    expect(getAoGClassPct(icyeneDef, titanDef)).toBe(0.25);

    const combatSand = makeSandbox({
      units: [
        mkUnit(1, 18, 0, 4, 4, 40),
        mkUnit(2, 25, 1, 5, 4, 20),
      ],
    });
    const flyVsRng = previewCombat(combatSand, combatSand.units[0], combatSand.units[1]);
    expect(flyVsRng.matchupTier).toBe('neutral');
    expect(flyVsRng.damageToDefender).toBe(20);
    expect(flyVsRng.defenderDies).toBe(true);

    // 2) GUARD enemy stays stationary when enemies are outside standing attack range, and attacks when inside standing range
    const guardOutOfRange = makeSandbox({
      activePlayer: 1,
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 3, 5, 10),
        mkUnit(2, UNIT_ID.PALADIN, 1, 6, 5, 10, { flags: UNIT_FLAGS.GUARD }),
      ],
    });
    const afterGuardIdle = executeAiTurnActions(guardOutOfRange, 1, TACTICAL_WEIGHTS);
    expect(afterGuardIdle.units.find((u) => u.uid === 2)).toMatchObject({ x: 6, y: 5, moved: false });
    expect(afterGuardIdle.units.find((u) => u.uid === 1)?.hp).toBe(10);

    const guardInRange = makeSandbox({
      activePlayer: 1,
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 5, 5, 10),
        mkUnit(2, UNIT_ID.PALADIN, 1, 6, 5, 10, { flags: UNIT_FLAGS.GUARD }),
      ],
    });
    const afterGuardAttack = executeAiTurnActions(guardInRange, 1, TACTICAL_WEIGHTS);
    expect(afterGuardAttack.units.find((u) => u.uid === 2)).toMatchObject({ x: 6, y: 5, acted: true });
    expect(afterGuardAttack.units.find((u) => u.uid === 1)!.hp).toBeLessThan(10);

    // 3) Wounded starting units keep full maxHp while buffed bosses keep elevated maxHp
    const baseMission = BANDOS.missions[0];
    const customMission = {
      ...baseMission,
      participants: [0, 1],
      map: {
        ...baseMission.map,
        units: [
          { c: UNIT_ID.PALADIN, o: 0, str: 4, max: 0, x: 2, y: 2, mf: 0, tag: 0, obj: 0, tnk: -1 },
          { c: UNIT_ID.PALADIN, o: 1, str: 80, max: 0, x: 8, y: 8, mf: UNIT_FLAGS.OBJECTIVE, tag: 0, obj: 1, tnk: -1 },
          { c: UNIT_ID.PALADIN, o: 0, str: 6, max: 15, x: 3, y: 2, mf: 0, tag: 0, obj: 0, tnk: -1 },
        ],
      },
    };
    const emptyFacCampaign: CampaignData = {
      ...BANDOS,
      factions: BANDOS.factions.map((f, idx) => (idx === 1 || f.id === 1 ? { ...f, units: [] } : f)),
    };
    const fac1Id = customMission.participants[1];
    const emptyRosterCampaign: CampaignData = {
      ...emptyFacCampaign,
      factions: emptyFacCampaign.factions.map((f) => (f.id === fac1Id ? { ...f, units: [] } : f)),
    };
    const spawned = createBattleState(emptyRosterCampaign, customMission);
    expect(spawned.units[0]).toMatchObject({ hp: 4, maxHp: 10 });
    expect(spawned.units[1]).toMatchObject({ hp: 80, maxHp: 80 });
    expect(spawned.units[2]).toMatchObject({ hp: 6, maxHp: 15 });

    // 4) Authentic 25/50/75 structure income & empty fac.units stays []
    expect(getTerrainIncome(TERRAIN.VILLAGE)).toBe(25);
    expect(getTerrainIncome(TERRAIN.PORTAL)).toBe(50);
    expect(getTerrainIncome(TERRAIN.TOWER)).toBe(75);
    expect(getTerrainIncome(TERRAIN.TEMPLE)).toBe(75);
    expect(spawned.enemyRosters[1]).toEqual([]);

    const portalTerrain = new Array<number>(144).fill(TERRAIN.OPEN);
    portalTerrain[1 * 12 + 1] = TERRAIN.PORTAL;
    const emptyRosterAiState = makeSandbox({
      activePlayer: 1,
      fixedArmy: false,
      terrain: portalTerrain,
      owners: Object.assign(new Array<number>(144).fill(-1), { [1 * 12 + 1]: 1 }),
      enemyRosters: { 1: [] },
      gold: [100, 900],
      units: [mkUnit(1, UNIT_ID.PALADIN, 0, 10, 10, 10)],
    });
    expect(getPlayerManaIncome(emptyRosterAiState, 1)).toBe(25 + 50);
    const afterEmptySummon = executeAiTurnActions(emptyRosterAiState, 1, TACTICAL_WEIGHTS);
    expect(afterEmptySummon.units.filter((u) => u.owner === 1)).toHaveLength(0);

    // 5) Flying unit elevated torso hitbox picks the flying unit instead of tile behind it
    const flyPickState = makeSandbox({
      selectedUid: null,
      units: [mkUnit(1, 18, 0, 5, 5, 40)],
    });
    const cam = { x: 0, y: 0, zoom: 1 };
    const { sx, sy } = tileToScreen(5, 5, cam, 800, 600);
    expect(pickTileOrUnitAtScreen(flyPickState, sx, sy - 72, cam, 800, 600)).toEqual({ tx: 5, ty: 5 });
  });
});
