import fs from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BattleScreen } from '@/features/battle/BattleScreen';
import { OptionsModal } from '@/features/options/OptionsModal';
import { SkirmishSetup } from '@/features/skirmish/SkirmishSetup';
import { TERRAIN } from '@/domain/terrain';
import { createBattleState } from '@/features/battle/engine';
import { DEFAULT_CUSTOM_ARMY, DEFAULT_OPTIONS } from '@/shared/storage/profile';
import { createInitialCamera, tileToScreen } from '@/features/battle/renderer';
import type { BattleState, CampaignData, CampaignIndexEntry } from '@/domain/types';

const BANDOS_INDEX: CampaignIndexEntry[] = [
  { id: 'bandos', order: 3, official: false, name: 'Wrath of Bandos', godId: 4, leader: 'General Graardor', desc: 'War god marches.', missionCount: 17, startingUnits: [52, 53] },
];

function loadBandos(): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8')) as CampaignData;
}

describe('Options, Skirmish Setup & Battle Undo Critical UI Flows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('OptionsModal keeps battle clash popup OFF by default, toggles it, and configures campaign AI difficulty', () => {
    const onUpdate = vi.fn();
    render(
      <OptionsModal
        options={DEFAULT_OPTIONS}
        commanderName="Commander"
        onUpdateOptions={onUpdate}
        onUpdateCommanderName={vi.fn()}
        onResetProgress={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Campaign AI Difficulty/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Master' }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ aiDifficulty: 'master' }));

    const popupToggle = screen.getByRole('button', { name: /Battle Clash Popup/i });
    expect(popupToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(popupToggle);
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ showBattlePopup: true }));
  });

  it('SkirmishSetup lets the player pick Opponent AI Strength and launches with the chosen difficulty', async () => {
    const camp = loadBandos();
    const onStart = vi.fn();
    render(
      <SkirmishSetup
        campaigns={BANDOS_INDEX}
        customArmy={DEFAULT_CUSTOM_ARMY}
        onLoadCampaign={async () => camp}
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

  it('BattleScreen Undo Move restores a moved unit to its starting tile and re-enables movement', () => {
    const W = 1000;
    const H = 700;
    Object.defineProperty(window, 'innerWidth', { value: W, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: H, configurable: true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: W, bottom: H, width: W, height: H, toJSON: () => ({}),
    });
    HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
    const origRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

    try {
      const camp = loadBandos();
      const base = createBattleState(camp, camp.missions[0]);
      const initial: BattleState = {
        ...base,
        terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
        owners: new Array<number>(base.w * base.h).fill(-1),
        units: [
          { uid: 1, defId: 8, owner: 0, x: 4, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
          { uid: 2, defId: 52, owner: 1, x: 10, y: 10, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        ],
      };

      let latest = initial;
      function Wrapper() {
        const [s, setS] = useState(initial);
        return (
          <BattleScreen
            state={s}
            onUpdateState={(n) => { latest = n; setS(n); }}
            onVictoryContinue={vi.fn()}
            onRestart={vi.fn()}
            onExit={vi.fn()}
            options={{ ...DEFAULT_OPTIONS, sfxVolume: 0, musicVolume: 0 }}
          />
        );
      }

      render(<Wrapper />);
      const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;
      const cam = createInitialCamera(initial.w, initial.h, W, H, { x: 4, y: 4 });
      const clickAt = (tx: number, ty: number) => {
        const { sx, sy } = tileToScreen(tx, ty, cam, W, H);
        fireEvent.pointerDown(canvas, { clientX: sx, clientY: sy, pointerId: 1 });
        fireEvent.pointerUp(canvas, { clientX: sx, clientY: sy, pointerId: 1 });
      };

      expect(screen.getByRole('button', { name: /Undo Move/i })).toBeDisabled();
      clickAt(4, 4);
      clickAt(6, 4);
      expect(latest.units.find((u) => u.uid === 1)).toMatchObject({ x: 6, y: 4, moved: true });

      const undoBtn = screen.getByRole('button', { name: /Undo Move/i });
      expect(undoBtn).toBeEnabled();
      fireEvent.click(undoBtn);
      expect(latest.units.find((u) => u.uid === 1)).toMatchObject({ x: 4, y: 4, moved: false, acted: false });
      expect(screen.getByRole('button', { name: /Undo Move/i })).toBeDisabled();
    } finally {
      globalThis.ResizeObserver = origRO;
    }
  });
});
