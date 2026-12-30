import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData, MissionDef } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { endPlayerTurn, executeAiTurnActions, TACTICAL_WEIGHTS } from '../ai';
import {
  applySummonRankUp, areAllies, attackUnit, computeVisibility, computeWalkingGrid,
  coordKey, createBattleState, executeSpecialAction, getAttackableTargets,
  getAvailableSpecialAction, getAvailableSpecialActions, getSupportTargets,
  isTileSmoked, moveUnit, previewCombat, selectTile, startTurnForPlayer,
  summonUnitAtPortal, willSummonRankUp,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;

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

function makeSandbox(overrides?: Partial<BattleState>): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [0, 8, 16, 32, 58, 59, 62]);
  return {
    ...base,
    w: 14, h: 14,
    terrain: new Array<number>(196).fill(TERRAIN.OPEN),
    owners: new Array<number>(196).fill(-1),
    mods: [], captureHp: {}, bones: [], smokeTiles: {},
    gold: [500, 500, 500, 500], units: [], nextUid: 10, turn: 1,
    activePlayer: 0, numPlayers: 2, teams: [0, 1], objective: { kind: 'eliminate_all' },
    ...overrides,
  };
}

function mkUnit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('Unit Abilities, Passives, Special Actions & Allied Teams', () => {
  it('supports true multi-faction allied teams [0, 1, 0] for combat, pass-through, support, vision & victory', () => {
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
    let state = createBattleState(BANDOS, mission);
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

    // Authentic AoG: Monk is passive-only (heals adjacent allies at turn start, no active cast on click)
    const sup = getSupportTargets(state, p0Monk);
    expect(sup.mode).toBeNull();
    expect(sup.targets).toHaveLength(0);
    const adjState = {
      ...state,
      units: state.units.map((u) => (u.uid === p0Monk.uid ? { ...u, x: 3, y: 3 } : u.uid === p2Ally.uid ? { ...u, hp: 6 } : u)),
    };
    const afterStart = startTurnForPlayer(adjState, 0);
    expect(afterStart.units.find((u) => u.uid === p2Ally.uid)!.hp).toBe(9);

    // Shared Fog of War vision around P2 unit at (3,2) and P2 tile at (9,9)
    const vis = computeVisibility(state, 0);
    expect(vis[9 * 10 + 9]).toBe(1);

    // Defeating all Team 1 enemies triggers victory even with Team 0 ally still alive
    state = attackUnit(state, p0Paladin.uid, p1Enemy.uid);
    expect(state.status).toBe('victory');
  });

  it('keeps Necromancer (21) passive-only (no active Raise Skeleton or War Curse) so moving finishes its turn', () => {
    let state = createBattleState(BANDOS, makeSandboxMission());
    const added = addTestUnit(state, 21, 0, 4, 4, { hp: 10, maxHp: 10 });
    state = added.state;
    const necro = state.units.find((u) => u.uid === added.uid)!;

    expect(getAvailableSpecialAction(state, necro)).toBeNull();
    state = moveUnit(state, necro.uid, 4, 5);
    expect(state.units.find((u) => u.uid === necro.uid)!.acted).toBe(true);
  });

  it('allows Portal Mage (7) to conjure a Temp Portal and summon units, while fixedArmy blocks summoning', () => {
    let state = createBattleState(BANDOS, makeSandboxMission());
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
    const slugMire = BANDOS.missions.find((m) => m.name === "The Slug-Lord's Mire")!;
    const wbState = createBattleState(BANDOS, slugMire);
    expect(wbState.fogEnabled).toBe(true);
    expect(wbState.fogOfWar).toBe(true);
    expect(wbState.fixedArmy).toBe(false);

    const eyrie = { ...BANDOS.missions.find((m) => m.name === "Kree'arra's Eyrie")!, flags: 2 };
    const fixedState = createBattleState(BANDOS, eyrie);
    expect(fixedState.fixedArmy).toBe(true);
    const pIdx = fixedState.terrain.findIndex((t, i) => t === TERRAIN.PORTAL && fixedState.owners[i] === 0);
    const px = pIdx % fixedState.w;
    const py = Math.floor(pIdx / fixedState.w);
    expect(summonUnitAtPortal(fixedState, px, py, fixedState.playerRoster[0])).toBe(fixedState);
  });

  it('toggles Dwarf Cannon (34 <-> 75) deploy/pack and switches mobility & artillery range', () => {
    let state = createBattleState(BANDOS, makeSandboxMission());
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
    let state = createBattleState(BANDOS, makeSandboxMission());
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
    let state = createBattleState(BANDOS, makeSandboxMission());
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

  it('implements Ogre Shaman Smoke Cloud, Cyclops Paralyzing Gaze, and Ourg Mountain Flattening', () => {
    let state = makeSandbox();
    state.terrain[5 * 14 + 5] = TERRAIN.MOUNTAIN;
    state.units = [
      mkUnit(1, UNIT_ID.OURG, 0, 5, 4, 55),
      mkUnit(2, UNIT_ID.OGRE_SHAMAN, 0, 2, 2, 20),
      mkUnit(3, UNIT_ID.CYCLOPS, 0, 8, 8, 40),
      mkUnit(4, UNIT_ID.SARADOMIN_RANGER, 1, 2, 5, 20),
      mkUnit(5, UNIT_ID.PALADIN, 1, 2, 3, 10),
      mkUnit(6, UNIT_ID.GOBLIN, 1, 9, 8, 5),
    ];

    state = moveUnit(state, 1, 5, 5);
    expect(state.terrain[5 * 14 + 5]).toBe(TERRAIN.OPEN);

    const shamanActs = getAvailableSpecialActions(state, state.units.find((u) => u.uid === 2)!);
    expect(shamanActs.some((a) => a.id === 'smoke_cloud')).toBe(true);
    state = executeSpecialAction(state, 2, 2, 2);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    expect(getAttackableTargets(state, state.units.find((u) => u.uid === 4)!).some((t) => t.uid === 2)).toBe(false);
    expect(getAttackableTargets(state, state.units.find((u) => u.uid === 5)!).some((t) => t.uid === 2)).toBe(true);

    state = startTurnForPlayer(state, 1);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    state = startTurnForPlayer(state, 0);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    state = startTurnForPlayer(state, 1);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    state = startTurnForPlayer(state, 0);
    expect(isTileSmoked(state, 2, 2)).toBe(false);

    state = executeSpecialAction(state, 3);
    expect(state.units.find((u) => u.uid === 6)?.entangledTurns).toBe(1);
    expect(state.units.find((u) => u.uid === 3)?.abilityCooldown).toBe(2);
  });

  it('fixes Dwarf Cannon, Mummy, Necromancer bones, Priest, Songstress, Jade Vine, Shadow Cloak, Sea Slug, Elemental, Dragonfire, skipped ranks & AI priority', () => {
    expect(getUnitDef(UNIT_ID.DWARF_CANNON_DEPLOYED).role).toBe(ROLES.RANGED);
    expect(getUnitDef(UNIT_ID.JADE_VINE)).toMatchObject({ role: ROLES.SUPPORT, minRange: 1, maxRange: 2, abilityName: 'Root Snare' });
    expect(getUnitDef(UNIT_ID.SHADOW_CREATURE).abilityName).toBe('Shadow Cloak');
    expect(getUnitDef(UNIT_ID.SEA_SLUG).abilityName).toBe('Brainwash');
    expect(getUnitDef(UNIT_ID.ELEMENTAL_OF_ELIDINIS).abilityName).toBe('Tidal Grace');
    expect(getUnitDef(66).abilityName).toBe('Desert Swarm');

    let s = makeSandbox({
      w: 12, h: 12,
      terrain: Object.assign(new Array<number>(144).fill(TERRAIN.OPEN), {
        [6 * 12 + 6]: TERRAIN.MOUNTAIN,
        [10 * 12 + 10]: TERRAIN.RIVER,
        [1 * 12 + 1]: TERRAIN.TOWER,
      }),
      units: [
        mkUnit(1, UNIT_ID.DWARF_CANNON, 0, 2, 2, 12, { maxHp: 12 }),
        mkUnit(2, UNIT_ID.MUMMY, 0, 4, 4, 35),
        mkUnit(3, UNIT_ID.NECROMANCER, 0, 6, 5, 10),
        mkUnit(4, UNIT_ID.PRIEST, 0, 8, 2, 20),
        mkUnit(5, UNIT_ID.PALADIN, 0, 9, 2, 6, { maxHp: 10, cursed: true, poisoned: true }),
        mkUnit(6, UNIT_ID.ELF_SONGSTRESS, 0, 9, 3, 20),
        mkUnit(7, UNIT_ID.ELEMENTAL_OF_ELIDINIS, 0, 10, 10, 40, { maxHp: 45 }),
        mkUnit(8, UNIT_ID.JADE_VINE, 0, 3, 5, 5),
        mkUnit(9, UNIT_ID.SEA_SLUG, 0, 5, 5, 10),
        mkUnit(10, UNIT_ID.RED_DRAGON, 0, 1, 2, 40),
        mkUnit(11, UNIT_ID.SHADOW_CREATURE, 0, 1, 0, 25),
        mkUnit(20, UNIT_ID.ORK, 1, 3, 6, 30),
        mkUnit(21, UNIT_ID.GOBLIN, 1, 5, 6, 4),
        mkUnit(22, UNIT_ID.PALADIN, 1, 1, 1, 10),
        mkUnit(23, UNIT_ID.GOBLIN, 1, 4, 5, 4, { flags: UNIT_FLAGS.OBJECTIVE }), // Boss <=4 HP immune to Brainwash!
      ],
      bones: [{ x: 6, y: 6 }],
    });

    s = executeSpecialAction(s, 1);
    expect(s.units.find((u) => u.uid === 1)?.maxHp).toBe(22);
    expect(previewCombat(s, s.units.find((u) => u.uid === 10)!, s.units.find((u) => u.uid === 22)!).terrainDefensePct).toBe(0);
    expect(previewCombat(s, s.units.find((u) => u.uid === 11)!, s.units.find((u) => u.uid === 22)!).terrainDefensePct).toBe(17);

    s = attackUnit(s, 8, 20);
    expect(s.units.find((u) => u.uid === 20)?.entangledTurns).toBe(1);
    s = attackUnit(s, 9, 21);
    expect(s.units.find((u) => u.uid === 21)?.owner).toBe(0);
    const sBossTest = attackUnit({ ...s, units: s.units.map((u) => (u.uid === 9 ? { ...u, acted: false } : u)) }, 9, 23);
    expect(sBossTest.units.find((u) => u.uid === 23)?.owner).toBe(1);

    s = startTurnForPlayer(s, 0);
    expect(s.units.find((u) => u.uid === 2)?.hp).toBe(34);
    expect(s.units.some((u) => u.defId === UNIT_ID.SKELETON)).toBe(false);
    expect(s.units.find((u) => u.uid === 5)).toMatchObject({ hp: 8, cursed: false, poisoned: false, blessed: true });
    expect(s.units.find((u) => u.uid === 7)?.hp).toBe(43);

    const skipped = { factionRanks: { 0: { 1: 3 } }, playerRoster: [19, 23, 24] };
    expect(willSummonRankUp(skipped, 0, 23)).toBe(true);
    expect(applySummonRankUp(skipped.factionRanks, 0, 23, skipped.playerRoster).rankedUpTo).toBe(4);

    // Support/passive Monk acts cleanly before Melee attacks without fake active spells
    const supOrder: number[] = [];
    const aiState = makeSandbox({
      w: 12, h: 12,
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 4, 4, 8, { maxHp: 10 }),
        mkUnit(2, UNIT_ID.MONK, 0, 3, 4, 10),
        mkUnit(3, UNIT_ID.GOBLIN, 1, 5, 4, 5),
      ],
    });
    executeAiTurnActions(aiState, 0, TACTICAL_WEIGHTS, (step) => {
      if (step.lastAction?.type === 'attack') supOrder.push(2);
    });
    expect(supOrder).toEqual([2]);
    expect(endPlayerTurn(s, TACTICAL_WEIGHTS).turn).toBe(3);
  });
});
