import { createRng, type Rng } from '../platform/rng';
import type { AgeGroup, ExerciseId, ExerciseResult, TrainingSessionInput } from '../data/schema';
import {
  MAX_EXERCISES_PER_SESSION,
  SESSION_TARGET_DURATION_MS,
  buildSessionRotation,
  buildTrainingPlan,
  computeCarryOverLevels,
  shouldContinueSession,
  updateCarryOverLevel,
} from '../training/scheduler';
import { EXERCISE_CONFIGS } from '../training/exerciseConfigs';
import {
  applyTrialOutcome,
  createExerciseProgress,
  effectiveMaxTrials,
  finalizeExerciseResult,
  type LevelConfig,
  type TrialOutcome,
  type TrialResultKind,
} from '../training/engine';

/**
 * Simuliert das 5-Tage-Trainingsprogramm für den Pilotlauf (Plan §9 Phase 6,
 * Issue #70), indem der echte Scheduler (`buildTrainingPlan`,
 * `buildSessionRotation`, `computeCarryOverLevels`, `shouldContinueSession`),
 * die echten a/b/c/`maxTrials`-Konfigs (`EXERCISE_CONFIGS`) und der echte
 * Advancement-Reducer (`applyTrialOutcome`) durchlaufen werden.
 */

/** Realistische mittlere Trial-Dauer inkl. Bewegung/ISI/Feedback/Pausen (~7 s). */
const MS_PER_TRIAL = 7000;

type SpecialCase = 'number-stroop' | 'farmer' | 'none';

function specialCaseOf(exerciseId: ExerciseId): SpecialCase {
  if (exerciseId === 'number-stroop') return 'number-stroop';
  if (exerciseId === 'farmer') return 'farmer';
  return 'none';
}

function drawOutcome(rng: Rng, accuracy: number, special: SpecialCase): TrialOutcome {
  const roll = rng.next();
  let result: TrialResultKind;
  if (roll < accuracy) result = 'correct';
  else if (roll < accuracy + (1 - accuracy) * 0.7) result = 'error';
  else result = 'missed';

  const outcome: TrialOutcome = { result };
  // number-stroop: nur inkongruente Trials (~70 %) zählen zum Streak.
  if (special === 'number-stroop') outcome.countsTowardStreak = rng.next() < 0.7;
  // farmer: ~35 % der Trials sind No-Go (Qualifier); ≥1 muss im Streak liegen.
  if (special === 'farmer') outcome.satisfiesQualifier = rng.next() < 0.35;
  return outcome;
}

export function simulateExercise(
  exerciseId: ExerciseId,
  rng: Rng,
  accuracy: number,
  initialLevel = 1,
): ExerciseResult {
  const config: LevelConfig = EXERCISE_CONFIGS[exerciseId];
  const maxTrials = effectiveMaxTrials(config);
  const special = specialCaseOf(exerciseId);
  let state = createExerciseProgress(initialLevel);

  while (!state.done) {
    state = applyTrialOutcome(state, config, drawOutcome(rng, accuracy, special));
    if (state.totalTrials > maxTrials) {
      throw new Error(`Übung ${exerciseId} überschritt maxTrials (${maxTrials})`);
    }
  }

  return finalizeExerciseResult(exerciseId, state, state.totalTrials * MS_PER_TRIAL);
}

/** Trefferquote je Altersgruppe (6-J. präziser als 4-J., vgl. Studie). */
const ACCURACY_BY_AGE: Record<AgeGroup, number> = { 4: 0.82, 6: 0.9 };

export interface SimulatedTrainingDay {
  sessionDay: number;
  input: TrainingSessionInput;
}

/**
 * Simuliert alle 5 Trainingstage einer Altersgruppe mit tagübergreifendem
 * Level-Carry-Over und Rueda-Zeitbudget (`targetDurationMs`, Default 35 Min.).
 */
export function simulateTrainingProgram(
  ageGroup: AgeGroup,
  seed: string,
  targetDurationMs: number = SESSION_TARGET_DURATION_MS,
): SimulatedTrainingDay[] {
  const plan = buildTrainingPlan(ageGroup);
  const accuracy = ACCURACY_BY_AGE[ageGroup];
  const completedHistory: {
    status: 'completed';
    mode: 'training';
    sessionDay: number;
    exercises: ExerciseResult[];
  }[] = [];

  return plan.map((coreExercises, dayIndex) => {
    const sessionDay = dayIndex + 1;
    const sessionSeed = `${seed}:day${sessionDay}`;
    const queue = buildSessionRotation(ageGroup, coreExercises, MAX_EXERCISES_PER_SESSION);
    let carryOver = computeCarryOverLevels(completedHistory, ageGroup);

    const exercises: ExerciseResult[] = [];
    const seenCounts = new Map<ExerciseId, number>();
    let elapsedMs = 0;

    while (
      shouldContinueSession({
        completedCount: exercises.length,
        coreCount: coreExercises.length,
        elapsedMs,
        targetDurationMs,
      })
    ) {
      const exerciseId = queue[exercises.length]!;
      const occurrence = seenCounts.get(exerciseId) ?? 0;
      seenCounts.set(exerciseId, occurrence + 1);
      const exSeed =
        occurrence === 0 ? `${sessionSeed}:${exerciseId}` : `${sessionSeed}:${exerciseId}:r${occurrence}`;
      const startLevel = carryOver[exerciseId] ?? 1;
      const result = simulateExercise(exerciseId, createRng(exSeed), accuracy, startLevel);
      exercises.push(result);
      carryOver = updateCarryOverLevel(carryOver, result);
      elapsedMs += result.durationMs;
    }

    completedHistory.push({ status: 'completed', mode: 'training', sessionDay, exercises });
    return {
      sessionDay,
      input: { sessionDay, ageGroupAtTest: ageGroup, rngSeed: sessionSeed, exercises },
    };
  });
}
