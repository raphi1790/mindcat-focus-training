import { describe, expect, it } from 'vitest';
import { createRng, createTrialRng } from '../../../platform/rng';
import {
  FARMER_FLASH_MS,
  FARMER_ISI_MS,
  generateFarmerTrial,
  morphDelayMsForLevel,
  responseWindowMsForLevel,
} from './generator';

describe('generateFarmerTrial', () => {
  it('isNoGoTrial ist genau für wolf/morph true, für sheep false', () => {
    const rng = createRng('farmer-seed');
    for (let level = 1; level <= 7; level++) {
      for (let i = 0; i < 30; i++) {
        const trial = generateFarmerTrial(rng, level);
        expect(trial.isNoGoTrial).toBe(trial.kind !== 'sheep');
      }
    }
  });

  it('Level 1-2 erzeugen niemals Morph-Trials', () => {
    const rng = createRng('no-morph-seed');
    for (let i = 0; i < 100; i++) {
      expect(generateFarmerTrial(rng, 1).kind).not.toBe('morph');
      expect(generateFarmerTrial(rng, 2).kind).not.toBe('morph');
    }
  });

  it('höhere Level erzeugen irgendwann Morph-Trials', () => {
    const rng = createRng('morph-seed');
    let sawMorph = false;
    for (let i = 0; i < 200; i++) {
      if (generateFarmerTrial(rng, 7).kind === 'morph') sawMorph = true;
    }
    expect(sawMorph).toBe(true);
  });

  it('morphDelayMs ist nur bei kind==="morph" gesetzt und liegt im frühen Stop-Signal-Fenster (180–320 ms)', () => {
    const rng = createRng('delay-seed');
    for (let level = 1; level <= 7; level++) {
      for (let i = 0; i < 60; i++) {
        const trial = generateFarmerTrial(rng, level);
        if (trial.kind === 'morph') {
          expect(trial.morphDelayMs).toBe(morphDelayMsForLevel(level));
          expect(trial.morphDelayMs!).toBeGreaterThanOrEqual(180);
          expect(trial.morphDelayMs!).toBeLessThanOrEqual(320);
          expect(trial.morphDelayMs!).toBeLessThan(trial.responseWindowMs);
        } else {
          expect(trial.morphDelayMs).toBeNull();
        }
      }
    }
  });

  it('morphDelayMsForLevel steigt monoton von 180 ms (Level 3) auf 320 ms (Level 7)', () => {
    expect(morphDelayMsForLevel(3)).toBe(180);
    expect(morphDelayMsForLevel(7)).toBe(320);
    let prev = 0;
    for (let level = 3; level <= 7; level++) {
      const delay = morphDelayMsForLevel(level);
      expect(delay).toBeGreaterThan(prev);
      prev = delay;
    }
  });

  it('responseWindowMsForLevel schrumpft monoton mit dem Level, nie unter 900ms', () => {
    let previous = Infinity;
    for (let level = 1; level <= 7; level++) {
      const window = responseWindowMsForLevel(level);
      expect(window).toBeLessThanOrEqual(previous);
      expect(window).toBeGreaterThanOrEqual(900);
      previous = window;
    }
  });

  it('ist 100 % deterministisch über createTrialRng und exportiert ISI/Flash-Konstanten', () => {
    expect(FARMER_ISI_MS).toBe(300);
    expect(FARMER_FLASH_MS).toBe(450);
    for (let level = 1; level <= 7; level++) {
      const a = generateFarmerTrial(createTrialRng('farmer-det', 5), level);
      const b = generateFarmerTrial(createTrialRng('farmer-det', 5), level);
      expect(a).toEqual(b);
    }
  });
});
