import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import bandosRaw from '../../../public/data/campaign-bandos.json';
import type { CampaignData } from '@/domain/types';
import { OverworldMap } from './OverworldMap';
import { getBattleFormatBadge, getEquipmentRewardName, getMinimapOwnerColor } from './overworld-helpers';

const BANDOS = bandosRaw as unknown as CampaignData;

describe('OverworldMap UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('OverworldMap colors multi-faction minimap, shows battle format badge, and shows Equipment Reward', () => {
    expect(getMinimapOwnerColor(0)).toBe('#4ca2ff');
    expect(getMinimapOwnerColor(1)).toBe('#e04f4f');
    expect(getMinimapOwnerColor(2, [0, 1, 0])).toBe('#4fd4e8');
    expect(getMinimapOwnerColor(2, [0, 1, 2])).toBe('#52c46c');

    const seatOfWar = BANDOS.missions.find((m) => m.name === 'God Wars: Seat of War')!;
    expect(getBattleFormatBadge(seatOfWar)).toBe('5-Way');
    expect(getEquipmentRewardName(seatOfWar.trinket)).toBe('Earthquake');

    const jungleFort = BANDOS.missions.find((m) => m.name === 'Jungle Fortress')!;
    expect(getBattleFormatBadge(jungleFort)).toBe('2v1 Allied');

    const fillRect = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect,
    } as unknown as CanvasRenderingContext2D);

    render(
      <OverworldMap
        campaign={BANDOS}
        progress={{ completedMissionIds: BANDOS.missions.map((m) => m.id), unlockedUnitIds: [], medals: {} }}
        onStartMission={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /God Wars: Seat of War/i }));
    expect(screen.getByText('5-Way')).toBeInTheDocument();
    expect(screen.getByText('Equipment Reward')).toBeInTheDocument();
    expect(screen.getByText(/Earthquake/)).toBeInTheDocument();
    expect(fillRect).toHaveBeenCalled();
  });
});
