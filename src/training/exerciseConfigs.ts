import type { ExerciseId } from '../data/schema';
import type { LevelConfig } from './engine';

/**
 * Studienparameter a/b/c je Übung (Rueda 2005, Plan §6.2; Issue #70) an einer
 * Stelle: a = `levels`, b = `minTrials`, c = `advanceStreak`, plus `maxTrials`
 * (`3 * minTrials`) als deterministisches Endlosschleifen-Cap. Die Übungs-
 * Komponenten importieren ihre Konfiguration von hier; `exerciseConfigs.test.ts`
 * sichert die Werte gegen versehentliche Drift ab (wissenschaftlich bindend).
 *
 * Sonderfälle (in den Übungen selbst umgesetzt, nicht hier):
 * - number-stroop: nur inkongruente Trials zählen zum Streak (c=3 inkongr.).
 * - farmer: mindestens 1 No-Go-Trial im Streak (Qualifier).
 */
export const EXERCISE_CONFIGS: Record<ExerciseId, LevelConfig> = {
  side: { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 },
  chase: { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 },
  maze: { levels: 6, minTrials: 6, advanceStreak: 1, maxTrials: 18 },
  'anticipation-visible': { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 },
  'anticipation-invisible': { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 },
  discrimination: { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 },
  'discrimination-delay': { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 },
  number: { levels: 5, minTrials: 45, advanceStreak: 9, maxTrials: 135 },
  'number-stroop': { levels: 6, minTrials: 18, advanceStreak: 3, maxTrials: 54 },
  farmer: { levels: 7, minTrials: 66, advanceStreak: 6, maxTrials: 198 },
};
