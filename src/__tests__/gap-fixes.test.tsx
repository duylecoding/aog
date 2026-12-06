import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai';
import { BattleScreen } from '@/features/battle/BattleScreen';
import { createBattleState, getMoveAndAttackTargets, getPortalSpawnTiles, previewCombat, selectTile, startTurnForPlayer, summonUnitAtPortal, useEquipment } from '@/features/battle/engine';
import { createInitialCamera, pickTileOrUnitAtScreen, tileToScreen } from '@/features/battle/renderer/iso';
import { OptionsModal } from '@/features/options/OptionsModal';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';

function loadBandos(): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/data/campaign-bandos.json'), 'utf8')) as CampaignData;
}

function makeSandbox(overrides: Partial<BattleState> = {}): BattleState {
  const camp = loadBandos();
  const base = createBattleState(camp, camp.missions[0], [UNIT_ID.PALADIN, UNIT_ID.GOBLIN], [29, 9]);
  return {
    ...base,
    w: 10,
    h: 10,
    terrain: new Array<number>(100).fill(TERRAIN.OPEN),
    owners: new Array<number>(100).fill(-1),
    gold: [300, 300],
    units: [],
    ...overrides,
  };
}

describe('Gap Fixes: Clone Spells, AI Specials, Options, Hotseat & Battle UX', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const ctxMock = new Proxy(
      {
        measureText: () => ({ width: 20 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      } as Record<string, unknown>,
      { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctxMock as unknown as CanvasRenderingContext2D);
  });
  it('Clone spell conjures an adjacent Illusion warrior and applies tier bonuses', () => {
    const state = makeSandbox({
      turn: 4,
      availableEquipment: [31], // Clone 3 (power 2, bless + empower)
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 4, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    const after = useEquipment(state, 31, 4, 4);
    expect(after.usedEquipment).toContain(31);
    const illusion = after.units.find((u) => u.name?.startsWith('Illusion'));
    expect(illusion).toBeDefined();
    expect(illusion?.owner).toBe(0);
    expect(illusion?.defId).toBe(UNIT_ID.PALADIN);
    expect(after.units.find((u) => u.uid === 1)?.blessed).toBe(true);
  });

  it('AI deploys Dwarf Cannon when enemies are in siege range and breaches walls with Titans', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    terrain[4 * 10 + 5] = TERRAIN.WALL;
    const state = makeSandbox({
      activePlayer: 1,
      terrain,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 8, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.OURG, owner: 1, x: 4, y: 4, hp: 55, maxHp: 55, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.DWARF_CANNON, owner: 1, x: 3, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const after = executeAiTurnActions(state, 1);
    expect(after.terrain[4 * 10 + 5]).toBe(TERRAIN.DESTROYED_WALL);
    expect(after.units.find((u) => u.uid === 3)?.defId).toBe(UNIT_ID.DWARF_CANNON_DEPLOYED);
  });

  it('AI Portal Mage conjures a Temp Portal and AI casts ready self-target equipment for P0', () => {
    const state = makeSandbox({
      turn: 3,
      activePlayer: 0,
      fixedArmy: false,
      availableEquipment: [9], // Mana Burst (+200 Mana, T2+)
      units: [
        { uid: 1, defId: UNIT_ID.PORTAL_MAGE, owner: 0, x: 2, y: 2, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    const after = executeAiTurnActions(state, 0);
    expect(after.usedEquipment).toContain(9);
    expect(after.gold[0]).toBeGreaterThanOrEqual(500);
    expect(after.terrain.some((t) => t === TERRAIN.TEMP_PORTAL)).toBe(true);
  });

  it('Hotseat hands off turns between human players and allows P2 to select & move units', () => {
    const state = makeSandbox({
      humanPlayers: [0, 1],
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 1, y: 1, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 1, x: 7, y: 7, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const p2Turn = endPlayerTurn(state);
    expect(p2Turn.activePlayer).toBe(1);
    const selectedP2 = selectTile(p2Turn, 7, 7);
    expect(selectedP2.selectedUid).toBe(2);
    const movedP2 = selectTile(selectedP2, 6, 7);
    expect(movedP2.units.find((u) => u.uid === 2)?.x).toBe(6);

    const backToP1 = endPlayerTurn(movedP2);
    expect(backToP1.activePlayer).toBe(0);
    expect(backToP1.turn).toBe(2);
  });

  it('blocks summoning from owned portals that are occupied/being captured by an enemy', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    const owners = new Array<number>(100).fill(-1);
    terrain[4 * 10 + 4] = TERRAIN.PORTAL;
    owners[4 * 10 + 4] = 0;

    const contested = makeSandbox({
      terrain,
      owners,
      gold: [500, 500],
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 1, y: 1, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.BARBARIAN, owner: 1, x: 4, y: 4, hp: 5, maxHp: 5, moved: true, acted: true, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    expect(getPortalSpawnTiles(contested, 4, 4, UNIT_ID.PALADIN)).toEqual([]);
    const attempted = summonUnitAtPortal(contested, 4, 4, UNIT_ID.PALADIN);
    expect(attempted).toBe(contested);
    expect(attempted.units).toHaveLength(2);

    // Clicking an already-selected unit toggles selection off (clears range overlay)
    const selAlly = selectTile(contested, 1, 1);
    expect(selAlly.selectedUid).toBe(1);
    expect(selectTile(selAlly, 1, 1).selectedUid).toBeNull();
    const selEnemy = selectTile(contested, 4, 4);
    expect(selEnemy.selectedUid).toBe(2);
    expect(selectTile(selEnemy, 4, 4).selectedUid).toBeNull();
  });

  it('reachable blue tile behind another unit is clickable to move, while clicking the other unit tile selects it', () => {
    const state = makeSandbox({
      selectedUid: 1,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 4, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.MONK, owner: 0, x: 5, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    const cam = createInitialCamera(state.w, state.h, 1000, 700, { x: 5, y: 4 });
    // Empty reachable tile (6,3) directly behind the Monk at (5,4) -> not blocked by Monk's sprite
    const behindPt = tileToScreen(6, 3, cam, 1000, 700);
    const pickedBehind = pickTileOrUnitAtScreen(state, behindPt.sx, behindPt.sy, cam, 1000, 700);
    expect(pickedBehind).toEqual({ tx: 6, ty: 3 });

    // Clicking the Monk's own tile (5,4) selects the Monk without moving the Paladin
    const monkPt = tileToScreen(5, 4, cam, 1000, 700);
    const pickedAlly = pickTileOrUnitAtScreen(state, monkPt.sx, monkPt.sy, cam, 1000, 700);
    expect(pickedAlly).toEqual({ tx: 5, ty: 4 });
    const afterAllyClick = selectTile(state, pickedAlly.tx, pickedAlly.ty);
    expect(afterAllyClick.selectedUid).toBe(2);
    expect(afterAllyClick.units.find((u) => u.uid === 1)?.moved).toBe(false);

    // Clicking the selected Paladin's own tile (4,4) deselects it without moving
    const palPt = tileToScreen(4, 4, cam, 1000, 700);
    const pickedSelf = pickTileOrUnitAtScreen(state, palPt.sx, palPt.sy, cam, 1000, 700);
    expect(pickedSelf).toEqual({ tx: 4, ty: 4 });
    const afterSelfClick = selectTile(state, pickedSelf.tx, pickedSelf.ty);
    expect(afterSelfClick.selectedUid).toBeNull();
    expect(afterSelfClick.units.find((u) => u.uid === 1)?.moved).toBe(false);
  });

  it('Deus Ex parity: Paladin deals 5 to Goblin High Priest, Mountains block Archers from hitting Icyene at start, and Guard Archers move to hunt', () => {
    const sara = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/data/campaign-saradomin.json'), 'utf8')) as CampaignData;
    const deusEx = sara.missions.find((m) => m.name === 'Deus Ex')!;
    const state = createBattleState(sara, deusEx);

    // 1. Paladin (10 Str) vs Goblin High Priest (10 HP) on Open Plains -> 5 damage (not 1-shot!)
    const paladin = state.units.find((u) => u.owner === 0 && u.defId === UNIT_ID.PALADIN && u.x === 6 && u.y === 11)!;
    const priest = state.units.find((u) => u.owner === 1 && u.defId === UNIT_ID.GOBLIN_HIGH_PRIEST && u.x === 9 && u.y === 11)!;
    expect(previewCombat(state, paladin, priest).damageToDefender).toBe(5);

    // 2. At start, Icyene at (25,20) behind Mountains is NOT attackable by any Zamorak Ranger!
    const icyene = state.units.find((u) => u.owner === 0 && u.defId === 18)!;
    const rangers = state.units.filter((u) => u.owner === 1 && u.defId === 25);
    expect(rangers.length).toBeGreaterThanOrEqual(6);
    for (const r of rangers) {
      const targets = getMoveAndAttackTargets({ ...state, activePlayer: 1 }, r);
      expect(targets.some((t) => t.uid === icyene.uid)).toBe(false);
    }

    // 3. Guard Archers are no longer frozen — nearby Rangers reposition on Enemy Turn 1 to hunt the boss!
    const afterTurn1 = endPlayerTurn(state);
    const movedRangers = rangers.filter((r) => {
      const after = afterTurn1.units.find((u) => u.uid === r.uid);
      return after && (after.x !== r.x || after.y !== r.y);
    });
    expect(movedRangers.length).toBeGreaterThanOrEqual(2);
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

  it('BattleScreen supports Next Unit / Tab cycling, tactical minimap, and God Power casting', () => {
    const initial = makeSandbox({
      godPower: 100,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 2, y: 2, hp: 8, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.GOBLIN, owner: 1, x: 8, y: 8, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    let latest = initial;
    const { rerender } = render(
      <BattleScreen
        state={latest}
        onUpdateState={(next) => { latest = next; }}
        onVictoryContinue={() => {}}
        onRestart={() => {}}
        onExit={() => {}}
      />,
    );

    expect(screen.getByLabelText(/Battlefield minimap/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Next Unit/i })).toBeNull();

    fireEvent.keyDown(window, { key: 'Tab' });
    expect(latest.selectedUid).toBe(1);

    rerender(
      <BattleScreen
        state={latest}
        onUpdateState={(next) => { latest = next; }}
        onVictoryContinue={() => {}}
        onRestart={() => {}}
        onExit={() => {}}
      />,
    );
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(latest.selectedUid).toBe(2);

    // Non-authentic God Power button (e.g. Warcry of Bandos) is not shown in battle HUD
    expect(screen.queryByRole('button', { name: /Warcry of Bandos/i })).toBeNull();
  });

  it('standing on an enemy-owned Portal deals 5 damage per turn at turn start, while neutral and owned Portals do not', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    terrain[2 * 10 + 2] = TERRAIN.PORTAL; // enemy portal (Paladin)
    terrain[3 * 10 + 3] = TERRAIN.PORTAL; // enemy portal (5-HP Goblin)
    terrain[4 * 10 + 4] = TERRAIN.PORTAL; // neutral unclaimed portal (Barbarian)
    terrain[6 * 10 + 6] = TERRAIN.PORTAL; // player-owned portal
    const owners = new Array<number>(100).fill(-1);
    owners[2 * 10 + 2] = 1;
    owners[3 * 10 + 3] = 1;
    owners[6 * 10 + 6] = 0;
    terrain[5 * 10 + 5] = TERRAIN.PORTAL;
    owners[5 * 10 + 5] = 1;

    const state = makeSandbox({
      terrain,
      owners,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 2, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 0, x: 3, y: 3, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 5, defId: UNIT_ID.BARBARIAN, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 6, defId: 3 /* Barbarian Spearwoman */, owner: 0, x: 5, y: 5, hp: 7, maxHp: 7, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.PALADIN, owner: 0, x: 6, y: 6, hp: 8, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 4, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const next = startTurnForPlayer(state, 0);
    // Paladin on enemy Portal takes 5 dmg (10 -> 5)
    expect(next.units.find((u) => u.uid === 1)?.hp).toBe(5);
    // 5-HP Goblin on enemy Portal takes 5 dmg and dies (5 -> 0)
    expect(next.units.find((u) => u.uid === 2)?.hp).toBe(0);
    // Barbarian capturing a neutral Portal takes 0 portal damage (5 -> 5)
    expect(next.units.find((u) => u.uid === 5)?.hp).toBe(5);
    // Barbarian Spearwoman capturing an enemy-owned Portal takes 0 portal damage (7 -> 7)
    expect(next.units.find((u) => u.uid === 6)?.hp).toBe(7);
    // Paladin on owned Portal takes no portal damage and regens +2 HP (8 -> 10)
    expect(next.units.find((u) => u.uid === 3)?.hp).toBe(10);
  });

  it('VIP boss actively attacks an enemy standing on its own Portal instead of sitting idle', () => {
    const terrain = new Array<number>(100).fill(TERRAIN.OPEN);
    terrain[4 * 10 + 4] = TERRAIN.PORTAL;
    const owners = new Array<number>(100).fill(-1);
    owners[4 * 10 + 4] = 1; // Enemy portal

    const state = makeSandbox({
      activePlayer: 1,
      terrain,
      owners,
      units: [
        // Player Hobgoblin standing on enemy portal at (4,4)
        { uid: 1, defId: UNIT_ID.HOBGOBLIN, owner: 0, x: 4, y: 4, hp: 15, maxHp: 15, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy VIP Boss 3 tiles away at (7,4) with a living guard at (9,9)
        { uid: 2, defId: UNIT_ID.HOBGOBLIN, owner: 1, x: 7, y: 4, hp: 18, maxHp: 18, moved: false, acted: false, trinket: -1, flags: 1, blessed: false, cursed: false, name: 'General Bentnoze' },
        { uid: 3, defId: UNIT_ID.GOBLIN, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const afterAi = executeAiTurnActions(state, 1);
    const invader = afterAi.units.find((u) => u.uid === 1)!;
    const boss = afterAi.units.find((u) => u.uid === 2)!;
    expect(boss.acted).toBe(true);
    expect(invader.hp).toBeLessThan(15);
  });
});
