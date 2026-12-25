import { createRng, type Rng } from '../platform/rng';
import type { AgeGroup, ExerciseId, ExerciseResult, TrainingSessionInput } from '../data/schema';
import {
  MAX_EXERCISES_PER_SESSION,
  SESSION_TARGET_DURATION_MS,
  buildSessionRotation,
  buildTrainingPlan,
  computeCarryOverLevels,
  deriveExerciseSeed,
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
} from '../training/engine';
import { simulateExerciseTrial } from './trainingTrialSimulator';

/**
 * Simuliert das 5-Tage-Trainingsprogramm für den Pilotlauf (Plan §9 Phase 6,
 * Issue #70, Issue #88), indem der echte Scheduler (`buildTrainingPlan`,
 * `buildSessionRotation`, `computeCarryOverLevels`, `shouldContinueSession`),
 * die echten a/b/c/`maxTrials`-Konfigs (`EXERCISE_CONFIGS`), der echte
 * Advancement-Reducer (`applyTrialOutcome`) und die echten deterministischen
 * Stimulus-Generatoren mit demselben Sub-Seed-Schema wie `TrainingSessionRunner`
 * durchlaufen werden.
 */

/** Realistische mittlere Trial-Dauer inkl. Bewegung/ISI/Feedback/Pausen (~7 s). */
const MS_PER_TRIAL = 7000;
const DAY_MS = 86_400_000;

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function simulateExercise(
  exerciseId: ExerciseId,
  rng: Rng,
  accuracy: number,
  initialLevel = 1,
  exerciseSeed?: string,
): ExerciseResult {
  const config: LevelConfig = EXERCISE_CONFIGS[exerciseId];
  const maxTrials = effectiveMaxTrials(config);
  const resolvedSeed = exerciseSeed ?? rng.seed;
  const respRng = createRng(`${resolvedSeed}:simresp`);
  const rawEvents: Record<string, unknown>[] = [];
  let state = createExerciseProgress(initialLevel);
  let prevCatX = 50;

  while (!state.done) {
    const trialIndex = state.totalTrials;
    const ts = (trialIndex + 1) * MS_PER_TRIAL;
    const sim = simulateExerciseTrial({
      exerciseId,
      exerciseSeed: resolvedSeed,
      respRng,
      level: state.level,
      trialIndex,
      accuracy,
      prevCatX,
      ts,
    });
    if (sim.nextCatX !== undefined) prevCatX = sim.nextCatX;
    if (sim.extraEvents) rawEvents.push(...sim.extraEvents);
    rawEvents.push(sim.rawEvent);

    state = applyTrialOutcome(state, config, sim.outcome);
    if (state.totalTrials > maxTrials) {
      throw new Error(`Übung ${exerciseId} überschritt maxTrials (${maxTrials})`);
    }
  }

  return finalizeExerciseResult(exerciseId, state, state.totalTrials * MS_PER_TRIAL, rawEvents);
}

/** Trefferquote je Altersgruppe (6-J. präziser als 4-J., vgl. Studie). */
const ACCURACY_BY_AGE: Record<AgeGroup, number> = { 4: 0.82, 6: 0.9 };

export interface SimulatedTrainingDay {
  sessionDay: number;
  simulatedDayDate: string;
  input: TrainingSessionInput;
}

/**
 * Simuliert alle 5 Trainingstage einer Altersgruppe mit tagübergreifendem
 * Level-Carry-Over, Rueda-Zeitbudget (`targetDurationMs`, Default 35 Min.),
 * vollständigen `rawEvents`/Bewegungspfaden und fortlaufenden Tagesdaten.
 */
export function simulateTrainingProgram(
  ageGroup: AgeGroup,
  seed: string,
  targetDurationMs: number = SESSION_TARGET_DURATION_MS,
  startDate: Date = new Date('2026-07-20T09:00:00.000Z'),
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
    const simulatedDayDate = formatIsoDate(new Date(startDate.getTime() + sessionDay * DAY_MS));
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
      const exSeed = deriveExerciseSeed(sessionSeed, exerciseId, occurrence);
      const startLevel = carryOver[exerciseId] ?? 1;
      const result = simulateExercise(exerciseId, createRng(exSeed), accuracy, startLevel, exSeed);
      exercises.push(result);
      carryOver = updateCarryOverLevel(carryOver, result);
      elapsedMs += result.durationMs;
    }

    completedHistory.push({ status: 'completed', mode: 'training', sessionDay, exercises });
    return {
      sessionDay,
      simulatedDayDate,
      input: {
        sessionDay,
        ageGroupAtTest: ageGroup,
        rngSeed: sessionSeed,
        simulatedDayDate,
        exercises,
      },
    };
  });
}
