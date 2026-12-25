import { getExerciseSetForAge } from '../data/exerciseSet';
import type { AgeGroup, ExerciseId, ExerciseResult, TrainingSession } from '../data/schema';
import { EXERCISE_CONFIGS } from './exerciseConfigs';

/**
 * 5-Tage-Scheduler, tagübergreifendes Level-Carry-Over und Rueda-Zeitbudget
 * (Rueda et al., 2005; ADR 0004; Issue #70).
 */

/** Deterministischer Übungs-Seed; Wiederholungen im selben Tag erhalten `:r{k}`. */
export function deriveExerciseSeed(
  sessionSeed: string,
  exerciseId: ExerciseId,
  occurrence: number,
): string {
  return occurrence === 0 ? `${sessionSeed}:${exerciseId}` : `${sessionSeed}:${exerciseId}:r${occurrence}`;
}

/** Zählt, wie oft `exerciseId` in `queue` vor Position `index` vorkam. */
export function countPriorOccurrences(
  queue: readonly ExerciseId[],
  index: number,
  exerciseId: ExerciseId,
): number {
  let count = 0;
  for (let i = 0; i < index; i++) {
    if (queue[i] === exerciseId) count += 1;
  }
  return count;
}

/** Rueda-konformes Sitzungs-Zeitbudget (~30–45 Min., Standard 35 Min.). */
export const SESSION_TARGET_DURATION_MS = 35 * 60 * 1000;

/**
 * Harte Obergrenze je Sitzung — bleibt sicher unter dem Firestore-Rules-Limit
 * (`exercises.size() <= 30`), auch bei sehr schnellen Durchläufen.
 */
export const MAX_EXERCISES_PER_SESSION = 25;

/**
 * Verteilt das altersabhängige Übungsset (`getExerciseSetForAge`, in
 * kanonischer Reihenfolge — Motorik/Tracking zuerst, Konflikt/Inhibition
 * zuletzt) als Kernübungen auf 5 Trainingstage. Überschüssige Übungen landen
 * auf den früheren Tagen, sodass Tag 5 nie mehr Kernübungen hat als frühere.
 */
export function buildTrainingPlan(ageGroup: AgeGroup): ExerciseId[][] {
  const exercises = getExerciseSetForAge(ageGroup);
  const days: ExerciseId[][] = [[], [], [], [], []];

  const perDay = Math.floor(exercises.length / 5);
  let remainder = exercises.length % 5;
  let index = 0;

  for (let day = 0; day < 5; day++) {
    let count = perDay;
    if (remainder > 0) {
      count += 1;
      remainder -= 1;
    }
    days[day] = exercises.slice(index, index + count);
    index += count;
  }

  return days;
}

/**
 * Berechnet das Einstiegslevel für eine Übung basierend auf dem höchsten
 * bisher erreichten Level:
 *  - Erstkontakt: Level 1
 *  - Unterhalb von `maxLevel`: nahtlose Fortsetzung auf `highestLevel`
 *  - `maxLevel` bereits erreicht: Konsolidierungs-Wiedereinstieg auf
 *    `max(1, maxLevel - 1)`
 */
export function carryOverLevelFor(exerciseId: ExerciseId, highestLevel: number): number {
  const maxLevel = EXERCISE_CONFIGS[exerciseId].levels;
  if (highestLevel >= maxLevel) {
    return Math.max(1, maxLevel - 1);
  }
  return Math.max(1, highestLevel);
}

export type CarryOverMap = Partial<Record<ExerciseId, number>>;

type PriorSessionLike = Pick<TrainingSession, 'status' | 'mode' | 'sessionDay' | 'exercises'>;

/**
 * Leitet je Übung des altersgerechten Curriculums das Einstiegslevel aus
 * abgeschlossenen Protokoll-Trainingstagen ab (Standalone- und laufende
 * Sitzungen werden ignoriert).
 */
export function computeCarryOverLevels(
  sessions: readonly PriorSessionLike[],
  ageGroup: AgeGroup,
): CarryOverMap {
  const exerciseSet = getExerciseSetForAge(ageGroup);
  const bestByExercise = new Map<ExerciseId, number>();

  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    if (session.mode === 'standalone' || (session.sessionDay ?? 0) <= 0) continue;
    for (const ex of session.exercises) {
      const prev = bestByExercise.get(ex.exerciseId) ?? 0;
      if (ex.highestLevel > prev) {
        bestByExercise.set(ex.exerciseId, ex.highestLevel);
      }
    }
  }

  const levels: CarryOverMap = {};
  for (const id of exerciseSet) {
    const best = bestByExercise.get(id);
    levels[id] = best === undefined ? 1 : carryOverLevelFor(id, best);
  }
  return levels;
}

/** Aktualisiert die Carry-Over-Map nach einem abgeschlossenen Übungs-Durchlauf. */
export function updateCarryOverLevel(
  current: CarryOverMap,
  result: Pick<ExerciseResult, 'exerciseId' | 'highestLevel'>,
): CarryOverMap {
  const nextLevel = carryOverLevelFor(result.exerciseId, result.highestLevel);
  const prevLevel = current[result.exerciseId] ?? 1;
  return {
    ...current,
    [result.exerciseId]: Math.max(prevLevel, nextLevel),
  };
}

/**
 * Baut die geordnete Rotationsliste eines Trainingstags: zuerst alle
 * Tages-Kernübungen, danach zyklisch weiter durch das altersgerechte
 * Curriculum (beginnend direkt nach der letzten Kernübung), gedeckelt auf
 * `maxExercises`.
 */
export function buildSessionRotation(
  ageGroup: AgeGroup,
  coreExercises: readonly ExerciseId[],
  maxExercises: number = MAX_EXERCISES_PER_SESSION,
): ExerciseId[] {
  if (coreExercises.length === 0 || maxExercises <= 0) return [];
  const curriculum = getExerciseSetForAge(ageGroup);
  const lastCore = coreExercises[coreExercises.length - 1];
  const lastIdx = lastCore !== undefined ? curriculum.indexOf(lastCore) : -1;
  const startIdx = lastIdx >= 0 ? (lastIdx + 1) % curriculum.length : 0;
  const cycle = [...curriculum.slice(startIdx), ...curriculum.slice(0, startIdx)];

  const queue: ExerciseId[] = coreExercises.slice(0, maxExercises);
  let cursor = 0;
  while (queue.length < maxExercises && cycle.length > 0) {
    queue.push(cycle[cursor % cycle.length] as ExerciseId);
    cursor += 1;
  }
  return queue;
}

export interface SessionBudgetCheck {
  completedCount: number;
  coreCount: number;
  elapsedMs: number;
  targetDurationMs: number;
  maxExercises?: number;
}

/**
 * Entscheidet nach Abschluss einer Übung, ob eine weitere Übung gestartet
 * wird: Kernübungen werden immer vollständig absolviert; danach läuft die
 * Rotation weiter, bis `elapsedMs >= targetDurationMs` oder `maxExercises`
 * erreicht ist.
 */
export function shouldContinueSession({
  completedCount,
  coreCount,
  elapsedMs,
  targetDurationMs,
  maxExercises = MAX_EXERCISES_PER_SESSION,
}: SessionBudgetCheck): boolean {
  if (completedCount >= maxExercises) return false;
  if (completedCount < coreCount) return true;
  return elapsedMs < targetDurationMs;
}
