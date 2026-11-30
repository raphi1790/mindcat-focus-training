import type { Choice } from '../../../platform/input';
import type { Rng } from '../../../platform/rng';

/**
 * Number-Stroop (Rueda et al., 2005; ADR 0004, Übung 7): Konfliktlösung.
 * 2AFC „größere Menge wählen" mit 6-stufiger monotoner Schwierigkeitsprogression
 * (a=6, b=18, c=3 inkongruente Trials auf Ziffern-Levels):
 *  - Level 1 (Äpfel, neutral): Mengen 1–6, Δ ≥ 3
 *  - Level 2 (Äpfel, neutral): Mengen 2–9, Δ = 1–2
 *  - Level 3 (Ziffern): Mengen 2–6, Δ ≥ 3, 50 % inkongruent
 *  - Level 4 (Ziffern): Mengen 2–8, Δ = 2–3, 60 % inkongruent
 *  - Level 5 (Ziffern): Mengen 2–9, Δ = 1–2, 70 % inkongruent, Ziffern-Salienz Δ ≥ 3
 *  - Level 6 (Ziffern): Mengen 3–9, Δ = 1, 75 % inkongruent, Ziffern-Salienz Δ ≥ 3
 */

export type StroopTrialType = 'neutral' | 'congruent' | 'incongruent';

export interface StroopSide {
  count: number;
  /** Gedruckte Ziffer des Clusters, oder null bei Apfel-Clustern. */
  symbol: number | null;
}

export interface StroopTrial {
  type: StroopTrialType;
  left: StroopSide;
  right: StroopSide;
  correctSide: Choice;
}

export interface StroopLevelConfig {
  mode: 'apples' | 'digits';
  minCount: number;
  maxCount: number;
  minDelta: number;
  maxDelta: number;
  incongruentRate: number;
  minDigitDelta: number;
}

const LEVEL_CONFIGS: readonly StroopLevelConfig[] = [
  { mode: 'apples', minCount: 1, maxCount: 6, minDelta: 3, maxDelta: 5, incongruentRate: 0, minDigitDelta: 0 },
  { mode: 'apples', minCount: 2, maxCount: 9, minDelta: 1, maxDelta: 2, incongruentRate: 0, minDigitDelta: 0 },
  { mode: 'digits', minCount: 2, maxCount: 6, minDelta: 3, maxDelta: 4, incongruentRate: 0.5, minDigitDelta: 1 },
  { mode: 'digits', minCount: 2, maxCount: 8, minDelta: 2, maxDelta: 3, incongruentRate: 0.6, minDigitDelta: 1 },
  { mode: 'digits', minCount: 2, maxCount: 9, minDelta: 1, maxDelta: 2, incongruentRate: 0.7, minDigitDelta: 3 },
  { mode: 'digits', minCount: 3, maxCount: 9, minDelta: 1, maxDelta: 1, incongruentRate: 0.75, minDigitDelta: 3 },
];

export function stroopLevelConfig(level: number): StroopLevelConfig {
  const index = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, Math.round(level) - 1));
  return LEVEL_CONFIGS[index] as StroopLevelConfig;
}

function pickPairWithDelta(
  rng: Rng,
  minVal: number,
  maxVal: number,
  minDelta: number,
  maxDelta: number,
): [number, number] {
  const pairs: [number, number][] = [];
  for (let low = minVal; low <= maxVal; low++) {
    const hiStart = low + minDelta;
    const hiEnd = Math.min(maxVal, low + maxDelta);
    for (let high = hiStart; high <= hiEnd; high++) {
      pairs.push([low, high]);
    }
  }
  return rng.pick(pairs);
}

export function generateAppleTrial(rng: Rng, level = 1): StroopTrial {
  const cfg = stroopLevelConfig(Math.max(1, Math.min(2, Math.round(level))));
  const [lower, higher] = pickPairWithDelta(rng, cfg.minCount, cfg.maxCount, cfg.minDelta, cfg.maxDelta);
  const higherOnLeft = rng.next() < 0.5;
  const left = higherOnLeft ? higher : lower;
  const right = higherOnLeft ? lower : higher;
  return {
    type: 'neutral',
    left: { count: left, symbol: null },
    right: { count: right, symbol: null },
    correctSide: left > right ? 'L' : 'R',
  };
}

export function generateDigitTrial(rng: Rng, level = 3): StroopTrial {
  const cfg = stroopLevelConfig(Math.max(3, Math.min(6, Math.round(level))));
  const isIncongruent = rng.next() < cfg.incongruentRate;
  const [countLow, countHigh] = pickPairWithDelta(rng, cfg.minCount, cfg.maxCount, cfg.minDelta, cfg.maxDelta);
  const [digitLow, digitHigh] = pickPairWithDelta(rng, 1, 9, cfg.minDigitDelta, 8);

  const higherCountOnLeft = rng.next() < 0.5;
  const leftCount = higherCountOnLeft ? countHigh : countLow;
  const rightCount = higherCountOnLeft ? countLow : countHigh;
  // Kongruent: die Seite mit der größeren Menge trägt auch die größere Ziffer.
  // Inkongruent: die Seite mit der größeren Menge trägt die kleinere Ziffer.
  const leftGetsHighDigit = higherCountOnLeft ? !isIncongruent : isIncongruent;
  const leftDigit = leftGetsHighDigit ? digitHigh : digitLow;
  const rightDigit = leftGetsHighDigit ? digitLow : digitHigh;

  return {
    type: isIncongruent ? 'incongruent' : 'congruent',
    left: { count: leftCount, symbol: leftDigit },
    right: { count: rightCount, symbol: rightDigit },
    correctSide: leftCount > rightCount ? 'L' : 'R',
  };
}

export function generateStroopTrial(rng: Rng, level: number): StroopTrial {
  const cfg = stroopLevelConfig(level);
  return cfg.mode === 'apples' ? generateAppleTrial(rng, level) : generateDigitTrial(rng, level);
}
