import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getStructureMaxHp, getTerrainDefenseBonusPct, getTerrainIncome, TERRAIN } from '@/domain/terrain';
import { canCaptureHere } from '@/features/battle/engine';
import { collectEnemyTurnPlayback, endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai';
import { attackUnit, captureStructure, createBattleState, moveUnit, selectTile, startTurnForPlayer, summonUnitAtPortal } from '@/features/battle/engine';
import { getAoGClassPct, getEffectiveStrength, isConfusedByGoblinPriest, previewCombat } from '@/features/battle/engine';
import { computeUnitThreatZone, coordKey, getAttackableTargets, getEffectiveRange } from '@/features/battle/engine';
import { canSummonUnitByRank, getEffectiveFactionRank } from '@/features/battle/engine';
import { getPlayerManaIncome } from '@/features/battle/engine';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';
import { getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { pickTileOrUnitAtScreen, tileToScreen } from '@/features/battle/renderer';
import { getFactionColor } from '@/features/battle/renderer';
import type { CampaignData } from '@/domain/types';

function loadBandos(): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8')) as CampaignData;
}

describe('Authentic Armies of Gielinor Rules', () => {
  it('applies exact AoG structure Mana values and halves income on contested structures', () => {
    expect(getTerrainIncome(TERRAIN.VILLAGE)).toBe(50);
    expect(getTerrainIncome(TERRAIN.PORTAL)).toBe(75);
    expect(getTerrainIncome(TERRAIN.TOWER)).toBe(100);
    expect(getTerrainIncome(TERRAIN.TEMPLE)).toBe(100);

    const camp = loadBandos();
    const state = createBattleState(camp, camp.missions[0]);
    // Put a single owned Village at (1, 1) and an enemy unit standing on top of it
    const terrain = new Array<number>(state.w * state.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(state.w * state.h).fill(-1);
    terrain[1 * state.w + 1] = TERRAIN.VILLAGE;
    owners[1 * state.w + 1] = 0;

    const clean = { ...state, terrain, owners, units: [], gold: [100, 100] };
    expect(getPlayerManaIncome(clean, 0)).toBe(75);
    const uncontested = startTurnForPlayer(clean, 0);
    expect(uncontested.gold[0]).toBe(100 + 25 + 50); // base 25 + village 50

    const enemyOnVillage = {
      ...clean,
      units: [{ uid: 99, defId: 52, owner: 1, x: 1, y: 1, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false }],
    };
    const contested = startTurnForPlayer(enemyOnVillage, 0);
    expect(contested.gold[0]).toBe(100 + 25 + 25); // base 25 + floor(50/2) = 25
  });

  it('implements Druid +5 strength buff with -1/turn decay, Skeleton -1/turn decay, Bones, Monk bury, and Necromancer reanimation', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);

    // Druid (32) next to Paladin (8, 10/10); Skeleton (20, 15/15) alone; Monk (10) next to Bones; Necromancer (21) next to Bones
    let state = {
      ...base,
      terrain,
      owners,
      bones: [{ x: 8, y: 8 }, { x: 12, y: 12 }],
      units: [
        { uid: 1, defId: 32, owner: 0, x: 2, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 8, owner: 0, x: 3, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: 20, owner: 0, x: 5, y: 5, hp: 15, maxHp: 15, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 4, defId: 10, owner: 0, x: 7, y: 8, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 5, defId: 21, owner: 0, x: 11, y: 12, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      nextUid: 10,
    };

    state = startTurnForPlayer(state, 0);

    // 1. Paladin received Druid's +5 Nature's Might (druidBuff === 5, effective strength 10 -> 15)
    const paladinBuffed = state.units.find((u) => u.uid === 2)!;
    expect(paladinBuffed.druidBuff).toBe(5);
    expect(getEffectiveStrength(paladinBuffed)).toBe(15);
    // 2. Lone Skeleton decayed -1 HP (15 -> 14)
    expect(state.units.find((u) => u.uid === 3)!.hp).toBe(14);
    // 3. Monk buried Bones at (8,8) for permanent +1 maxHp (10 -> 11)
    expect(state.units.find((u) => u.uid === 4)!.maxHp).toBe(11);
    expect(state.bones.some((b) => b.x === 8 && b.y === 8)).toBe(false);
    // 4. Necromancer reanimated Bones at (12,12) into a free Skeleton (15 HP)
    expect(state.units.some((u) => u.defId === 20 && u.x === 12 && u.y === 12 && u.hp === 15)).toBe(true);
    expect(state.bones.some((b) => b.x === 12 && b.y === 12)).toBe(false);

    // Move Druid away so next turn Paladin's druidBuff decays by -1 (5 -> 4, effective strength 14)
    state = { ...state, units: state.units.map((u) => (u.uid === 1 ? { ...u, x: 0, y: 0 } : u)) };
    state = startTurnForPlayer(state, 0);
    const paladinDecayed = state.units.find((u) => u.uid === 2)!;
    expect(paladinDecayed.druidBuff).toBe(4);
    expect(getEffectiveStrength(paladinDecayed)).toBe(14);

    // 5. Skeleton (uid 3) took 2 turns of passive decay (15 -> 13, decayLost === 2).
    // Now deal 5 battle damage (13 -> 8) and place it next to Necromancer (11,12):
    // Necromancer restores ONLY the 2 HP lost to passive decay (8 -> 10), NOT the 5 battle damage!
    state = {
      ...state,
      units: state.units.map((u) => (u.uid === 3 ? { ...u, x: 10, y: 12, hp: u.hp - 5 } : u)),
    };
    expect(state.units.find((u) => u.uid === 3)!.hp).toBe(8);
    state = startTurnForPlayer(state, 0);
    expect(state.units.find((u) => u.uid === 3)!.hp).toBe(10);
    expect(state.units.find((u) => u.uid === 3)!.decayLost).toBe(0);
  });

  it('grants permanent +1 maxStr on killing blow, drops Bones, applies class triangle, Goblin Priest Confuse aura, and stores walk/clash animation data', () => {
    // Class triangle: Melee > Ranged (90%), Ranged > Mage (90%), Mage > Melee (90%)
    expect(getAoGClassPct(getUnitDef(8), getUnitDef(16))).toBe(0.9);
    expect(getAoGClassPct(getUnitDef(16), getUnitDef(11))).toBe(0.9);
    expect(getAoGClassPct(getUnitDef(11), getUnitDef(8))).toBe(0.9);

    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    terrain[4 * base.w + 5] = TERRAIN.TOWER; // 30% defense normally

    let state = {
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

  it('allows freshly summoned units to walk immediately, defaults battle popup OFF, and records step-by-step opponent turns', () => {
    expect(DEFAULT_OPTIONS.showBattlePopup).toBe(false);

    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[3 * base.w + 3] = TERRAIN.PORTAL;
    owners[3 * base.w + 3] = 0;

    let state = {
      ...base,
      fixedArmy: false,
      terrain,
      owners,
      gold: [500, 100],
      units: [
        { uid: 1, defId: 52, owner: 1, x: 9, y: 3, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      nextUid: 2,
    };

    // Summoning a Goblin (defId 52) spawns it ready to walk & auto-selected!
    state = summonUnitAtPortal(state, 3, 3, 52);
    const spawned = state.units.find((u) => u.owner === 0);
    expect(spawned).toBeDefined();
    expect(spawned!.moved).toBe(false);
    expect(spawned!.acted).toBe(false);
    expect(state.selectedUid).toBe(spawned!.uid);

    // Spawned unit immediately walks on the same turn
    const targetX = spawned!.x + 1;
    const walked = moveUnit(state, spawned!.uid, targetX, spawned!.y);
    expect(walked.units.find((u) => u.uid === spawned!.uid)!.x).toBe(targetX);
    expect(walked.activeWalk?.uid).toBe(spawned!.uid);

    // Opponent turn emits multiple step-by-step frames ending at Player 0's next turn
    const steps = collectEnemyTurnPlayback(walked);
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.some((s) => s.activePlayer === 1 && s.activeWalk !== null)).toBe(true);
    const last = steps[steps.length - 1];
    const syncEnd = endPlayerTurn(walked);
    expect(last.turn).toBe(syncEnd.turn);
    expect(last.activePlayer).toBe(0);
  });

  it('enforces multi-turn Barbarian structure capture, ranged non-counter & Watchtower +1 range, and dynamic facing', () => {
    expect(getStructureMaxHp(TERRAIN.VILLAGE)).toBe(10);
    expect(getStructureMaxHp(TERRAIN.PORTAL)).toBe(15);
    expect(getStructureMaxHp(TERRAIN.TOWER)).toBe(10);
    expect(getStructureMaxHp(TERRAIN.TEMPLE)).toBe(20);

    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const villageIdx = 4 * base.w + 4;
    terrain[villageIdx] = TERRAIN.VILLAGE;
    terrain[2 * base.w + 2] = TERRAIN.TOWER;

    let state = {
      ...base,
      terrain,
      owners,
      captureHp: {},
      units: [
        { uid: 1, defId: 0, owner: 0, x: 3, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'nw' as const },
        { uid: 2, defId: 8, owner: 0, x: 4, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'se' as const },
        { uid: 3, defId: 16, owner: 0, x: 2, y: 2, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'se' as const },
        { uid: 4, defId: 16, owner: 1, x: 6, y: 2, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'nw' as const },
      ],
    };

    // Watchtower grants +1 maxRange (Saradomin Ranger 2-3 -> 2-4!) and ranged shot at dist 4 is NOT countered
    const ranger = state.units[2];
    const enemyRanger = state.units[3];
    expect(getEffectiveRange(state, ranger)).toEqual({ minRange: 2, maxRange: 4 });
    const rangedPreview = previewCombat(state, ranger, enemyRanger);
    expect(rangedPreview.canCounter).toBe(false);

    // Non-Barbarian Paladin cannot capture structures
    expect(canCaptureHere(state, { ...state.units[1], x: 4, y: 4 })).toBe(false);

    // Barbarian (5 Str) moves onto Village (10 HP) -> 0 capture progress on landing!
    state = moveUnit(state, 1, 4, 4);
    expect(state.owners[villageIdx]).toBe(-1);
    expect(state.captureHp?.[villageIdx]).toBeUndefined();
    expect(state.units.find((u) => u.uid === 1)!.acted).toBe(true);
    expect(state.units.find((u) => u.uid === 1)!.facing).toBe('se');

    // Start of next turn (Turn 2) -> auto-ticks 5 progress (10 -> 5 HP left)
    state = startTurnForPlayer(state, 0);
    expect(state.owners[villageIdx]).toBe(-1);
    expect(state.captureHp?.[villageIdx]).toBe(5);

    // Start of Turn 3 -> auto-finishes capture (5 -> 0 HP -> captured by Player 0!) with zero running in place
    state = startTurnForPlayer(state, 0);
    expect(state.owners[villageIdx]).toBe(0);
    expect(state.captureHp?.[villageIdx]).toBeUndefined();

    // Clicking a unit's head/torso (35px above tile center) selects THAT unit's tile instead of tile behind it
    const cam = { x: 0, y: 0, zoom: 1 };
    const { sx, sy } = tileToScreen(4, 4, cam, 800, 600);
    expect(pickTileOrUnitAtScreen(state, sx, sy - 35, cam, 800, 600)).toEqual({ tx: 4, ty: 4 });

    // Campaign Zamorak player uses crimson red while Enemy 1 flips to Saradomin blue (zero red-on-red clash)
    expect(getFactionColor(0, 1)).toBe('#e54d4d');
    expect(getFactionColor(1, 1)).toBe('#4ca2ff');
  });

  it('auto-advances capture when ending turn on a structure and prioritizes green walkable squares behind tall units', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const portalIdx = 3 * base.w + 3;
    terrain[portalIdx] = TERRAIN.PORTAL; // 15 HP

    // Barbarian (5 Str) stands on Portal (3,3) unacted; tall unit stands directly in front of walkable tile (5,5) at (6,6)
    let state = {
      ...base,
      terrain,
      owners,
      captureHp: {},
      selectedUid: 10,
      units: [
        { uid: 1, defId: 0, owner: 0, x: 3, y: 3, hp: 5, maxHp: 5, moved: true, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 10, defId: 8, owner: 0, x: 4, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 11, defId: 35, owner: 0, x: 6, y: 6, hp: 40, maxHp: 40, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 20, defId: 52, owner: 1, x: 11, y: 11, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    // Clicking empty green walkable tile (5,5) picks (5,5) even though tall Moss Giant at (6,6) overlaps it visually
    const cam = { x: 0, y: 0, zoom: 1 };
    const { sx, sy } = tileToScreen(5, 5, cam, 800, 600);
    expect(pickTileOrUnitAtScreen(state, sx, sy, cam, 800, 600)).toEqual({ tx: 5, ty: 5 });

    // Turn 1: 0 progress on landing; Turn 2 start: 15 -> 10; Turn 3 start: 10 -> 5; Turn 4 start: 5 -> 0 (CAPTURED!)
    state = endPlayerTurn(state);
    expect(state.captureHp?.[portalIdx]).toBe(10);
    expect(state.owners[portalIdx]).toBe(-1);
    state = endPlayerTurn(state);
    expect(state.captureHp?.[portalIdx]).toBe(5);
    expect(state.owners[portalIdx]).toBe(-1);
    state = endPlayerTurn(state);
    expect(state.owners[portalIdx]).toBe(0);
    expect(state.captureHp?.[portalIdx]).toBeUndefined();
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

    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0], [8, 16, 11, 2, 57]);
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

    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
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
    let rState = {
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

  it('reliably captures a Portal with Barbarian Spearwoman even when shooting from range, without double-capturing or requiring re-entry', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const portalIdx = 4 * base.w + 4;
    terrain[portalIdx] = TERRAIN.PORTAL; // 15 HP

    let state = {
      ...base,
      terrain,
      owners,
      captureHp: {},
      units: [
        // Barbarian Spearwoman (defId 3, 7 Str, Range 2-3, Captures) beside Portal
        { uid: 1, defId: 3, owner: 0, x: 3, y: 4, hp: 7, maxHp: 7, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy Zamorak Mage at (6, 4) with 5 HP -> range 2 from Portal (4, 4); Spearwoman kills it on Turn 1
        { uid: 2, defId: 22, owner: 1, x: 6, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Distant enemy so battle doesn't end immediately when Goblin dies
        { uid: 3, defId: 52, owner: 1, x: 11, y: 11, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    // Turn 1: Move onto Portal (0 progress on landing), fire ranged spear at Goblin (acted = true!), then End Turn
    // Start of Turn 2 ticks 15 -> 8; start of Turn 3 ticks 8 -> 8 - hpT2; start of Turn 4 finishes capture (0) with zero running in place!
    state = moveUnit(state, 1, 4, 4);
    expect(state.captureHp?.[portalIdx]).toBeUndefined();
    state = attackUnit(state, 1, 2);
    expect(state.units.find((u) => u.uid === 1)!.acted).toBe(true);
    state = endPlayerTurn(state);
    const hpT2 = state.units.find((u) => u.uid === 1)!.hp;
    const expectedT2 = 15 - hpT2;
    expect(state.captureHp?.[portalIdx]).toBe(expectedT2);
    expect(state.owners[portalIdx]).toBe(-1);

    // Calling captureStructure on Turn 2 must NOT double-tick since Turn 2 already auto-captured!
    const afterManual = captureStructure(state, 1);
    expect(afterManual.captureHp?.[portalIdx]).toBe(expectedT2);

    // End Turn 2 -> Turn 3 start finishes capture (7 - 8 <= 0) -> Portal owned by Player 0 with zero running in place!
    state = endPlayerTurn(state);
    expect(state.owners[portalIdx]).toBe(0);
    expect(state.captureHp?.[portalIdx]).toBeUndefined();
  });

  it('supports diverse mission objectives: capture_portal, capture_structures, dominate, VIP hero protection, and Bandos variety', () => {
    const camp = loadBandos();
    const kinds = new Set(camp.missions.map((m) => m.objective?.kind));
    expect(kinds.has('dominate')).toBe(true);
    expect(kinds.has('capture_portal')).toBe(true);
    expect(kinds.has('capture_structures')).toBe(true);
    expect(kinds.has('eliminate_all')).toBe(true);
    expect(kinds.has('defeat_boss')).toBe(true);

    // 1. capture_portal wins immediately upon seizing the last enemy Portal (even while enemies are still alive!)
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const portalIdx = 4 * base.w + 4;
    terrain[portalIdx] = TERRAIN.PORTAL;
    owners[portalIdx] = 1;
    let pState = {
      ...base,
      terrain,
      owners,
      objective: { kind: 'capture_portal' as const },
      captureHp: { [portalIdx]: 5 },
      units: [
        { uid: 1, defId: 0, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 10, y: 10, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    pState = captureStructure(pState, 1);
    expect(pState.status).toBe('victory');

    // 2. capture_structures wins upon holding target count of Watchtowers
    const tTerrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const tOwners = new Array<number>(base.w * base.h).fill(-1);
    tTerrain[3 * base.w + 3] = TERRAIN.TOWER;
    tOwners[3 * base.w + 3] = 0; // already hold 1/2
    const t2Idx = 4 * base.w + 4;
    tTerrain[t2Idx] = TERRAIN.TOWER;
    let tState = {
      ...base,
      terrain: tTerrain,
      owners: tOwners,
      objective: { kind: 'capture_structures' as const, terrain: TERRAIN.TOWER, count: 2, label: 'both Watchtowers' },
      captureHp: { [t2Idx]: 5 },
      units: [
        { uid: 1, defId: 0, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 10, y: 10, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    tState = captureStructure(tState, 1);
    expect(tState.status).toBe('victory');

    // 3. dominate wins upon controlling targetCount structures simultaneously
    const dTerrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const dOwners = new Array<number>(base.w * base.h).fill(-1);
    dTerrain[1 * base.w + 1] = TERRAIN.VILLAGE; dOwners[1 * base.w + 1] = 0;
    dTerrain[1 * base.w + 3] = TERRAIN.PORTAL;  dOwners[1 * base.w + 3] = 0;
    const v3Idx = 4 * base.w + 4;
    dTerrain[v3Idx] = TERRAIN.VILLAGE;
    let dState = {
      ...base,
      terrain: dTerrain,
      owners: dOwners,
      objective: { kind: 'dominate' as const, targetCount: 3 },
      captureHp: { [v3Idx]: 5 },
      units: [
        { uid: 1, defId: 0, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 10, y: 10, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    dState = captureStructure(dState, 1);
    expect(dState.status).toBe('victory');
  });
});
