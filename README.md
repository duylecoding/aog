# Armies of Gielinor — Modern TypeScript Rewrite + Wrath of Bandos

A clean, modern **TypeScript + React + HTML5 Canvas2D** rewrite of *Armies of Gielinor* that preserves **all 3 classic campaigns (60 official levels)** extracted directly from your local FunOrb archive alongside the new **Wrath of Bandos** campaign (**17 new strategic levels** = **77 total playable missions**).

## Features
- **All 4 Campaigns Included**:
  - **Zamorak Returns** (17 classic missions)
  - **Saradomin Strikes** (21 classic missions)
  - **Guthix Awakens** (22 classic missions)
  - **Wrath of Bandos** (17 new RuneScape boss & tactical missions led by General Graardor)
- **Full-Window Resizable UI**: Native fluid layout and `ResizeObserver`-backed Canvas2D isometric battlefield from compact windows to 4K — zero `640×480` black bars.
- **Tactical Engine**: Exact Dijkstra walking grids centered on the selected unit, terrain defense & movement tables (`gm.h` / `ri.c`), live combat damage & counter-attack previews, portal summoning, support healing/cursing, God Powers, smart tactical AI, Skirmish mode, and automatic save/resume.
- **Tiny Footprint**: ~93 KB gzipped production bundle with zero Electron/Java runtime bloat.

## Quick Start

Double-click **`Play_Armies_of_Gielinor.bat`** or run:

```bash
npm install
npm run extract      # extracts all 60 official missions + authentic images from your local JAR + builds Wrath of Bandos
npm run train        # zero-quota local Evolutionary Strategy self-play AI trainer -> src/engine/ai-weights.json
npm run eval-levels  # zero-quota local level quality grader (Master vs Tactical vs Naive bots across all 77 missions)
npm run dev          # launch dev server
npm test             # run Vitest unit & component tests
npm run build        # typecheck + build production bundle into dist/
```

## Architecture
- `tools/` — Pure-Node JS5 & `AOGv2` binary extractor (`extract-assets.js`), Bandos campaign definitions, and local AI trainer / level grader (`tools/sim/`)
- `src/domain/` — Official 89-unit stat table (`units.ts`), 16 terrain tables (`terrain.ts`), 135 trinkets/spells (`trinkets.ts`), gods, heraldry, constants, and types
- `src/features/battle/engine/` — Pure deterministic game engine (`grid.ts`, `combat.ts`, `combat-effects.ts`, `actions.ts`, `abilities.ts`, `equipment.ts`, `capture.ts`, `ranks.ts`, `objectives.ts`, `fog.ts`, `turn-effects.ts`)
- `src/features/battle/ai/` — Tactical AI (`ai.ts`, `scoring.ts`, `specials.ts`, `weights.json`)
- `src/features/battle/renderer/` — 60fps Canvas2D isometric projector, terrain tiles, unit tokens, and tactical overlays
- `src/features/` — Modular React UI slices (`battle/`, `campaign/`, `skirmish/`, `army/`, `codex/`, `menu/`, `options/`) with semantic CSS tokens (`src/shared/styles/tokens.css`) and CSS Modules
- `src/shared/` — Asset/sprite cache, synthesized RS2 SFX + medieval music engine, and localStorage persistence
- `src/__tests__/` — Vitest + Testing Library unit, engine, campaign-integrity, and interactive UI tests
