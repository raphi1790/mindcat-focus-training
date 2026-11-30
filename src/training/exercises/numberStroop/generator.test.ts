import { describe, expect, it } from 'vitest';
import { createRng, createTrialRng } from '../../../platform/rng';
import {
  generateAppleTrial,
  generateDigitTrial,
  generateStroopTrial,
  stroopLevelConfig,
} from './generator';

describe('generateAppleTrial', () => {
  it('ist immer neutral (kein Ziffern-Konflikt), correctSide ist die größere Menge', () => {
    const rng = createRng('apple-seed');
    for (let i = 0; i < 30; i++) {
      const trial = generateAppleTrial(rng);
      expect(trial.type).toBe('neutral');
      expect(trial.left.symbol).toBeNull();
      expect(trial.right.symbol).toBeNull();
      expect(trial.left.count).not.toBe(trial.right.count);
      const expected = trial.left.count > trial.right.count ? 'L' : 'R';
      expect(trial.correctSide).toBe(expected);
    }
  });
});

describe('generateDigitTrial', () => {
  it('correctSide folgt immer der Menge, nie dem Ziffernwert', () => {
    const rng = createRng('digit-seed');
    for (let i = 0; i < 60; i++) {
      const trial = generateDigitTrial(rng);
      const expected = trial.left.count > trial.right.count ? 'L' : 'R';
      expect(trial.correctSide).toBe(expected);
      expect(trial.left.symbol).not.toBeNull();
      expect(trial.right.symbol).not.toBeNull();
    }
  });

  it('bei "incongruent" hat die mengenmäßig kleinere Seite die größere Ziffer', () => {
    const rng = createRng('incongr-seed');
    let sawIncongruent = false;
    let sawCongruent = false;
    for (let i = 0; i < 60; i++) {
      const trial = generateDigitTrial(rng);
      const largerCountSide = trial.left.count > trial.right.count ? trial.left : trial.right;
      const smallerCountSide = trial.left.count > trial.right.count ? trial.right : trial.left;
      if (trial.type === 'incongruent') {
        sawIncongruent = true;
        expect(smallerCountSide.symbol!).toBeGreaterThan(largerCountSide.symbol!);
      } else {
        sawCongruent = true;
        expect(largerCountSide.symbol!).toBeGreaterThan(smallerCountSide.symbol!);
      }
    }
    expect(sawIncongruent).toBe(true);
    expect(sawCongruent).toBe(true);
  });
});

describe('generateStroopTrial — 6-stufige Progression', () => {
  it('Level 1-2 liefern Apfel-Trials (neutral), ab Level 3 Ziffern-Trials', () => {
    const rng = createRng('level-seed');
    for (let i = 0; i < 15; i++) {
      expect(generateStroopTrial(rng, 1).left.symbol).toBeNull();
      expect(generateStroopTrial(rng, 2).left.symbol).toBeNull();
      expect(generateStroopTrial(rng, 3).left.symbol).not.toBeNull();
      expect(generateStroopTrial(rng, 4).left.symbol).not.toBeNull();
      expect(generateStroopTrial(rng, 5).left.symbol).not.toBeNull();
      expect(generateStroopTrial(rng, 6).left.symbol).not.toBeNull();
    }
  });

  it('hält Mengenbereich, Mengendifferenz und Ziffernsalienz für alle 6 Level exakt ein', () => {
    const expected = [
      { level: 1, mode: 'apples', minCount: 1, maxCount: 6, minDelta: 3, maxDelta: 5, minDigitDelta: 0 },
      { level: 2, mode: 'apples', minCount: 2, maxCount: 9, minDelta: 1, maxDelta: 2, minDigitDelta: 0 },
      { level: 3, mode: 'digits', minCount: 2, maxCount: 6, minDelta: 3, maxDelta: 4, minDigitDelta: 1 },
      { level: 4, mode: 'digits', minCount: 2, maxCount: 8, minDelta: 2, maxDelta: 3, minDigitDelta: 1 },
      { level: 5, mode: 'digits', minCount: 2, maxCount: 9, minDelta: 1, maxDelta: 2, minDigitDelta: 3 },
      { level: 6, mode: 'digits', minCount: 3, maxCount: 9, minDelta: 1, maxDelta: 1, minDigitDelta: 3 },
    ] as const;

    for (const spec of expected) {
      const cfg = stroopLevelConfig(spec.level);
      expect(cfg.mode).toBe(spec.mode);
      expect(cfg.minCount).toBe(spec.minCount);
      expect(cfg.maxCount).toBe(spec.maxCount);
      expect(cfg.minDelta).toBe(spec.minDelta);
      expect(cfg.maxDelta).toBe(spec.maxDelta);

      const rng = createRng(`stroop-spec-l${spec.level}`);
      for (let i = 0; i < 120; i++) {
        const trial = generateStroopTrial(rng, spec.level);
        const delta = Math.abs(trial.left.count - trial.right.count);
        expect(trial.left.count).toBeGreaterThanOrEqual(spec.minCount);
        expect(trial.left.count).toBeLessThanOrEqual(spec.maxCount);
        expect(trial.right.count).toBeGreaterThanOrEqual(spec.minCount);
        expect(trial.right.count).toBeLessThanOrEqual(spec.maxCount);
        expect(delta).toBeGreaterThanOrEqual(spec.minDelta);
        expect(delta).toBeLessThanOrEqual(spec.maxDelta);

        if (spec.mode === 'apples') {
          expect(trial.type).toBe('neutral');
          expect(trial.left.symbol).toBeNull();
          expect(trial.right.symbol).toBeNull();
        } else {
          expect(trial.type).not.toBe('neutral');
          const digitDelta = Math.abs(trial.left.symbol! - trial.right.symbol!);
          expect(digitDelta).toBeGreaterThanOrEqual(spec.minDigitDelta);
        }
      }
    }
  });

  it('verkleinert Mengendifferenzen und steigert Inkongruenz-Anteil monoton über die Ziffern-Level (L3→L6)', () => {
    const N = 800;
    const meanDelta = (level: number) => {
      const rng = createRng(`delta-l${level}`);
      let sum = 0;
      for (let i = 0; i < N; i++) {
        const t = generateStroopTrial(rng, level);
        sum += Math.abs(t.left.count - t.right.count);
      }
      return sum / N;
    };

    const incongruentShare = (level: number) => {
      const rng = createRng(`incong-l${level}`);
      let count = 0;
      for (let i = 0; i < N; i++) {
        if (generateStroopTrial(rng, level).type === 'incongruent') count += 1;
      }
      return count / N;
    };

    // Apfel-Level: L1 deutlich einfacher (größeres Δ) als L2
    expect(meanDelta(1)).toBeGreaterThan(meanDelta(2));

    // Ziffern-Level: Δ sinkt streng monoton von L3 → L4 → L5 → L6
    expect(meanDelta(3)).toBeGreaterThan(meanDelta(4));
    expect(meanDelta(4)).toBeGreaterThan(meanDelta(5));
    expect(meanDelta(5)).toBeGreaterThan(meanDelta(6));
    expect(meanDelta(6)).toBe(1);

    // Inkongruenz-Anteil steigt monoton von ~50 % → ~60 % → ~70 % → ~75 %
    const r3 = incongruentShare(3);
    const r4 = incongruentShare(4);
    const r5 = incongruentShare(5);
    const r6 = incongruentShare(6);
    expect(r3).toBeGreaterThan(0.42);
    expect(r3).toBeLessThan(0.58);
    expect(r4).toBeGreaterThan(r3);
    expect(r5).toBeGreaterThan(r4);
    expect(r6).toBeGreaterThan(r5);
    expect(r6).toBeGreaterThan(0.68);
  });

  it('ist 100 % deterministisch über createTrialRng', () => {
    for (let level = 1; level <= 6; level++) {
      const a = generateStroopTrial(createTrialRng('stroop-det', 12), level);
      const b = generateStroopTrial(createTrialRng('stroop-det', 12), level);
      expect(a).toEqual(b);
    }
  });
});
