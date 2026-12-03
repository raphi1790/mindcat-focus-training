// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTrialRng } from '../../../platform/rng';
import { createExerciseProgress } from '../../engine';
import { generateStroopTrial } from './generator';
import NumberStroopExercise from './NumberStroopExercise';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function keyForSide(side: 'L' | 'R'): string {
  return side === 'L' ? 'ArrowLeft' : 'ArrowRight';
}

describe('NumberStroopExercise (AP5)', () => {
  it('rendert die verstärkte visuelle Instruktion mit Mengen-Icons (📦, 📊)', () => {
    const { container } = render(
      <NumberStroopExercise ageGroup={4} seed="stroop-test-seed" onComplete={() => {}} onCancel={() => {}} />,
    );

    expect(container.textContent).toContain('Welche Seite hat MEHR Gegenstände?');
    expect(container.textContent).toContain('zähle, wo MEHR Dinge sind!');
    expect(container.textContent).toContain('📦');
    expect(container.textContent).toContain('📊');
  });

  it('Level 1: rendert Apfel-Cluster (🍎)', () => {
    const { container } = render(
      <NumberStroopExercise
        ageGroup={4}
        seed="stroop-test-seed"
        initialState={{ ...createExerciseProgress(), level: 1 }}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(container.textContent).toContain('🍎');
  });

  it('Level 3: rendert Ziffern-Cluster (keine Äpfel)', () => {
    const { container } = render(
      <NumberStroopExercise
        ageGroup={4}
        seed="stroop-test-seed"
        initialState={{ ...createExerciseProgress(), level: 3 }}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(container.textContent).not.toContain('🍎');
  });

  it('behält die Zahlen der aktuellen Runde während der 500ms Feedback-Phase bei und wechselt erst danach', () => {
    const seed = 'stroop-flash-seed';
    const trial0 = generateStroopTrial(createTrialRng(seed, 0), 3);
    const trial1 = generateStroopTrial(createTrialRng(seed, 1), 3);
    const expectedText0 = `${String(trial0.left.symbol).repeat(trial0.left.count)}vs${String(trial0.right.symbol).repeat(trial0.right.count)}`;
    const expectedText1 = `${String(trial1.left.symbol).repeat(trial1.left.count)}vs${String(trial1.right.symbol).repeat(trial1.right.count)}`;
    expect(expectedText0).not.toBe(expectedText1);

    const { container } = render(
      <NumberStroopExercise
        ageGroup={4}
        seed={seed}
        initialState={{ ...createExerciseProgress(), level: 3 }}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(container.textContent).toContain(expectedText0);

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
    });

    // Unmittelbar nach Tastendruck und während der 500ms-Feedback-Phase bleibt Runde 0 sichtbar
    expect(container.textContent).toContain(expectedText0);
    expect(container.textContent).not.toContain(expectedText1);

    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(container.textContent).toContain(expectedText0);
    expect(container.textContent).not.toContain(expectedText1);

    // Nach Ablauf von FLASH_MS (500ms) erscheint Runde 1
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(container.textContent).toContain(expectedText1);
  });

  it('Level 1 (Äpfel): steigt nach c=3 korrekten neutralen Trials auf Level 2 auf', () => {
    const seed = 'stroop-apple-advance';
    const onLevelUp = vi.fn();

    render(
      <NumberStroopExercise
        ageGroup={4}
        seed={seed}
        initialState={{ ...createExerciseProgress(1), level: 1 }}
        onComplete={() => {}}
        onCancel={() => {}}
        onLevelUp={onLevelUp}
      />,
    );

    for (let i = 0; i < 3; i++) {
      const trial = generateStroopTrial(createTrialRng(seed, i), 1);
      act(() => {
        fireEvent.keyDown(window, { key: keyForSide(trial.correctSide) });
      });
      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]?.[0]).toMatchObject({ level: 2, totalTrials: 3 });
  });

  it('Level 3 (Ziffern): zählt nur inkongruente korrekte Trials für c=3 zum Aufstieg auf Level 4', () => {
    const seed = 'stroop-incong-advance';
    const onLevelUp = vi.fn();

    render(
      <NumberStroopExercise
        ageGroup={6}
        seed={seed}
        initialState={{ ...createExerciseProgress(3), level: 3 }}
        onComplete={() => {}}
        onCancel={() => {}}
        onLevelUp={onLevelUp}
      />,
    );

    let incongruentCorrect = 0;
    let sawCongruent = false;
    let total = 0;
    while (incongruentCorrect < 3 && total < 20) {
      const trial = generateStroopTrial(createTrialRng(seed, total), 3);
      act(() => {
        fireEvent.keyDown(window, { key: keyForSide(trial.correctSide) });
      });
      if (trial.type === 'incongruent') {
        incongruentCorrect += 1;
      } else {
        sawCongruent = true;
      }
      total += 1;
      if (incongruentCorrect < 3) {
        expect(onLevelUp).not.toHaveBeenCalled();
      }
      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(sawCongruent).toBe(true);
    expect(incongruentCorrect).toBe(3);
    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]?.[0]).toMatchObject({ level: 4, totalTrials: total });
  });

  it('Level 6: rendert Ziffern-Trial mit Δ=1 und hoher Ziffernsalienz', () => {
    const seed = 'stroop-l6-render';
    const trial = generateStroopTrial(createTrialRng(seed, 0), 6);
    expect(Math.abs(trial.left.count - trial.right.count)).toBe(1);
    expect(Math.abs(trial.left.symbol! - trial.right.symbol!)).toBeGreaterThanOrEqual(3);

    const expectedText = `${String(trial.left.symbol).repeat(trial.left.count)}vs${String(trial.right.symbol).repeat(trial.right.count)}`;

    const { container } = render(
      <NumberStroopExercise
        ageGroup={6}
        seed={seed}
        initialState={{ ...createExerciseProgress(6), level: 6 }}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(container.textContent).toContain(expectedText);
  });
});
