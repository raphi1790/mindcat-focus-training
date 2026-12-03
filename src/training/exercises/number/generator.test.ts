import { describe, expect, it } from 'vitest';
import { createRng, createTrialRng } from '../../../platform/rng';
import { generateNumberTrial, numberLevelConfig, type ItemPosition } from './generator';

function minPairDistance(positions: readonly ItemPosition[]): number {
  let min = Infinity;
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const a = positions[i] as ItemPosition;
      const b = positions[j] as ItemPosition;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist < min) min = dist;
    }
  }
  return min;
}

describe('generateNumberTrial', () => {
  it('genau eine Seite entspricht der Zielziffer und correctSide zeigt auf diese Seite', () => {
    const rng = createRng('number-2afc-seed');
    let sawLeft = false;
    let sawRight = false;

    for (let level = 1; level <= 5; level++) {
      for (let i = 0; i < 40; i++) {
        const trial = generateNumberTrial(rng, level);
        expect(trial.left.count).not.toBe(trial.right.count);
        expect(trial.left.positions).toHaveLength(trial.left.count);
        expect(trial.right.positions).toHaveLength(trial.right.count);

        const matchingSide = trial.correctSide === 'L' ? trial.left : trial.right;
        const distractorSide = trial.correctSide === 'L' ? trial.right : trial.left;
        expect(matchingSide.count).toBe(trial.target);
        expect(distractorSide.count).not.toBe(trial.target);

        if (trial.correctSide === 'L') sawLeft = true;
        else sawRight = true;
      }
    }

    expect(sawLeft).toBe(true);
    expect(sawRight).toBe(true);
  });

  it('hält Zahlenraum, Mengenabstand und Layout-Modus für alle 5 Level exakt ein', () => {
    const expectedSpecs = [
      { level: 1, minDigit: 1, maxDigit: 4, minDelta: 2, maxDelta: 3, layout: 'grid' },
      { level: 2, minDigit: 1, maxDigit: 6, minDelta: 2, maxDelta: 5, layout: 'grid' },
      { level: 3, minDigit: 1, maxDigit: 7, minDelta: 1, maxDelta: 2, layout: 'grid' },
      { level: 4, minDigit: 1, maxDigit: 9, minDelta: 1, maxDelta: 2, layout: 'scattered' },
      { level: 5, minDigit: 2, maxDigit: 9, minDelta: 1, maxDelta: 1, layout: 'scattered' },
    ] as const;

    for (const spec of expectedSpecs) {
      const cfg = numberLevelConfig(spec.level);
      expect(cfg).toEqual({
        minDigit: spec.minDigit,
        maxDigit: spec.maxDigit,
        minDelta: spec.minDelta,
        maxDelta: spec.maxDelta,
        layout: spec.layout,
      });

      const rng = createRng(`number-l${spec.level}`);
      for (let i = 0; i < 80; i++) {
        const trial = generateNumberTrial(rng, spec.level);
        expect(trial.layout).toBe(spec.layout);
        expect(trial.target).toBeGreaterThanOrEqual(spec.minDigit);
        expect(trial.target).toBeLessThanOrEqual(spec.maxDigit);
        expect(trial.left.count).toBeGreaterThanOrEqual(spec.minDigit);
        expect(trial.left.count).toBeLessThanOrEqual(spec.maxDigit);
        expect(trial.right.count).toBeGreaterThanOrEqual(spec.minDigit);
        expect(trial.right.count).toBeLessThanOrEqual(spec.maxDigit);

        const delta = Math.abs(trial.left.count - trial.right.count);
        expect(delta).toBeGreaterThanOrEqual(spec.minDelta);
        expect(delta).toBeLessThanOrEqual(spec.maxDelta);
      }
    }
  });

  it('skaliert Schwierigkeit monoton von Level 1 bis Level 5', () => {
    const configs = [1, 2, 3, 4, 5].map(numberLevelConfig);
    for (let i = 1; i < configs.length; i++) {
      const prev = configs[i - 1]!;
      const curr = configs[i]!;
      expect(curr.maxDigit).toBeGreaterThanOrEqual(prev.maxDigit);
      expect(curr.minDigit).toBeGreaterThanOrEqual(prev.minDigit);
      expect(curr.minDelta).toBeLessThanOrEqual(prev.minDelta);
    }
    expect(configs[4]!.maxDelta).toBe(1);
    expect(configs[0]!.layout).toBe('grid');
    expect(configs[3]!.layout).toBe('scattered');
    expect(configs[4]!.layout).toBe('scattered');
  });

  it('platziert alle Objekte ohne Überlappung innerhalb sicherer Ränder und variiert ab Level 4', () => {
    const rng = createRng('layout-seed');
    const seenScatteredForCount5 = new Set<string>();

    for (let level = 1; level <= 5; level++) {
      for (let i = 0; i < 60; i++) {
        const trial = generateNumberTrial(rng, level);
        for (const side of [trial.left, trial.right]) {
          for (const pos of side.positions) {
            expect(pos.x).toBeGreaterThanOrEqual(15);
            expect(pos.x).toBeLessThanOrEqual(85);
            expect(pos.y).toBeGreaterThanOrEqual(15);
            expect(pos.y).toBeLessThanOrEqual(85);
          }
          if (side.positions.length >= 2) {
            expect(minPairDistance(side.positions)).toBeGreaterThanOrEqual(17);
          }
          if (level >= 4 && side.count === 5) {
            seenScatteredForCount5.add(JSON.stringify(side.positions));
          }
        }
      }
    }

    expect(seenScatteredForCount5.size).toBeGreaterThan(3);
  });

  it('ist 100 % deterministisch über createTrialRng', () => {
    for (let level = 1; level <= 5; level++) {
      const a = generateNumberTrial(createTrialRng('det-seed', 7), level);
      const b = generateNumberTrial(createTrialRng('det-seed', 7), level);
      expect(a).toEqual(b);
    }
  });
});
