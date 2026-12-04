// @vitest-environment jsdom
import { StrictMode, act, type ReactNode } from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useExerciseEngine } from './useExerciseEngine';
import { createExerciseProgress, type LevelConfig } from './exerciseProgress';

/**
 * AP6 (Fix-Plan Testrunde 1): Der Engine-Hook trägt den Resume-Anschluss —
 * `initialState` (Wiedereinstieg an einem Checkpoint) und `onLevelUp`
 * (Checkpoint nach jedem Level-Aufstieg). Beides muss StrictMode-fest sein.
 */

afterEach(cleanup);

const CONFIG: LevelConfig = { levels: 3, minTrials: 6, advanceStreak: 2 };

function strictWrapper({ children }: { children: ReactNode }) {
  return <StrictMode>{children}</StrictMode>;
}

describe('useExerciseEngine — Resume & Checkpoint (AP6)', () => {
  it('onLevelUp feuert nach jedem Level-Aufstieg mit dem neuen Zustand', () => {
    const onLevelUp = vi.fn();
    const { result } = renderHook(() => useExerciseEngine('side', CONFIG, () => {}, { onLevelUp }));

    expect(result.current.state.level).toBe(1);
    expect(onLevelUp).not.toHaveBeenCalled();

    // advanceStreak = 2 → zwei korrekte Trials steigen ein Level auf.
    act(() => result.current.recordTrial({ result: 'correct' }));
    act(() => result.current.recordTrial({ result: 'correct' }));

    expect(result.current.state.level).toBe(2);
    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]![0].level).toBe(2);

    act(() => result.current.recordTrial({ result: 'correct' }));
    act(() => result.current.recordTrial({ result: 'correct' }));

    expect(result.current.state.level).toBe(3);
    expect(onLevelUp).toHaveBeenCalledTimes(2);
    expect(onLevelUp.mock.calls[1]![0].level).toBe(3);
  });

  it('initialState setzt den Startzustand (Resume) und feuert onLevelUp nicht beim Mount', () => {
    const onLevelUp = vi.fn();
    const resume = { ...createExerciseProgress(), level: 3, totalTrials: 11, correct: 9 };
    const { result } = renderHook(() =>
      useExerciseEngine('chase', CONFIG, () => {}, { initialState: resume, onLevelUp }),
    );

    expect(result.current.state.level).toBe(3);
    expect(result.current.state.totalTrials).toBe(11);
    expect(onLevelUp).not.toHaveBeenCalled();
  });

  it('onLevelUp feuert auch unter StrictMode genau einmal pro Aufstieg', () => {
    const onLevelUp = vi.fn();
    const { result } = renderHook(
      () => useExerciseEngine('maze', CONFIG, () => {}, { onLevelUp }),
      { wrapper: strictWrapper },
    );

    act(() => result.current.recordTrial({ result: 'correct' }));
    act(() => result.current.recordTrial({ result: 'correct' }));

    expect(result.current.state.level).toBe(2);
    expect(onLevelUp).toHaveBeenCalledTimes(1);
  });

  it('akkumuliert durationMs aus initialState bei onLevelUp', () => {
    const onLevelUp = vi.fn();
    const resume = { ...createExerciseProgress(1), durationMs: 15000 };
    const { result } = renderHook(() =>
      useExerciseEngine('side', CONFIG, () => {}, { initialState: resume, onLevelUp }),
    );

    act(() => result.current.recordTrial({ result: 'correct' }));
    act(() => result.current.recordTrial({ result: 'correct' }));

    expect(result.current.state.level).toBe(2);
    expect(onLevelUp).toHaveBeenCalledTimes(1);
    const updatedState = onLevelUp.mock.calls[0]![0];
    expect(updatedState.level).toBe(2);
    expect(updatedState.durationMs).toBeGreaterThanOrEqual(15000);
  });

  it('akkumuliert durationMs aus initialState bei Übungsabschluss (onComplete)', () => {
    let completedResult: import('../../data/schema').ExerciseResult | undefined;
    // CONFIG: levels: 3, minTrials: 6, advanceStreak: 2
    // Realistischer Checkpoint nach Abschluss von Level 1 & 2 (perLevel hat 3 Einträge)
    const resume = {
      ...createExerciseProgress(3),
      level: 3,
      totalTrials: 4,
      correct: 4,
      durationMs: 40000,
      perLevel: [
        { level: 1, trials: 2, correct: 2, errors: 0, missed: 0 },
        { level: 2, trials: 2, correct: 2, errors: 0, missed: 0 },
        { level: 3, trials: 0, correct: 0, errors: 0, missed: 0 },
      ],
    };
    const { result } = renderHook(() =>
      useExerciseEngine(
        'side',
        CONFIG,
        (res) => {
          completedResult = res;
        },
        { initialState: resume },
      ),
    );

    // 2 more correct trials on level 3 reaches streak 2 AND totalTrials 6 -> done!
    act(() => result.current.recordTrial({ result: 'correct' }));
    act(() => result.current.recordTrial({ result: 'correct' }));

    expect(result.current.state.done).toBe(true);
    expect(completedResult).toBeDefined();
    expect(completedResult!.levelsCompleted).toBe(3);
    expect(completedResult!.highestLevel).toBe(3);
    expect(completedResult!.trials).toBe(6);
    expect(completedResult!.durationMs).toBeGreaterThanOrEqual(40000);
  });

  it('protokolliert rawEvents standardmäßig für jeden Trial und erhält sie über Checkpoint-Resume hinweg', () => {
    let checkpointState: import('./exerciseProgress').ExerciseProgressState | undefined;
    let completedResult: import('../../data/schema').ExerciseResult | undefined;

    // Durchlauf 1: 2 Trials + 1 Hilfs-Event → Level-Up-Checkpoint sichern
    const first = renderHook(() =>
      useExerciseEngine('side', CONFIG, () => {}, {
        onLevelUp: (s) => {
          checkpointState = s;
        },
      }),
    );

    act(() => first.result.current.logEvent({ type: 'wallBump', level: 1 }));
    act(() => first.result.current.recordTrial({ result: 'correct' }, { hit: 'grass' }));
    act(() => first.result.current.recordTrial({ result: 'correct' }, { hit: 'grass' }));

    expect(checkpointState).toBeDefined();
    expect(checkpointState!.level).toBe(2);
    expect(checkpointState!.rawEvents).toHaveLength(3);
    expect(checkpointState!.rawEvents?.[0]).toEqual({ type: 'wallBump', level: 1 });
    expect(checkpointState!.rawEvents?.[1]).toMatchObject({
      trialIndex: 0,
      level: 1,
      result: 'correct',
      hit: 'grass',
    });

    first.unmount();

    // Durchlauf 2: Reload / Resume ab Checkpoint bis Abschluss
    const second = renderHook(() =>
      useExerciseEngine(
        'side',
        CONFIG,
        (res) => {
          completedResult = res;
        },
        { initialState: checkpointState },
      ),
    );

    act(() => second.result.current.recordTrial({ result: 'correct' }, { hit: 'grass' }));
    act(() => second.result.current.recordTrial({ result: 'correct' }, { hit: 'grass' }));
    act(() => second.result.current.recordTrial({ result: 'correct' }, { hit: 'grass' }));
    act(() => second.result.current.recordTrial({ result: 'correct' }, { hit: 'grass' }));

    expect(completedResult).toBeDefined();
    // 1 wallBump + 2 Pre-Reload-Trials + 4 Post-Reload-Trials = 7 Events vollständig erhalten!
    expect(completedResult!.rawEvents).toHaveLength(7);
    expect(completedResult!.rawEvents?.[0]).toEqual({ type: 'wallBump', level: 1 });
    expect(completedResult!.rawEvents?.[6]).toMatchObject({
      trialIndex: 5,
      level: 3,
      result: 'correct',
      hit: 'grass',
    });
  });

  it('Level-Resume auf Level > 1 startet auf dem gespeicherten Level und fällt nicht auf 1 zurück', () => {
    const onLevelUp = vi.fn();
    const resume = {
      ...createExerciseProgress(2),
      level: 2,
      totalTrials: 5,
      correct: 4,
      errors: 1,
    };
    const { result } = renderHook(() =>
      useExerciseEngine('side', CONFIG, () => {}, { initialState: resume, onLevelUp }),
    );

    expect(result.current.state.level).toBe(2);
    expect(result.current.state.totalTrials).toBe(5);

    // Ein Fehler setzt den Streak zurück, aber das Level bleibt bei 2
    act(() => result.current.recordTrial({ result: 'error' }));
    expect(result.current.state.level).toBe(2);
    expect(result.current.state.streak).toBe(0);
    expect(result.current.state.errors).toBe(2);

    // Zwei korrekte Trials steigen auf Level 3 auf
    act(() => result.current.recordTrial({ result: 'correct' }));
    act(() => result.current.recordTrial({ result: 'correct' }));
    expect(result.current.state.level).toBe(3);
    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]![0].level).toBe(3);
  });
});
