import { describe, expect, it } from 'vitest';
import { antConfigSchema } from '../../data/schema';
import { ANT_CONFIG, ANT_TIMINGS, ANT_TIMINGS_4YO, getAntConfigForAge } from './config';

describe('getAntConfigForAge', () => {
  it('liefert für 6-Jährige die kanonische Rueda-2004-Konfiguration (1700 ms / 4050 ms)', () => {
    const config = getAntConfigForAge(6);
    expect(config).toEqual(ANT_CONFIG);
    expect(config.timings.targetMaxMs).toBe(1700);
    expect(config.timings.totalTrialMs).toBe(4050);
    expect(config.timings).toEqual(ANT_TIMINGS);
  });

  it('liefert für 4-Jährige das erweiterte Antwortfenster (2500 ms / 4850 ms)', () => {
    const config = getAntConfigForAge(4);
    expect(config.timings.targetMaxMs).toBe(2500);
    expect(config.timings.totalTrialMs).toBe(4850);
    expect(config.timings).toEqual(ANT_TIMINGS_4YO);
    expect(config.practiceTrials).toBe(24);
    expect(config.testBlocks).toBe(3);
    expect(config.trialsPerBlock).toBe(48);
  });

  it('garantiert für beide Kohorten ≥ 150 ms positives Post-Target-ITI im Worst Case und ist schema-gültig', () => {
    for (const age of [4, 6] as const) {
      const config = getAntConfigForAge(age);
      expect(() => antConfigSchema.parse(config)).not.toThrow();

      const { fixationMaxMs, cueMs, postCueFixationMs, targetMaxMs, totalTrialMs } = config.timings;
      const worstCaseActiveMs = fixationMaxMs + cueMs + postCueFixationMs + targetMaxMs;
      expect(totalTrialMs - worstCaseActiveMs).toBeGreaterThanOrEqual(150);
    }
  });
});
