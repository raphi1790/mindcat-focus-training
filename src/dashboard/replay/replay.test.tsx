// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Assessment, TrainingSession } from '../../data/schema';
import { createTrialRng } from '../../platform/rng';
import { pickDuckTrajectory } from '../../training/exercises/anticipation/anticipationEngine';
import {
  CHASE_CENTER,
  chooseUmbrellaDirection,
  spawnUmbrellaPos,
} from '../../training/exercises/chase/collision';
import { generateFarmerTrial } from '../../training/exercises/farmer/generator';
import { generateNumberTrial } from '../../training/exercises/number/generator';
import { generateStroopTrial } from '../../training/exercises/numberStroop/generator';
import {
  generateDiscriminationTrial,
  getDiscriminationDifficulty,
} from '../../training/shared/portraits';
import AssessmentReplayPlayer from './AssessmentReplayPlayer';
import TrainingReplayPlayer from './TrainingReplayPlayer';
import {
  reconstructAnticipationTrajectory,
  reconstructChaseSpawn,
  reconstructDiscriminationTrial,
  reconstructFarmerTrial,
  reconstructNumberTrial,
  reconstructStroopTrial,
} from './reconstructStimulus';
import { asPointPath, normalizeTrialEvents } from './types';
import { useReplayPlayback } from './useReplayPlayback';

afterEach(() => cleanup());

const sampleAssessment: Assessment = {
  id: 'ant-baseline',
  phase: 'baseline',
  ageGroupAtTest: 6,
  rngSeed: 'replay-seed',
  simulatedDayDate: '2026-07-20',
  timestamp: new Date('2026-07-20T09:00:00Z'),
  config: {
    practiceTrials: 24,
    testBlocks: 3,
    trialsPerBlock: 48,
    timings: {
      fixationMinMs: 400,
      fixationMaxMs: 1600,
      cueMs: 150,
      postCueFixationMs: 450,
      targetMaxMs: 1700,
    },
  },
  scores: {
    overallRT: 950,
    conflictRT: 65,
    alertingRT: 35,
    orientingRT: 20,
    overallErrorRate: 33.3,
    accuracyByCondition: {},
  },
  quality: { excluded: false, validTrialCount: 2 },
  rawTrials: [
    {
      index: 0,
      block: 1,
      cue: 'spatial',
      flanker: 'congruent',
      position: 'top',
      targetDir: 'R',
      responseDir: 'R',
      correct: true,
      rt: 810,
      onsetTs: 1000,
      fixationMs: 600,
    },
    {
      index: 1,
      block: 1,
      cue: 'double',
      flanker: 'incongruent',
      position: 'bottom',
      targetDir: 'L',
      responseDir: 'R',
      correct: false,
      rt: 185,
      onsetTs: 5000,
      fixationMs: 700,
    },
    {
      index: 2,
      block: 1,
      cue: 'none',
      flanker: 'neutral',
      position: 'top',
      targetDir: 'L',
      responseDir: null,
      correct: null,
      rt: null,
      onsetTs: 9000,
      fixationMs: 500,
    },
  ],
};

const sampleTrainingSessions: TrainingSession[] = [
  {
    id: 'day-1',
    sessionDay: 1,
    ageGroupAtTest: 6,
    rngSeed: 'mindcat-v1:day1',
    simulatedDayDate: '2026-07-21',
    timestamp: new Date('2026-07-21T09:00:00Z'),
    status: 'completed',
    exercises: [
      {
        exerciseId: 'maze',
        levelsCompleted: 1,
        highestLevel: 2,
        trials: 2,
        correct: 2,
        errors: 0,
        missed: 0,
        trialToAdvanceRate: 2,
        durationMs: 14_000,
        perLevel: [
          { level: 1, trials: 1, correct: 1, errors: 0, missed: 0 },
          { level: 2, trials: 1, correct: 1, errors: 0, missed: 0 },
        ],
        rawEvents: [
          { type: 'wallBump', level: 1, x: 30, y: 20, ts: 2000 },
          {
            trialIndex: 0,
            level: 1,
            result: 'correct',
            type: 'trial',
            gridSize: 7,
            catPath: [21, 21, 50, 21, 78, 78],
            durationMs: 3200,
          },
          {
            trialIndex: 1,
            level: 2,
            result: 'correct',
            type: 'trial',
            gridSize: 7,
            catPath: [21, 21, 78, 78],
            durationMs: 2800,
          },
        ],
      },
      {
        exerciseId: 'number',
        levelsCompleted: 0,
        highestLevel: 1,
        trials: 2,
        correct: 1,
        errors: 1,
        missed: 0,
        trialToAdvanceRate: 0,
        durationMs: 10_000,
        perLevel: [{ level: 1, trials: 2, correct: 1, errors: 1, missed: 0 }],
        rawEvents: [
          { trialIndex: 0, level: 1, result: 'correct', choice: 'L', rtMs: 920 },
          { trialIndex: 1, level: 1, result: 'error', choice: 'R', rtMs: 1120 },
        ],
      },
      {
        exerciseId: 'side',
        levelsCompleted: 1,
        highestLevel: 2,
        trials: 3,
        correct: 3,
        errors: 0,
        missed: 0,
        trialToAdvanceRate: 3,
        durationMs: 15_000,
        perLevel: [{ level: 1, trials: 3, correct: 3, errors: 0, missed: 0 }],
        // Altdaten-Fall: bewusst ohne rawEvents
      },
    ],
  },
];

describe('deterministische Stimulus-Rekonstruktion', () => {
  const seed = 'mindcat-v1:day1:test';

  it('rekonstruiert exakt dieselben Trials wie die Live-Generatoren', () => {
    const numExpected = generateNumberTrial(createTrialRng(seed, 3), 4);
    expect(reconstructNumberTrial(seed, 3, 4)).toEqual(numExpected);

    const stroopExpected = generateStroopTrial(createTrialRng(seed, 2), 5);
    expect(reconstructStroopTrial(seed, 2, 5)).toEqual(stroopExpected);

    const diff = getDiscriminationDifficulty(3);
    const discExpected = generateDiscriminationTrial(
      createTrialRng(seed, 1),
      diff.diffAttrCount,
      diff.candidateCount,
    );
    expect(reconstructDiscriminationTrial(seed, 1, 3)).toEqual(discExpected);

    const farmerExpected = generateFarmerTrial(createTrialRng(seed, 4), 5);
    expect(reconstructFarmerTrial(seed, 4, 5)).toEqual(farmerExpected);

    const duckExpected = pickDuckTrajectory(createTrialRng(seed, 0), 42);
    expect(reconstructAnticipationTrajectory(seed, 0, 42)).toEqual(duckExpected);

    const chaseRng = createTrialRng(seed, 2);
    const expectedTarget = spawnUmbrellaPos(CHASE_CENTER, chaseRng);
    const expectedVel = chooseUmbrellaDirection(expectedTarget, CHASE_CENTER, 3, chaseRng);
    expect(reconstructChaseSpawn(seed, 2, 3)).toEqual({
      target: expectedTarget,
      velocity: expectedVel,
    });
  });

  it('dekodiert flache Pfad-Arrays und lehnt verschachtelte oder ungerade Arrays ab', () => {
    expect(asPointPath([10, 20, 30, 40])).toEqual([
      [10, 20],
      [30, 40],
    ]);
    expect(asPointPath([10, 20, 30])).toBeUndefined();
    expect(
      asPointPath([
        [10, 20],
        [30, 40],
      ]),
    ).toBeUndefined();
  });

  it('ordnets wallBumps und levelUpAfter korrekt zu und verarbeitet Altdaten ohne crash', () => {
    expect(normalizeTrialEvents(undefined)).toEqual([]);
    const events = normalizeTrialEvents(sampleTrainingSessions[0]!.exercises[0]!.rawEvents);
    expect(events).toHaveLength(2);
    expect(events[0]!.wallBumps).toHaveLength(1);
    expect(events[0]!.levelUpAfter).toBe(true);
    expect(events[1]!.levelUpAfter).toBe(false);
  });
});

describe('AssessmentReplayPlayer', () => {
  it('steuert Play/Pause, Geschwindigkeit, Trial-Wechsel und Filter-Chips', () => {
    render(<AssessmentReplayPlayer assessments={[sampleAssessment]} />);

    expect(screen.getByTestId('ant-replay-stage')).toBeDefined();
    expect(screen.getByText('Trial 1 / 3')).toBeDefined();

    // Play / Pause umschalten
    const playBtn = screen.getByRole('button', { name: 'Abspielen' });
    fireEvent.click(playBtn);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

    // Geschwindigkeit wechseln
    fireEvent.click(screen.getByRole('button', { name: '4×' }));
    expect(screen.getByRole('button', { name: '4×' }).getAttribute('aria-pressed')).toBe('true');

    // Nächster Trial (antizipatorischer Fehler)
    fireEvent.click(screen.getByRole('button', { name: 'Nächster Trial' }));
    expect(screen.getByText('Trial 2 / 3')).toBeDefined();
    expect(screen.getByText(/Antizipatorisch/)).toBeDefined();

    // Filter: Nur Inkongruent
    fireEvent.click(screen.getByRole('button', { name: /Nur Inkongruent/i }));
    expect(screen.getByText('Trial 1 / 1')).toBeDefined();

    // Filter: Nur Fehler (enthält Fehler + Timeout)
    fireEvent.click(screen.getByRole('button', { name: /Nur Fehler/i }));
    expect(screen.getByText('Trial 1 / 2')).toBeDefined();
  });
});

describe('TrainingReplayPlayer', () => {
  it('rendert Arena-Stage inkl. wallBumps, wechselt Übungsblöcke und zeigt Fallback bei Altdaten', () => {
    render(<TrainingReplayPlayer sessions={sampleTrainingSessions} />);

    expect(screen.getByTestId('training-arena-stage')).toBeDefined();
    expect(screen.getAllByTestId('replay-wall-bump')).toHaveLength(1);
    expect(screen.getByText(/Level Up!/i)).toBeDefined();

    // Wechsel zu Number (Selection-Stage) und Sprung zum nächsten Fehler
    const exerciseSelect = screen.getByLabelText('Übungsblock auswählen');
    fireEvent.change(exerciseSelect, { target: { value: '1' } });
    expect(screen.getByTestId('training-selection-stage')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Nächster Fehler/i }));
    expect(screen.getByText('Trial 2 / 2')).toBeDefined();

    // Wechsel zu Side (Legacy-Altdaten ohne rawEvents)
    fireEvent.change(exerciseSelect, { target: { value: '2' } });
    expect(screen.getByTestId('legacy-fallback')).toBeDefined();
    expect(screen.queryByTestId('training-arena-stage')).toBeNull();
  });
});

describe('useReplayPlayback', () => {
  it('startet rAF-Loop beim Auto-Advance auch bei identischer durationMs neu', () => {
    let nowMs = 0;
    let nextRafId = 1;
    const rafQueue = new Map<number, FrameRequestCallback>();

    const perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    const cafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });

    const flushFrame = (dtMs: number) => {
      nowMs += dtMs;
      const pending = [...rafQueue.values()];
      rafQueue.clear();
      act(() => {
        for (const cb of pending) cb(nowMs);
      });
    };

    try {
      const onEnded = vi.fn();
      const { result, rerender } = renderHook(
        ({ resetKey }) => useReplayPlayback({ durationMs: 1000, resetKey, onEnded }),
        { initialProps: { resetKey: 'trial-0' } },
      );

      act(() => result.current.togglePlay());
      expect(result.current.playing).toBe(true);

      // Trial 0 läuft bis zum Ende (1000 ms) und löst onEnded aus
      flushFrame(1000);
      expect(onEnded).toHaveBeenCalledTimes(1);

      // Wechsel auf Trial 1 mit identischer durationMs (1000 ms)
      rerender({ resetKey: 'trial-1' });
      expect(result.current.playing).toBe(true);
      expect(result.current.progress).toBe(0);
      expect(rafQueue.size).toBeGreaterThan(0);

      // Trial 1 schreitet weiter fort (kein Freeze!) und beendet erneut
      flushFrame(500);
      expect(result.current.progress).toBeCloseTo(0.5, 2);
      flushFrame(600);
      expect(onEnded).toHaveBeenCalledTimes(2);
    } finally {
      perfSpy.mockRestore();
      rafSpy.mockRestore();
      cafSpy.mockRestore();
    }
  });
});
