import { useCallback, useEffect, useRef, useState } from 'react';
import { useChoiceInput, type Choice, type ChoiceEvent } from '../../../platform/input';
import { createTrialRng } from '../../../platform/rng';
import { createTrialGate, useExerciseEngine } from '../../engine';
import { EXERCISE_CONFIGS } from '../../exerciseConfigs';
import ExerciseScreen from '../../shared/ExerciseScreen';
import type { ExerciseProps } from '../../types';
import { generateNumberTrial, type NumberSide, type NumberTrial } from './generator';

/**
 * Number (Rueda et al., 2005; ADR 0004, Übung 6): Ziffer-Mengen-Zuordnung.
 * a=5, b=45, c=9. 2AFC Links/Rechts über `useChoiceInput`.
 */
const CONFIG = EXERCISE_CONFIGS.number;
const FLASH_MS = 500;

type SideHighlight = 'success' | 'error' | 'hint' | null;

function ItemSetCard({
  side,
  sideId,
  highlight,
}: {
  side: NumberSide;
  sideId: Choice;
  highlight: SideHighlight;
}) {
  let style = 'bg-white border-slate-200';
  if (highlight === 'success') {
    style = 'bg-green-100 border-green-400 animate-pop';
  } else if (highlight === 'error') {
    style = 'bg-red-100 border-red-400 animate-shake';
  } else if (highlight === 'hint') {
    style = 'bg-green-50 border-green-400 animate-pulse-soft';
  }

  return (
    <div
      data-testid={`number-side-${sideId}`}
      data-count={side.count}
      className={`relative w-44 h-44 sm:w-56 sm:h-56 lg:w-64 lg:h-64 rounded-2xl border-4 shadow-sm transition-colors ${style}`}
    >
      {side.positions.map((pos, i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 text-2xl sm:text-3xl lg:text-4xl leading-none select-none"
        >
          ⭐
        </span>
      ))}
    </div>
  );
}

export default function NumberExercise({ seed, onComplete, onCancel, initialState, onLevelUp }: ExerciseProps) {
  const { state, recordTrial } = useExerciseEngine('number', CONFIG, onComplete, { initialState, onLevelUp });
  const [trialId, setTrialId] = useState(0);
  const [trial, setTrial] = useState<NumberTrial | null>(null);
  const [flash, setFlash] = useState<{ side: Choice; kind: 'success' | 'error' } | null>(null);
  const gateRef = useRef(createTrialGate());

  // Neuer Trial: erst nach Abschluss der 500-ms-Feedback-Phase (flash === null),
  // damit Zielziffer und beide Mengen während des Feedbacks stabil bleiben.
  useEffect(() => {
    if (state.done || flash !== null) return;
    const setupTrial = () => {
      gateRef.current.reset();
      setTrial(generateNumberTrial(createTrialRng(seed, state.totalTrials), state.level));
    };
    setupTrial();
  }, [trialId, state.level, state.done, state.totalTrials, flash, seed]);

  const handleChoice = useCallback(
    ({ choice }: ChoiceEvent) => {
      if (!trial || flash !== null) return;
      if (!gateRef.current.tryClose()) return;
      const correct = choice === trial.correctSide;
      setFlash({ side: choice, kind: correct ? 'success' : 'error' });
      recordTrial(
        { result: correct ? 'correct' : 'error' },
        {
          target: trial.target,
          left: trial.left.count,
          right: trial.right.count,
          choice,
          correctSide: trial.correctSide,
        },
      );
    },
    [trial, flash, recordTrial],
  );

  useChoiceInput(handleChoice, { enabled: flash === null && trial !== null && !state.done });

  useEffect(() => {
    if (flash === null) return;
    const timeout = setTimeout(() => {
      setFlash(null);
      setTrialId((id) => id + 1);
    }, FLASH_MS);
    return () => clearTimeout(timeout);
  }, [flash]);

  const highlightFor = (side: Choice): SideHighlight => {
    if (!flash || !trial) return null;
    if (flash.side === side) return flash.kind;
    if (flash.kind === 'error' && trial.correctSide === side) return 'hint';
    return null;
  };

  return (
    <ExerciseScreen
      level={state.level}
      streak={{ current: state.streak, target: CONFIG.advanceStreak }}
      counter={`${state.totalTrials} / ${CONFIG.minTrials}`}
      heading="Welche Seite hat genau so viele Sterne?"
      instructions={
        <span>
          Drücke <strong>links</strong> oder <strong>rechts</strong> — zähle die Sterne!
        </span>
      }
      flash={flash?.kind ?? null}
      onExit={onCancel}
    >
      {trial && (
        <div key={trialId} className="flex flex-col items-center animate-pop">
          <div
            data-testid="number-target"
            className="mb-6 lg:mb-8 w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32 rounded-2xl bg-amber-100 border-4 border-amber-300 flex items-center justify-center text-6xl sm:text-7xl lg:text-8xl font-bold text-amber-800 shadow-sm"
          >
            {trial.target}
          </div>

          <div className="flex gap-6 sm:gap-10 lg:gap-14 items-center">
            <ItemSetCard side={trial.left} sideId="L" highlight={highlightFor('L')} />
            <div className="text-2xl lg:text-3xl text-slate-400 font-light">oder</div>
            <ItemSetCard side={trial.right} sideId="R" highlight={highlightFor('R')} />
          </div>
        </div>
      )}
    </ExerciseScreen>
  );
}
