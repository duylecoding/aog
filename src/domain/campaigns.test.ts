import { describe, expect, it } from 'vitest';
import bandosRaw from '../../public/data/campaign-bandos.json';
import guthixRaw from '../../public/data/campaign-guthix.json';
import indexRaw from '../../public/data/campaigns-index.json';
import saradominRaw from '../../public/data/campaign-saradomin.json';
import zamorakRaw from '../../public/data/campaign-zamorak.json';
import { TERRAIN } from '@/domain/terrain';
import type { CampaignData, CampaignIndexEntry } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine';

const CAMPAIGN_INDEX = indexRaw as unknown as CampaignIndexEntry[];

const CAMPAIGNS_BY_ID: Record<string, CampaignData> = {
  zamorak: zamorakRaw as unknown as CampaignData,
  saradomin: saradominRaw as unknown as CampaignData,
  guthix: guthixRaw as unknown as CampaignData,
  bandos: bandosRaw as unknown as CampaignData,
};

describe('Extracted Campaigns Integrity & Parity', () => {
  it('includes all 3 official campaigns (60 levels) plus Wrath of Bandos (17 levels) = 77 missions', () => {
    expect(CAMPAIGN_INDEX.map((c) => c.id)).toEqual(['zamorak', 'saradomin', 'guthix', 'bandos']);
    const total = CAMPAIGN_INDEX.reduce((sum, c) => sum + c.missionCount, 0);
    expect(total).toBe(77);

    for (const entry of CAMPAIGN_INDEX) {
      const data = CAMPAIGNS_BY_ID[entry.id];
      expect(data.missions.length).toBe(entry.missionCount);

      for (const m of data.missions) {
        expect(m.map.terrain.length).toBe(m.map.w * m.map.h);
        for (const u of m.map.units) {
          expect(u.x).toBeGreaterThanOrEqual(0);
          expect(u.x).toBeLessThan(m.map.w);
          expect(u.y).toBeGreaterThanOrEqual(0);
          expect(u.y).toBeLessThan(m.map.h);
        }
      }
    }
  });

  it('gives every mission across all 4 campaigns an Equipment reward, objective, and accurate numPlayers', () => {
    for (const id of ['zamorak', 'saradomin', 'guthix', 'bandos']) {
      const camp = CAMPAIGNS_BY_ID[id];
      for (const m of camp.missions) {
        expect(m.trinket, `${id} ${m.name} trinket`).toBeGreaterThanOrEqual(0);
        expect(m.objective, `${id} ${m.name} objective`).toBeDefined();
        expect(m.map.numPlayers, `${id} ${m.name} numPlayers`).toBe(Math.max(2, m.participants.length));
        const state = createBattleState(camp, m);
        expect(state.numPlayers).toBe(Math.max(2, m.participants.length));
      }
    }

    const bandos = CAMPAIGNS_BY_ID.bandos;
    const seatOfWar = bandos.missions.find((m) => m.name === 'God Wars: Seat of War')!;
    expect(seatOfWar.map.numPlayers).toBe(5);
    expect(seatOfWar.team).toEqual([0, 1, 2, 3, 4]);
    for (const o of [0, 1, 2, 3]) {
      expect(seatOfWar.map.units.some((u) => u.o === o)).toBe(true);
      expect(seatOfWar.map.owners.some(([x, y, own]) => own === o && seatOfWar.map.terrain[y * seatOfWar.w + x] === TERRAIN.PORTAL)).toBe(true);
    }

    const guthix = CAMPAIGNS_BY_ID.guthix;
    const godWars = guthix.missions.find((m) => m.name === 'God Wars')!;
    expect(godWars.map.numPlayers).toBe(5);
  });
});
