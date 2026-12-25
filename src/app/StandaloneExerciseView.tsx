import { useState } from 'react';
import type { AgeGroup, ExerciseResult } from '../data/schema';
import { EXERCISE_COMPONENTS } from '../training/exercises';
import ExerciseCompletionModal from '../training/components/ExerciseCompletionModal';
import type { ExerciseProgressState } from '../training/engine';
import { ExerciseIntroCard } from '../training/shared/ExerciseIntroCard';
import type { ActiveStandaloneExercise, CompletedStandaloneExercise } from './useStandaloneSession';

interface StandaloneExerciseViewProps {
  ageGroup: AgeGroup;
  active: ActiveStandaloneExercise;
  completed: CompletedStandaloneExercise | null;
  saveError: { result: ExerciseResult; message: string } | null;
  onLevelUp: (state: ExerciseProgressState) => void;
  onComplete: (result: ExerciseResult) => void;
  onRetrySave: () => void;
  onClose: () => void;
  onRestart: () => void;
}

/**
 * Lazy-geladene Ausführungsansicht für freie Standalone-Einzelübungen.
 * Hält die 8 Übungskomponenten aus dem initialen Haupt-Chunk heraus.
 */
export default function StandaloneExerciseView({
  ageGroup,
  active,
  completed,
  saveError,
  onLevelUp,
  onComplete,
  onRetrySave,
  onClose,
  onRestart,
}: StandaloneExerciseViewProps) {
  const [startedKey, setStartedKey] = useState<string | null>(null);
  const exerciseKey = `${active.sessionId}:${active.id}`;

  if (startedKey !== exerciseKey) {
    return (
      <ExerciseIntroCard
        key={`intro-${exerciseKey}`}
        exerciseId={active.id}
        startLevel={active.initialLevel}
        onStart={() => setStartedKey(exerciseKey)}
        onCancel={onClose}
      />
    );
  }

  const StandaloneComponent = EXERCISE_COMPONENTS[active.id];

  return (
    <>
      <StandaloneComponent
        key={exerciseKey}
        ageGroup={ageGroup}
        seed={active.seed}
        initialState={active.initialState}
        onLevelUp={onLevelUp}
        onComplete={onComplete}
        onCancel={onClose}
      />

      {saveError && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-red-100 space-y-4">
            <h3 className="text-lg font-bold text-red-700">Speichern fehlgeschlagen</h3>
            <p className="text-sm text-slate-600">{saveError.message}</p>
            <p className="text-xs text-slate-500">
              Das Übungsergebnis befindet sich noch im Speicher und kann erneut gespeichert werden.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Ohne Speichern schließen
              </button>
              <button
                type="button"
                onClick={onRetrySave}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-purple-600 text-white hover:bg-purple-700"
              >
                Erneut speichern
              </button>
            </div>
          </div>
        </div>
      )}

      {completed && !saveError && (
        <ExerciseCompletionModal
          exerciseId={completed.id}
          result={completed.result}
          onClose={onClose}
          onRestart={onRestart}
        />
      )}
    </>
  );
}
