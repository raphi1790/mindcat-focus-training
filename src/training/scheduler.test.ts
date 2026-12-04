import { describe, expect, it } from 'vitest';
import { getExerciseSetForAge } from '../data/exerciseSet';
import type { ExerciseResult } from '../data/schema';
import {
  MAX_EXERCISES_PER_SESSION,
  SESSION_TARGET_DURATION_MS,
  buildSessionRotation,
  buildTrainingPlan,
  carryOverLevelFor,
  computeCarryOverLevels,
  shouldContinueSession,
  updateCarryOverLevel,
} from './scheduler';

function makeResult(exerciseId: ExerciseResult['exerciseId'], highestLevel: number): ExerciseResult {
  return {
    exerciseId,
    levelsCompleted: highestLevel,
    highestLevel,
    trials: 21,
    correct: 20,
    errors: 1,
    missed: 0,
    trialToAdvanceRate: 3,
    durationMs: 120_000,
    perLevel: [{ level: highestLevel, trials: 21, correct: 20, errors: 1 }],
  };
}

describe('buildTrainingPlan', () => {
  it('liefert genau 5 Tage', () => {
    expect(buildTrainingPlan(4)).toHaveLength(5);
    expect(buildTrainingPlan(6)).toHaveLength(5);
  });

  it('jede Übung des Altersgruppen-Sets kommt genau einmal vor, in kanonischer Reihenfolge', () => {
    for (const ageGroup of [4, 6] as const) {
      const plan = buildTrainingPlan(ageGroup);
      const flat = plan.flat();
      expect(flat).toEqual(getExerciseSetForAge(ageGroup));
    }
  });

  it('Farmer kommt nur bei Altersgruppe 6 vor', () => {
    expect(buildTrainingPlan(4).flat()).not.toContain('farmer');
    expect(buildTrainingPlan(6).flat()).toContain('farmer');
  });

  it('kein späterer Tag hat mehr Übungen als ein früherer (Rest geht an frühe Tage)', () => {
    for (const ageGroup of [4, 6] as const) {
      const plan = buildTrainingPlan(ageGroup);
      for (let i = 1; i < plan.length; i++) {
        expect(plan[i]!.length).toBeLessThanOrEqual(plan[i - 1]!.length);
      }
    }
  });
});

describe('computeCarryOverLevels & updateCarryOverLevel (Issue #70)', () => {
  it('Erstkontakt (keine Vorsitzungen): jede Übung startet auf Level 1', () => {
    const levels = computeCarryOverLevels([], 4);
    for (const id of getExerciseSetForAge(4)) {
      expect(levels[id]).toBe(1);
    }
    expect(levels.farmer).toBeUndefined();
  });

  it('übernimmt höchstes erreichtes Level < maxLevel und konsolidiert maxLevel auf max(1, maxLevel - 1)', () => {
    const day1 = {
      status: 'completed' as const,
      mode: 'training' as const,
      sessionDay: 1,
      exercises: [
        makeResult('side', 4), // maxLevel 7 → Fortsetzung auf 4
        makeResult('maze', 6), // maxLevel 6 → Konsolidierung auf 5
        makeResult('number', 5), // maxLevel 5 → Konsolidierung auf 4
      ],
    };
    const levels = computeCarryOverLevels([day1], 6);
    expect(levels.side).toBe(4);
    expect(levels.maze).toBe(5);
    expect(levels.number).toBe(4);
    expect(levels.chase).toBe(1); // noch nicht gespielt → Erstkontakt
    expect(levels.farmer).toBe(1);
  });

  it('ignoriert Standalone- und noch laufende (in-progress) Sitzungen', () => {
    const standalone = {
      status: 'completed' as const,
      mode: 'standalone' as const,
      sessionDay: 0,
      exercises: [makeResult('side', 7)],
    };
    const inProgress = {
      status: 'in-progress' as const,
      mode: 'training' as const,
      sessionDay: 1,
      exercises: [makeResult('chase', 5)],
    };
    const levels = computeCarryOverLevels([standalone, inProgress], 4);
    expect(levels.side).toBe(1);
    expect(levels.chase).toBe(1);
  });

  it('updateCarryOverLevel führt Fortschritt innerhalb einer Sitzung monoton fort', () => {
    let map = computeCarryOverLevels([], 4);
    map = updateCarryOverLevel(map, { exerciseId: 'side', highestLevel: 3 });
    expect(map.side).toBe(3);
    map = updateCarryOverLevel(map, { exerciseId: 'side', highestLevel: 7 });
    expect(map.side).toBe(carryOverLevelFor('side', 7));
    expect(map.side).toBe(6);
  });
});

describe('buildSessionRotation & shouldContinueSession (Rueda-Zeitbudget)', () => {
  it('SESSION_TARGET_DURATION_MS liegt im Rueda-Bereich (30–45 Min.) und Cap <= 30 (Firestore Rules)', () => {
    expect(SESSION_TARGET_DURATION_MS).toBeGreaterThanOrEqual(30 * 60 * 1000);
    expect(SESSION_TARGET_DURATION_MS).toBeLessThanOrEqual(45 * 60 * 1000);
    expect(MAX_EXERCISES_PER_SESSION).toBeLessThanOrEqual(25);
  });

  it('startet mit den Kernübungen des Tages und rotiert danach geordnet durch das altersgerechte Curriculum', () => {
    const day1Core = buildTrainingPlan(4)[0]!; // ['side', 'chase']
    const queue = buildSessionRotation(4, day1Core, 12);
    expect(queue).toHaveLength(12);
    expect(queue.slice(0, 2)).toEqual(['side', 'chase']);
    // Nächste 7 Elemente schließen das restliche 4J-Curriculum ohne Wiederholung ab
    expect(queue.slice(2, 9)).toEqual([
      'maze',
      'anticipation-visible',
      'anticipation-invisible',
      'discrimination',
      'discrimination-delay',
      'number',
      'number-stroop',
    ]);
    expect(queue).not.toContain('farmer');
  });

  it('setzt Sitzung fort bis Kernübungen UND Zeitbudget erreicht sind, stoppt aber spätestens bei maxExercises', () => {
    // Kernübungen noch nicht fertig → immer weiter, selbst wenn Budget überschritten
    expect(
      shouldContinueSession({
        completedCount: 1,
        coreCount: 2,
        elapsedMs: 40 * 60 * 1000,
        targetDurationMs: 35 * 60 * 1000,
      }),
    ).toBe(true);

    // Kernübungen fertig, aber Zeitbudget noch nicht erreicht → rotieren
    expect(
      shouldContinueSession({
        completedCount: 2,
        coreCount: 2,
        elapsedMs: 12 * 60 * 1000,
        targetDurationMs: 35 * 60 * 1000,
      }),
    ).toBe(true);

    // Kernübungen fertig UND Zeitbudget erreicht → sauber abschließen
    expect(
      shouldContinueSession({
        completedCount: 6,
        coreCount: 2,
        elapsedMs: 35 * 60 * 1000,
        targetDurationMs: 35 * 60 * 1000,
      }),
    ).toBe(false);

    // Harte Obergrenze gegen Firestore-Limit greift auch bei Restzeit
    expect(
      shouldContinueSession({
        completedCount: MAX_EXERCISES_PER_SESSION,
        coreCount: 2,
        elapsedMs: 5 * 60 * 1000,
        targetDurationMs: 35 * 60 * 1000,
      }),
    ).toBe(false);
  });
});
