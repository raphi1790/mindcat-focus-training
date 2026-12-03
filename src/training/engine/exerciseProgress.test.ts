import { describe, expect, it } from 'vitest';
import {
  applyTrialOutcome,
  createExerciseProgress,
  effectiveMaxTrials,
  finalizeExerciseResult,
  type LevelConfig,
} from './exerciseProgress';

const SIDE_CONFIG: LevelConfig = { levels: 7, minTrials: 21, advanceStreak: 3, maxTrials: 63 };
const MAZE_CONFIG: LevelConfig = { levels: 6, minTrials: 6, advanceStreak: 1, maxTrials: 18 };
const FARMER_CONFIG: LevelConfig = { levels: 7, minTrials: 66, advanceStreak: 6, maxTrials: 198 };
const NUMBER_CONFIG: LevelConfig = { levels: 5, minTrials: 45, advanceStreak: 9, maxTrials: 135 };

function correct(count: number) {
  return Array.from({ length: count }, () => ({ result: 'correct' as const }));
}

describe('applyTrialOutcome — a/b/c-Advancement (Side-Parameter)', () => {
  it('3 korrekte Trials in Folge steigen ein Level auf und setzen den Streak zurück', () => {
    let state = createExerciseProgress();
    for (const outcome of correct(3)) {
      state = applyTrialOutcome(state, SIDE_CONFIG, outcome);
    }
    expect(state.level).toBe(2);
    expect(state.streak).toBe(0);
    expect(state.perLevel).toHaveLength(2);
    expect(state.perLevel[0]).toEqual({ level: 1, trials: 3, correct: 3, errors: 0, missed: 0 });
  });

  it('ein Fehler setzt den Streak zurück, ohne Level-Aufstieg', () => {
    let state = createExerciseProgress();
    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'error' });
    expect(state.level).toBe(1);
    expect(state.streak).toBe(0);
    expect(state.errors).toBe(1);
    expect(state.perLevel[0]).toEqual({ level: 1, trials: 3, correct: 2, errors: 1, missed: 0 });
  });

  it('missed zählt separat von error (auch in perLevel), setzt den Streak aber ebenfalls zurück', () => {
    let state = createExerciseProgress();
    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'missed' });
    expect(state.missed).toBe(1);
    expect(state.errors).toBe(0);
    expect(state.streak).toBe(0);
    expect(state.perLevel[0]).toEqual({ level: 1, trials: 2, correct: 1, errors: 0, missed: 1 });
  });

  it('schließt erst ab, wenn auf dem letzten Level der Streak UND minTrials erreicht sind', () => {
    let state = createExerciseProgress();
    for (let i = 0; i < 6; i++) {
      state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
      state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
      state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    }
    expect(state.level).toBe(7);
    expect(state.totalTrials).toBe(18);
    expect(state.done).toBe(false);

    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    expect(state.totalTrials).toBe(20);
    expect(state.done).toBe(false);

    state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' });
    expect(state.totalTrials).toBe(21);
    expect(state.done).toBe(true);
    expect(state.masteredMaxLevel).toBe(true);
    expect(state.level).toBe(7);
  });

  it('ist danach ein No-Op (keine weiteren State-Änderungen)', () => {
    let state = createExerciseProgress();
    for (let i = 0; i < 7; i++) {
      state = applyTrialOutcome(state, MAZE_CONFIG, { result: 'correct' });
    }
    expect(state.done).toBe(true);
    const after = applyTrialOutcome(state, MAZE_CONFIG, { result: 'correct' });
    expect(after).toBe(state);
  });
});

describe('applyTrialOutcome — Max-Level-Streak-Latch & maxTrials-Cap (Issue #70)', () => {
  it('Farmer: einmal geschaffter 6er-Streak + No-Go auf Level 7 bleibt trotz Fehler in Trial 65 gelatcht', () => {
    let state = createExerciseProgress();
    // Level 1 → 7 in 36 Trials (je 5 Schafe + 1 No-Go-Wolf)
    for (let lvl = 1; lvl < 7; lvl++) {
      for (let i = 0; i < 5; i++) {
        state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'correct', satisfiesQualifier: false });
      }
      state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'correct', satisfiesQualifier: true });
    }
    expect(state.level).toBe(7);
    expect(state.totalTrials).toBe(36);
    expect(state.masteredMaxLevel).toBe(false);

    // Auf Level 7: 6 korrekte Trials inkl. No-Go (Trials 37..42) → Latch aktiv!
    for (let i = 0; i < 5; i++) {
      state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'correct', satisfiesQualifier: false });
    }
    state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'correct', satisfiesQualifier: true });
    expect(state.totalTrials).toBe(42);
    expect(state.masteredMaxLevel).toBe(true);
    expect(state.done).toBe(false); // noch < minTrials (66)

    // Auffüllen bis Trial 64, dann Fehler in Trial 65 (Streak fällt auf 0, Latch bleibt true!)
    for (let t = 43; t <= 64; t++) {
      state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'correct', satisfiesQualifier: false });
    }
    state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'error', satisfiesQualifier: false });
    expect(state.totalTrials).toBe(65);
    expect(state.streak).toBe(0);
    expect(state.masteredMaxLevel).toBe(true);
    expect(state.done).toBe(false);

    // Trial 66 erreicht minTrials → Übung endet sauber, obwohl streak = 0!
    state = applyTrialOutcome(state, FARMER_CONFIG, { result: 'error', satisfiesQualifier: false });
    expect(state.totalTrials).toBe(66);
    expect(state.done).toBe(true);
    expect(state.masteredMaxLevel).toBe(true);

    const result = finalizeExerciseResult('farmer', state, 300_000);
    expect(result.highestLevel).toBe(7);
    expect(result.levelsCompleted).toBe(7);
  });

  it('Endlosschleifen-Schutz: Number bricht bei maxTrials=135 regulär mit realem highestLevel < maxLevel ab', () => {
    let state = createExerciseProgress();
    // Level 1 → 2 meistern (9 korrekte Trials)
    for (let i = 0; i < 9; i++) {
      state = applyTrialOutcome(state, NUMBER_CONFIG, { result: 'correct' });
    }
    expect(state.level).toBe(2);

    // Danach Muster 2 korrekt / 1 Fehler → schafft nie wieder c=9 auf Level 2
    let step = 0;
    while (!state.done && step < 200) {
      const result = step % 3 === 2 ? 'error' : 'correct';
      state = applyTrialOutcome(state, NUMBER_CONFIG, { result });
      step += 1;
    }

    expect(state.done).toBe(true);
    expect(state.totalTrials).toBe(135);
    expect(state.level).toBe(2);
    expect(state.masteredMaxLevel).toBe(false);

    const summary = finalizeExerciseResult('number', state, 400_000);
    expect(summary.highestLevel).toBe(2);
    expect(summary.levelsCompleted).toBe(1); // Level 1 gemeistert, Level 2 nicht
    expect(summary.trials).toBe(135);
  });

  it('nutzt 3 * minTrials als Default-maxTrials, wenn maxTrials nicht explizit gesetzt ist', () => {
    const bareConfig: LevelConfig = { levels: 5, minTrials: 10, advanceStreak: 4 };
    expect(effectiveMaxTrials(bareConfig)).toBe(30);

    let state = createExerciseProgress();
    for (let i = 0; i < 29; i++) {
      state = applyTrialOutcome(state, bareConfig, { result: 'error' });
      expect(state.done).toBe(false);
    }
    state = applyTrialOutcome(state, bareConfig, { result: 'error' });
    expect(state.totalTrials).toBe(30);
    expect(state.done).toBe(true);
    expect(state.level).toBe(1);
    expect(finalizeExerciseResult('side', state, 60_000).levelsCompleted).toBe(0);
  });
});

describe('applyTrialOutcome — Maze-Parameter (c=1)', () => {
  it('jeder Erfolg steigt sofort ein Level auf und schließt nach 6 korrekten Trials ab (a=6, b=6)', () => {
    let state = createExerciseProgress();
    for (let i = 0; i < 5; i++) {
      state = applyTrialOutcome(state, MAZE_CONFIG, { result: 'correct' });
      expect(state.done).toBe(false);
    }
    state = applyTrialOutcome(state, MAZE_CONFIG, { result: 'correct' });
    expect(state.done).toBe(true);
    expect(state.level).toBe(6);
    expect(state.totalTrials).toBe(6);
  });
});

describe('applyTrialOutcome — countsTowardStreak (Number-Stroop: nur inkongruente Trials)', () => {
  const CONFIG: LevelConfig = { levels: 2, minTrials: 3, advanceStreak: 2 };

  it('korrekte Trials ohne countsTowardStreak bewegen den Streak nicht, setzen ihn aber auch nicht zurück', () => {
    let state = createExerciseProgress();
    state = applyTrialOutcome(state, CONFIG, { result: 'correct', countsTowardStreak: true });
    state = applyTrialOutcome(state, CONFIG, { result: 'correct', countsTowardStreak: false });
    expect(state.streak).toBe(1);
    state = applyTrialOutcome(state, CONFIG, { result: 'correct', countsTowardStreak: true });
    expect(state.streak).toBe(0);
    expect(state.level).toBe(2);
  });
});

describe('applyTrialOutcome — satisfiesQualifier (Farmer: ≥1 No-Go im Streak)', () => {
  const CONFIG: LevelConfig = { levels: 2, minTrials: 1, advanceStreak: 3 };

  it('Streak ohne qualifizierenden Trial löst keinen Aufstieg aus; mit Qualifier steigt das Level auf', () => {
    let state = createExerciseProgress();
    for (let i = 0; i < 3; i++) {
      state = applyTrialOutcome(state, CONFIG, { result: 'correct', satisfiesQualifier: false });
    }
    expect(state.streak).toBe(3);
    expect(state.level).toBe(1);

    state = applyTrialOutcome(state, CONFIG, { result: 'correct', satisfiesQualifier: true });
    expect(state.level).toBe(2);
  });
});

describe('finalizeExerciseResult', () => {
  it('baut ein schema-konformes ExerciseResult aus dem finalen Zustand', () => {
    let state = createExerciseProgress();
    for (let i = 0; i < 6; i++) {
      state = applyTrialOutcome(state, MAZE_CONFIG, { result: 'correct' });
    }
    const result = finalizeExerciseResult('maze', state, 12345);
    expect(result).toEqual({
      exerciseId: 'maze',
      levelsCompleted: 6,
      highestLevel: 6,
      trials: 6,
      correct: 6,
      errors: 0,
      missed: 0,
      trialToAdvanceRate: 1,
      durationMs: 12345,
      perLevel: state.perLevel,
      rawEvents: undefined,
    });
  });

  it('zählt bei Einstieg auf initialLevel > 1 nur tatsächlich absolvierte Level (levelsCompleted = 1, highestLevel = 7)', () => {
    let state = createExerciseProgress(7);
    for (let i = 0; i < 21; i++) {
      state = applyTrialOutcome(state, SIDE_CONFIG, { result: 'correct' }, { hit: 'grass' });
    }
    expect(state.done).toBe(true);
    const result = finalizeExerciseResult('side', state, 10000);
    expect(result.levelsCompleted).toBe(1);
    expect(result.highestLevel).toBe(7);
    expect(result.trialToAdvanceRate).toBe(21);
    expect(result.rawEvents).toHaveLength(21);
    expect(result.rawEvents?.[0]).toEqual({
      trialIndex: 0,
      level: 7,
      result: 'correct',
      hit: 'grass',
    });
  });
});
