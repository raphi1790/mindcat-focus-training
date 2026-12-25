import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirmInput } from '../../../platform/input';
import { createTrialRng } from '../../../platform/rng';
import { now } from '../../../platform/timing';
import { createTrialGate, useExerciseEngine, type TrialResultKind } from '../../engine';
import { EXERCISE_CONFIGS } from '../../exerciseConfigs';
import ExerciseScreen from '../../shared/ExerciseScreen';
import { useAnimationLoop } from '../../shared/useAnimationLoop';
import type { ExerciseProps } from '../../types';
import { FARMER_FLASH_MS, FARMER_ISI_MS, generateFarmerTrial, type FarmerTrial } from './generator';

/**
 * Farmer / Go-No-Go (Rueda et al., 2005; ADR 0004, Übung 8, nur 6-Jährige):
 * Inhibitionskontrolle. a=7, b=66, c=6 (≥1 No-Go im Streak) — der Qualifier
 * `satisfiesQualifier` markiert korrekt zurückgehaltene No-Go-Trials, bei
 * denen tatsächlich ein Wolf sichtbar war.
 *
 * Game-Feel-Grenze: Der Wolf-Morph bleibt bewusst ohne Sound/Extra-Animation —
 * ein auditiver oder auffälliger visueller Hinweis würde die Inhibitions-
 * aufgabe (visuelle Diskrimination Schaf/Wolf) verfälschen. Juice gibt es nur
 * als Feedback NACH der Antwort bzw. nach Ablauf des Antwortfensters.
 */
const CONFIG = EXERCISE_CONFIGS.farmer;

type FarmerPhase = 'isi' | 'stimulus' | 'flash';
type DisplayedAnimal = 'sheep' | 'wolf' | null;

export default function FarmerExercise({ seed, onComplete, onCancel, initialState, onLevelUp }: ExerciseProps) {
  const { state, recordTrial } = useExerciseEngine('farmer', CONFIG, onComplete, { initialState, onLevelUp });
  const [phase, setPhase] = useState<FarmerPhase>('isi');
  const [displayedKind, setDisplayedKind] = useState<DisplayedAnimal>(null);
  const [flash, setFlash] = useState<'success' | 'error' | null>(null);

  const levelRef = useRef(state.level);
  const totalTrialsRef = useRef(state.totalTrials);
  const phaseRef = useRef<FarmerPhase>('isi');
  const phaseStartRef = useRef<number | null>(null);
  const wolfOnsetRef = useRef<number | null>(null);
  const trialRef = useRef<FarmerTrial | null>(null);
  const displayedKindRef = useRef<DisplayedAnimal>(null);
  const gateRef = useRef(createTrialGate());

  useEffect(() => {
    levelRef.current = state.level;
    totalTrialsRef.current = state.totalTrials;
  }, [state.level, state.totalTrials]);

  const endTrial = useCallback(
    (result: TrialResultKind, satisfiesQualifier: boolean, responded: boolean, rtMs: number | null) => {
      const activeTrial = trialRef.current;
      const displayed = displayedKindRef.current;
      phaseRef.current = 'flash';
      phaseStartRef.current = null;
      setPhase('flash');
      setFlash(result === 'correct' ? 'success' : 'error');
      recordTrial(
        { result, satisfiesQualifier },
        {
          kind: activeTrial?.kind ?? null,
          displayed,
          responded,
          rtMs,
        },
      );
    },
    [recordTrial],
  );

  const enterIsi = useCallback(() => {
    phaseRef.current = 'isi';
    phaseStartRef.current = null;
    wolfOnsetRef.current = null;
    trialRef.current = null;
    displayedKindRef.current = null;
    setDisplayedKind(null);
    setFlash(null);
    setPhase('isi');
  }, []);

  const startStimulus = useCallback(() => {
    const nextTrial = generateFarmerTrial(createTrialRng(seed, totalTrialsRef.current), levelRef.current);
    const initialAnimal: 'sheep' | 'wolf' = nextTrial.kind === 'wolf' ? 'wolf' : 'sheep';
    gateRef.current.reset();
    trialRef.current = nextTrial;
    displayedKindRef.current = initialAnimal;
    phaseRef.current = 'stimulus';
    phaseStartRef.current = null;
    wolfOnsetRef.current = null;
    setDisplayedKind(initialAnimal);
    setPhase('stimulus');
  }, [seed]);

  // Präzisions-Zeitsteuerung (ISI, Paint-aligned Stimulus-Onset, Morph-Zeitpunkt,
  // Antwortfenster-Deadline und Feedback-Dauer) via performance.now() + rAF.
  useAnimationLoop(() => {
    const ts = now();
    if (phaseStartRef.current === null) {
      phaseStartRef.current = ts;
      return;
    }

    if (phaseRef.current === 'isi') {
      if (ts - phaseStartRef.current >= FARMER_ISI_MS) startStimulus();
      return;
    }

    if (phaseRef.current === 'flash') {
      if (ts - phaseStartRef.current >= FARMER_FLASH_MS) enterIsi();
      return;
    }

    const activeTrial = trialRef.current;
    if (!activeTrial) return;

    if (activeTrial.kind === 'morph' && activeTrial.morphDelayMs !== null && displayedKindRef.current === 'sheep') {
      if (ts - phaseStartRef.current >= activeTrial.morphDelayMs) {
        displayedKindRef.current = 'wolf';
        wolfOnsetRef.current = null;
        setDisplayedKind('wolf');
      }
      return;
    }

    if (activeTrial.kind === 'morph' && wolfOnsetRef.current === null) {
      wolfOnsetRef.current = ts;
      return;
    }

    const windowOrigin = activeTrial.kind === 'morph' ? (wolfOnsetRef.current as number) : phaseStartRef.current;
    if (ts - windowOrigin >= activeTrial.responseWindowMs && gateRef.current.tryClose()) {
      const isWolfVisible = displayedKindRef.current === 'wolf';
      endTrial(isWolfVisible ? 'correct' : 'missed', isWolfVisible, false, null);
    }
  }, !state.done);

  // Bewertung strikt nach visuell sichtbarem Zustand: Solange 🐑 zu sehen ist
  // (auch vor einem Morph), wird ein Druck nie als Fehler bestraft; ein No-Go-
  // Qualifier wird nur bei erfolgreich zurückgehaltenem sichtbaren 🐺 vergeben.
  const handleConfirm = useCallback(() => {
    if (phaseRef.current !== 'stimulus' || displayedKindRef.current === null) return;
    if (!gateRef.current.tryClose()) return;
    const isWolfVisible = displayedKindRef.current === 'wolf';
    const origin =
      trialRef.current?.kind === 'morph' && isWolfVisible && wolfOnsetRef.current !== null
        ? wolfOnsetRef.current
        : phaseStartRef.current;
    const rtMs = origin !== null ? Math.max(0, Math.round(now() - origin)) : null;
    endTrial(isWolfVisible ? 'error' : 'correct', false, true, rtMs);
  }, [endTrial]);

  useConfirmInput(handleConfirm, { enabled: phase === 'stimulus' && !state.done });

  const circle =
    flash === 'success'
      ? 'bg-green-100 border-green-400 animate-pop'
      : flash === 'error'
        ? 'bg-red-100 border-red-400 animate-shake'
        : 'bg-white border-slate-200';

  return (
    <ExerciseScreen
      level={state.level}
      streak={{ current: state.streak, target: CONFIG.advanceStreak }}
      counter={`${state.totalTrials} / ${CONFIG.minTrials}`}
      heading="Schaf → drücken! Wolf → still halten!"
      instructions={
        <>
          Schaf (🐑): Arcade-Button/Enter drücken, so schnell du kannst.
          <br />
          <span className="text-red-500 font-bold">
            Wolf (🐺): NICHT drücken — auch wenn er erst später auftaucht!
          </span>
        </>
      }
      flash={flash}
      onExit={onCancel}
    >
      <div
        data-testid="farmer-circle"
        data-phase={phase}
        data-displayed={displayedKind ?? 'blank'}
        className={`w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72 rounded-full border-4 shadow-sm flex items-center justify-center text-8xl sm:text-9xl lg:text-[9.5rem] transition-colors ${circle}`}
      >
        {/* Kein Morph-Juice: Schaf und Wolf erscheinen/wechseln neutral; im ISI leer. */}
        {displayedKind === 'sheep' ? '🐑' : displayedKind === 'wolf' ? '🐺' : null}
      </div>
    </ExerciseScreen>
  );
}
