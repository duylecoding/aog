import { describe, expect, it } from 'vitest';
import saradominRaw from '../../../public/data/campaign-saradomin.json';
import zamorakRaw from '../../../public/data/campaign-zamorak.json';
import { UNIT_ID } from '@/domain/constants';
import type { CampaignData, CampaignProgress } from '@/domain/types';
import { getEffectiveMissionUnlocks, isMissionUnlocked } from './save';

const ZAMORAK = zamorakRaw as unknown as CampaignData;
const SARADOMIN = saradominRaw as unknown as CampaignData;

const EMPTY_PROGRESS: CampaignProgress = {
  completedMissionIds: [],
  unlockedUnitIds: [],
  unlockedTrinketIds: [],
  medals: {},
};

describe('Campaign skip-ahead minimum viable unlocks', () => {
  it('grants lower-star units (including Werewolf) & equipment when skipping straight to Conquest of Hallowvale', () => {
    const hallowvale = ZAMORAK.missions.find((m) => m.name === 'The Conquest of Hallowvale')!;
    expect(isMissionUnlocked(ZAMORAK, hallowvale, EMPTY_PROGRESS)).toBe(false);

    const res = getEffectiveMissionUnlocks(ZAMORAK, hallowvale, EMPTY_PROGRESS);
    expect(res.isSkipped).toBe(true);
    // 1★-2★ core units granted (Werewolf=19, Zamorak Ranger=25, Black Knight=23, Sea Slug=27)
    expect(res.unlockedUnits).toContain(19);
    expect(res.unlockedUnits).toContain(25);
    expect(res.unlockedUnits).toContain(23);
    expect(res.unlockedUnits).toContain(UNIT_ID.SEA_SLUG);
    // Same/higher-tier optional units remain omitted until earned (Zamorak Mage=22, Vyrewatch=28, Pyrelord=29)
    expect(res.unlockedUnits).not.toContain(UNIT_ID.ZAMORAK_MAGE);
    expect(res.unlockedUnits).not.toContain(UNIT_ID.VYREWATCH);
    expect(res.unlockedUnits).not.toContain(UNIT_ID.PYRELORD);
    // Lower-star equipment trinkets are included too
    expect(res.unlockedTrinkets.length).toBeGreaterThan(0);
    // Does not mutate saved progress
    expect(EMPTY_PROGRESS.unlockedUnitIds).toHaveLength(0);
    expect(EMPTY_PROGRESS.unlockedTrinketIds).toHaveLength(0);
  });

  it('keeps normal progression strictly earned when entering an organically unlocked mission', () => {
    const caveCanem = ZAMORAK.missions.find((m) => m.name === 'Cave Canem')!;
    expect(isMissionUnlocked(ZAMORAK, caveCanem, EMPTY_PROGRESS)).toBe(true);

    const res = getEffectiveMissionUnlocks(ZAMORAK, caveCanem, EMPTY_PROGRESS);
    expect(res.isSkipped).toBe(false);
    expect(res.unlockedUnits).toEqual([]);
    expect(res.unlockedTrinkets).toEqual([]);

    // Completing Hallowglade organically unlocks Conquest of Hallowvale -> uses strictly earned unlocks
    const hallowglade = ZAMORAK.missions.find((m) => m.name === 'Hallowglade')!;
    const hallowvale = ZAMORAK.missions.find((m) => m.name === 'The Conquest of Hallowvale')!;
    const earnedProg: CampaignProgress = {
      completedMissionIds: [hallowglade.id],
      unlockedUnitIds: [19],
      unlockedTrinketIds: [hallowglade.trinket],
      medals: {},
    };
    const organic = getEffectiveMissionUnlocks(ZAMORAK, hallowvale, earnedProg);
    expect(organic.isSkipped).toBe(false);
    expect(organic.unlockedUnits).toEqual([19]);
    expect(organic.unlockedTrinkets).toEqual([hallowglade.trinket]);
  });

  it('treats lowest-star missions (not missions[0]) as roots when no mission has empty neighbors', () => {
    const deusEx = SARADOMIN.missions.find((m) => m.name === 'Deus Ex')!;
    const flight = SARADOMIN.missions.find((m) => m.name === 'Flight')!; // missions[0], 5★!
    expect(isMissionUnlocked(SARADOMIN, deusEx, EMPTY_PROGRESS)).toBe(true);
    expect(isMissionUnlocked(SARADOMIN, flight, EMPTY_PROGRESS)).toBe(false);

    const flightSkip = getEffectiveMissionUnlocks(SARADOMIN, flight, EMPTY_PROGRESS);
    expect(flightSkip.isSkipped).toBe(true);
    expect(flightSkip.unlockedUnits).toContain(UNIT_ID.PALADIN);
    expect(flightSkip.unlockedTrinkets.length).toBeGreaterThan(0);
  });
});
