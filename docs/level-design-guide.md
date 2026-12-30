# Armies of Gielinor — Level Design Playbook

A permanent design reference for creating and tuning campaign levels in this codebase. Built from forensic analysis of the official FunOrb campaigns (*Saradomin Strikes*, *Zamorak's Fury*, *Guthix's Balance*) and lessons learned rebuilding *Wrath of Bandos*.

---

## 1. Core Philosophy: Strategy Over Stat-Checks

A level is **boring** if it is just a small map where two armies slam into each other or a pure money/unit check. A level is **memorable** when the map forces a **tactical decision** that raw gold alone cannot solve:

- **Start with a Story & God Identity:** Every mission begins with a battle plot (beginning → mid-battle twist → climax) rooted in the faction's God. Bandos = savage warbands, brutes, strength & conquest; Saradomin = disciplined phalanxes, healers, knights, desperate holds; Zamorak = necromancy, betrayal, demons, chaos; Guthix = forest ambushes, druids, cannons, nature's balance.
- **Break Symmetry on Purpose (Map & Army):** Never default to flat, square `10v10` symmetric brawls (`150v150`). The most memorable AoG levels deliberately take something away from you — wounded survivors, no starting portal, a tiny commando squad vs. a massive `GUARD` fortress, a fragile VIP escort, or a walled chokepoint — and hand you one sharp tactical lever to crack it.
- **Carve Non-Square Map Silhouettes:** Maps don't have to be square (`w !== h` is valid!), and even inside a square grid you should carve away **25%–50%** of the rectangle using Deep Sea coastlines, towering Mountain massifs, diagonal canyons, L-shaped peninsulas, or crescent islands so the playable battlefield has an unmistakable, asymmetric silhouette.
- **Don't Water Down Puzzles Just So a Blind AI Beats Them:** A generic heuristic AI *losing* an asymmetric puzzle is a **good** sign — as long as the puzzle is provably solvable by a clever human who uses its intended lever (retreat & heal, smoke-cloud push, anti-air killbox, mountain boulder flank, Sea Slug steal, or corridor strike).
- **Earn Your Army (Progression Over Freebies):** On portal-enabled maps, never hand the player a full 8–12 unit endgame army (free Rank 4–5 bosses/elites) on Turn 1 — if you start with 5 heavy units, by the time they die you can already afford more and never feel like you earned them. Start lean: **1–2 Barbarians** (like *Peddewa*, *Hallowvale*, *Zaros Temple*) or **2–5 thematic spotlight units** so the player must expand, climb Ranks `1 → 5`, and *earn* their heavy hitters. Reserve larger starting squads strictly for no-portal commando/rescue missions.
- **Intentional Placement (No "Portal Vomit"):** Never dump a square blob of units right in front of the player's portal. Place units with battlefield intent: Barbarians at road forks toward neutral towers, wounded scouts holding a forward ridge or choke (*The Cost of War* / *Hold The Line*), and spotlight units staged at real landmarks (e.g., Cannons on a firing bluff, Mogres at a landing shoal).
- **Make It Solvable Through Smart Play:** Every level must be beatable with the units and equipment actually unlocked by that point in the campaign — never rely on unowned trinkets or luck.
- **Earn the Victory Through Territory & Timing:** Resources on the map (Villages `+25`, Portals `+50`, Watchtowers/Temples `+75`) should be proportional to what the player actually needs to win. If you can ignore every structure and rush the boss on Turn 2, the level's economy and boss protection failed.
- **Competition Over Land (The Tower Race):** Start armies far enough apart that opening turns create a real tug-of-war: push your Barbarians forward to contest neutral structures, or divert combat units to escort/intercept enemy capturers?

---

## 2. Authentic AoG Mechanics That Create Memorable Levels

Official campaigns get massive variety out of a small set of map-data primitives. Combine 2–3 of these per mission instead of building generic skirmishes:

| Mechanic | Data Encoding | Classic Examples | Why It's Fun |
|---|---|---|---|
| **Pre-Placed Battlefield Bones** | `map.mods` with `mf & 8` (`MOD_FLAGS.BONES`) | *Army of Darkness* (114 bones), *Bones* (63), *The Cost of War* (52), *Hold The Line* (12) | Creates an instant race between **Monks** (Bury for `+1 Max HP`) and **Necromancers / Zemouregal** (Reanimate Skeletons). |
| **Wounded Survivors** | `unit.str < def.maxStr` (`max: 0`) | *The Cost of War* (8 Paladins at `3–8/10 HP`), *Hold The Line* (Obsido `14/20`, Constantius `15/20`) | Turns Turn 1 into a triage puzzle: retreat wounded troops to healers (Monks/Priests) instead of blind-charging. |
| **Stationary `GUARD` Garrisons** | `unit.mf & 8` (`UNIT_FLAGS.GUARD`) | *Deus Ex* (6 Rangers), *Peddewa* (8 fortress Rangers/Mages), *Flight* (Polyphemus + 8 ambushers), *Arcanists* (inner Druids & Ent) | Guards hold walls, passes, and ambushes without swarming the player on Turn 1 — lets you build real sieges and kill-zones you peel apart layer by layer. |
| **Dual Win Conditions (Boss OR Objective Structure)** | `objective: defeat_boss` + `map.mods` `mf & 1` on a capturable structure | *Flight* (Kill Pazuzu **or** capture Highground), *The Conquest of Hallowvale* (Kill Efaritay **or** capture Efaritay's Perch) | Rewards both aggressive assassination runs and disciplined capture/escort routes. |
| **VIP Protection / Focal Boss** | `unit.mf & 1` (`UNIT_FLAGS.OBJECTIVE`) on P0 or Enemy | *Deus Ex* (Zilyana vs Zebub), *Flight* (7 HP Litara), *Hold The Line* (Obsido & Constantius), *Brothers - Bridge the Lum* (6 Barrows Brothers) | Enemy VIP bosses must be the focal point protected by guards/terrain (never suiciding Turn 1). Allied VIPs create tense escort and shielding decisions. |
| **Multi-Faction 3-to-5-Way Wars** | `numPlayers >= 3`, distinct `teams` | *Slaughter of the Druids* (3-way), *Zaros Temple* (5-way God War), *God Wars: Seat of War* | Rivals bleed each other out (*Ent vs Pyrelord*) while you time when to strike or snipe the center objective. |
| **Signature Ability & Equipment Puzzles** | Curated starting roster + `trinket` unlock | Undeployed Dwarf Cannons (reposition → deploy), Sea Slug Brainwash race, Cyclops Paralyze choke, Goblin High Priest Confuse vs high-def terrain, Flying raids over mountains/water | Teaches and spotlights a unit's identity rather than treating all units as generic HP sticks. |
| **Optional Neutral Guardians** | `unit.mf & 32` (`UNIT_FLAGS.GUARDIAN`) | *God Wars: Seat of War* (3 optional lair bosses) | Lair-only optional bosses that never block victory, but reward bold detours with `+250 Gold` + Army-Wide Blessing (`+20% DMG`, `+3 HP` heal). Forces a rich risk/reward detour decision. |
| **Flying Harassment & Anti-Air Checks** | Fast Flyers (`Saradomin Owl`, `Glider Gnome`, `Aviansie`) patrolling neutral structures | *The Conquest of Hallowvale* (3 roving Owls) | Punishes greedy unescorted Barbarians and forces combined-arms anti-air escorts (`Rangers` / `Mages` / `Hobgoblins`) during opening land-grabs. |

---

## 3. Map Architecture & Portal Design Rules

1. **Every Portal Must Have a Purpose:** Never scatter decorative portals "just for fun." Every portal should be either:
   - A faction's **Home Portal** (1 per god in multi-way wars),
   - A **Contested Neutral Portal** placed in no-man's-land to fight over, or
   - A **Forward Siege Portal** earned only after cracking an outer defense.
2. **Organic, Non-Square Geography:** Never ship a boxy rectangle with a straight river down the middle. Use **non-square dimensions** (`34×22`, `24×34`, `36×24`) or **carve away big corners/halves** with Deep Sea (`~`/`W`) and impassable Mountain ranges (`^`) to form:
   - **L-shaped coastal cliffs & curved peninsulas**
   - **Diagonal mountain canyons & winding switchbacks**
   - **Crescent archipelagos / jagged fjords**
   - **Walled citadels with asymmetric flanks** (e.g. a main bridge killbox + a destructible mountain/Boulder-Smash backdoor)
   Avoid flat grids, mirrored left/right halves, or random tile noise.
3. **Progressive Defensive Layers (*Conquest of Hallowvale* Pattern):** Large 4★–5★ siege maps shine when structured into 3 zones:
   - **Zone 1 — Opening Land Grab:** Give the player 1–2 Barbarians and nearby neutral Villages/Towers contested by enemy forward scouts (Owls, Wolves, Werewolves, skirmishers).
   - **Zone 2 — Mid-Map Chokepoint / Attrition:** Bridges, passes, or watchtowers held by mixed-arms patrols and support units.
   - **Zone 3 — Inner Citadel / Climax:** `GUARD`-flagged ranged/mage walls backing the Boss and/or Objective Structure.
4. **Honest Enemy Economy & Rank-Up:**
   - Enemies follow the exact same **Gold (`+25` base, `+25` Village, `+50` Portal, `+75` Tower/Temple, halved when contested)** and **Rank 1 → 5** summoning rules as the player.
   - **Always include Level 1 units** in every summoning enemy faction's roster (`units`), or leave `units: []` if the faction is intentionally non-summoning (fixed garrison).
   - Watch starting enemy income! Starting an enemy at `+300/t`+ lets our Rank-Up AI hit Rank 5 (Pyrelords / Black Demons / Ents) by Turn 5. For 1★–3★ maps, start outer structures **neutral** so both sides race for income rather than handing the AI an insurmountable Turn-1 flood.

---

## 4. Difficulty Curve & Pacing Targets

| Difficulty | Map Scale | Design Focus | Expected Pacing |
|---|---|---|---|
| **1★** | Medium–Large (`20–30`) | Teaches 1 core mechanic (combat triangle, healing wounded units, burying bones, first portal capture). Enemy has `GUARD` units or low starting income. | 4–12 turns (`goldTurnTarget` 2–10) |
| **2★** | Medium (`20–26`) | Introduces neutral tower races, ranged/flying counters, or a single signature ability puzzle (e.g., Sea Slug, Hobgoblin Anti-Air). | 10–16 turns |
| **3★** | Medium–Large (`24–30`) | Full combined-arms tug-of-war, choke-point bridges, bonefields (*Army of Darkness*), or tight VIP escort. | 14–22 turns |
| **4★** | Large (`26–34`) | Asymmetric sieges (*Hold The Line*, *Arcanists*, *Conquest of Hallowvale*) or 3-way wars (*Slaughter of the Druids*) with real risk of losing a VIP or getting flanked. | 18–30 turns |
| **5★** | Large (`30–38`) | Grand set-pieces: 5-way God Wars (*Zaros Temple*), desperate economy-from-scratch fortress sieges (*Peddewa*), multi-VIP pushes (*Bridge the Lum*), or precision race-against-time (*Flight*). | 14–30+ turns |

---

## 5. Checklist Before Shipping Any New or Edited Level

1. **Story & Hook Check:** Can you summarize the mission's plot AND its specific winning tactical edge in two sentences?
2. **Unlock Sanity:** Does the player have every unit/equipment needed to solve the puzzle using only rewards earned from prerequisite missions?
3. **Portal & Structure Audit:** Is every portal meaningfully contested or purposeful? Are enemy-owned starting structures balanced against authentic `25/50/75` income + Rank 1→5 AI?
4. **No Accidental Auto-Wins / Locks:**
   - Objective matches `resolveMissionObjective` (`defeat_boss`, `capture_portal`, `capture_structures`, `dominate`, `eliminate_all`).
   - Bosses & VIPs have `UNIT_FLAGS.OBJECTIVE` (`1`), fortress garrisons have `UNIT_FLAGS.GUARD` (`8`), pre-placed corpses use `MOD_FLAGS.BONES` (`8`), optional lair bosses use `UNIT_FLAGS.GUARDIAN` (`32`).
   - Enemy factions with portals have at least one Lv 1 unit in their roster.
5. **0-Token Verification (`audit-invariants.ts` + `observe-match.ts` + `level-forge.ts`):**
   - Run `tools/sim/audit-invariants.ts` to guarantee zero broken portals, zero Turn-1 auto-wins, valid skip-unlock rosters, and clean turn transitions.
   - Run `tools/sim/observe-match.ts` to watch *how* and *why* the CPU AI struggles — distinguish real bugs (e.g. missing capturers, unwinnable income floods) from **good puzzle friction** (e.g. AI failing to screen Rangers against Unicorns or failing to retreat wounded survivors).
   - Use `tools/sim/level-forge.ts` for economy/matchup tug-of-war signal on skirmish maps — **never** flatten an asymmetric puzzle into a generic `10v10` mirror match just to chase an AI win rate.
6. **Live Visual & Feel Check:** Spawn a cheap `flash` browser playtest (or eyeball in `npm.cmd run dev`) to verify unit placement, terrain readability, capture beacons, and opening 2–3 turns feel crisp.
