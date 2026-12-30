import { describe, expect, it } from 'vitest';
import { UNIT_ID } from '@/domain/constants';
import { getTerrainDefenseBonusPct, TERRAIN } from '@/domain/terrain';
import { getUnitSpriteSizeScale } from './unit-draw';

describe('Unit Grounding & Proportional Sprite Scale', () => {
  it('keeps impassable Fortress Walls at 0% defense bonus so AI flyers do not camp on walls', () => {
    expect(getTerrainDefenseBonusPct(TERRAIN.WALL)).toBe(0);
    expect(getTerrainDefenseBonusPct(TERRAIN.TOWER)).toBe(35);
  });

  it('scales Goblins proportionally smaller than Paladins', () => {
    expect(getUnitSpriteSizeScale(UNIT_ID.GOBLIN, 0, false)).toBeLessThan(
      getUnitSpriteSizeScale(UNIT_ID.PALADIN, 0, false),
    );
  });
});
