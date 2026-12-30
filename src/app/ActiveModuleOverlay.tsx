import { lazy, Suspense } from 'react';
import type { AssessmentPhase, Child, ExerciseId, ExerciseResult } from '../data/schema';
import type { ExerciseProgressState } from '../training/engine';
import { ErrorBoundary } from '../ui';
import type {
  ActiveStandaloneExercise,
  CompletedStandaloneExercise,
} from './useStandaloneSession';

const AssessmentRunner = lazy(() => import('../assessment/AssessmentRunner'));
const TrainingSessionRunner = lazy(() => import('../training/TrainingSessionRunner'));
const StandaloneExerciseView = lazy(() => import('./StandaloneExerciseView'));

export type ActiveModuleView = 'ASSESSMENT' | 'TRAINING_SESSION' | 'STANDALONE_EXERCISE';

interface ActiveModuleOverlayProps {
  view: ActiveModuleView;
  uid: string;
  child: Child;
  assessmentPhase: AssessmentPhase;
  sessionDay: number;
  dayExercises: ExerciseId[];
  standalone: {
    active: ActiveStandaloneExercise | null;
    completed: CompletedStandaloneExercise | null;
    saveError: { result: ExerciseResult; message: string } | null;
    handleLevelUp: (state: ExerciseProgressState) => void;
    handleComplete: (result: ExerciseResult) => Promise<void>;
    retrySave: () => Promise<void>;
    flushPendingAndReset: () => Promise<void>;
    restart: () => void;
  };
  onFinished: () => void;
}

function FullscreenFallback() {
  return (
    <div className="fixed inset-0 bg-sky-50 flex items-center justify-center text-slate-500 text-lg">
      Modul wird geladen…
    </div>
  );
}

/** Vollbild-Container für laufende Assessments, Trainingstage und freie Einzelübungen. */
export default function ActiveModuleOverlay({
  view,
  uid,
  child,
  assessmentPhase,
  sessionDay,
  dayExercises,
  standalone,
  onFinished,
}: ActiveModuleOverlayProps) {
  const handleClose = () => void standalone.flushPendingAndReset();
  const rawBudget = import.meta.env.VITE_SESSION_TARGET_DURATION_MS;
  const sessionTargetDurationMs =
    rawBudget && Number.isFinite(Number(rawBudget)) && Number(rawBudget) > 0
      ? Number(rawBudget)
      : undefined;

  return (
    <div className="fixed inset-0 bg-white z-50 overflow-hidden">
      <ErrorBoundary onReset={handleClose} hasCheckpoints={view !== 'ASSESSMENT'}>
        <Suspense fallback={<FullscreenFallback />}>
          {view === 'ASSESSMENT' && (
            <AssessmentRunner
              uid={uid}
              childId={child.id}
              ageGroup={child.ageGroup}
              phase={assessmentPhase}
              onFinished={onFinished}
              onCancel={handleClose}
            />
          )}
          {view === 'TRAINING_SESSION' && (
            <TrainingSessionRunner
              uid={uid}
              childId={child.id}
              ageGroup={child.ageGroup}
              sessionDay={sessionDay}
              exerciseIds={dayExercises}
              targetDurationMs={sessionTargetDurationMs}
              onFinished={onFinished}
              onCancel={handleClose}
            />
          )}
          {view === 'STANDALONE_EXERCISE' && standalone.active && (
            <StandaloneExerciseView
              ageGroup={child.ageGroup}
              active={standalone.active}
              completed={standalone.completed}
              saveError={standalone.saveError}
              onLevelUp={standalone.handleLevelUp}
              onComplete={(result) => void standalone.handleComplete(result)}
              onRetrySave={() => void standalone.retrySave()}
              onClose={handleClose}
              onRestart={standalone.restart}
            />
          )}
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
