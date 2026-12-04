// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/firebase', () => ({
  db: {},
  auth: {},
  googleProvider: {},
}));

vi.mock('../data/firestore', () => ({
  resetChildProgress: vi.fn().mockResolvedValue(undefined),
}));

import * as firestoreModule from '../data/firestore';
import type { Child, TrainingSession } from '../data/schema';
import { createExerciseProgress } from '../training/engine';
import ChildDashboard from './ChildDashboard';
import * as exportDataModule from './exportData';
import * as useChildDashboardDataModule from './useChildDashboardData';
import * as useGroupComparisonDataModule from './useGroupComparisonData';

const mockChild: Child = {
  id: 'c1',
  displayName: 'Felix',
  ageGroup: 6,
  studyGroup: 'trained',
  archived: false,
  createdAt: new Date('2026-01-01'),
};

const sampleSession: TrainingSession = {
  id: 's1',
  sessionDay: 1,
  ageGroupAtTest: 6,
  rngSeed: 'seed-1',
  timestamp: new Date('2026-01-02'),
  status: 'completed',
  exercises: [
    {
      exerciseId: 'side',
      levelsCompleted: 7,
      highestLevel: 7,
      trials: 21,
      correct: 21,
      errors: 0,
      missed: 0,
      trialToAdvanceRate: 3,
      durationMs: 45_000,
      perLevel: [{ level: 1, trials: 3, correct: 3, errors: 0 }],
    },
  ],
};

const inProgressSession: TrainingSession = {
  id: 's2',
  sessionDay: 2,
  ageGroupAtTest: 6,
  rngSeed: 'seed-2',
  timestamp: new Date('2026-01-03'),
  status: 'in-progress',
  exercises: [],
  checkpoint: {
    exerciseIndex: 0,
    exerciseId: 'chase',
    engineState: {
      ...createExerciseProgress(),
      level: 4,
      totalTrials: 12,
      correct: 10,
      errors: 2,
      missed: 0,
    },
    updatedAt: new Date('2026-01-03T10:00:00Z'),
  },
};

describe('ChildDashboard', () => {
  beforeEach(() => {
    vi.spyOn(useGroupComparisonDataModule, 'useGroupComparisonData').mockReturnValue({
      loading: false,
      error: null,
      entries: [],
      totalChildrenWithEffect: 0,
      reload: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('zeigt Ladezustand an, wenn Daten geladen werden', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: true,
      error: null,
      assessments: [],
      sessions: [],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={mockChild} />);
    expect(screen.getByText(/Auswertung wird geladen…/i)).toBeDefined();
  });

  it('zeigt Fehlermeldung an, wenn das Laden fehlschlägt', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: 'Netzwerkfehler',
      assessments: [],
      sessions: [],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={mockChild} />);
    expect(screen.getByText('Netzwerkfehler')).toBeDefined();
  });

  it('zeigt Hinweis an, wenn noch gar keine Daten vorhanden sind', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [],
      sessions: [],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={mockChild} />);
    expect(
      screen.getByText(/Noch keine Daten für Felix vorhanden\./i),
    ).toBeDefined();
  });

  it('zeigt Trainingsverlauf mit Übungslevels und aktivem Checkpoint an', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [],
      sessions: [sampleSession, inProgressSession],
      effectSummary: null,
      trainingSummary: {
        days: [
          {
            sessionDay: 1,
            exercisesCompleted: 1,
            totalTrials: 21,
            totalCorrect: 21,
            totalErrors: 0,
            totalMissed: 0,
            errorRate: 0,
            avgTrialToAdvanceRate: 3,
            highestLevelReached: 7,
          },
        ],
        totalExercisesCompleted: 1,
        totalDaysCompleted: 1,
        avgTrialToAdvanceRate: 3,
        overallErrorRate: 0,
        byExercise: [
          {
            exerciseId: 'side',
            sessionsCount: 1,
            totalTrials: 21,
            totalErrors: 0,
            totalMissed: 0,
            highestLevel: 7,
          },
        ],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={mockChild} />);

    // Sektions-Überschrift
    expect(screen.getByText('Trainingsverlauf')).toBeDefined();

    // Checkpoint-Banner für Tag 2 (Chase Level 4)
    const statusBanner = screen.getByRole('status');
    expect(statusBanner).toBeDefined();
    expect(within(statusBanner).getByText(/Aktiver Spielstand gespeichert \(Tag 2\)/i)).toBeDefined();
    expect(within(statusBanner).getByText(/Chase \(Verfolgung\)/i)).toBeDefined();
    expect(within(statusBanner).getByText('Level 4')).toBeDefined();

    // Level-Badges
    expect(screen.getByText('Level 7 ⭐')).toBeDefined();
    expect(screen.getByText('⚡ Level 4')).toBeDefined();

    // 5-Tage-Verlauf
    expect(screen.getByText('Verlauf über die 5 Trainingstage')).toBeDefined();
    expect(screen.getByText('Abgeschlossene Übungen')).toBeDefined();
  });

  it('öffnet die Bestätigungs-Modal im Freien Modus beim Klick auf Spielstand zurücksetzen und bricht ab', () => {
    const freeChild: Child = { ...mockChild, studyGroup: undefined };
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [],
      sessions: [sampleSession],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={freeChild} />);

    const openResetBtn = screen.getByRole('button', { name: /Spielstand zurücksetzen/i });
    expect(openResetBtn).toBeDefined();

    // Modal ist initial geschlossen
    expect(screen.queryByRole('dialog')).toBeNull();

    // Klick öffnet Modal
    fireEvent.click(openResetBtn);
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByRole('heading', { name: /Spielstand zurücksetzen\?/i })).toBeDefined();

    // Klick auf Abbrechen schließt Modal ohne Reset-Aufruf
    const cancelBtn = screen.getByRole('button', { name: /Abbrechen/i });
    fireEvent.click(cancelBtn);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(firestoreModule.resetChildProgress).not.toHaveBeenCalled();
  });

  it('führt den Spielstand-Reset im Freien Modus nach Bestätigung aus und warnt bei vorhandenem Post-ANT', async () => {
    const freeChild: Child = { ...mockChild, studyGroup: undefined };
    const mockReload = vi.fn().mockResolvedValue(undefined);
    const mockOnReset = vi.fn();
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [
        {
          id: 'post-1',
          phase: 'post',
          ageGroupAtTest: 6,
          rngSeed: 'seed-post',
          timestamp: new Date('2026-01-10'),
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
            conflictRT: 60,
            alertingRT: 40,
            orientingRT: 25,
            overallErrorRate: 2.0,
            accuracyByCondition: {},
          },
          quality: { excluded: false, validTrialCount: 141 },
          rawTrials: [],
        },
      ],
      sessions: [sampleSession],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: mockReload,
    });

    render(<ChildDashboard uid="u1" child={freeChild} onReset={mockOnReset} />);

    // Warnhinweis wegen bereits vorhandenem Post-ANT
    expect(screen.getByText(/liegt bereits ein gültiger Abschlusstest \(Post-ANT\) vor/i)).toBeDefined();

    const openResetBtn = screen.getByRole('button', { name: /Spielstand zurücksetzen/i });
    fireEvent.click(openResetBtn);

    const confirmBtn = screen.getByRole('button', { name: /Ja, Spielstand zurücksetzen/i });
    fireEvent.click(confirmBtn);

    expect(firestoreModule.resetChildProgress).toHaveBeenCalledWith('u1', 'c1');
  });

  it('sperrt Spielstand zurücksetzen im Studien-Modus (trained und control)', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [],
      sessions: [sampleSession],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    for (const studyGroup of ['trained', 'control'] as const) {
      render(<ChildDashboard uid="u1" child={{ ...mockChild, studyGroup }} />);
      const resetBtn = screen.getByRole('button', {
        name: /Spielstand zurücksetzen/i,
      }) as HTMLButtonElement;
      expect(resetBtn.disabled).toBe(true);
      expect(
        screen.getByText(/Spielstand zurücksetzen \(im Studien-Modus gesperrt\)/i),
      ).toBeDefined();
      cleanup();
    }
  });

  it('zeigt Ausschlusshinweis mit korrekter Prozentzahl (ohne Faktor 100 Multiplikation)', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [
        {
          id: 'a1',
          phase: 'baseline',
          ageGroupAtTest: 6,
          rngSeed: 'seed-1',
          timestamp: new Date('2026-01-01'),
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
            overallRT: 1200,
            conflictRT: 100,
            alertingRT: 50,
            orientingRT: 30,
            overallErrorRate: 45.0,
            accuracyByCondition: {},
          },
          quality: { excluded: true, reason: 'Fehlerrate > 40 %', validTrialCount: 80 },
          rawTrials: [],
        },
      ],
      sessions: [sampleSession],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={mockChild} />);

    expect(screen.getByText(/Ausschlusshinweis: Ungültiger ANT-Testlauf erkannt/i)).toBeDefined();
    // Prüfen, dass 45.0 % angezeigt wird und NICHT 4500.0 %
    expect(screen.getByText('45.0 %')).toBeDefined();
    expect(screen.queryByText(/4500/)).toBeNull();
  });

  it('zeigt im Ausschlusshinweis den exakten quality.reason (z. B. fehlende Bedingung statt falscher Fehlerrate-Behauptung)', () => {
    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [
        {
          id: 'a-missing',
          phase: 'baseline',
          ageGroupAtTest: 6,
          rngSeed: 'seed-missing',
          timestamp: new Date('2026-01-01'),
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
            overallRT: 1050,
            conflictRT: 80,
            alertingRT: 40,
            orientingRT: 0,
            overallErrorRate: 12.5,
            accuracyByCondition: {},
          },
          quality: {
            excluded: true,
            reason: 'Keine korrekten Trials in Bedingung(en): cue:spatial',
            validTrialCount: 126,
          },
          rawTrials: [],
        },
      ],
      sessions: [sampleSession],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    render(<ChildDashboard uid="u1" child={mockChild} />);

    expect(
      screen.getByText('Keine korrekten Trials in Bedingung(en): cue:spatial'),
    ).toBeDefined();
    expect(screen.queryByText(/aufgrund hoher Fehlerrate/i)).toBeNull();
  });

  it('verwendet für alle Export-Dateinamen die pseudonymisierte child.id statt displayName (PII-Schutz)', () => {
    const downloadSpy = vi
      .spyOn(exportDataModule, 'downloadTextFile')
      .mockImplementation(() => {});

    vi.spyOn(useChildDashboardDataModule, 'useChildDashboardData').mockReturnValue({
      loading: false,
      error: null,
      assessments: [],
      sessions: [sampleSession],
      effectSummary: null,
      trainingSummary: {
        days: [],
        totalExercisesCompleted: 0,
        totalDaysCompleted: 0,
        avgTrialToAdvanceRate: null,
        overallErrorRate: 0,
        byExercise: [],
      },
      histogram: null,
      histogramSource: null,
      reload: vi.fn(),
    });

    const piiChild: Child = {
      ...mockChild,
      id: 'child987654321',
      displayName: 'Max Mustermann',
    };

    render(<ChildDashboard uid="u1" child={piiChild} />);

    fireEvent.click(screen.getByRole('button', { name: /Trials \(CSV\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Scores \(CSV\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Trainingssitzungen \(CSV\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Alles \(JSON\)/i }));

    expect(downloadSpy).toHaveBeenCalledTimes(4);
    const filenames = downloadSpy.mock.calls.map((c) => c[0]);
    for (const filename of filenames) {
      expect(filename).toMatch(/^mindcat-child987-/);
      expect(filename.toLowerCase()).not.toContain('max');
      expect(filename.toLowerCase()).not.toContain('mustermann');
    }
    downloadSpy.mockRestore();
  });
});
