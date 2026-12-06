import { GOD_ID } from '@/domain/constants';
import { THEMES } from '@/domain/terrain';

export type MusicMode = 'menu' | 'battle' | 'plains' | 'swamp' | 'burnt' | 'desert' | 'ice' | 'bandos';

export interface BarDef {
  bass: number;
  chord: number[];
  arp: number[];
  melody: (number | null)[]; // 8 eighth-notes per bar
}

export interface MusicThemeScore {
  id: Exclude<MusicMode, 'battle'>;
  title: string;
  eighthMs: number;
  leadWave: OscillatorType;
  leadCutoff: number;
  leadOctaveShift: number;
  stringGain: number;
  arpGain: number;
  arpMode: 'harp' | 'bell' | 'oud' | 'march';
  drumBeats: number[];
  drumGain: number;
  breatheMelody?: boolean;
  bars: BarDef[];
}

export const MUSIC_THEMES: Record<Exclude<MusicMode, 'battle'>, MusicThemeScore> = {
  // 1. Title & Overworld: Noble D Dorian harp + warm hall strings (85 BPM)
  menu: {
    id: 'menu',
    title: 'Hall of Gielinor',
    eighthMs: 355,
    leadWave: 'triangle',
    leadCutoff: 1150,
    leadOctaveShift: 0,
    stringGain: 0.038,
    arpGain: 0.068,
    arpMode: 'harp',
    drumBeats: [],
    drumGain: 0,
    breatheMelody: true,
    bars: [
      { bass: 38, chord: [50, 57, 62, 65], arp: [50, 57, 62, 65, 69, 65, 62, 57], melody: [69, null, 72, 74, 72, null, 69, null] },
      { bass: 36, chord: [48, 55, 60, 64], arp: [48, 55, 60, 64, 67, 64, 60, 55], melody: [67, null, 69, 67, 64, null, null, null] },
      { bass: 46, chord: [46, 53, 58, 62], arp: [46, 53, 58, 62, 65, 62, 58, 53], melody: [65, null, 69, 70, 69, null, 65, null] },
      { bass: 45, chord: [45, 52, 57, 61], arp: [45, 52, 57, 61, 64, 61, 57, 52], melody: [64, null, null, 67, 69, null, 64, null] },
      { bass: 38, chord: [50, 57, 62, 65], arp: [50, 57, 62, 65, 69, 65, 62, 57], melody: [74, null, 76, 77, 76, 74, 72, null] },
      { bass: 41, chord: [53, 57, 60, 65], arp: [53, 57, 60, 65, 69, 65, 60, 57], melody: [72, null, 74, 72, 69, null, 65, null] },
      { bass: 43, chord: [43, 50, 55, 58], arp: [43, 50, 55, 58, 62, 58, 55, 50], melody: [67, null, 69, 70, 69, 67, 65, null] },
      { bass: 45, chord: [45, 52, 57, 64], arp: [45, 52, 57, 61, 64, 69, 64, 57], melody: [69, null, 67, 64, 62, null, null, null] },
    ],
  },

  // 2. Grasslands / Saradomin: Heroic G Major / E Dorian brass march (118 BPM)
  plains: {
    id: 'plains',
    title: 'March of Misthalin',
    eighthMs: 254,
    leadWave: 'sawtooth',
    leadCutoff: 1550,
    leadOctaveShift: -12,
    stringGain: 0.044,
    arpGain: 0.064,
    arpMode: 'march',
    drumBeats: [0, 3, 4, 6],
    drumGain: 0.13,
    bars: [
      { bass: 43, chord: [55, 59, 62, 67], arp: [55, 62, 67, 62, 59, 62, 67, 71], melody: [74, null, 74, 76, 79, null, 78, 76] }, // G
      { bass: 40, chord: [52, 55, 59, 64], arp: [52, 59, 64, 59, 55, 59, 64, 67], melody: [74, null, 71, null, 72, 74, 71, null] }, // Em
      { bass: 36, chord: [48, 55, 60, 64], arp: [48, 55, 60, 64, 67, 64, 60, 55], melody: [72, null, 74, 76, 74, null, 72, 71] }, // C
      { bass: 38, chord: [50, 54, 57, 62], arp: [50, 57, 62, 66, 69, 66, 62, 57], melody: [69, null, null, 71, 74, null, 71, null] }, // D
      { bass: 43, chord: [55, 59, 62, 67], arp: [55, 62, 67, 71, 74, 71, 67, 62], melody: [79, null, 78, 79, 81, null, 79, 76] }, // G soaring
      { bass: 41, chord: [53, 57, 60, 65], arp: [53, 60, 65, 60, 57, 60, 65, 69], melody: [77, null, 76, 74, 72, null, 74, null] }, // F (Mixolydian lift)
      { bass: 36, chord: [48, 55, 60, 64], arp: [48, 55, 60, 64, 67, 64, 60, 55], melody: [76, 74, 72, null, 71, null, 72, 74] }, // C
      { bass: 38, chord: [50, 54, 57, 62], arp: [50, 57, 62, 66, 62, 57, 54, 57], melody: [74, null, 71, 69, 67, null, null, null] }, // D -> G
    ],
  },

  // 3. Swamp / Morytania / Barrows: Eerie C# Harmonic Minor creeping dirge (90 BPM)
  swamp: {
    id: 'swamp',
    title: 'Mists of Morytania',
    eighthMs: 332,
    leadWave: 'triangle',
    leadCutoff: 920,
    leadOctaveShift: 0,
    stringGain: 0.042,
    arpGain: 0.056,
    arpMode: 'harp',
    drumBeats: [0, 5],
    drumGain: 0.11,
    bars: [
      { bass: 37, chord: [49, 52, 56, 61], arp: [49, 56, 61, 56, 52, 56, 60, 56], melody: [68, null, 69, null, 68, 64, 61, null] }, // C#m
      { bass: 36, chord: [48, 52, 56, 60], arp: [48, 56, 60, 56, 52, 56, 60, 56], melody: [64, null, null, 68, 69, null, 68, null] }, // G#7/C
      { bass: 42, chord: [54, 57, 61, 66], arp: [54, 61, 66, 61, 57, 61, 64, 61], melody: [69, null, 71, 69, 68, null, 66, null] }, // F#m
      { bass: 44, chord: [44, 51, 56, 60], arp: [44, 51, 56, 60, 63, 60, 56, 51], melody: [68, null, 66, 64, 63, null, null, null] }, // G#7
      { bass: 45, chord: [45, 52, 57, 61], arp: [45, 52, 57, 61, 64, 61, 57, 52], melody: [73, null, 71, 69, 68, null, 64, null] }, // A
      { bass: 42, chord: [54, 57, 61, 66], arp: [54, 57, 61, 66, 61, 57, 54, 57], melody: [66, null, 68, 69, 68, 66, 64, null] }, // F#m
      { bass: 38, chord: [50, 54, 57, 62], arp: [50, 54, 57, 62, 57, 54, 50, 54], melody: [62, null, 64, null, 66, null, 64, null] }, // D (Neapolitan!)
      { bass: 44, chord: [44, 51, 56, 60], arp: [44, 51, 56, 60, 56, 51, 48, 51], melody: [63, null, 68, null, 61, null, null, null] }, // G# -> C#m
    ],
  },

  // 4. Volcanic / Zamorak / Caldera: Driving E Phrygian war frenzy (136 BPM)
  burnt: {
    id: 'burnt',
    title: 'Fury of Zamorak',
    eighthMs: 220,
    leadWave: 'sawtooth',
    leadCutoff: 1850,
    leadOctaveShift: -12,
    stringGain: 0.048,
    arpGain: 0.072,
    arpMode: 'march',
    drumBeats: [0, 2, 3, 4, 6, 7],
    drumGain: 0.16,
    bars: [
      { bass: 40, chord: [52, 56, 59, 64], arp: [52, 53, 56, 59, 64, 59, 56, 53], melody: [76, 77, 76, null, 71, 72, 71, null] }, // E Phrygian
      { bass: 41, chord: [53, 57, 60, 65], arp: [53, 57, 60, 65, 60, 57, 53, 57], melody: [77, null, 76, 74, 72, null, 71, null] }, // F
      { bass: 40, chord: [52, 56, 59, 64], arp: [52, 59, 64, 59, 53, 59, 64, 59], melody: [76, null, 79, 77, 76, 74, 72, 71] }, // E
      { bass: 38, chord: [50, 53, 57, 62], arp: [50, 57, 62, 57, 53, 57, 62, 57], melody: [74, null, 72, null, 71, null, 69, null] }, // Dm
      { bass: 40, chord: [52, 56, 59, 64], arp: [52, 56, 59, 64, 65, 64, 59, 56], melody: [80, null, 79, 77, 76, null, 77, 79] }, // E climax
      { bass: 41, chord: [53, 57, 60, 65], arp: [53, 60, 65, 69, 65, 60, 57, 53], melody: [81, null, 79, 77, 76, null, 74, null] }, // F
      { bass: 43, chord: [43, 50, 55, 58], arp: [43, 50, 55, 58, 62, 58, 55, 50], melody: [74, 76, 77, null, 76, 74, 72, null] }, // Gm
      { bass: 41, chord: [53, 56, 59, 64], arp: [53, 56, 59, 64, 59, 56, 53, 52], melody: [77, null, 76, 71, 64, null, null, null] }, // F -> E
    ],
  },

  // 5. Desert / Kharidian / Menaphos: Exotic D Hijaz (Arabic) oud & reed (112 BPM)
  desert: {
    id: 'desert',
    title: 'Sands of Menaphos',
    eighthMs: 268,
    leadWave: 'square',
    leadCutoff: 1180,
    leadOctaveShift: 0,
    stringGain: 0.036,
    arpGain: 0.078,
    arpMode: 'oud',
    drumBeats: [0, 3, 4, 7],
    drumGain: 0.13,
    bars: [
      { bass: 38, chord: [50, 54, 57, 62], arp: [50, 51, 54, 57, 62, 57, 54, 51], melody: [69, 70, 69, 66, 63, null, 62, null] }, // D Hijaz
      { bass: 39, chord: [51, 55, 58, 63], arp: [51, 55, 58, 63, 58, 55, 51, 55], melody: [63, null, 66, 67, 66, null, 63, null] }, // Eb
      { bass: 38, chord: [50, 54, 57, 62], arp: [50, 54, 57, 62, 63, 62, 57, 54], melody: [66, 67, 69, null, 70, 69, 67, 66] }, // D
      { bass: 36, chord: [48, 51, 55, 60], arp: [48, 55, 60, 55, 51, 55, 60, 55], melody: [67, null, 66, 63, 62, null, null, null] }, // Cm
      { bass: 43, chord: [43, 50, 55, 58], arp: [43, 50, 55, 58, 62, 58, 55, 50], melody: [74, null, 75, 74, 70, null, 69, null] }, // Gm
      { bass: 39, chord: [51, 55, 58, 63], arp: [51, 58, 63, 67, 63, 58, 55, 51], melody: [70, 72, 70, 69, 67, null, 66, null] }, // Eb
      { bass: 38, chord: [50, 54, 57, 62], arp: [50, 54, 57, 62, 57, 54, 51, 50], melody: [69, null, 67, 66, 63, 66, 62, null] }, // D
      { bass: 39, chord: [51, 54, 57, 62], arp: [51, 54, 57, 62, 57, 54, 51, 50], melody: [63, null, 62, null, 62, null, null, null] }, // Eb -> D
    ],
  },

  // 6. Ice Mountain / Trollheim / God Wars: Crystalline A Minor celesta & glacial horn (100 BPM)
  ice: {
    id: 'ice',
    title: 'Peaks of Trollheim',
    eighthMs: 300,
    leadWave: 'triangle',
    leadCutoff: 1380,
    leadOctaveShift: 0,
    stringGain: 0.045,
    arpGain: 0.062,
    arpMode: 'bell',
    drumBeats: [0, 4],
    drumGain: 0.1,
    bars: [
      { bass: 45, chord: [57, 60, 64, 69], arp: [69, 72, 76, 79, 76, 72, 69, 64], melody: [76, null, 79, 81, 79, null, 76, null] }, // Am
      { bass: 41, chord: [53, 57, 60, 65], arp: [65, 69, 72, 76, 72, 69, 65, 60], melody: [72, null, 74, 72, 69, null, null, null] }, // Fmaj7
      { bass: 43, chord: [55, 59, 62, 67], arp: [67, 71, 74, 79, 74, 71, 67, 62], melody: [74, null, 76, 79, 76, null, 74, null] }, // G
      { bass: 40, chord: [52, 55, 59, 64], arp: [64, 67, 71, 76, 71, 67, 64, 59], melody: [71, null, null, 72, 74, null, 71, null] }, // Em
      { bass: 45, chord: [57, 60, 64, 69], arp: [69, 72, 76, 81, 76, 72, 69, 64], melody: [81, null, 79, 76, 74, null, 72, null] }, // Am
      { bass: 38, chord: [50, 53, 57, 62], arp: [62, 65, 69, 74, 69, 65, 62, 57], melody: [74, null, 76, 74, 72, null, 69, null] }, // Dm
      { bass: 41, chord: [53, 57, 60, 65], arp: [65, 69, 72, 77, 72, 69, 65, 60], melody: [72, null, 71, 69, 67, null, 69, null] }, // F
      { bass: 40, chord: [52, 56, 59, 64], arp: [64, 68, 71, 76, 71, 68, 64, 59], melody: [71, null, 68, null, 69, null, null, null] }, // E -> Am
    ],
  },

  // 7. Wrath of Bandos: Primal F Minor tribal war-drums & booming war-horn fifths (126 BPM)
  bandos: {
    id: 'bandos',
    title: 'War Drums of Bandos',
    eighthMs: 238,
    leadWave: 'sawtooth',
    leadCutoff: 1320,
    leadOctaveShift: -12,
    stringGain: 0.05,
    arpGain: 0.068,
    arpMode: 'march',
    drumBeats: [0, 1, 3, 4, 6],
    drumGain: 0.17,
    bars: [
      { bass: 41, chord: [53, 56, 60, 65], arp: [53, 60, 53, 65, 60, 56, 60, 53], melody: [65, null, 65, 68, 72, null, 70, 68] }, // Fm
      { bass: 39, chord: [51, 58, 63, 67], arp: [51, 58, 51, 63, 58, 55, 58, 51], melody: [67, null, 63, null, 65, null, 63, null] }, // Eb
      { bass: 37, chord: [49, 56, 61, 65], arp: [49, 56, 49, 61, 56, 53, 56, 49], melody: [68, null, 68, 70, 68, null, 65, null] }, // Db
      { bass: 36, chord: [48, 55, 60, 63], arp: [48, 55, 48, 60, 55, 51, 55, 48], melody: [67, null, 65, 63, 60, null, null, null] }, // Cm
      { bass: 41, chord: [53, 56, 60, 65], arp: [53, 60, 65, 60, 56, 60, 65, 68], melody: [72, null, 72, 75, 77, null, 75, 72] }, // Fm warcry
      { bass: 46, chord: [46, 53, 58, 61], arp: [46, 53, 58, 53, 49, 53, 58, 53], melody: [70, null, 68, 65, 68, null, 70, null] }, // Bbm
      { bass: 39, chord: [51, 58, 63, 67], arp: [51, 58, 63, 58, 55, 58, 63, 58], melody: [70, 68, 67, null, 65, null, 63, null] }, // Eb
      { bass: 36, chord: [48, 55, 60, 64], arp: [48, 55, 60, 64, 60, 55, 52, 48], melody: [67, null, 64, null, 65, null, null, null] }, // C -> Fm
    ],
  },
};

export function resolveMusicTheme(mode: MusicMode): MusicThemeScore {
  if (mode === 'battle') return MUSIC_THEMES.plains;
  return MUSIC_THEMES[mode] ?? MUSIC_THEMES.menu;
}

/** Picks a distinct musical theme based on the map's biome and campaign faction. */
export function selectBattleMusicTrack(theme: number, godId: number): Exclude<MusicMode, 'battle'> {
  if (theme === THEMES.DESERT) return 'desert';
  if (theme === THEMES.SWAMP) return 'swamp';
  if (theme === THEMES.BURNT) return 'burnt';
  if (theme === THEMES.ICE) return 'ice';
  if (godId === GOD_ID.BANDOS) return 'bandos';
  return 'plains';
}
