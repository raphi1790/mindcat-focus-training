import type { Rng } from '../../../platform/rng';

/**
 * Farmer / Go-No-Go (Rueda et al., 2005; ADR 0004, Übung 8, nur 6-Jährige):
 * Inhibitionskontrolle. a=7, b=66, c=6 (≥1 No-Go im Streak). Schaf = Go
 * (drücken), Wolf = No-Go (zurückhalten). Ab Level 3 führen "Morph"-Trials
 * ein frühes Stop-Signal ein: Das Schaf verwandelt sich nach `morphDelayMs`
 * (180–320 ms) in einen Wolf, sodass eine bereits anlaufende Reaktion
 * inhibiert werden muss.
 */

export type FarmerStimulusKind = 'sheep' | 'wolf' | 'morph';

export interface FarmerTrial {
  kind: FarmerStimulusKind;
  /** Wolf und Morph sind geplante No-Go-Trials. */
  isNoGoTrial: boolean;
  responseWindowMs: number;
  /** Nur bei kind === 'morph': frühes Stop-Signal-Delay (180–320 ms) vor dem Schaf→Wolf-Wechsel. */
  morphDelayMs: number | null;
}

export const FARMER_ISI_MS = 300;
export const FARMER_FLASH_MS = 450;

export function responseWindowMsForLevel(level: number): number {
  return Math.max(900, 2000 - (level - 1) * 180);
}

/**
 * Stop-Signal-Delay für Morph-Trials (Level 3–7): 180 ms → 320 ms.
 * Liegt deutlich unter typischen 6J-Wahlreaktionszeiten, steigt aber mit dem
 * Level an (späteres Stop-Signal = höhere Inhibitionsanforderung).
 */
export function morphDelayMsForLevel(level: number): number {
  const clamped = Math.max(3, Math.min(7, Math.round(level)));
  return 180 + (clamped - 3) * 35;
}

function morphChanceForLevel(level: number): number {
  if (level <= 2) return 0;
  return Math.min(0.6, (level - 2) * 0.15);
}

const NO_GO_PROBABILITY = 0.3;

export function generateFarmerTrial(rng: Rng, level: number): FarmerTrial {
  const responseWindowMs = responseWindowMsForLevel(level);
  const isNoGo = rng.next() < NO_GO_PROBABILITY;

  if (!isNoGo) {
    return { kind: 'sheep', isNoGoTrial: false, responseWindowMs, morphDelayMs: null };
  }

  const isMorph = rng.next() < morphChanceForLevel(level);
  if (isMorph) {
    return {
      kind: 'morph',
      isNoGoTrial: true,
      responseWindowMs,
      morphDelayMs: morphDelayMsForLevel(level),
    };
  }
  return { kind: 'wolf', isNoGoTrial: true, responseWindowMs, morphDelayMs: null };
}
