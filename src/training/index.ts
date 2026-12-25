export { ExerciseCompletionModal } from './components';
export type { ExerciseCompletionModalProps } from './components';
export { default as TrainingSessionRunner } from './TrainingSessionRunner';
export {
  CHILD_ANT_CATALOG_ENTRY,
  CONTROL_SCHEME_META,
  EXERCISE_CATALOG,
  FULL_CATALOG,
  NETWORK_META,
  formatProgressionSummary,
  getCatalogEntry,
} from './catalog';
export type {
  AdaptiveProgression,
  AttentionNetwork,
  CatalogEntry,
  CatalogId,
  ChildAntCatalogEntry,
  ControlBadge,
  ControlScheme,
  ExerciseCatalogEntry,
} from './catalog';
export {
  MAX_EXERCISES_PER_SESSION,
  SESSION_TARGET_DURATION_MS,
  buildSessionRotation,
  buildTrainingPlan,
  carryOverLevelFor,
  computeCarryOverLevels,
  shouldContinueSession,
  updateCarryOverLevel,
} from './scheduler';
export { EXERCISE_COMPONENTS } from './exercises';
export { EXERCISE_CONFIGS } from './exerciseConfigs';
export { EXERCISE_ICONS, EXERCISE_LABELS } from './labels';
export { perfectTrialCount, starsForResult } from './rewards';
export type { StarCount } from './rewards';
export { ExerciseIntroCard } from './shared/ExerciseIntroCard';
export type { ExerciseIntroCardProps } from './shared/ExerciseIntroCard';
export type { ExerciseProps } from './types';
