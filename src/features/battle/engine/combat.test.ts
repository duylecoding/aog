import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { getTerrainDefenseBonusPct, getTerrainIncome, TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { executeAiTurnActions, TACTICAL_WEIGHTS } from '../ai';
import { pickTileOrUnitAtScreen, tileToScreen } from '../renderer';
import {
  attackUnit, canSummonUnitByRank, computeUnitThreatZone, coordKey, createBattleState,
  getAoGClassPct, getAttackableTargets, getEffectiveFactionRank, getPlayerManaIncome,
  isConfusedByGoblinPriest, moveUnit, previewCombat, selectTile, summonUnitAtPortal, useEquipment,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;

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

describe('Combat Resolution, Class Triangle, Buffs & Threat Zones', () => {
  it('grants permanent +1 maxStr on killing blow, drops Bones, applies class triangle, Goblin Priest Confuse aura, and stores walk/clash animation data', () => {
    // Class triangle: Melee > Ranged (90%), Ranged > Mage (90%), Mage > Melee (90%)
    expect(getAoGClassPct(getUnitDef(8), getUnitDef(16))).toBe(0.9);
    expect(getAoGClassPct(getUnitDef(16), getUnitDef(11))).toBe(0.9);
    expect(getAoGClassPct(getUnitDef(11), getUnitDef(8))).toBe(0.9);

    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    terrain[4 * base.w + 5] = TERRAIN.TOWER; // 30% defense normally

    let state: BattleState = {
      ...base,
      terrain,
      bones: [],
      units: [
        { uid: 1, defId: 54, owner: 0, x: 4, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 53, owner: 0, x: 3, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: 52, owner: 1, x: 5, y: 4, hp: 4, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    // Goblin High Priest (uid 2) within 2 tiles of enemy Goblin (uid 3) strips Tower defense to 0%
    expect(isConfusedByGoblinPriest(state, state.units[2])).toBe(true);
    expect(previewCombat(state, state.units[0], state.units[2]).terrainDefensePct).toBe(0);

    // Move Goblin High Priest to verify activeWalk path recording
    const moved = moveUnit(state, 2, 2, 4);
    expect(moved.activeWalk?.uid).toBe(2);
    expect(moved.activeWalk?.path.length).toBeGreaterThanOrEqual(2);

    // Killing blow drops Bones, increments attacker maxHp (+1), and creates lastClash for Battle Cutscene!
    state = attackUnit(state, 1, 3);
    expect(state.units.find((u) => u.uid === 1)!.maxHp).toBe(21);
    expect(state.bones.some((b) => b.x === 5 && b.y === 4)).toBe(true);
    expect(state.lastClash?.defenderHpAfter).toBe(0);
  });

  it('enforces faction rank-up progression, full combat triangle, flying immunity with Hobgoblin anti-air, and enemy next-turn threat zones', () => {
    // Full RuneScape Combat Triangle: Strong (90%), Neutral (50%), Weak (25%)
    expect(getAoGClassPct(getUnitDef(8), getUnitDef(16))).toBe(0.9);  // Melee > Ranged
    expect(getAoGClassPct(getUnitDef(16), getUnitDef(11))).toBe(0.9); // Ranged > Mage
    expect(getAoGClassPct(getUnitDef(11), getUnitDef(8))).toBe(0.9);  // Mage > Melee
    expect(getAoGClassPct(getUnitDef(16), getUnitDef(8))).toBe(0.25); // Ranged < Melee
    expect(getAoGClassPct(getUnitDef(11), getUnitDef(16))).toBe(0.25); // Mage < Ranged
    expect(getAoGClassPct(getUnitDef(8), getUnitDef(11))).toBe(0.25); // Melee < Mage
    expect(getAoGClassPct(getUnitDef(57), getUnitDef(9))).toBe(0.9);  // Hobgoblin Anti-Air > Flying!

    const base = createBattleState(BANDOS, BANDOS.missions[0], [8, 16, 11, 2, 57]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[2 * base.w + 2] = TERRAIN.PORTAL;
    owners[2 * base.w + 2] = 0;

    let state = {
      ...base,
      fixedArmy: false,
      terrain,
      owners,
      gold: [900, 100],
      units: [
        // Player 0: Paladin (8, ground melee), Hobgoblin (57, anti-air melee), Saradomin Ranger (16, ranged)
        { uid: 1, defId: 8, owner: 0, x: 5, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 57, owner: 0, x: 6, y: 6, hp: 15, maxHp: 15, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: 16, owner: 0, x: 4, y: 6, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy 1: Saradomin Owl (9, Flying, already acted!) at (6, 5)
        { uid: 10, defId: 9, owner: 1, x: 6, y: 5, hp: 5, maxHp: 5, moved: true, acted: true, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      nextUid: 20,
    };

    // 1. Faction Rank-Up progression: Saradomin starts at Rank 1 -> Lv 2 Ranger locked, Lv 1 Paladin unlocked
    expect(getEffectiveFactionRank(state, 0, 0)).toBe(1);
    expect(canSummonUnitByRank(state, 0, 16)).toBe(false);
    expect(summonUnitAtPortal(state, 2, 2, 16)).toBe(state);
    // Summoning Lv 1 Paladin ranks Saradomin up to Rank 2 -> unlocks Saradomin Ranger (Lv 2) & Neutral Gorilla (Lv 2)!
    state = summonUnitAtPortal(state, 2, 2, 8);
    expect(getEffectiveFactionRank(state, 0, 0)).toBe(2);
    expect(getEffectiveFactionRank(state, 0, -1)).toBe(2);
    expect(canSummonUnitByRank(state, 0, 16)).toBe(true);
    // Portal (2,2) is occupied by the freshly summoned Paladin — cannot summon until it moves off
    expect(summonUnitAtPortal(state, 2, 2, 16)).toBe(state);
    const summonedPaladin = state.units.find((u) => u.x === 2 && u.y === 2)!;
    state = moveUnit(state, summonedPaladin.uid, 2, 3);
    state = summonUnitAtPortal(state, 2, 2, 16);
    expect(getEffectiveFactionRank(state, 0, 0)).toBe(3);

    // 2. Flying immunity + Hobgoblin Anti-Air + Ranged vs Flying
    const paladin = state.units.find((u) => u.uid === 1)!;
    const hobgoblin = state.units.find((u) => u.uid === 2)!;
    const ranger = state.units.find((u) => u.uid === 3)!;
    const enemyOwl = state.units.find((u) => u.uid === 10)!;
    expect(getAttackableTargets(state, paladin).some((t) => t.uid === 10)).toBe(false);
    expect(getAttackableTargets(state, hobgoblin).some((t) => t.uid === 10)).toBe(true);
    expect(getAttackableTargets(state, ranger).some((t) => t.uid === 10)).toBe(true);
    expect(previewCombat(state, hobgoblin, enemyOwl).matchupTier).toBe('strong');
    expect(previewCombat(state, ranger, enemyOwl).matchupTier).toBe('strong');
    // Ground Paladin cannot counter-attack a Flying Owl, whereas Hobgoblin CAN!
    expect(previewCombat(state, enemyOwl, paladin).canCounter).toBe(false);
    expect(previewCombat(state, enemyOwl, hobgoblin).canCounter).toBe(true);

    // 3. Clicking an enemy unit selects it and computes its full next-turn move + attack threat zone (even when acted=true)
    const inspected = selectTile({ ...state, selectedUid: null }, enemyOwl.x, enemyOwl.y);
    expect(inspected.selectedUid).toBe(enemyOwl.uid);
    const threat = computeUnitThreatZone(inspected, enemyOwl);
    expect(threat.moveKeys.size).toBeGreaterThan(10);
    expect(threat.attackKeys.has(coordKey(enemyOwl.x + 1, enemyOwl.y))).toBe(true);
  });

  it('grants fortification defense on structures, lets ranged move-and-shoot from afar, and makes VIP bosses fight back', () => {
    expect(getTerrainDefenseBonusPct(TERRAIN.VILLAGE)).toBe(25);
    expect(getTerrainDefenseBonusPct(TERRAIN.PORTAL)).toBe(25);
    expect(getTerrainDefenseBonusPct(TERRAIN.TOWER)).toBe(35);
    expect(getTerrainDefenseBonusPct(TERRAIN.TEMPLE)).toBe(35);

    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    terrain[4 * base.w + 6] = TERRAIN.TOWER; // +35% defense!

    // 1. Standing on a Watchtower makes defender noticeably tankier than on Open Plains
    const openState = {
      ...base,
      terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
      units: [
        { uid: 1, defId: 54, owner: 0, x: 5, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 6, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    const towerState = { ...openState, terrain };
    const openDmg = previewCombat(openState, openState.units[0], openState.units[1]).damageToDefender;
    const towerPrev = previewCombat(towerState, towerState.units[0], towerState.units[1]);
    expect(towerPrev.terrainDefensePct).toBe(35);
    expect(towerPrev.damageToDefender).toBeLessThan(openDmg);

    // 2. Ranged move-and-shoot from afar: Saradomin Ranger moves to dist 3, stays selected, and fires cleanly without counter!
    let rState: BattleState = {
      ...base,
      terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
      units: [
        { uid: 10, defId: 16, owner: 0, x: 2, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 20, defId: 54, owner: 1, x: 7, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      selectedUid: 10,
    };
    rState = selectTile(rState, 4, 4); // Move into range 3 of (7,4)
    expect(rState.units.find((u) => u.uid === 10)!.moved).toBe(true);
    expect(rState.units.find((u) => u.uid === 10)!.acted).toBe(false);
    expect(rState.selectedUid).toBe(10);
    rState = selectTile(rState, 7, 4); // Fire from afar (dist 3)!
    expect(rState.units.find((u) => u.uid === 20)!.hp).toBeLessThan(20);
    expect(rState.units.find((u) => u.uid === 10)!.hp).toBe(20); // Zero counter-attack!

    // 3. VIP Objective Boss ALWAYS fights back on its turn when an attacker is right next to it (even with a guard alive elsewhere!)
    const bossState = {
      ...base,
      activePlayer: 1,
      terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
      units: [
        { uid: 1, defId: 12, owner: 0, x: 5, y: 5, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 62, owner: 1, x: 6, y: 5, hp: 55, maxHp: 55, moved: false, acted: false, trinket: -1, flags: UNIT_FLAGS.OBJECTIVE, blessed: false, cursed: false },
        { uid: 3, defId: 52, owner: 1, x: 11, y: 11, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    const afterBossTurn = executeAiTurnActions(bossState, 1);
    const knightAfter = afterBossTurn.units.find((u) => u.uid === 1)!;
    expect(knightAfter.hp).toBeLessThan(25);
  });

  it('absorbs damage via druidBuff first, prevents 3/4-way damageTaken corruption, and blocks Pyrelord splash on Flying', () => {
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

  it('authentic AoG parity: Flying vs Ranged, GUARD holds post, wounded starting maxHp, 25/50/75 income, empty roster, and flying torso hitbox', () => {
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
