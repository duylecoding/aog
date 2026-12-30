import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CampaignIndexEntry } from '@/domain/types';
import { CampaignSelect } from './CampaignSelect';

const SAMPLE_CAMPAIGNS: CampaignIndexEntry[] = [
  { id: 'zamorak', order: 0, official: true, name: 'Zamorak Returns', godId: 1, leader: 'Zamorak', desc: 'Chaos rises.', missionCount: 17, startingUnits: [19, 20] },
  { id: 'saradomin', order: 1, official: true, name: 'Saradomin Strikes', godId: 0, leader: 'Saradomin', desc: 'Order stands.', missionCount: 21, startingUnits: [8, 10] },
  { id: 'guthix', order: 2, official: true, name: 'Guthix Awakens', godId: 2, leader: 'Guthix', desc: 'Balance calls.', missionCount: 22, startingUnits: [31, 32] },
  { id: 'bandos', order: 3, official: false, name: 'Wrath of Bandos', godId: 4, leader: 'General Graardor', desc: 'War god marches.', missionCount: 17, startingUnits: [52, 53] },
];

describe('CampaignSelect UI', () => {
  it('renders all 4 campaigns (3 classic + Wrath of Bandos) and triggers selection', () => {
    const onSelect = vi.fn();
    render(
      <CampaignSelect
        campaigns={SAMPLE_CAMPAIGNS}
        progress={{}}
        quickBattle={null}
        onSelectCampaign={onSelect}
        onResumeBattle={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText('Zamorak Returns')).toBeInTheDocument();
    expect(screen.getByText('Saradomin Strikes')).toBeInTheDocument();
    expect(screen.getByText('Guthix Awakens')).toBeInTheDocument();
    expect(screen.getByText('Wrath of Bandos')).toBeInTheDocument();
    expect(screen.getByText('New Expansion')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Wrath of Bandos'));
    expect(onSelect).toHaveBeenCalledWith('bandos');
  });
});
