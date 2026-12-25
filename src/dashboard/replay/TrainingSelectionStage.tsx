import type { ExerciseId } from '../../data/schema';
import Portrait from '../../training/shared/Portrait';
import {
  reconstructDiscriminationTrial,
  reconstructFarmerTrial,
  reconstructNumberTrial,
  reconstructStroopTrial,
} from './reconstructStimulus';
import type { NormalizedTrialEvent } from './types';

interface TrainingSelectionStageProps {
  exerciseId: ExerciseId;
  exerciseSeed: string;
  event: NormalizedTrialEvent;
  progress: number;
}

function StatusHeader({ event }: { event: NormalizedTrialEvent }) {
  const resultBadge =
    event.result === 'correct' ? (
      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
        ✓ Korrekt
      </span>
    ) : event.result === 'missed' ? (
      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
        ⏱ Timeout
      </span>
    ) : (
      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">
        ✗ Fehler
      </span>
    );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-bold text-slate-800">Level {event.level}</span>
        {resultBadge}
        {event.levelUpAfter && (
          <span className="px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-800">
            ⭐ Level Up!
          </span>
        )}
      </div>
      <span className="tabular-nums text-slate-500">
        {typeof event.rtMs === 'number' ? `RT: ${Math.round(event.rtMs)} ms` : 'RT: —'}
      </span>
    </div>
  );
}

function DiscriminationBody({
  exerciseSeed,
  event,
  hasDelay,
}: {
  exerciseSeed: string;
  event: NormalizedTrialEvent;
  hasDelay: boolean;
}) {
  const trial = reconstructDiscriminationTrial(exerciseSeed, event.trialIndex, event.level);
  const selected = typeof event.raw.selected === 'number' ? event.raw.selected : -1;

  return (
    <div className="space-y-4 text-center">
      <div className="flex flex-col items-center gap-1">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
          Vorlage {hasDelay ? '(Delay-Variante)' : '(sichtbar)'}
        </span>
        <div className="p-2 rounded-2xl bg-amber-50 border-2 border-amber-300">
          <Portrait attrs={trial.template} size={86} />
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {trial.candidates.map((attrs, idx) => {
          const isSelected = idx === selected;
          const isCorrect = idx === trial.correctIndex;
          let ring = 'border-slate-200 bg-white';
          if (isSelected && isCorrect) ring = 'border-emerald-500 bg-emerald-50';
          else if (isSelected && !isCorrect) ring = 'border-red-500 bg-red-50';
          else if (isCorrect) ring = 'border-emerald-400 bg-emerald-50/40';

          return (
            <div key={idx} className={`p-2 rounded-xl border-2 ${ring} flex flex-col items-center gap-1`}>
              <Portrait attrs={attrs} size={64} />
              <span className="text-[10px] font-bold text-slate-600">
                {isSelected ? (isCorrect ? '✓ Wahl' : '✗ Wahl') : isCorrect ? 'Lösung' : `#${idx + 1}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NumberBody({ exerciseSeed, event }: { exerciseSeed: string; event: NormalizedTrialEvent }) {
  const trial = reconstructNumberTrial(exerciseSeed, event.trialIndex, event.level);
  const choice = event.raw.choice === 'L' || event.raw.choice === 'R' ? event.raw.choice : null;

  const cardClass = (side: 'L' | 'R') => {
    const isChosen = choice === side;
    const isCorrect = trial.correctSide === side;
    if (isChosen && isCorrect) return 'border-emerald-500 bg-emerald-50';
    if (isChosen && !isCorrect) return 'border-red-500 bg-red-50';
    if (isCorrect) return 'border-emerald-400 bg-emerald-50/40';
    return 'border-slate-200 bg-white';
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-16 h-16 rounded-2xl bg-amber-100 border-4 border-amber-300 flex items-center justify-center text-4xl font-bold text-amber-800">
        {trial.target}
      </div>
      <div className="flex gap-6 items-center flex-wrap justify-center">
        {(['L', 'R'] as const).map((side) => {
          const data = side === 'L' ? trial.left : trial.right;
          return (
            <div key={side} className="flex flex-col items-center gap-1">
              <div className={`relative w-32 h-32 rounded-2xl border-4 ${cardClass(side)}`}>
                {data.positions.map((pos, i) => (
                  <span
                    key={i}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 text-lg leading-none"
                  >
                    ⭐
                  </span>
                ))}
              </div>
              <span className="text-xs font-semibold text-slate-600">
                {side === 'L' ? 'Links' : 'Rechts'} ({data.count})
                {choice === side ? ' · Wahl' : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NumberStroopBody({
  exerciseSeed,
  event,
}: {
  exerciseSeed: string;
  event: NormalizedTrialEvent;
}) {
  const trial = reconstructStroopTrial(exerciseSeed, event.trialIndex, event.level);
  const choice = event.raw.choice === 'L' || event.raw.choice === 'R' ? event.raw.choice : null;

  const cardClass = (side: 'L' | 'R') => {
    const isChosen = choice === side;
    const isCorrect = trial.correctSide === side;
    if (isChosen && isCorrect) return 'border-emerald-500 bg-emerald-50';
    if (isChosen && !isCorrect) return 'border-red-500 bg-red-50';
    if (isCorrect) return 'border-emerald-400 bg-emerald-50/40';
    return 'border-slate-200 bg-white';
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
        Bedingung: {trial.type === 'incongruent' ? 'Inkongruent' : trial.type === 'congruent' ? 'Kongruent' : 'Neutral (Äpfel)'}
      </span>
      <div className="flex gap-6 items-center flex-wrap justify-center">
        {(['L', 'R'] as const).map((side) => {
          const cluster = side === 'L' ? trial.left : trial.right;
          return (
            <div key={side} className="flex flex-col items-center gap-1">
              <div
                className={`w-32 h-32 rounded-2xl border-4 p-2 flex flex-wrap gap-1 items-center justify-center ${cardClass(side)}`}
              >
                {Array.from({ length: cluster.count }).map((_, i) =>
                  cluster.symbol === null ? (
                    <span key={i} className="text-xl leading-none">
                      🍎
                    </span>
                  ) : (
                    <span key={i} className="text-xl font-mono font-bold text-slate-700 leading-none">
                      {cluster.symbol}
                    </span>
                  ),
                )}
              </div>
              <span className="text-xs font-semibold text-slate-600">
                {side === 'L' ? 'Links' : 'Rechts'} ({cluster.count}×)
                {choice === side ? ' · Wahl' : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FarmerBody({
  exerciseSeed,
  event,
  progress,
}: {
  exerciseSeed: string;
  event: NormalizedTrialEvent;
  progress: number;
}) {
  const trial = reconstructFarmerTrial(exerciseSeed, event.trialIndex, event.level);
  const responded = event.raw.responded === true;
  const morphed =
    trial.kind === 'morph' && trial.morphDelayMs !== null && progress >= 0.4;
  const animal = trial.kind === 'wolf' || morphed ? 'wolf' : 'sheep';

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap justify-center">
        <span className="font-semibold">
          Typ:{' '}
          {trial.kind === 'sheep'
            ? 'Go (Schaf)'
            : trial.kind === 'wolf'
              ? 'No-Go (Wolf)'
              : `No-Go (Morph nach ${trial.morphDelayMs} ms)`}
        </span>
        <span className="text-slate-400">·</span>
        <span>Fenster: {trial.responseWindowMs} ms</span>
      </div>

      <div
        className={`w-36 h-36 rounded-full border-4 flex items-center justify-center text-7xl shadow-sm ${
          event.result === 'correct'
            ? 'bg-emerald-50 border-emerald-400'
            : event.result === 'missed'
              ? 'bg-amber-50 border-amber-400'
              : 'bg-red-50 border-red-400'
        }`}
      >
        {animal === 'sheep' ? '🐑' : '🐺'}
      </div>

      <p className="text-xs font-semibold text-slate-700">
        {responded ? 'Antwort: Gedrückt' : 'Antwort: Zurückgehalten (kein Druck)'}
        {typeof event.rtMs === 'number' ? ` nach ${Math.round(event.rtMs)} ms` : ''}
      </p>
    </div>
  );
}

export default function TrainingSelectionStage({
  exerciseId,
  exerciseSeed,
  event,
  progress,
}: TrainingSelectionStageProps) {
  return (
    <div className="space-y-4">
      <StatusHeader event={event} />
      <div
        data-testid="training-selection-stage"
        className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-5 min-h-56 flex items-center justify-center"
      >
        {exerciseId === 'discrimination' && (
          <DiscriminationBody exerciseSeed={exerciseSeed} event={event} hasDelay={false} />
        )}
        {exerciseId === 'discrimination-delay' && (
          <DiscriminationBody exerciseSeed={exerciseSeed} event={event} hasDelay />
        )}
        {exerciseId === 'number' && <NumberBody exerciseSeed={exerciseSeed} event={event} />}
        {exerciseId === 'number-stroop' && (
          <NumberStroopBody exerciseSeed={exerciseSeed} event={event} />
        )}
        {exerciseId === 'farmer' && (
          <FarmerBody exerciseSeed={exerciseSeed} event={event} progress={progress} />
        )}
      </div>
    </div>
  );
}
