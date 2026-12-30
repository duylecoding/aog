import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import saradominRaw from '../../../../public/data/campaign-saradomin.json';
import { TERRAIN } from '@/domain/terrain';
import type { CampaignData } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine';
import { PortalSummonModal } from './PortalSummonModal';

const SARADOMIN = saradominRaw as unknown as CampaignData;

describe('PortalSummonModal UI', () => {
  it('renders PortalSummonModal as a circular radial ring with hover center hub, faction pills, and 1-click summon', () => {
    const base = createBattleState(SARADOMIN, SARADOMIN.missions[0], [0, 8, 16, 11, 10]);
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
