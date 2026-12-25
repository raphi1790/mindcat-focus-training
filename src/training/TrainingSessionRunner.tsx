import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  completeTrainingSession,
  findInProgressSession,
  listTrainingSessions,
  startTrainingSession,
  updateTrainingSessionProgress,
} from '../data/firestore';
import {
  clearPendingTrainingSession,
  downloadEmergencyBackup,
  loadPendingTrainingSession,
  savePendingTrainingSession,
  useBeforeUnloadWarning,
} from '../data/localBackup';
import type { AgeGroup, ExerciseId, ExerciseResult, TrainingSessionInput } from '../data/schema';
import { useConfirmInput } from '../platform/input';
import { now } from '../platform/timing';
import { Confetti, soundManager } from '../ui';
import { createExerciseProgress, type ExerciseProgressState } from './engine';
import { EXERCISE_COMPONENTS } from './exercises';
import { EXERCISE_ICONS, EXERCISE_LABELS } from './labels';
import { ExerciseIntroCard } from './shared/ExerciseIntroCard';
import RewardScreen from './RewardScreen';
import { starsForResult } from './rewards';
import {
  MAX_EXERCISES_PER_SESSION,
  SESSION_TARGET_DURATION_MS,
  buildSessionRotation,
  computeCarryOverLevels,
  shouldContinueSession,
  updateCarryOverLevel,
  type CarryOverMap,
} from './scheduler';

/**
 * Orchestriert einen Trainingstag (Vorbild: `AssessmentRunner`, erweitert in
 * Issue #70 um tagübergreifendes Level-Carry-Over und Rueda-Zeitbudget):
 * führt zuerst die Kernübungen des Tages aus und rotiert danach geordnet durch
 * das altersgerechte Curriculum, bis das Sitzungs-Zeitbudget (~35 Min.)
 * erreicht ist (sauberer Abschluss nach Übungsende, Cap `<= 25` Übungen).
 * Persistiert inkrementell mit Checkpointing nach jedem Level-Aufstieg.
 */

interface TrainingSessionRunnerProps {
  uid: string;
  childId: string;
  ageGroup: AgeGroup;
  sessionDay: number;
  exerciseIds: ExerciseId[];
  /** Ziel-Zeitbudget der Sitzung in ms (Default: 35 Min. nach Rueda 2005). */
  targetDurationMs?: number;
  onFinished: () => void;
  onCancel: () => void;
}

type RunnerState =
  | { step: 'init' }
  | { step: 'initError'; message: string }
  | { step: 'running'; index: number; results: ExerciseResult[]; initialState?: ExerciseProgressState }
  | { step: 'reward'; index: number; results: ExerciseResult[]; hasNext: boolean; elapsedMs: number }
  | { step: 'saving'; results: ExerciseResult[] }
  | { step: 'saveError'; results: ExerciseResult[]; message: string }
  | { step: 'done'; results: ExerciseResult[] };

function sessionSeedForDay(sessionDay: number): string {
  return `mindcat-v1:day${sessionDay}`;
}

/** Deterministischer Übungs-Seed; Wiederholungen im selben Tag erhalten `:r{k}`. */
function deriveExerciseSeed(sessionSeed: string, exerciseId: ExerciseId, occurrence: number): string {
  return occurrence === 0 ? `${sessionSeed}:${exerciseId}` : `${sessionSeed}:${exerciseId}:r${occurrence}`;
}

function countPriorOccurrences(queue: readonly ExerciseId[], index: number, exerciseId: ExerciseId): number {
  let count = 0;
  for (let i = 0; i < index; i++) {
    if (queue[i] === exerciseId) count += 1;
  }
  return count;
}

function sumExerciseDurations(results: readonly ExerciseResult[]): number {
  return results.reduce((sum, r) => sum + r.durationMs, 0);
}

function computeElapsedMs(
  results: readonly ExerciseResult[],
  baseElapsedMs: number,
  mountTs: number | null,
  pausedMs: number = 0,
): number {
  const fromResults = sumExerciseDurations(results);
  const fromClock =
    mountTs === null ? baseElapsedMs : baseElapsedMs + Math.max(0, now() - mountTs - pausedMs);
  return Math.max(fromResults, fromClock);
}

function carryOverInitialState(levels: CarryOverMap, exerciseId: ExerciseId): ExerciseProgressState | undefined {
  const level = levels[exerciseId] ?? 1;
  return level > 1 ? createExerciseProgress(level) : undefined;
}

function buildRewardStrip(
  rotationQueue: readonly ExerciseId[],
  coreCount: number,
  completedCount: number,
  hasNext: boolean,
): ExerciseId[] {
  const targetLen = hasNext
    ? Math.min(rotationQueue.length, Math.max(coreCount, completedCount + 1))
    : Math.min(rotationQueue.length, completedCount);
  return rotationQueue.slice(0, targetLen);
}

interface SessionInitContext {
  uid: string;
  childId: string;
  ageGroup: AgeGroup;
  sessionDay: number;
  sessionSeed: string;
  coreCount: number;
  rotationQueue: readonly ExerciseId[];
  targetDurationMs: number;
}

interface SessionInitOutcome {
  sessionId: string | null;
  carryOver: CarryOverMap;
  baseElapsedMs: number;
  nextState: RunnerState;
}

async function finalizeRecoveredSession(
  ctx: SessionInitContext,
  sessionId: string,
  results: ExerciseResult[],
  carryOver: CarryOverMap,
  baseElapsedMs: number,
): Promise<SessionInitOutcome> {
  savePendingTrainingSession(ctx.uid, ctx.childId, ctx.sessionDay, {
    ageGroupAtTest: ctx.ageGroup,
    rngSeed: ctx.sessionSeed,
    exercises: results,
  });
  try {
    await completeTrainingSession(ctx.uid, ctx.childId, sessionId, results);
    clearPendingTrainingSession(ctx.uid, ctx.childId, ctx.sessionDay);
    return { sessionId, carryOver, baseElapsedMs, nextState: { step: 'done', results } };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { sessionId, carryOver, baseElapsedMs, nextState: { step: 'saveError', results, message } };
  }
}

async function initializeTrainingSession(ctx: SessionInitContext): Promise<SessionInitOutcome> {
  const [existing, priorSessions] = await Promise.all([
    findInProgressSession(ctx.uid, ctx.childId, ctx.sessionDay),
    listTrainingSessions(ctx.uid, ctx.childId).catch(() => []),
  ]);
  let carryOver = computeCarryOverLevels(priorSessions, ctx.ageGroup);

  if (!existing) {
    const input: TrainingSessionInput = {
      sessionDay: ctx.sessionDay,
      ageGroupAtTest: ctx.ageGroup,
      rngSeed: ctx.sessionSeed,
      exercises: [],
    };
    const sessionId = await startTrainingSession(ctx.uid, ctx.childId, input);
    return {
      sessionId,
      carryOver,
      baseElapsedMs: 0,
      nextState: {
        step: 'running',
        index: 0,
        results: [],
        initialState: carryOverInitialState(carryOver, ctx.rotationQueue[0]!),
      },
    };
  }

  const pendingLocal = loadPendingTrainingSession(ctx.uid, ctx.childId, ctx.sessionDay);
  const results =
    pendingLocal && pendingLocal.exercises.length > existing.exercises.length
      ? pendingLocal.exercises
      : existing.exercises;
  for (const doneEx of results) {
    carryOver = updateCarryOverLevel(carryOver, doneEx);
  }
  const baseElapsedMs = sumExerciseDurations(results);

  const canContinue = shouldContinueSession({
    completedCount: results.length,
    coreCount: ctx.coreCount,
    elapsedMs: baseElapsedMs,
    targetDurationMs: ctx.targetDurationMs,
  });
  if (!canContinue) {
    return finalizeRecoveredSession(ctx, existing.id, results, carryOver, baseElapsedMs);
  }

  const resumeIndex = results.length;
  const nextId = ctx.rotationQueue[resumeIndex]!;
  const cp = existing.checkpoint;
  const cpState =
    cp?.engineState ??
    (cp as unknown as { exerciseState?: ExerciseProgressState } | undefined)?.exerciseState;
  const initialState =
    cp && cp.exerciseIndex === resumeIndex && cpState && !cpState.done
      ? cpState
      : carryOverInitialState(carryOver, nextId);

  return {
    sessionId: existing.id,
    carryOver,
    baseElapsedMs,
    nextState: { step: 'running', index: resumeIndex, results, initialState },
  };
}

export default function TrainingSessionRunner({
  uid,
  childId,
  ageGroup,
  sessionDay,
  exerciseIds,
  targetDurationMs = SESSION_TARGET_DURATION_MS,
  onFinished,
  onCancel,
}: TrainingSessionRunnerProps) {
  const sessionSeed = sessionSeedForDay(sessionDay);
  const rotationQueue = useMemo(
    () => buildSessionRotation(ageGroup, exerciseIds, MAX_EXERCISES_PER_SESSION),
    [ageGroup, exerciseIds],
  );
  const [state, setState] = useState<RunnerState>({ step: 'init' });
  const [introAcceptedKey, setIntroAcceptedKey] = useState<string | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const initRef = useRef(false);
  const pendingUpdateRef = useRef<Promise<void> | null>(null);
  const carryOverRef = useRef<CarryOverMap>({});
  const baseElapsedMsRef = useRef(0);
  const mountTsRef = useRef<number | null>(null);
  const introPausedMsRef = useRef(0);
  const introOpenedAtRef = useRef<number | null>(null);

  const activeExerciseKey =
    state.step === 'running' ? `${rotationQueue[state.index]}-${state.index}` : null;
  const isShowingIntro = activeExerciseKey !== null && introAcceptedKey !== activeExerciseKey;

  useEffect(() => {
    if (isShowingIntro && introOpenedAtRef.current === null) {
      introOpenedAtRef.current = now();
    } else if (!isShowingIntro && introOpenedAtRef.current !== null) {
      introPausedMsRef.current += Math.max(0, now() - introOpenedAtRef.current);
      introOpenedAtRef.current = null;
    }
  }, [isShowingIntro]);

  const acceptIntro = useCallback((exerciseKey: string) => {
    if (introOpenedAtRef.current !== null) {
      introPausedMsRef.current += Math.max(0, now() - introOpenedAtRef.current);
      introOpenedAtRef.current = null;
    }
    setIntroAcceptedKey(exerciseKey);
  }, []);

  useBeforeUnloadWarning(
    state.step === 'running' ||
      state.step === 'reward' ||
      state.step === 'saving' ||
      state.step === 'saveError',
  );

  useEffect(() => {
    if (initRef.current || rotationQueue.length === 0) return;
    initRef.current = true;
    mountTsRef.current = now();

    void initializeTrainingSession({
      uid,
      childId,
      ageGroup,
      sessionDay,
      sessionSeed,
      coreCount: exerciseIds.length,
      rotationQueue,
      targetDurationMs,
    })
      .then((outcome) => {
        sessionIdRef.current = outcome.sessionId;
        carryOverRef.current = outcome.carryOver;
        baseElapsedMsRef.current = outcome.baseElapsedMs;
        setState(outcome.nextState);
      })
      .catch((err) => {
        console.error('Trainingssitzung konnte nicht initialisiert werden', err);
        setState({ step: 'initError', message: err instanceof Error ? err.message : String(err) });
      });
  }, [uid, childId, sessionDay, ageGroup, sessionSeed, exerciseIds.length, rotationQueue, targetDurationMs]);

  const handleLevelUp = useCallback(
    (index: number, engineState: ExerciseProgressState) => {
      const sessionId = sessionIdRef.current;
      if (!sessionId) return;
      const promise = updateTrainingSessionProgress(uid, childId, sessionId, {
        checkpoint: { exerciseIndex: index, exerciseId: rotationQueue[index]!, engineState },
      }).catch((err) => console.error('Checkpoint konnte nicht gespeichert werden', err));
      pendingUpdateRef.current = promise;
    },
    [uid, childId, rotationQueue],
  );

  const handleCancel = useCallback(async () => {
    if (pendingUpdateRef.current) {
      try {
        await pendingUpdateRef.current;
      } catch {
        // ignore
      }
    }
    onCancel();
  }, [onCancel]);

  const handleExerciseComplete = useCallback(
    (index: number, prevResults: ExerciseResult[], result: ExerciseResult) => {
      const results = [...prevResults, result];
      carryOverRef.current = updateCarryOverLevel(carryOverRef.current, result);
      const elapsedMs = computeElapsedMs(
        results,
        baseElapsedMsRef.current,
        mountTsRef.current,
        introPausedMsRef.current,
      );
      const hasNext = shouldContinueSession({
        completedCount: results.length,
        coreCount: exerciseIds.length,
        elapsedMs,
        targetDurationMs,
      });

      setState({ step: 'reward', index, results, hasNext, elapsedMs });

      const sessionId = sessionIdRef.current;
      if (!sessionId) return;
      const nextIndex = index + 1;
      const nextId = rotationQueue[nextIndex];
      const progress =
        hasNext && nextId
          ? {
              exercises: results,
              checkpoint: {
                exerciseIndex: nextIndex,
                exerciseId: nextId,
                engineState: createExerciseProgress(carryOverRef.current[nextId] ?? 1),
              },
            }
          : { exercises: results };
      const promise = updateTrainingSessionProgress(uid, childId, sessionId, progress).catch((err) =>
        console.error('Zwischenstand konnte nicht gespeichert werden', err),
      );
      pendingUpdateRef.current = promise;
    },
    [uid, childId, exerciseIds.length, rotationQueue, targetDurationMs],
  );

  const finish = useCallback(
    async (results: ExerciseResult[]) => {
      savePendingTrainingSession(uid, childId, sessionDay, {
        ageGroupAtTest: ageGroup,
        rngSeed: sessionSeed,
        exercises: results,
      });
      setState({ step: 'saving', results });
      const sessionId = sessionIdRef.current;
      try {
        if (!sessionId) throw new Error('Keine aktive Sitzung');
        await completeTrainingSession(uid, childId, sessionId, results);
        clearPendingTrainingSession(uid, childId, sessionDay);
        setState({ step: 'done', results });
      } catch (err) {
        console.error('Trainingssitzung konnte nicht abgeschlossen werden', err);
        setState({
          step: 'saveError',
          results,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [uid, childId, sessionDay, ageGroup, sessionSeed],
  );

  const handleDownloadBackup = useCallback(
    (results: ExerciseResult[]) => {
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadEmergencyBackup(`mindcat-training-tag${sessionDay}-${dateStamp}.json`, {
        exportedAt: new Date().toISOString(),
        childId,
        sessionDay,
        ageGroupAtTest: ageGroup,
        rngSeed: sessionSeed,
        exercises: results,
      });
    },
    [childId, sessionDay, ageGroup, sessionSeed],
  );

  const continueAfterReward = useCallback(() => {
    setState((prev) => {
      if (prev.step !== 'reward') return prev;
      if (prev.hasNext && prev.index + 1 < rotationQueue.length) {
        const nextIndex = prev.index + 1;
        const nextId = rotationQueue[nextIndex]!;
        return {
          step: 'running',
          index: nextIndex,
          results: prev.results,
          initialState: carryOverInitialState(carryOverRef.current, nextId),
        };
      }
      queueMicrotask(() => void finish(prev.results));
      return { step: 'saving', results: prev.results };
    });
  }, [rotationQueue, finish]);

  if (rotationQueue.length === 0) return null;

  if (state.step === 'init') {
    return (
      <ScreenFrame>
        <div className="text-6xl mb-6 animate-pulse">🐱</div>
        <h2 className="text-3xl font-bold text-slate-800 mb-2">Trainingstag wird vorbereitet…</h2>
        <p className="text-slate-500">Einen Moment bitte.</p>
      </ScreenFrame>
    );
  }

  if (state.step === 'initError') {
    return <SessionInitError message={state.message} onCancel={onCancel} />;
  }

  if (state.step === 'running') {
    const exerciseId = rotationQueue[state.index]!;
    const { index, results, initialState } = state;
    const exerciseKey = `${exerciseId}-${index}`;
    if (introAcceptedKey !== exerciseKey) {
      return (
        <ExerciseIntroCard
          key={`intro-${exerciseKey}`}
          exerciseId={exerciseId}
          startLevel={initialState?.level}
          sessionBadge={`Übung ${index + 1}`}
          onStart={() => acceptIntro(exerciseKey)}
          onCancel={handleCancel}
        />
      );
    }
    const ExerciseComponent = EXERCISE_COMPONENTS[exerciseId];
    const occurrence = countPriorOccurrences(rotationQueue, index, exerciseId);
    return (
      <ExerciseComponent
        key={exerciseKey}
        ageGroup={ageGroup}
        seed={deriveExerciseSeed(sessionSeed, exerciseId, occurrence)}
        initialState={initialState}
        onLevelUp={(engineState) => handleLevelUp(index, engineState)}
        onCancel={handleCancel}
        onComplete={(result) => handleExerciseComplete(index, results, result)}
      />
    );
  }

  if (state.step === 'reward') {
    const finished = state.results[state.results.length - 1]!;
    const completedCount = state.index + 1;
    const strip = buildRewardStrip(rotationQueue, exerciseIds.length, completedCount, state.hasNext);
    return (
      <RewardScreen
        exerciseId={finished.exerciseId}
        stars={starsForResult(finished)}
        dayExerciseIds={strip}
        completedCount={completedCount}
        isLastExercise={!state.hasNext}
        sessionProgress={
          targetDurationMs > 0 ? { elapsedMs: state.elapsedMs, targetDurationMs } : undefined
        }
        onContinue={continueAfterReward}
      />
    );
  }

  if (state.step === 'saving') {
    return (
      <ScreenFrame>
        <div className="text-6xl mb-6 animate-pulse">💾</div>
        <h2 className="text-3xl font-bold text-slate-800 mb-2">Trainingstag wird gespeichert…</h2>
        <p className="text-slate-500">Einen Moment bitte.</p>
      </ScreenFrame>
    );
  }

  if (state.step === 'saveError') {
    return (
      <SessionSaveError
        message={state.message}
        onRetry={() => void finish(state.results)}
        onDownload={() => handleDownloadBackup(state.results)}
        onExit={handleCancel}
      />
    );
  }

  return <SessionCelebration sessionDay={sessionDay} results={state.results} onFinished={onFinished} />;
}

/** Startfehler-Ansicht mit Tastatur-/Arcade-Rückkehr. */
function SessionInitError({ message, onCancel }: { message: string; onCancel: () => void }) {
  useConfirmInput(onCancel);
  return (
    <ScreenFrame>
      <div className="text-6xl mb-6">⚠️</div>
      <h2 className="text-3xl font-bold text-slate-800 mb-4">Start fehlgeschlagen</h2>
      <p className="text-sm text-slate-400 mb-8 break-words">{message}</p>
      <button
        onClick={onCancel}
        className="w-full bg-purple-600 text-white font-bold py-4 rounded-2xl hover:bg-purple-700 transition-colors text-xl cursor-pointer"
      >
        Zurück zum Dashboard
      </button>
      <p className="text-xs text-slate-400 mt-3">Arcade-Button oder Enter drücken</p>
    </ScreenFrame>
  );
}

/** Speicherfehler-Ansicht mit Retry, JSON-Notfall-Download & sicherem Ausstieg. */
function SessionSaveError({
  message,
  onRetry,
  onDownload,
  onExit,
}: {
  message: string;
  onRetry: () => void;
  onDownload: () => void;
  onExit: () => void;
}) {
  const [confirmingExit, setConfirmingExit] = useState(false);
  useConfirmInput(onRetry, { enabled: !confirmingExit });

  return (
    <ScreenFrame>
      <div className="text-6xl mb-6">⚠️</div>
      <h2 className="text-3xl font-bold text-slate-800 mb-4">Speichern fehlgeschlagen</h2>
      <p className="text-slate-600 mb-2">
        Die Ergebnisse wurden lokal zwischengespeichert und können zusätzlich als Notfall-Backup
        heruntergeladen werden.
      </p>
      <p className="text-sm text-slate-400 mb-6 break-words">{message}</p>
      <div className="space-y-3">
        <button
          onClick={onRetry}
          className="w-full bg-purple-600 text-white font-bold py-4 rounded-2xl hover:bg-purple-700 transition-colors text-xl cursor-pointer"
        >
          Erneut versuchen
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 rounded-xl transition-colors cursor-pointer"
        >
          Notfall-Backup als JSON herunterladen
        </button>

        {confirmingExit ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 space-y-3">
            <p>
              Wirklich zum Dashboard zurückkehren? Der bisherige Trainingsstand bleibt lokal und als
              laufende Sitzung erhalten.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onExit}
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold py-2 rounded-lg cursor-pointer"
              >
                Ja, zurück zum Dashboard
              </button>
              <button
                type="button"
                onClick={() => setConfirmingExit(false)}
                className="flex-1 border border-slate-300 bg-white text-slate-700 font-medium py-2 rounded-lg cursor-pointer"
              >
                Hier bleiben
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingExit(true)}
            className="w-full border border-slate-300 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            Abbrechen / Zurück zum Dashboard
          </button>
        )}
      </div>
      <p className="text-xs text-slate-400 mt-3">Arcade-Button oder Enter drücken für Retry</p>
    </ScreenFrame>
  );
}

/** Tagesabschluss-Feier: Konfetti, Fanfare, Sterne-Bilanz (Plan §6.3). */
function SessionCelebration({
  sessionDay,
  results,
  onFinished,
}: {
  sessionDay: number;
  results: ExerciseResult[];
  onFinished: () => void;
}) {
  useEffect(() => {
    soundManager.play('fanfare');
  }, []);

  useConfirmInput(onFinished);

  const totalStars = results.reduce((sum, r) => sum + starsForResult(r), 0);

  return (
    <ScreenFrame wide>
      <Confetti />
      <div className="text-7xl mb-4 animate-pop">🏆</div>
      <h2 className="text-4xl font-extrabold text-slate-800 mb-2">
        Trainingstag {sessionDay} geschafft!
      </h2>
      <p className="text-xl text-slate-600 mb-2">
        {results.length} {results.length === 1 ? 'Übung' : 'Übungen'} abgeschlossen — super gemacht!
      </p>
      <p className="text-2xl mb-8" aria-label={`${totalStars} Sterne gesammelt`}>
        {totalStars} × ⭐ gesammelt
      </p>

      <div className="text-left bg-slate-50 rounded-2xl p-6 mb-6 space-y-2">
        {results.map((r, idx) => (
          <div key={`${r.exerciseId}-${idx}`} className="flex justify-between items-center text-sm gap-4">
            <span className="text-slate-500 flex items-center gap-2">
              <span className="text-lg">{EXERCISE_ICONS[r.exerciseId]}</span>
              {EXERCISE_LABELS[r.exerciseId]}
            </span>
            <span className="font-semibold text-slate-700 shrink-0 flex items-center gap-3">
              <span>
                Level {r.highestLevel} · {r.trials} Durchläufe
              </span>
              <span aria-label={`${starsForResult(r)} von 3 Sternen`}>
                {'⭐'.repeat(starsForResult(r))}
                <span className="opacity-25 grayscale">{'⭐'.repeat(3 - starsForResult(r))}</span>
              </span>
            </span>
          </div>
        ))}
      </div>

      <button
        onClick={onFinished}
        className="w-full bg-purple-600 text-white font-bold py-4 rounded-2xl hover:bg-purple-700 transition-colors text-xl cursor-pointer"
      >
        Zurück zum Dashboard
      </button>
      <p className="text-xs text-slate-400 mt-3">Arcade-Button oder Enter drücken</p>
    </ScreenFrame>
  );
}

function ScreenFrame({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-40 bg-sky-50 flex items-center justify-center overflow-auto">
      <div
        className={`text-center p-10 bg-white rounded-3xl shadow-sm border border-slate-100 mx-4 my-8 ${wide ? 'max-w-2xl w-full' : 'max-w-xl'}`}
      >
        {children}
      </div>
    </div>
  );
}
