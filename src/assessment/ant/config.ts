import type { AgeGroup, AntConfig } from '../../data/schema';

/**
 * Timings eines Child-ANT-Laufs.
 *
 * Trial-Ablauf: Fixation (variabel 400–1600 ms) → Cue (150 ms) →
 * Post-Cue-Fixation (450 ms) → Target (bis Antwort, max. `targetMaxMs`) →
 * Post-Target-Intervall, sodass der Gesamt-Trial konstant ~`totalTrialMs`
 * dauert (d4 = total − verbrauchte Zeit).
 */
export type AntTimings = {
  readonly fixationMinMs: number;
  readonly fixationMaxMs: number;
  readonly cueMs: number;
  readonly postCueFixationMs: number;
  readonly targetMaxMs: number;
  /** Konstante Gesamt-Trial-Dauer im Testblock (6J: 4050 ms, 4J: 4850 ms). */
  readonly totalTrialMs: number;
  /** Feedback-Dauer im Übungsblock (im Testblock gibt es kein Feedback). */
  readonly practiceFeedbackMs: number;
};

export type ResolvedAntConfig = AntConfig & {
  readonly timings: AntTimings;
};

const BASE_ANT_TIMINGS = {
  fixationMinMs: 400,
  fixationMaxMs: 1600,
  cueMs: 150,
  postCueFixationMs: 450,
  practiceFeedbackMs: 1200,
} as const;

/**
 * Kanonische Child-ANT-Timings für 6-Jährige (Rueda et al. 2004,
 * Neuropsychologia 42:1029–1040).
 * Worst Case: 1600 + 150 + 450 + 1700 = 3900 ms → d4 ≥ 150 ms.
 */
export const ANT_TIMINGS: AntTimings = {
  ...BASE_ANT_TIMINGS,
  targetMaxMs: 1700,
  totalTrialMs: 4050,
} as const;

/**
 * Child-ANT-Timings für 4-Jährige (Rueda et al. 2005, PNAS, Tabelle 1:
 * normative Overall-RT 1500–1900 ms, inkongruent häufig > 1800 ms).
 * Worst Case: 1600 + 150 + 450 + 2500 = 4700 ms → d4 ≥ 150 ms.
 */
export const ANT_TIMINGS_4YO: AntTimings = {
  ...BASE_ANT_TIMINGS,
  targetMaxMs: 2500,
  totalTrialMs: 4850,
} as const;

/** Kanonische Child-ANT-Konfiguration (Default: Kohorte 6 Jahre). */
export const ANT_CONFIG: ResolvedAntConfig = {
  practiceTrials: 24,
  testBlocks: 3,
  trialsPerBlock: 48,
  timings: ANT_TIMINGS,
};

const ANT_CONFIG_4YO: ResolvedAntConfig = {
  practiceTrials: 24,
  testBlocks: 3,
  trialsPerBlock: 48,
  timings: ANT_TIMINGS_4YO,
};

/**
 * Geometrie der Child-ANT-Reize (Approximation an Rueda et al., 2004 bei ~55–60 cm
 * Sitzabstand auf Standard-Desktop-Displays, ~96–110 CSS ppi):
 *  - Fisch: `96 × 64 px`, Abstand zwischen benachbarten Fischen: `8 px`.
 *  - 5-Fische-Reihe: `5 × 96 + 4 × 8 = 512 px` Breite.
 *  - Vertikale Exzentrizität: `76 px` Zentrum-zu-Zentrum ober-/unterhalb des
 *    Fixationskreuzes `+` (Verhältnis `76 / 512 ≈ 0.148`, nah am Rueda-Verhältnis
 *    `1.0° / 8.84° ≈ 0.113`, statt zuvor `204 / 512 ≈ 0.398`), ohne Überlappung
 *    zwischen `+` und `CueStar` bzw. `FishRow`.
 *  - Spatial-Cue (`*`) und Ziel-Fischreihe teilen exakt dieselbe Zone und somit
 *    dasselbe vertikale Zentrum.
 */
export const ANT_GEOMETRY = {
  fishWidthPx: 96,
  fishHeightPx: 64,
  fishGapPx: 8,
  fishCount: 5,
  rowWidthPx: 5 * 96 + 4 * 8,
  verticalOffsetPx: 76,
} as const;

/**
 * Liefert die kohorten-spezifische Child-ANT-Konfiguration:
 * - 6 Jahre: `targetMaxMs = 1700 ms`, `totalTrialMs = 4050 ms` (Rueda 2004)
 * - 4 Jahre: `targetMaxMs = 2500 ms`, `totalTrialMs = 4850 ms` (Rueda 2005)
 */
export function getAntConfigForAge(ageGroup: AgeGroup): ResolvedAntConfig {
  return ageGroup === 4 ? ANT_CONFIG_4YO : ANT_CONFIG;
}
