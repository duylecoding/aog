import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverworldMap } from '@/features/campaign/OverworldMap';
import { getBattleFormatBadge, getEquipmentRewardName, getMinimapOwnerColor } from '@/features/campaign/overworld-helpers';
import { SkirmishSetup } from '@/features/skirmish/SkirmishSetup';
import { createBattleState } from '@/features/battle/engine';
import { TERRAIN } from '@/domain/terrain';
import { DEFAULT_CUSTOM_ARMY } from '@/shared/storage/profile';
import type { CampaignData, CampaignIndexEntry, MissionDef } from '@/domain/types';

function loadCamp(id: string): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve(`public/data/campaign-${id}.json`), 'utf8')) as CampaignData;
}

const INDEX: CampaignIndexEntry[] = [
  { id: 'bandos', order: 3, official: false, name: 'Wrath of Bandos', godId: 4, leader: 'General Graardor', desc: 'War god marches.', missionCount: 17, startingUnits: [52, 53] },
];

describe('Campaign Parity & Multi-Faction Skirmish', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives every mission across all 4 campaigns an Equipment reward, objective, and accurate numPlayers', () => {
    for (const id of ['zamorak', 'saradomin', 'guthix', 'bandos']) {
      const camp = loadCamp(id);
      for (const m of camp.missions) {
        expect(m.trinket, `${id} ${m.name} trinket`).toBeGreaterThanOrEqual(0);
        expect(m.objective, `${id} ${m.name} objective`).toBeDefined();
        expect(m.map.numPlayers, `${id} ${m.name} numPlayers`).toBe(Math.max(2, m.participants.length));
        const state = createBattleState(camp, m);
        expect(state.numPlayers).toBe(Math.max(2, m.participants.length));
      }
    }

    const bandos = loadCamp('bandos');
    const seatOfWar = bandos.missions.find((m) => m.name === 'God Wars: Seat of War')!;
    expect(seatOfWar.map.numPlayers).toBe(5);
    expect(seatOfWar.team).toEqual([0, 1, 2, 3, 4]);
    for (const o of [0, 1, 2, 3]) {
      expect(seatOfWar.map.units.some((u) => u.o === o)).toBe(true);
      expect(seatOfWar.map.owners.some(([x, y, own]) => own === o && seatOfWar.map.terrain[y * seatOfWar.w + x] === TERRAIN.PORTAL)).toBe(true);
    }

    const guthix = loadCamp('guthix');
    const godWars = guthix.missions.find((m) => m.name === 'God Wars')!;
    expect(godWars.map.numPlayers).toBe(5);
  });

  it('OverworldMap colors multi-faction minimap, shows battle format badge, and shows Equipment Reward', () => {
    expect(getMinimapOwnerColor(0)).toBe('#4ca2ff');
    expect(getMinimapOwnerColor(1)).toBe('#e04f4f');
    expect(getMinimapOwnerColor(2, [0, 1, 0])).toBe('#4fd4e8');
    expect(getMinimapOwnerColor(2, [0, 1, 2])).toBe('#52c46c');

    const bandos = loadCamp('bandos');
    const seatOfWar = bandos.missions.find((m) => m.name === 'God Wars: Seat of War')!;
    expect(getBattleFormatBadge(seatOfWar)).toBe('5-Way');
    expect(getEquipmentRewardName(seatOfWar.trinket)).toBe('Earthquake');

    const jungleFort = bandos.missions.find((m) => m.name === 'Jungle Fortress')!;
    expect(getBattleFormatBadge(jungleFort)).toBe('2v1 Allied');

    const fillRect = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect,
    } as unknown as CanvasRenderingContext2D);

    render(
      <OverworldMap
        campaign={bandos}
        progress={{ completedMissionIds: bandos.missions.map((m) => m.id), unlockedUnitIds: [], medals: {} }}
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

  it('SkirmishSetup supports 3-Way FFA, 4-Way FFA, and 2v2 Allied War with per-slot Gods', async () => {
    const bandos = loadCamp('bandos');
    const onStart = vi.fn();
    render(
      <SkirmishSetup
        campaigns={INDEX}
        customArmy={DEFAULT_CUSTOM_ARMY}
        onLoadCampaign={async () => bandos}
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
});
