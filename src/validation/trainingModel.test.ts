import { describe, expect, it } from 'vitest';
import { computeChildProgress } from '../data/progress';
import {
  assessmentInputSchema,
  trainingSessionInputSchema,
  type AgeGroup,
  type Assessment,
  type TrainingSession,
} from '../data/schema';
import { EXERCISE_CONFIGS } from '../training/exerciseConfigs';
import { getExerciseSetForAge } from '../data/exerciseSet';
import { countPriorOccurrences, deriveExerciseSeed } from '../training/scheduler';
import { reconstructAnticipationTrajectory } from '../dashboard/replay/reconstructStimulus';
import { RESPONDER_PRESETS, simulateAssessment } from './participantModel';
import { simulateTrainingProgram } from './trainingModel';

const MAX_SESSION_BYTES = 150_000;
const ARENA_IDS = new Set([
  'side',
  'chase',
  'maze',
  'anticipation-visible',
  'anticipation-invisible',
]);

function byteSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function assertNoNestedArrays(value: unknown, path = '$'): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (Array.isArray(item)) {
        throw new Error(`Nested array gefunden (Firestore-Blocker) bei ${path}[${i}]`);
      }
      assertNoNestedArrays(item, `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    assertNoNestedArrays(v, `${path}.${k}`);
  }
}

describe('trainingModel — vollständige 5-Tage-Simulation (Issue #88)', () => {
  it.each([4, 6] as AgeGroup[])(
    'erzeugt für Altersgruppe %iJ valide, Firestore-kompatible 5-Tage-Logs ohne verschachtelte Arrays',
    (ageGroup) => {
      const startDate = new Date('2026-07-20T09:00:00.000Z');
      const seed = `issue88-test-${ageGroup}`;
      const presets = RESPONDER_PRESETS[ageGroup];

      const baselineSim = simulateAssessment(`${seed}:baseline`, presets.baseline, ageGroup);
      const postSim = simulateAssessment(`${seed}:post`, presets.post, ageGroup);

      const baselineInput = {
        phase: 'baseline' as const,
        ageGroupAtTest: ageGroup,
        rngSeed: baselineSim.rngSeed,
        simulatedDayDate: '2026-07-20',
        config: baselineSim.config,
        scores: baselineSim.scoring.scores,
        quality: baselineSim.scoring.quality,
        rawTrials: baselineSim.rawTrials,
      };
      const postInput = {
        phase: 'post' as const,
        ageGroupAtTest: ageGroup,
        rngSeed: postSim.rngSeed,
        simulatedDayDate: '2026-07-26',
        config: postSim.config,
        scores: postSim.scoring.scores,
        quality: postSim.scoring.quality,
        rawTrials: postSim.rawTrials,
      };

      expect(() => assessmentInputSchema.parse(baselineInput)).not.toThrow();
      expect(() => assessmentInputSchema.parse(postInput)).not.toThrow();
      expect(() => assertNoNestedArrays(baselineInput, 'baseline')).not.toThrow();
      expect(() => assertNoNestedArrays(postInput, 'post')).not.toThrow();
      expect(baselineInput.rawTrials).toHaveLength(144);
      expect(postInput.rawTrials).toHaveLength(144);

      const days = simulateTrainingProgram(ageGroup, `${seed}:training`, undefined, startDate);
      expect(days).toHaveLength(5);

      const dates = new Set<string>();
      for (const day of days) {
        expect(() => trainingSessionInputSchema.parse(day.input)).not.toThrow();
        expect(() => assertNoNestedArrays(day.input, `day${day.sessionDay}`)).not.toThrow();
        expect(day.simulatedDayDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(day.input.simulatedDayDate).toBe(day.simulatedDayDate);
        dates.add(day.simulatedDayDate);

        const sizeBytes = byteSize(day.input);
        expect(sizeBytes).toBeLessThan(MAX_SESSION_BYTES);

        const queue = day.input.exercises.map((e) => e.exerciseId);
        for (let exIdx = 0; exIdx < day.input.exercises.length; exIdx++) {
          const ex = day.input.exercises[exIdx]!;
          expect(ex.rawEvents).toBeDefined();
          expect(ex.rawEvents!.length).toBeGreaterThanOrEqual(ex.trials);
          expect(ex.highestLevel).toBeLessThanOrEqual(EXERCISE_CONFIGS[ex.exerciseId].levels);

          if (ARENA_IDS.has(ex.exerciseId)) {
            const trialEv = ex.rawEvents!.find((ev) => ev.type !== 'wallBump');
            expect(trialEv).toBeDefined();
            if (ex.exerciseId === 'anticipation-visible' || ex.exerciseId === 'anticipation-invisible') {
              expect(Array.isArray(trialEv!.catXPath)).toBe(true);
              const occ = countPriorOccurrences(queue, exIdx, ex.exerciseId);
              const exSeed = deriveExerciseSeed(day.input.rngSeed, ex.exerciseId, occ);
              for (const ev of ex.rawEvents!) {
                const reconstructed = reconstructAnticipationTrajectory(
                  exSeed,
                  ev.trialIndex as number,
                  ev.initCatX as number,
                );
                expect(Math.round(reconstructed.target.x)).toBe(ev.targetX);
              }
            } else {
              const path = trialEv!.catPath as number[];
              expect(Array.isArray(path)).toBe(true);
              expect(path.length % 2).toBe(0);
              expect(path.every((n) => typeof n === 'number')).toBe(true);
            }
            if (ex.exerciseId === 'chase') {
              const tPath = trialEv!.targetPath as number[];
              expect(Array.isArray(tPath)).toBe(true);
              expect(tPath.length % 2).toBe(0);
              expect(tPath.every((n) => typeof n === 'number')).toBe(true);
            }
          }
        }
      }

      // 5 aufeinanderfolgende Kalendertage
      expect(dates.size).toBe(5);
      expect([...dates]).toEqual([
        '2026-07-21',
        '2026-07-22',
        '2026-07-23',
        '2026-07-24',
        '2026-07-25',
      ]);

      // Altersgerechtes Übungsset (Farmer nur 6J)
      const uniqueIds = new Set(days.flatMap((d) => d.input.exercises.map((e) => e.exerciseId)));
      expect(uniqueIds.has('farmer')).toBe(ageGroup === 6);
      for (const expectedId of getExerciseSetForAge(ageGroup)) {
        expect(uniqueIds.has(expectedId)).toBe(true);
      }

      // computeChildProgress spiegelt alle 5 Tage + Baseline + Post als done wider
      const assessments: Assessment[] = [
        { id: 'b', timestamp: startDate, ...baselineInput },
        { id: 'p', timestamp: new Date('2026-07-26T09:00:00.000Z'), ...postInput },
      ];
      const sessions: TrainingSession[] = days.map((d) => ({
        id: `s${d.sessionDay}`,
        timestamp: new Date(`${d.simulatedDayDate}T09:00:00.000Z`),
        status: 'completed',
        ...trainingSessionInputSchema.parse(d.input),
      }));
      const progress = computeChildProgress(assessments, sessions);
      expect(progress.baselineDone).toBe(true);
      expect(progress.completedDays).toBe(5);
      expect(progress.postDone).toBe(true);
      expect(progress.nextStep).toBe('done');
    },
  );
});
