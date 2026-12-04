import { useCallback, useRef, useState } from 'react';
import {
  completeTrainingSession,
  findInProgressStandaloneSession,
  getLatestStandaloneLevel,
  startStandaloneSession,
  updateTrainingSessionProgress,
} from '../data/firestore';
import type { AgeGroup, ExerciseId, ExerciseResult } from '../data/schema';
import { createExerciseProgress, type ExerciseProgressState } from '../training/engine';

export interface ActiveStandaloneExercise {
  id: ExerciseId;
  seed: string;
  sessionId: string;
  initialLevel: number;
  initialState: ExerciseProgressState;
}

export interface CompletedStandaloneExercise {
  id: ExerciseId;
  result: ExerciseResult;
}

interface UseStandaloneSessionParams {
  uid: string;
  childId: string;
  ageGroup: AgeGroup;
  onEnterExercise: () => void;
  onExitToDashboard: () => void;
}

/**
 * Verwaltet Start, Checkpoint-Persistenz, Abschluss und Fehlerbehandlung freier
 * Standalone-Einzelübungen (Freier Modus). Verschluckt weder Start- noch
 * Speicherfehler stillschweigend.
 */
export function useStandaloneSession({
  uid,
  childId,
  ageGroup,
  onEnterExercise,
  onExitToDashboard,
}: UseStandaloneSessionParams) {
  const [active, setActive] = useState<ActiveStandaloneExercise | null>(null);
  const [completed, setCompleted] = useState<CompletedStandaloneExercise | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ result: ExerciseResult; message: string } | null>(
    null,
  );
  const pendingSaveRef = useRef<Promise<void> | null>(null);

  const start = useCallback(
    async (id: ExerciseId) => {
      setStartError(null);
      setSaveError(null);
      setCompleted(null);
      const seed = `mindcat-v1:practice:${id}`;
      try {
        const existing = await findInProgressStandaloneSession(uid, childId, id);
        const cp = existing?.checkpoint;
        const cpState = cp?.engineState ?? cp?.exerciseState;
        if (existing && cpState && !cpState.done) {
          setActive({
            id,
            seed,
            sessionId: existing.id,
            initialLevel: cpState.level,
            initialState: cpState,
          });
          onEnterExercise();
          return;
        }

        const initialLevel = await getLatestStandaloneLevel(uid, childId, id);
        const sessionId = await startStandaloneSession(uid, childId, {
          exerciseId: id,
          ageGroup,
          rngSeed: seed,
          initialLevel,
        });
        setActive({
          id,
          seed,
          sessionId,
          initialLevel,
          initialState: { ...createExerciseProgress(initialLevel), level: initialLevel },
        });
        onEnterExercise();
      } catch (err) {
        console.error('Standalone-Übung konnte nicht initialisiert werden', err);
        const detail = err instanceof Error ? err.message : 'Unbekannter Fehler';
        setStartError(
          `Die Einzelübung konnte nicht in der Datenbank gestartet werden (${detail}). Bitte erneut versuchen.`,
        );
      }
    },
    [uid, childId, ageGroup, onEnterExercise],
  );

  const handleLevelUp = useCallback(
    (engineState: ExerciseProgressState) => {
      if (!active?.sessionId) return;
      setActive((prev) =>
        prev ? { ...prev, initialLevel: engineState.level, initialState: engineState } : null,
      );
      const promise = updateTrainingSessionProgress(uid, childId, active.sessionId, {
        checkpoint: {
          exerciseIndex: 0,
          exerciseId: active.id,
          engineState,
        },
      }).catch((err) => console.error('Standalone-Checkpoint konnte nicht gespeichert werden', err));
      pendingSaveRef.current = promise;
    },
    [uid, childId, active],
  );

  const persistCompletion = useCallback(
    async (session: ActiveStandaloneExercise, result: ExerciseResult) => {
      setSaveError(null);
      try {
        await completeTrainingSession(uid, childId, session.sessionId, [result]);
        setCompleted({ id: session.id, result });
      } catch (err) {
        console.error('Standalone-Sitzung konnte nicht abgeschlossen werden', err);
        const detail = err instanceof Error ? err.message : 'Unbekannter Fehler';
        setSaveError({
          result,
          message: `Ergebnis konnte nicht gespeichert werden (${detail}).`,
        });
      }
    },
    [uid, childId],
  );

  const handleComplete = useCallback(
    async (result: ExerciseResult) => {
      if (!active) return;
      await persistCompletion(active, result);
    },
    [active, persistCompletion],
  );

  const retrySave = useCallback(async () => {
    if (!active || !saveError) return;
    await persistCompletion(active, saveError.result);
  }, [active, saveError, persistCompletion]);

  const flushPendingAndReset = useCallback(async () => {
    if (pendingSaveRef.current) {
      try {
        await pendingSaveRef.current;
      } catch {
        // bereits geloggt
      }
    }
    setCompleted(null);
    setSaveError(null);
    setActive(null);
    onExitToDashboard();
  }, [onExitToDashboard]);

  const restart = useCallback(() => {
    const id = completed?.id ?? active?.id;
    setCompleted(null);
    setSaveError(null);
    if (id) {
      void start(id);
    }
  }, [completed, active, start]);

  return {
    active,
    completed,
    startError,
    saveError,
    start,
    handleLevelUp,
    handleComplete,
    retrySave,
    flushPendingAndReset,
    restart,
  };
}
