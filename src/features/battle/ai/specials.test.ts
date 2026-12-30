import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { executeAiTurnActions } from '@/features/battle/ai';
import { createBattleState } from '@/features/battle/engine';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeSandbox(overrides: Partial<BattleState> = {}): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [UNIT_ID.PALADIN, UNIT_ID.GOBLIN], [29, 9]);
  return {
    ...base,
    w: 10,
    h: 10,
    terrain: new Array<number>(100).fill(TERRAIN.OPEN),
    owners: new Array<number>(100).fill(-1),
    gold: [300, 300],
    units: [],
    ...overrides,
  };
}

describe('AI Specials & Boss Behavior', () => {
  it('AI deploys Dwarf Cannon when enemies are in siege range and breaches walls with Titans', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    terrain[4 * 10 + 5] = TERRAIN.WALL;
    const state = makeSandbox({
      activePlayer: 1,
      terrain,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 8, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.OURG, owner: 1, x: 4, y: 4, hp: 55, maxHp: 55, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.DWARF_CANNON, owner: 1, x: 3, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const after = executeAiTurnActions(state, 1);
    expect(after.terrain[4 * 10 + 5]).toBe(TERRAIN.DESTROYED_WALL);
    expect(after.units.find((u) => u.uid === 3)?.defId).toBe(UNIT_ID.DWARF_CANNON_DEPLOYED);
  });

  it('AI Portal Mage conjures a Temp Portal and AI casts ready self-target equipment for P0', () => {
    const state = makeSandbox({
      turn: 3,
      activePlayer: 0,
      fixedArmy: false,
      availableEquipment: [9], // Mana Burst (+200 Mana, T2+)
      units: [
        { uid: 1, defId: UNIT_ID.PORTAL_MAGE, owner: 0, x: 2, y: 2, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    const after = executeAiTurnActions(state, 0);
    expect(after.usedEquipment).toContain(9);
    expect(after.gold[0]).toBeGreaterThanOrEqual(500);
    expect(after.terrain.some((t) => t === TERRAIN.TEMP_PORTAL)).toBe(true);
  });

  it('VIP boss actively attacks an enemy standing on its own Portal instead of sitting idle', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    terrain[4 * 10 + 4] = TERRAIN.PORTAL;
    const owners = new Array<number>(100).fill(-1);
    owners[4 * 10 + 4] = 1; // Enemy portal

    const state = makeSandbox({
      activePlayer: 1,
      terrain,
      owners,
      units: [
        // Player Hobgoblin standing on enemy portal at (4,4)
        { uid: 1, defId: UNIT_ID.HOBGOBLIN, owner: 0, x: 4, y: 4, hp: 15, maxHp: 15, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy VIP Boss 3 tiles away at (7,4) with a living guard at (9,9)
        { uid: 2, defId: UNIT_ID.HOBGOBLIN, owner: 1, x: 7, y: 4, hp: 18, maxHp: 18, moved: false, acted: false, trinket: -1, flags: 1, blessed: false, cursed: false, name: 'General Bentnoze' },
        { uid: 3, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const afterAi = executeAiTurnActions(state, 1);
    const invader = afterAi.units.find((u) => u.uid === 1)!;
    const boss = afterAi.units.find((u) => u.uid === 2)!;
    expect(boss.acted).toBe(true);
    expect(invader.hp).toBeLessThan(15);
  });
});
