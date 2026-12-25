import { describe, expect, it } from 'vitest';
import { EXERCISE_IDS } from '../data/schema';
import {
  CHILD_ANT_CATALOG_ENTRY,
  EXERCISE_CATALOG,
  FULL_CATALOG,
  NETWORK_META,
  formatProgressionSummary,
  getCatalogEntry,
} from './catalog';
import { EXERCISE_CONFIGS } from './exerciseConfigs';
import { EXERCISE_ICONS, EXERCISE_LABELS } from './labels';

describe('src/training/catalog.ts (Issue #87)', () => {
  it('deckt alle 10 ExerciseIds sowie child-ant vollständig ab', () => {
    expect(Object.keys(EXERCISE_CATALOG).sort()).toEqual([...EXERCISE_IDS].sort());
    expect(Object.keys(FULL_CATALOG).sort()).toEqual([...EXERCISE_IDS, 'child-ant'].sort());
    expect(getCatalogEntry('child-ant')).toBe(CHILD_ANT_CATALOG_ENTRY);
  });

  it('stimmt exakt mit den wissenschaftlichen a/b/c-Parametern in EXERCISE_CONFIGS überein', () => {
    for (const id of EXERCISE_IDS) {
      const entry = EXERCISE_CATALOG[id];
      const cfg = EXERCISE_CONFIGS[id];
      expect(entry.isAssessment).toBe(false);
      expect(entry.progression.levels).toBe(cfg.levels);
      expect(entry.progression.minTrials).toBe(cfg.minTrials);
      expect(entry.progression.advanceStreak).toBe(cfg.advanceStreak);
      expect(entry.progression.maxTrials).toBe(cfg.maxTrials);
      expect(entry.progression.harderByLevel.trim().length).toBeGreaterThan(15);
    }
  });

  it('ist die Single Source of Truth für EXERCISE_LABELS und EXERCISE_ICONS', () => {
    for (const id of EXERCISE_IDS) {
      expect(EXERCISE_LABELS[id]).toBe(EXERCISE_CATALOG[id].label);
      expect(EXERCISE_ICONS[id]).toBe(EXERCISE_CATALOG[id].icon);
    }
  });

  it('enthält kindgerechte Aufgaben-, Steuerungs- und Wirkungsbeschreibungen für alle Einträge', () => {
    for (const entry of Object.values(FULL_CATALOG)) {
      expect(entry.shortTitle.trim().length).toBeGreaterThan(0);
      expect(entry.childTask.trim().length).toBeGreaterThan(15);
      expect(entry.childGoal.trim().length).toBeGreaterThan(0);
      expect(entry.cognitiveFunction.trim().length).toBeGreaterThan(0);
      expect(entry.scienceSummary.trim().length).toBeGreaterThan(20);
      expect(entry.everydayRelevance.trim().length).toBeGreaterThan(15);
      expect(entry.networkBadge.trim().length).toBeGreaterThan(0);
      expect(entry.controlLabel.trim().length).toBeGreaterThan(0);
      expect(entry.controls.length).toBeGreaterThan(0);
      expect(NETWORK_META[entry.network]).toBeDefined();
    }
  });

  it('dokumentiert altersspezifische Sonderregeln und Child-ANT-Messstruktur', () => {
    expect(EXERCISE_CATALOG.farmer.minAge).toBe(6);
    expect(EXERCISE_CATALOG.farmer.progression.streakNote).toContain('No-Go');
    expect(EXERCISE_CATALOG['number-stroop'].progression.streakNote).toContain('inkongruent');

    expect(CHILD_ANT_CATALOG_ENTRY.isAssessment).toBe(true);
    expect(CHILD_ANT_CATALOG_ENTRY.progression).toBeNull();
    expect(CHILD_ANT_CATALOG_ENTRY.assessmentNote).toContain('24');
    expect(CHILD_ANT_CATALOG_ENTRY.assessmentNote).toContain('48');

    expect(formatProgressionSummary(EXERCISE_CATALOG.farmer.progression)).toContain('7 Level');
    expect(formatProgressionSummary(EXERCISE_CATALOG.farmer.progression)).toContain('No-Go');
  });
});
