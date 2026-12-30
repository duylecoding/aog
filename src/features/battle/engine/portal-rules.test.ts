import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import saradominRaw from '../../../../public/data/campaign-saradomin.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { endPlayerTurn } from '@/features/battle/ai';
import {
  createBattleState,
  getMoveAndAttackTargets,
  getPortalSpawnTiles,
  previewCombat,
  selectTile,
  startTurnForPlayer,
  summonUnitAtPortal,
} from '@/features/battle/engine';

const BANDOS = bandosRaw as unknown as CampaignData;
const SARADOMIN = saradominRaw as unknown as CampaignData;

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

describe('Portal Rules & Map Parity', () => {
  it('blocks summoning from owned portals that are occupied/being captured by an enemy', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    const owners = new Array<number>(100).fill(-1);
    terrain[4 * 10 + 4] = TERRAIN.PORTAL;
    owners[4 * 10 + 4] = 0;

    const contested = makeSandbox({
      terrain,
      owners,
      gold: [500, 500],
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 1, y: 1, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.BARBARIAN, owner: 1, x: 4, y: 4, hp: 5, maxHp: 5, moved: true, acted: true, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    expect(getPortalSpawnTiles(contested, 4, 4, UNIT_ID.PALADIN)).toEqual([]);
    const attempted = summonUnitAtPortal(contested, 4, 4, UNIT_ID.PALADIN);
    expect(attempted).toBe(contested);
    expect(attempted.units).toHaveLength(2);

    // Clicking an already-selected unit toggles selection off (clears range overlay)
    const selAlly = selectTile(contested, 1, 1);
    expect(selAlly.selectedUid).toBe(1);
    expect(selectTile(selAlly, 1, 1).selectedUid).toBeNull();
    const selEnemy = selectTile(contested, 4, 4);
    expect(selEnemy.selectedUid).toBe(2);
    expect(selectTile(selEnemy, 4, 4).selectedUid).toBeNull();
  });

  it('Deus Ex parity: Paladin deals 5 to Goblin High Priest, Mountains block Archers from hitting Icyene at start, and Guard Archers hold post', () => {
    const deusEx = SARADOMIN.missions.find((m) => m.name === 'Deus Ex')!;
    const state = createBattleState(SARADOMIN, deusEx);

    // 1. Paladin (10 Str) vs Goblin High Priest (10 HP) on Open Plains -> 5 damage (not 1-shot!)
    const paladin = state.units.find((u) => u.owner === 0 && u.defId === UNIT_ID.PALADIN && u.x === 6 && u.y === 11)!;
    const priest = state.units.find((u) => u.owner === 1 && u.defId === UNIT_ID.GOBLIN_HIGH_PRIEST && u.x === 9 && u.y === 11)!;
    expect(previewCombat(state, paladin, priest).damageToDefender).toBe(5);

    // 2. At start, Icyene at (25,20) behind Mountains is NOT attackable by any Zamorak Ranger!
    const icyene = state.units.find((u) => u.owner === 0 && u.defId === 18)!;
    const rangers = state.units.filter((u) => u.owner === 1 && u.defId === 25);
    expect(rangers.length).toBeGreaterThanOrEqual(6);
    for (const r of rangers) {
      const targets = getMoveAndAttackTargets({ ...state, activePlayer: 1 }, r);
      expect(targets.some((t) => t.uid === icyene.uid)).toBe(false);
    }

    // 3. Authentic AoG GUARD Archers hold their assigned post and do not move away on Enemy Turn 1
    const afterTurn1 = endPlayerTurn(state);
    const movedRangers = rangers.filter((r) => {
      const after = afterTurn1.units.find((u) => u.uid === r.uid);
      return after && (after.x !== r.x || after.y !== r.y);
    });
    expect(movedRangers.length).toBe(0);
  });

  it('standing on an enemy-owned Portal deals 5 damage per turn at turn start, while neutral and owned Portals do not', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    terrain[2 * 10 + 2] = TERRAIN.PORTAL; // enemy portal (Paladin)
    terrain[3 * 10 + 3] = TERRAIN.PORTAL; // enemy portal (5-HP Goblin)
    terrain[4 * 10 + 4] = TERRAIN.PORTAL; // neutral unclaimed portal (Barbarian)
    terrain[6 * 10 + 6] = TERRAIN.PORTAL; // player-owned portal
    const owners = new Array<number>(100).fill(-1);
    owners[2 * 10 + 2] = 1;
    owners[3 * 10 + 3] = 1;
    owners[6 * 10 + 6] = 0;
    terrain[5 * 10 + 5] = TERRAIN.PORTAL;
    owners[5 * 10 + 5] = 1;

    const state = makeSandbox({
      terrain,
      owners,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 2, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 0, x: 3, y: 3, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 5, defId: UNIT_ID.BARBARIAN, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 6, defId: 3 /* Barbarian Spearwoman */, owner: 0, x: 5, y: 5, hp: 7, maxHp: 7, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.PALADIN, owner: 0, x: 6, y: 6, hp: 8, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 4, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const next = startTurnForPlayer(state, 0);
    // Paladin on enemy Portal takes 5 dmg (10 -> 5)
    expect(next.units.find((u) => u.uid === 1)?.hp).toBe(5);
    // 5-HP Goblin on enemy Portal takes 5 dmg and dies (5 -> 0)
    expect(next.units.find((u) => u.uid === 2)?.hp).toBe(0);
    // Barbarian capturing a neutral Portal takes 0 portal damage (5 -> 5)
    expect(next.units.find((u) => u.uid === 5)?.hp).toBe(5);
    // Barbarian Spearwoman capturing an enemy-owned Portal takes 0 portal damage (7 -> 7)
    expect(next.units.find((u) => u.uid === 6)?.hp).toBe(7);
    // Paladin on owned Portal takes no portal damage and regens +2 HP (8 -> 10)
    expect(next.units.find((u) => u.uid === 3)?.hp).toBe(10);
  });
});
