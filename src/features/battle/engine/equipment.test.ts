import { describe, expect, it, vi } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import { getCampaignStarterTrinkets, TRINKETS } from '@/domain/trinkets';
import type { BattleState, CampaignData } from '@/domain/types';
import { getCampaignProgress, loadProgressStore, recordMissionVictory } from '@/shared/storage/save';
import {
  attackUnit, computeWalkingGrid, createBattleState, getAttackableTargets,
  getEffectiveStrength, getEquipmentTargets, getReachableTiles, previewCombat,
  selectTile, startTurnForPlayer, useEquipment,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeState(unlockedTrinkets?: number[]): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [0, 8, 16, 32, 58, 59, 62], unlockedTrinkets);
  return {
    ...base,
    w: 14,
    h: 14,
    terrain: new Array<number>(196).fill(TERRAIN.OPEN),
    owners: new Array<number>(196).fill(-1),
    captureHp: {},
    bones: [],
    smokeTiles: {},
    gold: [500, 500, 500],
    units: [],
    nextUid: 1,
    turn: 1,
    activePlayer: 0,
    numPlayers: 2,
    teams: [0, 1],
  };
}

function unit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('Authentic Equipment / Trinkets Engine & Save Persistence', () => {
  it('supports turn unlocks, Mana Burst, Healing Wave, Spiritual Shield, Rejuvenate, Raise Soldier, and Fireball', () => {
    expect(TRINKETS[47].name).toBe('Fireball');
    expect(TRINKETS[46].name).toBe('Rejuvenate');
    expect(getCampaignStarterTrinkets(4)).toEqual([15, 114]);

    let state = makeState([46, 47, 57, 9, 23, 25]);
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 4, 4, 6, { maxHp: 10, moved: true, acted: true }),
      unit(2, UNIT_ID.GOBLIN, 1, 7, 7, 5),
      unit(3, UNIT_ID.GOBLIN, 1, 8, 7, 5),
    ];
    state.nextUid = 10;
    expect(getEquipmentTargets(state, 47)).toHaveLength(0);

    state = { ...state, turn: 3 };
    expect(getEquipmentTargets(state, 47).length).toBeGreaterThan(0);

    const goldBefore = state.gold[0];
    state = useEquipment(state, 9, 4, 4);
    expect(state.gold[0]).toBe(goldBefore + 200);
    expect(state.usedEquipment).toContain(9);
    expect(getEquipmentTargets(state, 9)).toHaveLength(0);

    state = useEquipment(state, 57, 4, 4);
    expect(state.units.find((u) => u.uid === 1)?.hp).toBe(10);

    const palBefore = state.units.find((u) => u.uid === 1)!;
    const foe = state.units.find((u) => u.uid === 2)!;
    const unshieldedDmg = previewCombat(state, foe, palBefore).damageToDefender;
    state = useEquipment(state, 25, 4, 4);
    const palShielded = state.units.find((u) => u.uid === 1)!;
    expect(palShielded.shielded).toBe(true);
    expect(previewCombat(state, foe, palShielded).damageToDefender).toBeLessThanOrEqual(unshieldedDmg);

    state = useEquipment(state, 46, 4, 4);
    expect(state.units.find((u) => u.uid === 1)).toMatchObject({ moved: false, acted: false });

    state = useEquipment(state, 23, 3, 4);
    expect(state.units.some((u) => u.defId === UNIT_ID.SKELETON && u.x === 3 && u.y === 4)).toBe(true);

    state = useEquipment(state, 47, 7, 7);
    expect(state.units.find((u) => u.uid === 2)?.hp).toBe(0);
    expect(state.units.find((u) => u.uid === 3)?.hp).toBe(0);
  });

  it('executes Fortify, Earthquake, Speed Boost, Shrine, Entangle, Poison, Teleport, Strength, Vampyric, Equip & Save', () => {
    let s2 = makeState([43, 114, 123, 109, 41, 68]);
    s2.turn = 3;
    s2.terrain[2 * 14 + 2] = TERRAIN.VILLAGE;
    s2.owners[2 * 14 + 2] = 0;
    s2.terrain[6 * 14 + 6] = TERRAIN.MOUNTAIN;
    s2.units = [unit(1, UNIT_ID.PALADIN, 0, 2, 2, 10), unit(2, UNIT_ID.OGRE, 1, 6, 7, 20)];

    s2 = useEquipment(s2, 43, 2, 2);
    expect(s2.terrain[2 * 14 + 2]).toBe(TERRAIN.TOWER);

    s2 = useEquipment(s2, 114, 6, 6);
    expect(s2.terrain[6 * 14 + 6]).toBe(TERRAIN.OPEN);
    expect(s2.units.find((u) => u.uid === 2)?.hp).toBe(16);

    s2 = useEquipment(s2, 109, 2, 2);
    expect(s2.units.find((u) => u.uid === 1)?.speedBoost).toBe(true);
    expect(getReachableTiles(s2, s2.units.find((u) => u.uid === 1)!).length).toBeGreaterThan(20);

    s2 = useEquipment(s2, 41, 2, 2);
    expect(s2.factionRanks?.[0]?.[4]).toBe(2);

    s2 = useEquipment(s2, 123, 6, 7);
    const rootedEnemy = s2.units.find((u) => u.uid === 2)!;
    expect(rootedEnemy.hp).toBe(13);
    expect(rootedEnemy.entangledTurns).toBe(1);
    expect(computeWalkingGrid(s2, rootedEnemy).costs.size).toBe(0);
    expect(getAttackableTargets(s2, rootedEnemy)).toHaveLength(0);

    s2 = startTurnForPlayer(s2, 1);
    expect(s2.units.find((u) => u.uid === 2)?.entangledTurns).toBe(1);
    s2 = startTurnForPlayer(s2, 0);
    expect(s2.units.find((u) => u.uid === 2)?.entangledTurns).toBe(0);

    s2 = useEquipment(s2, 68, 6, 7);
    expect(s2.units.find((u) => u.uid === 2)?.poisoned).toBe(true);
    s2 = startTurnForPlayer(s2, 1);
    expect(s2.units.find((u) => u.uid === 2)?.hp).toBe(11);

    let s3 = makeState([35, 44, 16, 120]);
    s3.turn = 4;
    s3.terrain[3 * 14 + 5] = TERRAIN.RIVER;
    s3.units = [unit(1, UNIT_ID.PALADIN, 0, 2, 2, 6, { maxHp: 10 }), unit(2, UNIT_ID.OGRE, 1, 9, 9, 20)];
    s3 = useEquipment(s3, 44, 5, 3);
    expect(s3.terrain[3 * 14 + 5]).toBe(TERRAIN.BRIDGE);

    s3 = useEquipment({ ...s3, selectedUid: 1 }, 35, 8, 9);
    expect(s3.units.find((u) => u.uid === 1)).toMatchObject({ x: 8, y: 9 });

    s3 = useEquipment(s3, 16, 8, 9);
    expect(s3.units.find((u) => u.uid === 1)?.druidBuff).toBe(10);
    expect(getEffectiveStrength(s3.units.find((u) => u.uid === 1)!)).toBe(16);

    s3 = useEquipment(s3, 120, 8, 9);
    expect(previewCombat(s3, s3.units.find((u) => u.uid === 1)!, s3.units.find((u) => u.uid === 2)!).attackerHeal).toBeGreaterThan(0);

    let s4 = makeState([105, 6, 63]);
    s4.turn = 4;
    s4.units = [unit(1, UNIT_ID.PALADIN, 0, 4, 4, 7, { maxHp: 10 }), unit(2, UNIT_ID.OGRE, 1, 5, 4, 20), unit(3, UNIT_ID.GOBLIN, 1, 6, 4, 5)];
    s4 = useEquipment(s4, 105, 4, 4);
    s4 = attackUnit(s4, 1, 2);
    expect(s4.units.find((u) => u.uid === 2)?.poisoned).toBe(true);
    s4 = useEquipment(s4, 63, 4, 4);
    expect(s4.units.find((u) => u.uid === 1)?.hp).toBe(8);
    s4 = useEquipment(s4, 6, 5, 4);
    expect(s4.units.find((u) => u.uid === 3)?.hp).toBe(0);

    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
      clear: () => { mem.clear(); },
    });
    try {
      expect(getCampaignProgress(loadProgressStore(), 'bandos', 4).unlockedTrinketIds).toEqual([]);
      const mWithTrinket = BANDOS.missions.find((m) => m.trinket >= 0)!;
      expect(recordMissionVictory(BANDOS, mWithTrinket, s2).bandos.unlockedTrinketIds).toContain(mWithTrinket.trinket);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('fixes Spiritual Barrier 3x3 radius, unlimited equipment list, Fog filtering, single-pass Barrage, Teleport ally swap, self anchor, and Portal click', () => {
    expect(TRINKETS[26]?.radius).toBe(1);
    const fullEquip = createBattleState(BANDOS, BANDOS.missions[0], [], [0, 9, 12, 15, 25, 26, 35, 47]);
    expect(fullEquip.availableEquipment?.length).toBe(8);

    const fogState: BattleState = {
      ...makeState([0, 6, 26, 35, 9]),
      fogEnabled: true,
      turn: 4,
      terrain: Object.assign(new Array<number>(196).fill(TERRAIN.OPEN), { 0: TERRAIN.PORTAL }),
      owners: Object.assign(new Array<number>(196).fill(-1), { 0: 0 }),
      units: [
        unit(1, UNIT_ID.PALADIN, 0, 2, 2, 10),
        unit(2, UNIT_ID.PALADIN, 0, 3, 2, 10),
        unit(3, UNIT_ID.GOBLIN, 1, 13, 13, 5), // shrouded in fog
        unit(4, UNIT_ID.GOBLIN, 1, 4, 2, 12),
        unit(5, UNIT_ID.GOBLIN, 1, 5, 2, 10),
      ],
    };
    expect(getEquipmentTargets(fogState, 0)).toEqual([{ x: 4, y: 2 }, { x: 5, y: 2 }]);

    const barriered = useEquipment(fogState, 26, 2, 2);
    expect(barriered.units.find((u) => u.uid === 1)?.shielded).toBe(true);
    expect(barriered.units.find((u) => u.uid === 2)?.shielded).toBe(true);

    const afterBarrage = useEquipment(fogState, 6, 4, 2);
    expect(afterBarrage.units.find((u) => u.uid === 4)?.hp).toBe(2);
    expect(afterBarrage.units.find((u) => u.uid === 5)?.hp).toBe(5);
    expect(afterBarrage.floating.map((f) => f.text)).toEqual(['-10', '-5']);

    let tp: BattleState = { ...fogState, selectedEquipmentId: 35, selectedUid: 1 };
    expect(getEquipmentTargets(tp, 35).some((t) => t.x === 3 && t.y === 2)).toBe(true);
    tp = selectTile(tp, 3, 2);
    expect(tp.selectedEquipmentId).toBe(35);
    expect(tp.selectedUid).toBe(2);
    tp = selectTile(tp, 1, 2);
    expect(tp.lastAction).toMatchObject({ fromX: 3, fromY: 2, toX: 1, toY: 2 });

    const selfState: BattleState = {
      ...makeState([9]),
      turn: 2,
      units: [unit(1, UNIT_ID.PALADIN, 0, 5, 5, 10), unit(2, UNIT_ID.GOBLIN, 1, 9, 9, 5)],
    };
    const afterMana = useEquipment(selfState, 9, 0, 0);
    expect(afterMana.floating[afterMana.floating.length - 1]).toMatchObject({ x: 5, y: 5, text: '+200★' });

    const spentOnPortal: BattleState = {
      ...makeState([]),
      fixedArmy: false,
      terrain: Object.assign(new Array<number>(196).fill(TERRAIN.OPEN), { [3 * 14 + 3]: TERRAIN.PORTAL }),
      owners: Object.assign(new Array<number>(196).fill(-1), { [3 * 14 + 3]: 0 }),
      units: [unit(1, UNIT_ID.PALADIN, 0, 3, 3, 10, { acted: true }), unit(2, UNIT_ID.GOBLIN, 1, 9, 9, 5)],
    };
    // Authentic AoG: a portal occupied by any unit (even a spent ally) cannot be opened/used to summon
    expect(selectTile(spentOnPortal, 3, 3).selectedPortal).toBeNull();
    expect(selectTile(spentOnPortal, 3, 3).selectedUid).toBe(1);
  });

  it('allows Fireball free-floating targeting on empty visible tiles and splashes enemies within radius 1', () => {
    let state = makeState([47]);
    state.turn = 2;
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 1, 1, 10),
      unit(2, UNIT_ID.GOBLIN, 1, 9, 9, 5),
      unit(3, UNIT_ID.GOBLIN, 1, 11, 11, 5),
    ];

    const targets = getEquipmentTargets(state, 47);
    // Empty visible tile (4, 4) far from enemies AND empty center (10, 10) between two enemies are both valid
    expect(targets.some((t) => t.x === 4 && t.y === 4)).toBe(true);
    expect(targets.some((t) => t.x === 10 && t.y === 10)).toBe(true);

    // Casting Fireball centered on empty tile (10, 10) hits both (9, 9) and (11, 11) within radius 1
    state = useEquipment(state, 47, 10, 10);
    expect(state.units.find((u) => u.uid === 2)?.hp).toBe(0);
    expect(state.units.find((u) => u.uid === 3)?.hp).toBe(0);
  });

  it('Clone spell conjures an adjacent Illusion warrior and applies tier bonuses', () => {
    const state: BattleState = {
      ...makeState([31]), // Clone 3 (power 2, bless + empower)
      w: 10,
      h: 10,
      terrain: new Array<number>(100).fill(TERRAIN.OPEN),
      owners: new Array<number>(100).fill(-1),
      gold: [300, 300],
      turn: 4,
      units: [
        unit(1, UNIT_ID.PALADIN, 0, 4, 4, 10),
        unit(2, UNIT_ID.GOBLIN, 1, 9, 9, 5),
      ],
    };
    const after = useEquipment(state, 31, 4, 4);
    expect(after.usedEquipment).toContain(31);
    const illusion = after.units.find((u) => u.name?.startsWith('Illusion'));
    expect(illusion).toBeDefined();
    expect(illusion?.owner).toBe(0);
    expect(illusion?.defId).toBe(UNIT_ID.PALADIN);
    expect(after.units.find((u) => u.uid === 1)?.blessed).toBe(true);
  });
});
