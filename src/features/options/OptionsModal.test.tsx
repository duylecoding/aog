import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OptionsModal } from '@/features/options/OptionsModal';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';

describe('OptionsModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('OptionsModal keeps battle clash popup OFF by default, toggles it, and omits Campaign AI Difficulty', () => {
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

    expect(screen.queryByText(/Campaign AI Difficulty/i)).not.toBeInTheDocument();

    const popupToggle = screen.getByRole('button', { name: /Battle Clash Popup/i });
    expect(popupToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(popupToggle);
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ showBattlePopup: true }));
  });

  it('OptionsModal omits Campaign AI Difficulty so campaign difficulty stays baked into each mission', () => {
    render(
      <OptionsModal
        options={{ ...DEFAULT_OPTIONS, aiDifficulty: 'tactical' }}
        commanderName="Commander"
        onUpdateOptions={() => {}}
        onUpdateCommanderName={() => {}}
        onResetProgress={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(/Campaign AI Difficulty/i)).toBeNull();
  });
});
