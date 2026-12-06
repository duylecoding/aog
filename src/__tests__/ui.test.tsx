import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CampaignSelect } from '@/features/campaign/CampaignSelect';
import { PortalSummonModal } from '@/features/battle/components/PortalSummonModal';
import { TERRAIN } from '@/domain/terrain';
import { createBattleState } from '@/features/battle/engine';
import type { CampaignData, CampaignIndexEntry } from '@/domain/types';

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

  it('renders PortalSummonModal as a circular radial ring with hover center hub, faction pills, and 1-click summon', () => {
    const camp = JSON.parse(fs.readFileSync(path.resolve('public/data/campaign-saradomin.json'), 'utf8')) as CampaignData;
    const base = createBattleState(camp, camp.missions[0], [0, 8, 16, 11, 10]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[2 * base.w + 2] = TERRAIN.PORTAL;
    owners[2 * base.w + 2] = 0;
    const state = { ...base, terrain, owners, units: [], gold: [220, 100], playerRoster: [0, 8, 16, 11, 10] };

    const onSummon = vi.fn();
    render(<PortalSummonModal state={state} portal={{ x: 2, y: 2 }} onSummon={onSummon} onClose={vi.fn()} />);

    // Radial medallions are rendered for all unlocked units (Paladin, Barbarian, Saradomin Ranger)
    const paladinBtn = screen.getByRole('button', { name: /Paladin/i });
    const barbBtn = screen.getByRole('button', { name: /Barbarian/i });
    const rangerBtn = screen.getByRole('button', { name: /Saradomin Ranger/i });
    expect(paladinBtn).toBeEnabled();
    expect(rangerBtn).toBeDisabled();
    expect(screen.getByText('🔒 Rank 2')).toBeInTheDocument();

    // Hovering Barbarian populates the center hub with its name & Captures badge
    fireEvent.mouseEnter(barbBtn);
    expect(screen.getByText('Barbarian')).toBeInTheDocument();
    expect(screen.getByText('Captures')).toBeInTheDocument();

    // Filtering by Neutral hides Saradomin Paladin and keeps Barbarian
    fireEvent.click(screen.getByRole('button', { name: /Neutral/i }));
    expect(screen.queryByRole('button', { name: /Paladin/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Barbarian/i })).toBeInTheDocument();

    // Switching back to All lets you 1-click summon Paladin (8)
    fireEvent.click(screen.getByRole('button', { name: /^All/i }));
    fireEvent.click(screen.getByRole('button', { name: /Paladin/i }));
    expect(onSummon).toHaveBeenCalledWith(8);
  });
});
