import type { ExerciseId } from '../data/schema';
import { EXERCISE_CATALOG } from './catalog';

/** Kindgerechte deutsche Anzeigenamen je Übung (abgeleitet aus `catalog.ts`). */
export const EXERCISE_LABELS: Record<ExerciseId, string> = {
  side: EXERCISE_CATALOG.side.label,
  chase: EXERCISE_CATALOG.chase.label,
  maze: EXERCISE_CATALOG.maze.label,
  'anticipation-visible': EXERCISE_CATALOG['anticipation-visible'].label,
  'anticipation-invisible': EXERCISE_CATALOG['anticipation-invisible'].label,
  discrimination: EXERCISE_CATALOG.discrimination.label,
  'discrimination-delay': EXERCISE_CATALOG['discrimination-delay'].label,
  number: EXERCISE_CATALOG.number.label,
  'number-stroop': EXERCISE_CATALOG['number-stroop'].label,
  farmer: EXERCISE_CATALOG.farmer.label,
};

/** Icons für Übersichten (rein kosmetisch, abgeleitet aus `catalog.ts`). */
export const EXERCISE_ICONS: Record<ExerciseId, string> = {
  side: EXERCISE_CATALOG.side.icon,
  chase: EXERCISE_CATALOG.chase.icon,
  maze: EXERCISE_CATALOG.maze.icon,
  'anticipation-visible': EXERCISE_CATALOG['anticipation-visible'].icon,
  'anticipation-invisible': EXERCISE_CATALOG['anticipation-invisible'].icon,
  discrimination: EXERCISE_CATALOG.discrimination.icon,
  'discrimination-delay': EXERCISE_CATALOG['discrimination-delay'].icon,
  number: EXERCISE_CATALOG.number.icon,
  'number-stroop': EXERCISE_CATALOG['number-stroop'].icon,
  farmer: EXERCISE_CATALOG.farmer.icon,
};
