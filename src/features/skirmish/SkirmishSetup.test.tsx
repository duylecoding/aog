import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import bandosRaw from '../../../public/data/campaign-bandos.json';
import { TERRAIN } from '@/domain/terrain';
import type { CampaignData, CampaignIndexEntry, MissionDef } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine';
import { DEFAULT_CUSTOM_ARMY } from '@/shared/storage/profile';
import { SkirmishSetup } from './SkirmishSetup';

const BANDOS = bandosRaw as unknown as CampaignData;

const INDEX: CampaignIndexEntry[] = [
  { id: 'bandos', order: 3, official: false, name: 'Wrath of Bandos', godId: 4, leader: 'General Graardor', desc: 'War god marches.', missionCount: 17, startingUnits: [52, 53] },
];

describe('Multi-Faction SkirmishSetup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('SkirmishSetup supports 3-Way FFA, 4-Way FFA, and 2v2 Allied War with per-slot Gods', async () => {
    const onStart = vi.fn();
    render(
      <SkirmishSetup
        campaigns={INDEX}
        customArmy={DEFAULT_CUSTOM_ARMY}
        onLoadCampaign={async () => BANDOS}
        onStartSkirmish={onStart}
        onBack={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText(/Tribal Reckoning/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Battle Mode/i), { target: { value: '2v2' } });
    expect(screen.getByLabelText(/Player 1 \(You\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Player 2 \(Allied AI\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Player 3 \(Enemy Team\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Player 4 \(Enemy Team\)/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Player 1 \(You\)/i), { target: { value: '3' } }); // Seren
    fireEvent.change(screen.getByLabelText(/Player 2 \(Allied AI\)/i), { target: { value: '5' } }); // Menaphos
    fireEvent.click(screen.getByRole('button', { name: /LAUNCH SKIRMISH/i }));

    expect(onStart).toHaveBeenCalledTimes(1);
    const [outCamp, outMission] = onStart.mock.calls[0] as [CampaignData, MissionDef];
    expect(outCamp.godId).toBe(3);
    expect(outMission.map.numPlayers).toBe(4);
    expect(outMission.team).toEqual([0, 0, 1, 1]);
    expect(outMission.participants.length).toBe(4);

    const battle = createBattleState(outCamp, outMission);
    expect(battle.numPlayers).toBe(4);
    expect(battle.teams).toEqual([0, 0, 1, 1]);
    expect(battle.factionNames[1]).toContain('Menaphos');
    for (const p of [0, 1, 2, 3]) {
      expect(battle.units.some((u) => u.owner === p)).toBe(true);
      expect(battle.terrain.some((t, idx) => t === TERRAIN.PORTAL && battle.owners[idx] === p)).toBe(true);
    }
  });

  it('SkirmishSetup lets the player pick Opponent AI Strength and launches with the chosen difficulty', async () => {
    const onStart = vi.fn();
    render(
      <SkirmishSetup
        campaigns={INDEX}
        customArmy={DEFAULT_CUSTOM_ARMY}
        onLoadCampaign={async () => BANDOS}
        onStartSkirmish={onStart}
        onBack={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText(/Tribal Reckoning/i)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Opponent AI Strength/i), { target: { value: 'master' } });
    fireEvent.click(screen.getByRole('button', { name: /LAUNCH SKIRMISH/i }));

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart.mock.calls[0][2]).toBe('master');
  });
});
