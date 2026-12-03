import { describe, expect, it } from 'vitest';
import { EXERCISE_CONFIGS } from './exerciseConfigs';

/**
 * Sichert die a/b/c-Studienparameter (Rueda 2005, Plan §6.2) sowie das
 * `maxTrials`-Cap (`3 * minTrials`, Issue #70) gegen Drift ab.
 * Änderungen hier sind nur mit Quellenabgleich erlaubt.
 */
describe('EXERCISE_CONFIGS (Plan §6.2 & Issue #70)', () => {
  it.each([
    ['side', 7, 21, 3, 63],
    ['chase', 7, 21, 3, 63],
    ['maze', 6, 6, 1, 18],
    ['anticipation-visible', 7, 21, 3, 63],
    ['anticipation-invisible', 7, 21, 3, 63],
    ['discrimination', 7, 21, 3, 63],
    ['discrimination-delay', 7, 21, 3, 63],
    ['number', 5, 45, 9, 135],
    ['number-stroop', 6, 18, 3, 54],
    ['farmer', 7, 66, 6, 198],
  ] as const)('%s: a=%i, b=%i, c=%i, maxTrials=%i', (id, levels, minTrials, advanceStreak, maxTrials) => {
    expect(EXERCISE_CONFIGS[id]).toEqual({ levels, minTrials, advanceStreak, maxTrials });
  });

  it('deckt exakt die 10 Übungs-Ids ab', () => {
    expect(Object.keys(EXERCISE_CONFIGS)).toHaveLength(10);
  });
});
