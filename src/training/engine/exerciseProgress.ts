import type { ExerciseId, ExerciseResult, PerLevelStats } from '../../data/schema';

/**
 * Verallgemeinerte a/b/c-Level-Logik für alle Trainingsübungen (Plan §6.1/§6.2).
 *
 * a = `levels`, b = `minTrials`, c = `advanceStreak`. Ein Level steigt, sobald
 * `advanceStreak` korrekte Trials in Folge erreicht sind (Fehler setzen den
 * Streak zurück). Auf dem letzten Level schließt die Übung ab, sobald der
 * Streak erneut erreicht ist UND mindestens `minTrials` Trials insgesamt
 * gespielt wurden — reproduziert exakt das Verhalten der bisherigen
 * `TrainingGrid.jsx` (Side: a=7, b=21, c=3).
 *
 * Zwei optionale Flags pro Trial decken Sonderfälle ab, ohne die Engine pro
 * Übung zu forken:
 *  - `countsTowardStreak`: korrekte Trials, die nicht zur trainierten
 *    Fähigkeit zählen (z. B. kongruente Trials bei Number-Stroop), bewegen
 *    den Streak weder vorwärts noch setzen sie ihn zurück.
 *  - `satisfiesQualifier`: mindestens ein Trial im aktuellen Streak muss
 *    diese Bedingung erfüllen, damit der Streak zum Aufstieg zählt (Farmer:
 *    "≥ 1 No-Go-Trial im Streak").
 */

export interface LevelConfig {
  /** Anzahl Level (a). */
  levels: number;
  /** Mindest-Trials zum Abschluss der gesamten Übung (b). */
  minTrials: number;
  /** Korrekte Trials in Folge für einen Level-Aufstieg (c). */
  advanceStreak: number;
}

export type TrialResultKind = 'correct' | 'error' | 'missed';

export interface TrialOutcome {
  result: TrialResultKind;
  /** Default: true. Auf false setzen für Trials, die den Streak nicht bewegen sollen. */
  countsTowardStreak?: boolean;
  /** Default: true. Auf false setzen, wenn dieser Trial die Qualifier-Bedingung nicht erfüllt. */
  satisfiesQualifier?: boolean;
}

export interface ExerciseProgressState {
  /** Aktuelles Level (1-basiert). */
  level: number;
  streak: number;
  qualifierSeenInStreak: boolean;
  totalTrials: number;
  correct: number;
  errors: number;
  missed: number;
  perLevel: PerLevelStats[];
  done: boolean;
  durationMs?: number;
  /** Kompakte Roh-Trial-Logs (über Checkpoints hinweg erhalten). */
  rawEvents?: Record<string, unknown>[];
}

export function createExerciseProgress(initialLevel = 1): ExerciseProgressState {
  return {
    level: initialLevel,
    streak: 0,
    qualifierSeenInStreak: false,
    totalTrials: 0,
    correct: 0,
    errors: 0,
    missed: 0,
    perLevel: [{ level: initialLevel, trials: 0, correct: 0, errors: 0, missed: 0 }],
    done: false,
    durationMs: 0,
  };
}

export function appendRawEvent(
  state: ExerciseProgressState,
  rawEvent: Record<string, unknown>,
): ExerciseProgressState {
  return {
    ...state,
    rawEvents: [...(state.rawEvents ?? []), rawEvent],
  };
}

export function applyTrialOutcome(
  state: ExerciseProgressState,
  config: LevelConfig,
  outcome: TrialOutcome,
  rawEvent?: Record<string, unknown>,
): ExerciseProgressState {
  if (state.done) return state;

  const countsTowardStreak = outcome.countsTowardStreak ?? true;
  const satisfiesQualifier = outcome.satisfiesQualifier ?? true;

  const perLevel = state.perLevel.map((l) => ({ ...l }));
  const currentStats = perLevel[perLevel.length - 1] as PerLevelStats;
  currentStats.trials += 1;

  let { level, streak, qualifierSeenInStreak, correct, errors, missed } = state;
  const totalTrials = state.totalTrials + 1;

  if (outcome.result === 'correct') {
    currentStats.correct += 1;
    correct += 1;
    if (countsTowardStreak) {
      streak += 1;
      qualifierSeenInStreak = qualifierSeenInStreak || satisfiesQualifier;
    }
  } else {
    if (outcome.result === 'missed') {
      currentStats.missed = (currentStats.missed ?? 0) + 1;
      missed += 1;
    } else {
      currentStats.errors += 1;
      errors += 1;
    }
    streak = 0;
    qualifierSeenInStreak = false;
  }

  let done = false;
  if (streak >= config.advanceStreak && qualifierSeenInStreak) {
    if (level < config.levels) {
      level += 1;
      streak = 0;
      qualifierSeenInStreak = false;
      perLevel.push({ level, trials: 0, correct: 0, errors: 0, missed: 0 });
    } else if (totalTrials >= config.minTrials) {
      done = true;
    }
  }

  const rawEvents =
    rawEvent !== undefined
      ? [
          ...(state.rawEvents ?? []),
          {
            trialIndex: state.totalTrials,
            level: state.level,
            result: outcome.result,
            ...rawEvent,
          },
        ]
      : state.rawEvents;

  return {
    level,
    streak,
    qualifierSeenInStreak,
    totalTrials,
    correct,
    errors,
    missed,
    perLevel,
    done,
    durationMs: state.durationMs,
    ...(rawEvents !== undefined ? { rawEvents } : {}),
  };
}

export function finalizeExerciseResult(
  exerciseId: ExerciseId,
  state: ExerciseProgressState,
  durationMs: number,
  rawEvents?: Record<string, unknown>[],
): ExerciseResult {
  // Tatsächlich in diesem Durchlauf abgeschlossene Level (bei Einstieg auf
  // Level 7 und Abschluss von Level 7 → 1 statt 7; bei regulärem Start ab
  // Level 1 identisch zu `state.level`).
  const levelsCompleted = state.done
    ? Math.max(1, state.perLevel.length)
    : Math.max(0, state.perLevel.length - 1);

  return {
    exerciseId,
    levelsCompleted,
    highestLevel: state.level,
    trials: state.totalTrials,
    correct: state.correct,
    errors: state.errors,
    missed: state.missed,
    trialToAdvanceRate: levelsCompleted > 0 ? state.totalTrials / levelsCompleted : 0,
    durationMs,
    perLevel: state.perLevel,
    rawEvents: rawEvents ?? state.rawEvents,
  };
}
