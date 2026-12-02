import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '@/domain/terrain';
import { executeSpecialAction, getAvailableSpecialAction } from '@/features/battle/engine';
import { endPlayerTurn } from '@/features/battle/ai';
import {
  attackUnit,
  createBattleState,
  moveUnit,
  selectTile,
  startTurnForPlayer,
  summonUnitAtPortal,
  undoLastMove,
  useSupportAbility,
} from '@/features/battle/engine';
import { previewCombat } from '@/features/battle/engine';
import { computeVisibility } from '@/features/battle/engine';
import { areAllies, computeWalkingGrid, coordKey, getAttackableTargets, getSupportTargets } from '@/features/battle/engine';
import type { BattleState, CampaignData, MissionDef } from '@/domain/types';

function loadBandos(): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8')) as CampaignData;
}

function makeSandboxMission(overrides?: Partial<MissionDef>): MissionDef {
  const w = 10;
  const h = 10;
  return {
    id: 999,
    mid: 999,
    name: 'Sandbox Trial',
    desc: 'Tactical test map',
    difficulty: 1,
    w,
    h,
    theme: 0,
    neighbors: [],
    participants: [-1, 1],
    rewards: [],
    trinket: -1,
    flags: 0,
    goldTurnTarget: 10,
    goldDamageTarget: 50,
    map: {
      w,
      h,
      theme: 0,
      numPlayers: 2,
      terrain: new Array<number>(w * h).fill(TERRAIN.OPEN),
      owners: [[1, 1, 0], [8, 8, 1]],
      mods: [],
      units: [],
    },
    ...overrides,
  };
}

function addTestUnit(
  state: BattleState,
  defId: number,
  owner: number,
  x: number,
  y: number,
  extra?: Partial<BattleState['units'][number]>,
): { state: BattleState; uid: number } {
  const uid = state.nextUid;
  const maxHp = extra?.maxHp ?? 40;
  const unit = {
    uid,
    defId,
    owner,
    x,
    y,
    hp: extra?.hp ?? maxHp,
    maxHp,
    moved: false,
    acted: false,
    trinket: -1,
    flags: 0,
    blessed: false,
    cursed: false,
    abilityCooldown: 0,
    ...extra,
  };
  return {
    uid,
    state: { ...state, nextUid: uid + 1, units: [...state.units, unit] },
  };
}

describe('AoG Tactical Parity: Teams, Abilities, Passives, Fog & Undo', () => {
  it('supports true multi-faction allied teams [0, 1, 0] for combat, pass-through, support, vision & victory', () => {
    const camp = loadBandos();
    const mission = makeSandboxMission({
      team: [0, 1, 0],
      map: {
        w: 10,
        h: 10,
        theme: 0,
        numPlayers: 3,
        terrain: new Array<number>(100).fill(TERRAIN.OPEN),
        owners: [[0, 0, 0], [9, 9, 2]],
        mods: [],
        units: [
          { c: 8, o: 0, str: 20, max: 20, x: 2, y: 2, mf: 0, tag: 0, obj: 0, tnk: -1 },
          { c: 10, o: 0, str: 10, max: 10, x: 1, y: 2, mf: 0, tag: 0, obj: 0, tnk: -1 }, // Monk
          { c: 8, o: 2, str: 10, max: 20, x: 3, y: 2, mf: 0, tag: 0, obj: 0, tnk: -1 }, // Allied P2 injured
          { c: 19, o: 1, str: 5, max: 10, x: 2, y: 3, mf: 0, tag: 0, obj: 0, tnk: -1 }, // Enemy P1
        ],
      },
    });
    let state = createBattleState(camp, mission);
    expect(state.teams).toEqual([0, 1, 0]);
    expect(areAllies(state, 0, 2)).toBe(true);
    expect(areAllies(state, 0, 1)).toBe(false);

    const p0Paladin = state.units.find((u) => u.owner === 0 && u.defId === 8)!;
    const p0Monk = state.units.find((u) => u.owner === 0 && u.defId === 10)!;
    const p2Ally = state.units.find((u) => u.owner === 2)!;
    const p1Enemy = state.units.find((u) => u.owner === 1)!;

    // Cannot attack allied P2, only enemy P1
    const targets = getAttackableTargets(state, p0Paladin);
    expect(targets.some((t) => t.uid === p2Ally.uid)).toBe(false);
    expect(targets.some((t) => t.uid === p1Enemy.uid)).toBe(true);

    // Can pass through allied P2 at (3,2) to reach (4,2), but cannot land on (3,2)
    const grid = computeWalkingGrid(state, p0Paladin);
    expect(grid.costs.has(coordKey(3, 2))).toBe(false);
    expect(grid.costs.has(coordKey(4, 2))).toBe(true);

    // Monk can heal & bless injured allied P2
    const sup = getSupportTargets(state, p0Monk);
    expect(sup.mode).toBe('heal');
    expect(sup.targets.some((t) => t.uid === p2Ally.uid)).toBe(true);
    state = useSupportAbility(state, p0Monk.uid, p2Ally.uid);
    expect(state.units.find((u) => u.uid === p2Ally.uid)?.blessed).toBe(true);

    // Shared Fog of War vision around P2 unit at (3,2) and P2 tile at (9,9)
    const vis = computeVisibility(state, 0);
    expect(vis[9 * 10 + 9]).toBe(1);

    // Defeating all Team 1 enemies triggers victory even with Team 0 ally still alive
    state = attackUnit(state, p0Paladin.uid, p1Enemy.uid);
    expect(state.status).toBe('victory');
  });

  it('allows Necromancer (21) to Raise Skeleton with cooldown & gold cost', () => {
    const camp = loadBandos();
    let state = createBattleState(camp, makeSandboxMission());
    const added = addTestUnit(state, 21, 0, 4, 4, { hp: 10, maxHp: 10 });
    state = added.state;
    const necro = state.units.find((u) => u.uid === added.uid)!;

    const action = getAvailableSpecialAction(state, necro);
    expect(action?.id).toBe('raise_skeleton');

    const goldBefore = state.gold[0];
    state = executeSpecialAction(state, necro.uid, 4, 5);
    expect(state.gold[0]).toBe(goldBefore - 50);
    const skel = state.units.find((u) => u.defId === 20 && u.x === 4 && u.y === 5);
    expect(skel).toBeDefined();
    expect(skel?.owner).toBe(0);

    // Next turn still on cooldown (2 -> 1), turn after reaches 0
    state = startTurnForPlayer(state, 0);
    expect(getAvailableSpecialAction(state, state.units.find((u) => u.uid === necro.uid)!)).toBeNull();
    state = startTurnForPlayer(state, 0);
    expect(getAvailableSpecialAction(state, state.units.find((u) => u.uid === necro.uid)!)?.id).toBe('raise_skeleton');
  });

  it('allows Portal Mage (7) to conjure a Temp Portal and summon units, while fixedArmy blocks summoning', () => {
    const camp = loadBandos();
    let state = createBattleState(camp, makeSandboxMission());
    const added = addTestUnit(state, 7, 0, 5, 5, { hp: 5, maxHp: 5 });
    state = added.state;
    const mage = state.units.find((u) => u.uid === added.uid)!;

    expect(getAvailableSpecialAction(state, mage)?.id).toBe('temp_portal');
    state = executeSpecialAction(state, mage.uid, 5, 6);
    expect(state.terrain[6 * 10 + 5]).toBe(TERRAIN.TEMP_PORTAL);
    expect(state.owners[6 * 10 + 5]).toBe(0);

    // Summoning at Temp Portal works
    const unitCount = state.units.length;
    state = summonUnitAtPortal(state, 5, 6, state.playerRoster[0]);
    expect(state.units.length).toBe(unitCount + 1);

    // Fog-of-war mission (flags & 1) enables fogEnabled/fogOfWar; Fixed army mission (flags & 2) disables portal summoning
    const waterbirth = camp.missions.find((m) => m.name === 'Waterbirth Raid')!;
    const wbState = createBattleState(camp, waterbirth);
    expect(wbState.fogEnabled).toBe(true);
    expect(wbState.fogOfWar).toBe(true);
    expect(wbState.fixedArmy).toBe(false);

    const eyrie = camp.missions.find((m) => m.name === "Kree'arra's Eyrie")!;
    const fixedState = createBattleState(camp, eyrie);
    expect(fixedState.fixedArmy).toBe(true);
    const pIdx = fixedState.terrain.findIndex((t, i) => t === TERRAIN.PORTAL && fixedState.owners[i] === 0);
    const px = pIdx % fixedState.w;
    const py = Math.floor(pIdx / fixedState.w);
    expect(summonUnitAtPortal(fixedState, px, py, fixedState.playerRoster[0])).toBe(fixedState);
  });

  it('toggles Dwarf Cannon (34 <-> 75) deploy/pack and switches mobility & artillery range', () => {
    const camp = loadBandos();
    let state = createBattleState(camp, makeSandboxMission());
    const cAdded = addTestUnit(state, 34, 0, 2, 2, { hp: 10, maxHp: 10 });
    state = cAdded.state;
    const eAdded = addTestUnit(state, 52, 1, 7, 2, { hp: 5, maxHp: 5 }); // distance 5
    state = eAdded.state;

    let cannon = state.units.find((u) => u.uid === cAdded.uid)!;
    expect(computeWalkingGrid(state, cannon).costs.size).toBeGreaterThan(0);
    expect(getAttackableTargets(state, cannon)).toHaveLength(0);
    expect(getAvailableSpecialAction(state, cannon)?.id).toBe('deploy_cannon');

    // Deploy (34 -> 75)
    state = executeSpecialAction(state, cannon.uid);
    state = startTurnForPlayer(state, 0);
    cannon = state.units.find((u) => u.uid === cAdded.uid)!;
    expect(cannon.defId).toBe(75);
    expect(cannon.maxHp).toBe(20);
    expect(computeWalkingGrid(state, cannon).costs.size).toBe(0); // immobile
    expect(getAttackableTargets(state, cannon).some((t) => t.uid === eAdded.uid)).toBe(true);
    expect(getAvailableSpecialAction(state, cannon)?.id).toBe('pack_cannon');

    // Pack Up (75 -> 34)
    state = executeSpecialAction(state, cannon.uid);
    state = startTurnForPlayer(state, 0);
    cannon = state.units.find((u) => u.uid === cAdded.uid)!;
    expect(cannon.defId).toBe(34);
    expect(computeWalkingGrid(state, cannon).costs.size).toBeGreaterThan(0);
  });

  it('breaches Fortress Walls into Destroyed Walls via Siege/Dragon units', () => {
    const camp = loadBandos();
    let state = createBattleState(camp, makeSandboxMission());
    state.terrain[4 * 10 + 5] = TERRAIN.WALL;
    const ourg = addTestUnit(state, 62, 0, 4, 4, { hp: 55, maxHp: 55 });
    state = ourg.state;

    const unit = state.units.find((u) => u.uid === ourg.uid)!;
    expect(getAvailableSpecialAction(state, unit)?.id).toBe('breach_wall');

    state = selectTile(state, unit.x, unit.y);
    state = selectTile(state, 5, 4);
    expect(state.terrain[4 * 10 + 5]).toBe(TERRAIN.DESTROYED_WALL);
  });

  it('applies Dharok rage, Guthan life drain, Verac armor pierce, Pyrelord splash, and Temple/Stone God Power', () => {
    const camp = loadBandos();
    let state = createBattleState(camp, makeSandboxMission());
    state.terrain[3 * 10 + 3] = TERRAIN.MOUNTAIN;
    state.terrain[0] = TERRAIN.TEMPLE;
    state.terrain[1] = TERRAIN.STANDING_STONE;
    state.owners[0] = 0;
    state.owners[1] = 0;

    // 1. Dharok (83): 20/40 HP vs 20/20 HP deals higher damage due to missing HP ratio
    const d1 = addTestUnit(state, 83, 0, 2, 2, { hp: 20, maxHp: 40 });
    const d2 = addTestUnit(d1.state, 83, 0, 2, 4, { hp: 20, maxHp: 20 });
    const target = addTestUnit(d2.state, 24, 1, 2, 3, { hp: 50, maxHp: 50 });
    state = target.state;
    const injuredPreview = previewCombat(state, state.units.find((u) => u.uid === d1.uid)!, state.units.find((u) => u.uid === target.uid)!);
    const fullRatioPreview = previewCombat(state, state.units.find((u) => u.uid === d2.uid)!, state.units.find((u) => u.uid === target.uid)!);
    expect(injuredPreview.damageToDefender).toBeGreaterThan(fullRatioPreview.damageToDefender);

    // 2. Verac (87): ignores Mountain defense and Obsidian Shield (16)
    const verac = addTestUnit(state, 87, 0, 3, 2, { hp: 30, maxHp: 30 });
    const shielded = addTestUnit(verac.state, 24, 1, 3, 3, { hp: 50, maxHp: 50, trinket: 16 });
    const unshieldedOpen = addTestUnit(shielded.state, 24, 1, 4, 2, { hp: 50, maxHp: 50, trinket: -1 });
    state = unshieldedOpen.state;
    const vUnit = state.units.find((u) => u.uid === verac.uid)!;
    const vMountain = previewCombat(state, vUnit, state.units.find((u) => u.uid === shielded.uid)!);
    const vOpen = previewCombat(state, vUnit, state.units.find((u) => u.uid === unshieldedOpen.uid)!);
    expect(vMountain.terrainDefensePct).toBe(0);
    expect(vMountain.damageToDefender).toBe(vOpen.damageToDefender);

    // 3. Guthan (84): heals 30% of damage dealt after combat
    const guthan = addTestUnit(state, 84, 0, 6, 6, { hp: 25, maxHp: 45 });
    const goblin = addTestUnit(guthan.state, 52, 1, 6, 7, { hp: 5, maxHp: 5 });
    state = attackUnit(goblin.state, guthan.uid, goblin.uid);
    const gAfter = state.units.find((u) => u.uid === guthan.uid)!;
    expect(gAfter.hp).toBeGreaterThan(25);

    // 4. Pyrelord (29): 20% splash damage to enemy adjacent to defender
    const pyre = addTestUnit(state, 29, 0, 7, 7, { hp: 50, maxHp: 50 });
    const mainTarget = addTestUnit(pyre.state, 24, 1, 7, 8, { hp: 50, maxHp: 50 });
    const adjTarget = addTestUnit(mainTarget.state, 24, 1, 8, 8, { hp: 50, maxHp: 50 });
    state = attackUnit(adjTarget.state, pyre.uid, mainTarget.uid);
    expect(state.units.find((u) => u.uid === adjTarget.uid)!.hp).toBeLessThan(50);

    // 5. Temple + Standing Stone grant +6 God Power each (+12 total) at start of Player 0 turn
    const gpBefore = state.godPower;
    state = startTurnForPlayer(state, 0);
    expect(state.godPower).toBe(Math.min(100, gpBefore + 12));
  });

  it('computes Fog of War vision with Tower/Mountain elevation bonus and supports Undo Move', () => {
    const camp = loadBandos();
    let state = createBattleState(camp, makeSandboxMission());
    state.terrain[5 * 10 + 5] = TERRAIN.TOWER;
    const added = addTestUnit(state, 52, 0, 5, 5, { hp: 5, maxHp: 5 }); // Goblin vision=5, +2 on tower = 7
    const enemy = addTestUnit(added.state, 52, 1, 5, 7, { hp: 5, maxHp: 5 }); // keeps battle in 'playing'
    state = enemy.state;

    const vis = computeVisibility(state, 0);
    expect(vis[5 * 10 + 5]).toBe(1);
    // Manhattan distance 7 from (5,5) -> (5, 9) distance 4 visible, (9, 9) distance 8 shrouded
    expect(vis[9 * 10 + 5]).toBe(1);
    expect(vis[9 * 10 + 9]).toBe(0);

    // Undo Move restores unit position and clears after combat/endTurn
    state = moveUnit(state, added.uid, 5, 6);
    expect(state.units.find((u) => u.uid === added.uid)?.x).toBe(5);
    expect(state.units.find((u) => u.uid === added.uid)?.y).toBe(6);
    expect(state.lastAction?.type).toBe('move');

    state = undoLastMove(state);
    expect(state.units.find((u) => u.uid === added.uid)?.x).toBe(5);
    expect(state.units.find((u) => u.uid === added.uid)?.y).toBe(5);
    expect(state.units.find((u) => u.uid === added.uid)?.moved).toBe(false);
    expect(state.undoSnapshot).toBeNull();

    // Attacking after a move clears undoSnapshot so combat cannot be undone
    state = moveUnit(state, added.uid, 5, 6);
    expect(state.undoSnapshot).not.toBeNull();
    state = attackUnit(state, added.uid, enemy.uid);
    expect(state.undoSnapshot).toBeNull();
    expect(undoLastMove(state)).toBe(state);

    // Move then End Turn clears undoSnapshot
    const runner = addTestUnit(state, 52, 0, 2, 2, { hp: 5, maxHp: 5 });
    const foe2 = addTestUnit(runner.state, 52, 1, 9, 9, { hp: 5, maxHp: 5 });
    state = moveUnit(foe2.state, runner.uid, 2, 3);
    state = endPlayerTurn(state);
    expect(state.undoSnapshot).toBeNull();
    expect(undoLastMove(state)).toBe(state);
  });
});
