import { describe, expect, it } from 'vitest';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import { getTerrainStandOffset, getUnitSpriteSizeScale } from './unit-draw';

describe('Unit Grounding & Proportional Sprite Scale', () => {
  it('lifts units standing on Watchtowers and keeps ground tiles at zero offset', () => {
    expect(getTerrainStandOffset(TERRAIN.TOWER, 16)).toBeLessThan(0);
    expect(getTerrainStandOffset(TERRAIN.OPEN, 16)).toBe(0);
    expect(getTerrainStandOffset(TERRAIN.VILLAGE, 16)).toBe(0);
  });

  it('scales Goblins proportionally smaller than Paladins', () => {
    expect(getUnitSpriteSizeScale(UNIT_ID.GOBLIN, 0, false)).toBeLessThan(
      getUnitSpriteSizeScale(UNIT_ID.PALADIN, 0, false),
    );
  });
});
