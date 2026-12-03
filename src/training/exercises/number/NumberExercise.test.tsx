// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTrialRng } from '../../../platform/rng';
import { createExerciseProgress } from '../../engine';
import { generateNumberTrial } from './generator';
import NumberExercise from './NumberExercise';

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

describe('NumberExercise (Rueda 2005 Ziffer-Mengen-2AFC)', () => {
  it('rendert arabische Zielziffer und zwei Stern-Mengen entsprechend dem Trial-RNG', () => {
    const seed = 'number-render-seed';
    const expected = generateNumberTrial(createTrialRng(seed, 0), 1);

    const { getByTestId } = render(
      <NumberExercise ageGroup={4} seed={seed} onComplete={() => {}} onCancel={() => {}} />,
    );

    expect(getByTestId('number-target').textContent).toBe(String(expected.target));
    const leftCard = getByTestId('number-side-L');
    const rightCard = getByTestId('number-side-R');
    expect(leftCard.getAttribute('data-count')).toBe(String(expected.left.count));
    expect(rightCard.getAttribute('data-count')).toBe(String(expected.right.count));
    expect(leftCard.querySelectorAll('span')).toHaveLength(expected.left.count);
    expect(rightCard.querySelectorAll('span')).toHaveLength(expected.right.count);
  });

  it('behält Zielziffer und Mengen während der 500ms-Feedback-Phase bei und wechselt erst danach', () => {
    const seed = 'number-flash-seed';
    const trial0 = generateNumberTrial(createTrialRng(seed, 0), 3);
    const trial1 = generateNumberTrial(createTrialRng(seed, 1), 3);
    const sig = (t: typeof trial0) => `${t.target}:${t.left.count}-${t.right.count}`;
    expect(sig(trial0)).not.toBe(sig(trial1));

    const { getByTestId } = render(
      <NumberExercise
        ageGroup={4}
        seed={seed}
        initialState={{ ...createExerciseProgress(), level: 3 }}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );

    const currentSig = () =>
      `${getByTestId('number-target').textContent}:${getByTestId('number-side-L').getAttribute('data-count')}-${getByTestId('number-side-R').getAttribute('data-count')}`;

    expect(currentSig()).toBe(sig(trial0));

    act(() => {
      fireEvent.keyDown(window, { key: keyForSide(trial0.correctSide) });
    });

    // Während der 500ms-Feedback-Phase bleibt Trial 0 sichtbar
    expect(currentSig()).toBe(sig(trial0));
    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(currentSig()).toBe(sig(trial0));

    // Erst nach 500ms erscheint Trial 1
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(currentSig()).toBe(sig(trial1));
  });

  it('steigt nach c=9 korrekten 2AFC-Antworten in Folge auf Level 2 auf', () => {
    const seed = 'number-advance-seed';
    const onLevelUp = vi.fn();

    render(
      <NumberExercise
        ageGroup={4}
        seed={seed}
        onComplete={() => {}}
        onCancel={() => {}}
        onLevelUp={onLevelUp}
      />,
    );

    for (let i = 0; i < 8; i++) {
      const trial = generateNumberTrial(createTrialRng(seed, i), 1);
      act(() => {
        fireEvent.keyDown(window, { key: keyForSide(trial.correctSide) });
      });
      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(onLevelUp).not.toHaveBeenCalled();

    const ninth = generateNumberTrial(createTrialRng(seed, 8), 1);
    act(() => {
      fireEvent.keyDown(window, { key: keyForSide(ninth.correctSide) });
    });

    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]?.[0]).toMatchObject({ level: 2, totalTrials: 9 });
  });

  it('setzt den Streak bei falscher Wahl zurück und beendet erst nach a=5, b=45, c=9', () => {
    const seed = 'number-complete-seed';
    const onComplete = vi.fn();

    render(
      <NumberExercise
        ageGroup={6}
        seed={seed}
        initialState={{
          ...createExerciseProgress(5),
          level: 5,
          totalTrials: 36,
          correct: 36,
          perLevel: [{ level: 5, trials: 36, correct: 36, errors: 0 }],
        }}
        onComplete={onComplete}
        onCancel={() => {}}
      />,
    );

    // 1 Fehler zu Beginn setzt Streak auf 0, totalTrials = 37
    const first = generateNumberTrial(createTrialRng(seed, 36), 5);
    const wrongSide = first.correctSide === 'L' ? 'R' : 'L';
    act(() => {
      fireEvent.keyDown(window, { key: keyForSide(wrongSide) });
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    // Danach 9 korrekte Antworten in Folge (totalTrials 37..45 → Abschluss bei 46 >= 45)
    for (let t = 37; t < 46; t++) {
      const trial = generateNumberTrial(createTrialRng(seed, t), 5);
      act(() => {
        fireEvent.keyDown(window, { key: keyForSide(trial.correctSide) });
      });
      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0]?.[0]).toMatchObject({
      exerciseId: 'number',
      highestLevel: 5,
      trials: 46,
      errors: 1,
    });
  });
});
