export { default as ChildAnt } from './ChildAnt';
export type { AntRunResult } from './ChildAnt';
export { ANT_CONFIG, ANT_TIMINGS, ANT_TIMINGS_4YO, getAntConfigForAge } from './config';
export type { AntTimings, ResolvedAntConfig } from './config';
export {
  median,
  scoreAnt,
  EXCLUSION_ERROR_RATE_PERCENT,
  MIN_VALID_RT_MS,
  ANTICIPATORY_RT_THRESHOLD_MS,
} from './scoring';
export type { AntScoringResult } from './scoring';
export { generatePracticeBlock, generateTestBlock } from './trials';
export type { PlannedTrial } from './trials';
