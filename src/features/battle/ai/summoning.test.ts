import { describe, expect, it } from 'vitest';
import zamorakRaw from '../../../../public/data/campaign-zamorak.json';
import { UNIT_ID } from '@/domain/constants';
import type { BattleState, CampaignData } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine/state';
import { EMPTY_PROGRESS, getEffectiveMissionUnlocks } from '@/shared/storage/save';
import { executeAiTurnActions } from './ai';
import { pickSummonCandidate } from './summoning';
import { TRAINED_WEIGHTS } from './weights';

const ZAMORAK = zamorakRaw as unknown as CampaignData;

describe('AI portal summoning intelligence', () => {
  it('prioritizes anti-air Zamorak Ranger over Lv 3 Sea Slug when enemies field Flying units', () => {
    const hallowvale = ZAMORAK.missions.find((m) => m.name === 'The Conquest of Hallowvale')!;
    const eff = getEffectiveMissionUnlocks(ZAMORAK, hallowvale, EMPTY_PROGRESS);
    const base = createBattleState(ZAMORAK, hallowvale, eff.unlockedUnits, eff.unlockedTrinkets);

    // At Rank 3 with 250g and enemy Saradomin Owls/Icyene present, AI should pick Zamorak Ranger (25) not Sea Slug (27)
    const state: BattleState = {
      ...base,
      gold: [250, 150],
      factionRanks: { ...(base.factionRanks ?? {}), 0: { ...(base.factionRanks?.[0] ?? {}), 1: 3 } },
    };
    const { pick } = pickSummonCandidate(state, 0, TRAINED_WEIGHTS);
    expect(pick?.id).toBe(25); // Zamorak Ranger
  });

  it('caps Sea Slugs to 1 in a small army so AI summons real combat units instead of spamming Sea Slugs', () => {
    const hallowvale = ZAMORAK.missions.find((m) => m.name === 'The Conquest of Hallowvale')!;
    const eff = getEffectiveMissionUnlocks(ZAMORAK, hallowvale, EMPTY_PROGRESS);
    const base = createBattleState(ZAMORAK, hallowvale, eff.unlockedUnits, eff.unlockedTrinkets);

    // Remove enemy flyers and give P0 1 Sea Slug already + 300g at Rank 3
    const state: BattleState = {
      ...base,
      gold: [300, 150],
      factionRanks: { ...(base.factionRanks ?? {}), 0: { ...(base.factionRanks?.[0] ?? {}), 1: 3 } },
      units: [
        ...base.units.filter((u) => u.owner === 0 || (u.defId !== 9 && u.defId !== 18)),
        { uid: 999, defId: UNIT_ID.SEA_SLUG, owner: 0, x: 16, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    const { pick } = pickSummonCandidate(state, 0, TRAINED_WEIGHTS);
    expect(pick?.id).not.toBe(UNIT_ID.SEA_SLUG);
    expect(pick?.id).toBe(23); // Black Knight (highest combat value Lv 2)
  });

  it('non-capturing combat unit steps off an empty enemy portal when a friendly Barbarian is alive to capture it', () => {
    const hallowvale = ZAMORAK.missions.find((m) => m.name === 'The Conquest of Hallowvale')!;
    const eff = getEffectiveMissionUnlocks(ZAMORAK, hallowvale, EMPTY_PROGRESS);
    const base = createBattleState(ZAMORAK, hallowvale, eff.unlockedUnits, eff.unlockedTrinkets);

    // Clean open arena with a single empty enemy portal at (5, 5)
    const px = 5;
    const py = 5;
    const terrain = new Array<number>(base.w * base.h).fill(0);
    terrain[py * base.w + px] = 7; // TERRAIN.PORTAL
    const owners = new Array<number>(base.w * base.h).fill(-1);
    owners[py * base.w + px] = 1;

    const state: BattleState = {
      ...base,
      terrain,
      owners,
      mods: [],
      bones: [],
      fixedArmy: true,
      objective: { kind: 'capture_portal' },
      units: [
        { uid: 500, defId: UNIT_ID.ORK, owner: 0, x: px, y: py, hp: 30, maxHp: 30, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 501, defId: UNIT_ID.BARBARIAN, owner: 0, x: px, y: py + 2, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Distant enemy keeps the battle active so Ork must vacate the empty portal for Barbarian
        { uid: 502, defId: UNIT_ID.BARBARIAN, owner: 1, x: base.w - 1, y: base.h - 1, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 8, blessed: false, cursed: false },
      ],
    };

    const next = executeAiTurnActions(state, 0, TRAINED_WEIGHTS);
    const ork = next.units.find((u) => u.uid === 500)!;
    const barb = next.units.find((u) => u.uid === 501)!;
    // Ork must vacate the empty enemy portal instead of camping on top of it
    expect(ork.x === px && ork.y === py).toBe(false);
    // Barbarian advances adjacent to the portal so it can capture next turn
    expect(Math.abs(barb.x - px) + Math.abs(barb.y - py)).toBeLessThanOrEqual(1);
  });
});
