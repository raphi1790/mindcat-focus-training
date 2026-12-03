import type { Choice } from '../../../platform/input';
import type { Rng } from '../../../platform/rng';

/**
 * Number (Rueda et al., 2005; ADR 0004, Übung 6): Ziffer-Mengen-Zuordnung.
 * 2AFC: Oben wird eine arabische Zielziffer gezeigt; das Kind wählt zwischen
 * zwei Objektmengen (links vs. rechts) jene Seite aus, deren Anzahl exakt der
 * Zielziffer entspricht.
 *
 * Monotone Schwierigkeitsprogression über Level 1–5 (a=5, b=45, c=9):
 *  - Level 1: Zahlenraum 1–4, |L − R| ≥ 2, reguläres Raster
 *  - Level 2: Zahlenraum 1–6, |L − R| ≥ 2, reguläres Raster
 *  - Level 3: Zahlenraum 1–7, |L − R| ∈ [1, 2], reguläres Raster
 *  - Level 4: Zahlenraum 1–9, |L − R| ∈ [1, 2], unregelmäßige Streuung
 *  - Level 5: Zahlenraum 2–9, |L − R| = 1, variierende Streuung
 */

export type NumberLayoutMode = 'grid' | 'scattered';

export interface ItemPosition {
  /** Horizontale Position im Cluster in Prozent (0..100). */
  x: number;
  /** Vertikale Position im Cluster in Prozent (0..100). */
  y: number;
}

export interface NumberSide {
  count: number;
  positions: readonly ItemPosition[];
}

export interface NumberLevelConfig {
  minDigit: number;
  maxDigit: number;
  minDelta: number;
  maxDelta: number;
  layout: NumberLayoutMode;
}

export interface NumberTrial {
  target: number;
  left: NumberSide;
  right: NumberSide;
  correctSide: Choice;
  layout: NumberLayoutMode;
}

const LEVEL_CONFIGS: readonly NumberLevelConfig[] = [
  { minDigit: 1, maxDigit: 4, minDelta: 2, maxDelta: 3, layout: 'grid' },
  { minDigit: 1, maxDigit: 6, minDelta: 2, maxDelta: 5, layout: 'grid' },
  { minDigit: 1, maxDigit: 7, minDelta: 1, maxDelta: 2, layout: 'grid' },
  { minDigit: 1, maxDigit: 9, minDelta: 1, maxDelta: 2, layout: 'scattered' },
  { minDigit: 2, maxDigit: 9, minDelta: 1, maxDelta: 1, layout: 'scattered' },
];

/** Klar zählbare, symmetrische Raster-Positionen für 1–9 Objekte (L1–L3). */
const GRID_PRESETS: Record<number, readonly ItemPosition[]> = {
  1: [{ x: 50, y: 50 }],
  2: [
    { x: 34, y: 50 },
    { x: 66, y: 50 },
  ],
  3: [
    { x: 24, y: 50 },
    { x: 50, y: 50 },
    { x: 76, y: 50 },
  ],
  4: [
    { x: 34, y: 34 },
    { x: 66, y: 34 },
    { x: 34, y: 66 },
    { x: 66, y: 66 },
  ],
  5: [
    { x: 26, y: 26 },
    { x: 74, y: 26 },
    { x: 50, y: 50 },
    { x: 26, y: 74 },
    { x: 74, y: 74 },
  ],
  6: [
    { x: 24, y: 34 },
    { x: 50, y: 34 },
    { x: 76, y: 34 },
    { x: 24, y: 66 },
    { x: 50, y: 66 },
    { x: 76, y: 66 },
  ],
  7: [
    { x: 34, y: 24 },
    { x: 66, y: 24 },
    { x: 24, y: 50 },
    { x: 50, y: 50 },
    { x: 76, y: 50 },
    { x: 34, y: 76 },
    { x: 66, y: 76 },
  ],
  8: [
    { x: 24, y: 24 },
    { x: 50, y: 24 },
    { x: 76, y: 24 },
    { x: 34, y: 50 },
    { x: 66, y: 50 },
    { x: 24, y: 76 },
    { x: 50, y: 76 },
    { x: 76, y: 76 },
  ],
  9: [
    { x: 24, y: 24 },
    { x: 50, y: 24 },
    { x: 76, y: 24 },
    { x: 24, y: 50 },
    { x: 50, y: 50 },
    { x: 76, y: 50 },
    { x: 24, y: 76 },
    { x: 50, y: 76 },
    { x: 76, y: 76 },
  ],
};

/** 3×3-Basiszellen für überlappungsfreie Streuung (Abstand 28 %, Jitter ±5 % ⇒ min. 18 %). */
const SCATTER_CELLS: readonly ItemPosition[] = [
  { x: 22, y: 22 },
  { x: 50, y: 22 },
  { x: 78, y: 22 },
  { x: 22, y: 50 },
  { x: 50, y: 50 },
  { x: 78, y: 50 },
  { x: 22, y: 78 },
  { x: 50, y: 78 },
  { x: 78, y: 78 },
];

const SCATTER_JITTER_SPAN = 10;

export function numberLevelConfig(level: number): NumberLevelConfig {
  const index = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, Math.round(level) - 1));
  return LEVEL_CONFIGS[index] as NumberLevelConfig;
}

function buildPositions(rng: Rng, count: number, layout: NumberLayoutMode): readonly ItemPosition[] {
  if (layout === 'grid') {
    return GRID_PRESETS[count] ?? [];
  }
  const chosen = rng.shuffle(SCATTER_CELLS).slice(0, count);
  return chosen.map((cell) => ({
    x: Math.round((cell.x + (rng.next() - 0.5) * SCATTER_JITTER_SPAN) * 10) / 10,
    y: Math.round((cell.y + (rng.next() - 0.5) * SCATTER_JITTER_SPAN) * 10) / 10,
  }));
}

function pickDistractor(rng: Rng, target: number, cfg: NumberLevelConfig): number {
  const candidates: number[] = [];
  for (let d = cfg.minDigit; d <= cfg.maxDigit; d++) {
    const delta = Math.abs(d - target);
    if (delta >= cfg.minDelta && delta <= cfg.maxDelta) {
      candidates.push(d);
    }
  }
  return rng.pick(candidates);
}

export function generateNumberTrial(rng: Rng, level: number): NumberTrial {
  const cfg = numberLevelConfig(level);
  const target = rng.int(cfg.minDigit, cfg.maxDigit + 1);
  const distractor = pickDistractor(rng, target, cfg);
  const targetOnLeft = rng.next() < 0.5;

  const leftCount = targetOnLeft ? target : distractor;
  const rightCount = targetOnLeft ? distractor : target;

  return {
    target,
    left: { count: leftCount, positions: buildPositions(rng, leftCount, cfg.layout) },
    right: { count: rightCount, positions: buildPositions(rng, rightCount, cfg.layout) },
    correctSide: targetOnLeft ? 'L' : 'R',
    layout: cfg.layout,
  };
}
