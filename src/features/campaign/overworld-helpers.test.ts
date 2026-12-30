import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../public/data/campaign-bandos.json';
import guthixRaw from '../../../public/data/campaign-guthix.json';
import saradominRaw from '../../../public/data/campaign-saradomin.json';
import zamorakRaw from '../../../public/data/campaign-zamorak.json';
import type { CampaignData } from '@/domain/types';
import { computeMapGraph } from './overworld-helpers';

const CAMPAIGNS_BY_ID: Record<string, CampaignData> = {
  zamorak: zamorakRaw as unknown as CampaignData,
  saradomin: saradominRaw as unknown as CampaignData,
  guthix: guthixRaw as unknown as CampaignData,
  bandos: bandosRaw as unknown as CampaignData,
};

describe('overworld-helpers', () => {
  it('computeMapGraph produces valid in-bounds province coordinates for all 4 campaigns', () => {
    for (const id of ['zamorak', 'saradomin', 'guthix', 'bandos']) {
      const camp = CAMPAIGNS_BY_ID[id];
      const { nodes, edges } = computeMapGraph(camp.missions, id);
      expect(nodes.length).toBe(camp.missions.length);
      expect(edges.length).toBeGreaterThan(0);
      for (const n of nodes) {
        expect(n.x).toBeGreaterThan(5);
        expect(n.x).toBeLessThan(98);
        expect(n.y).toBeGreaterThan(5);
        expect(n.y).toBeLessThan(95);
      }
    }
  });
});
