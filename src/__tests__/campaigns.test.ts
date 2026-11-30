import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CampaignData, CampaignIndexEntry } from '@/domain/types';

describe('Extracted Campaigns Integrity', () => {
  it('includes all 3 official campaigns (60 levels) plus Wrath of Bandos (17 levels) = 77 missions', () => {
    const index = JSON.parse(
      fs.readFileSync(path.resolve('public/data/campaigns-index.json'), 'utf8'),
    ) as CampaignIndexEntry[];

    expect(index.map((c) => c.id)).toEqual(['zamorak', 'saradomin', 'guthix', 'bandos']);
    const total = index.reduce((sum, c) => sum + c.missionCount, 0);
    expect(total).toBe(77);

    for (const entry of index) {
      const data = JSON.parse(
        fs.readFileSync(path.resolve(`public/data/campaign-${entry.id}.json`), 'utf8'),
      ) as CampaignData;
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
});
