import { createTrialRng } from '../../platform/rng';
import {
  pickDuckTrajectory,
  type DuckTrajectory,
} from '../../training/exercises/anticipation/anticipationEngine';
import {
  CHASE_CENTER,
  chooseUmbrellaDirection,
  spawnUmbrellaPos,
} from '../../training/exercises/chase/collision';
import { generateFarmerTrial, type FarmerTrial } from '../../training/exercises/farmer/generator';
import { generateNumberTrial, type NumberTrial } from '../../training/exercises/number/generator';
import { generateStroopTrial, type StroopTrial } from '../../training/exercises/numberStroop/generator';
import type { Vec2 } from '../../training/shared/arenaMath';
import {
  generateDiscriminationTrial,
  getDiscriminationDifficulty,
  type DiscriminationTrial,
} from '../../training/shared/portraits';

/**
 * Rekonstruiert die im Live-Spiel präsentierten Stimuli exakt aus
 * `(exerciseSeed, trialIndex, level)` — identisches Sub-Seed-Schema wie
 * `TrainingSessionRunner` (`deriveExerciseSeed` + `createTrialRng`).
 */

export function reconstructDiscriminationTrial(
  exerciseSeed: string,
  trialIndex: number,
  level: number,
): DiscriminationTrial {
  const diff = getDiscriminationDifficulty(level);
  return generateDiscriminationTrial(
    createTrialRng(exerciseSeed, trialIndex),
    diff.diffAttrCount,
    diff.candidateCount,
  );
}

export function reconstructNumberTrial(
  exerciseSeed: string,
  trialIndex: number,
  level: number,
): NumberTrial {
  return generateNumberTrial(createTrialRng(exerciseSeed, trialIndex), level);
}

export function reconstructStroopTrial(
  exerciseSeed: string,
  trialIndex: number,
  level: number,
): StroopTrial {
  return generateStroopTrial(createTrialRng(exerciseSeed, trialIndex), level);
}

export function reconstructFarmerTrial(
  exerciseSeed: string,
  trialIndex: number,
  level: number,
): FarmerTrial {
  return generateFarmerTrial(createTrialRng(exerciseSeed, trialIndex), level);
}

export function reconstructAnticipationTrajectory(
  exerciseSeed: string,
  trialIndex: number,
  initCatX = 50,
): DuckTrajectory {
  return pickDuckTrajectory(createTrialRng(exerciseSeed, trialIndex), initCatX);
}

export function reconstructChaseSpawn(
  exerciseSeed: string,
  trialIndex: number,
  level: number,
): { target: Vec2; velocity: Vec2 } {
  const trialRng = createTrialRng(exerciseSeed, trialIndex);
  const target = spawnUmbrellaPos(CHASE_CENTER, trialRng);
  const velocity = chooseUmbrellaDirection(target, CHASE_CENTER, level, trialRng);
  return { target, velocity };
}
