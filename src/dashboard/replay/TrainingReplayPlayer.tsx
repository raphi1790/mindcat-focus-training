import { useMemo, useState } from 'react';
import type { ExerciseResult, TrainingSession } from '../../data/schema';
import { EXERCISE_ICONS, EXERCISE_LABELS } from '../../training/labels';
import { countPriorOccurrences, deriveExerciseSeed } from '../../training/scheduler';
import ReplayControls from './ReplayControls';
import TrainingArenaStage from './TrainingArenaStage';
import TrainingSelectionStage from './TrainingSelectionStage';
import { formatDisplayDate, isArenaExercise, normalizeTrialEvents } from './types';
import { useReplayPlayback } from './useReplayPlayback';

interface TrainingReplayPlayerProps {
  sessions: TrainingSession[];
}

function LegacyExerciseFallback({ exercise }: { exercise: ExerciseResult }) {
  return (
    <div
      data-testid="legacy-fallback"
      className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
    >
      <p className="text-xs text-amber-900 font-medium">
        Für diesen älteren Übungsblock liegen keine einzelnen Trial-Ereignisse (<code>rawEvents</code>)
        vor. Stattdessen wird die gespeicherte Level-Zusammenfassung angezeigt.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-amber-200 text-amber-800">
              <th className="py-1.5 pr-3">Level</th>
              <th className="py-1.5 pr-3">Trials</th>
              <th className="py-1.5 pr-3">Korrekt</th>
              <th className="py-1.5 pr-3">Fehler</th>
              <th className="py-1.5">Missed</th>
            </tr>
          </thead>
          <tbody>
            {exercise.perLevel.map((row, idx) => (
              <tr key={`${row.level}-${idx}`} className="border-b border-amber-100 text-slate-700">
                <td className="py-1 pr-3 font-semibold">Level {row.level}</td>
                <td className="py-1 pr-3 tabular-nums">{row.trials}</td>
                <td className="py-1 pr-3 tabular-nums">{row.correct}</td>
                <td className="py-1 pr-3 tabular-nums">{row.errors}</td>
                <td className="py-1 tabular-nums">{row.missed ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function TrainingReplayPlayer({ sessions }: TrainingReplayPlayerProps) {
  const protocolSessions = useMemo(
    () =>
      [...sessions]
        .filter((s) => s.exercises.length > 0)
        .sort((a, b) => (a.sessionDay || 99) - (b.sessionDay || 99)),
    [sessions],
  );

  const [sessionIndex, setSessionIndex] = useState(0);
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [trialPos, setTrialPos] = useState(0);

  const safeSessionIndex = Math.min(sessionIndex, Math.max(0, protocolSessions.length - 1));
  const activeSession = protocolSessions[safeSessionIndex];
  const safeExerciseIndex = Math.min(
    exerciseIndex,
    Math.max(0, (activeSession?.exercises.length ?? 1) - 1),
  );
  const activeExercise = activeSession?.exercises[safeExerciseIndex];

  const normalizedTrials = useMemo(
    () => normalizeTrialEvents(activeExercise?.rawEvents),
    [activeExercise],
  );

  const safeTrialPos = Math.min(trialPos, Math.max(0, normalizedTrials.length - 1));
  const currentEvent = normalizedTrials[safeTrialPos];

  const exerciseSeed = useMemo(() => {
    if (!activeSession || !activeExercise) return '';
    const queue = activeSession.exercises.map((e) => e.exerciseId);
    const occurrence = countPriorOccurrences(queue, safeExerciseIndex, activeExercise.exerciseId);
    return deriveExerciseSeed(activeSession.rngSeed, activeExercise.exerciseId, occurrence);
  }, [activeSession, activeExercise, safeExerciseIndex]);

  const playbackDurationMs = Math.max(
    1200,
    Math.min(4500, currentEvent?.durationMs ?? (typeof currentEvent?.rtMs === 'number' ? currentEvent.rtMs + 600 : 1800)),
  );

  const playback = useReplayPlayback({
    durationMs: playbackDurationMs,
    resetKey: `${activeSession?.id ?? ''}-${safeExerciseIndex}-${safeTrialPos}`,
    onEnded:
      safeTrialPos < normalizedTrials.length - 1
        ? () => setTrialPos((prev) => Math.min(normalizedTrials.length - 1, prev + 1))
        : undefined,
  });

  if (protocolSessions.length === 0 || !activeSession || !activeExercise) {
    return (
      <p className="text-sm text-slate-400">
        Noch keine abgeschlossenen Trainingstage für ein Replay vorhanden.
      </p>
    );
  }

  const startLevel = activeExercise.perLevel[0]?.level ?? 1;
  const accuracyPct =
    activeExercise.trials > 0 ? Math.round((activeExercise.correct / activeExercise.trials) * 100) : 0;

  const handleSelectSession = (idx: number) => {
    setSessionIndex(idx);
    setExerciseIndex(0);
    setTrialPos(0);
    playback.setPlaying(false);
  };

  const handleSelectExercise = (idx: number) => {
    setExerciseIndex(idx);
    setTrialPos(0);
    playback.setPlaying(false);
  };

  const jumpToNext = (predicate: (idx: number) => boolean) => {
    for (let offset = 1; offset <= normalizedTrials.length; offset++) {
      const idx = (safeTrialPos + offset) % normalizedTrials.length;
      if (predicate(idx)) {
        setTrialPos(idx);
        playback.seek(0);
        return;
      }
    }
  };

  const hasLevelUps = normalizedTrials.some((t) => t.levelUpAfter);
  const hasErrors = normalizedTrials.some((t) => t.result !== 'correct');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-xs font-semibold text-slate-600 flex flex-col gap-1">
          Trainingstag
          <select
            aria-label="Trainingstag auswählen"
            value={safeSessionIndex}
            onChange={(e) => handleSelectSession(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            {protocolSessions.map((s, idx) => (
              <option key={s.id} value={idx}>
                {s.sessionDay > 0 ? `Tag ${s.sessionDay}` : 'Standalone'} —{' '}
                {formatDisplayDate(s.simulatedDayDate, s.timestamp)} ({s.exercises.length} Blöcke)
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-semibold text-slate-600 flex flex-col gap-1">
          Übungsblock
          <select
            aria-label="Übungsblock auswählen"
            value={safeExerciseIndex}
            onChange={(e) => handleSelectExercise(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            {activeSession.exercises.map((ex, idx) => (
              <option key={`${ex.exerciseId}-${idx}`} value={idx}>
                {idx + 1}. {EXERCISE_ICONS[ex.exerciseId]} {EXERCISE_LABELS[ex.exerciseId]} (L
                {ex.perLevel[0]?.level ?? 1} → L{ex.highestLevel})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <span className="text-slate-500 block">Level-Verlauf</span>
          <strong className="text-slate-800">
            L{startLevel} → L{activeExercise.highestLevel}
            {startLevel > 1 ? ' (Carry-Over)' : ''}
          </strong>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <span className="text-slate-500 block">Trefferquote</span>
          <strong className="text-slate-800">
            {accuracyPct} % ({activeExercise.correct}/{activeExercise.trials})
          </strong>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <span className="text-slate-500 block">Dauer</span>
          <strong className="text-slate-800">{Math.round(activeExercise.durationMs / 1000)} s</strong>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <span className="text-slate-500 block">Sub-Seed</span>
          <code className="text-[10px] text-slate-600 break-all">{exerciseSeed}</code>
        </div>
      </div>

      {normalizedTrials.length === 0 || !currentEvent ? (
        <LegacyExerciseFallback exercise={activeExercise} />
      ) : (
        <>
          {isArenaExercise(activeExercise.exerciseId) ? (
            <TrainingArenaStage
              exerciseId={activeExercise.exerciseId}
              exerciseSeed={exerciseSeed}
              event={currentEvent}
              progress={playback.progress}
            />
          ) : (
            <TrainingSelectionStage
              exerciseId={activeExercise.exerciseId}
              exerciseSeed={exerciseSeed}
              event={currentEvent}
              progress={playback.progress}
            />
          )}

          <ReplayControls
            playing={playback.playing}
            speed={playback.speed}
            currentIndex={safeTrialPos}
            totalCount={normalizedTrials.length}
            onTogglePlay={playback.togglePlay}
            onSpeedChange={playback.setSpeed}
            onPrev={() => setTrialPos((p) => Math.max(0, p - 1))}
            onNext={() => setTrialPos((p) => Math.min(normalizedTrials.length - 1, p + 1))}
            onScrub={setTrialPos}
            extraActions={
              <div className="flex gap-1.5">
                {hasLevelUps && (
                  <button
                    type="button"
                    onClick={() => jumpToNext((i) => normalizedTrials[i]!.levelUpAfter)}
                    className="px-2 py-1 rounded-lg text-xs font-semibold bg-purple-100 text-purple-800 hover:bg-purple-200 cursor-pointer"
                  >
                    ⭐ Nächster Level-Up
                  </button>
                )}
                {hasErrors && (
                  <button
                    type="button"
                    onClick={() => jumpToNext((i) => normalizedTrials[i]!.result !== 'correct')}
                    className="px-2 py-1 rounded-lg text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 cursor-pointer"
                  >
                    ✗ Nächster Fehler
                  </button>
                )}
              </div>
            }
          />
        </>
      )}
    </div>
  );
}
