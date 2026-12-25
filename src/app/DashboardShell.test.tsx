// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChildProgress } from '../data/progress';
import type { Child } from '../data/schema';

const {
  mockUseAuth,
  mockUseChildContext,
  mockUseChildrenProgress,
  mockFindInProgressStandalone,
  mockGetLatestStandaloneLevel,
  mockStartStandaloneSession,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockUseChildContext: vi.fn(),
  mockUseChildrenProgress: vi.fn(),
  mockFindInProgressStandalone: vi.fn(),
  mockGetLatestStandaloneLevel: vi.fn(),
  mockStartStandaloneSession: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('../children/ChildContext', () => ({
  useChildContext: mockUseChildContext,
}));

vi.mock('../children/useChildrenProgress', () => ({
  useChildrenProgress: mockUseChildrenProgress,
}));

vi.mock('../data/firestore', () => ({
  findInProgressStandaloneSession: mockFindInProgressStandalone,
  getLatestStandaloneLevel: mockGetLatestStandaloneLevel,
  startStandaloneSession: mockStartStandaloneSession,
  updateTrainingSessionProgress: vi.fn(),
  completeTrainingSession: vi.fn(),
}));

vi.mock('../dashboard/ChildDashboard', () => ({
  default: () => <div data-testid="child-dashboard-mock">Mock Dashboard</div>,
}));

import DashboardShell from './DashboardShell';

const baseChild: Child = {
  id: 'child-1',
  displayName: 'Kleiner Fuchs',
  ageGroup: 6,
  archived: false,
  createdAt: new Date('2026-07-01'),
};

function setupMocks(child: Child, progress: ChildProgress) {
  mockUseAuth.mockReturnValue({
    currentUser: { uid: 'sup-1', email: 'betreuer@example.com' },
    logout: vi.fn(),
  });
  mockUseChildContext.mockReturnValue({
    activeChild: child,
    selectChild: vi.fn(),
  });
  mockUseChildrenProgress.mockReturnValue({
    progress: { [child.id]: progress },
    loading: false,
    refresh: vi.fn(),
  });
}

describe('DashboardShell — Dual-Modus & Deutsche UI (Issue #71)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('sperrt Kalendertag & Einzeltests im Studien-Modus (trained) und zeigt deutsche Status-Labels', () => {
    setupMocks(
      { ...baseChild, studyGroup: 'trained' },
      {
        baselineDone: true,
        completedDays: 1,
        nextSessionDay: 2,
        postDone: false,
        nextStep: 'training',
        blockedUntilNextCalendarDay: true,
      },
    );

    render(<DashboardShell />);

    // Kalendertag-Sperre im 5-Tage-Plan
    expect(screen.getByText(/Für heute geschafft — weiter geht es morgen!/i)).toBeDefined();
    const startBtn = screen.getByRole('button', {
      name: /Für heute geschafft — morgen weiter/i,
    }) as HTMLButtonElement;
    expect(startBtn.disabled).toBe(true);

    // Einzeltests-Tab gesperrt im Studien-Modus
    fireEvent.click(screen.getByRole('button', { name: /Einzeltests/i }));
    expect(screen.getByText(/Einzeltests im Studien-Modus gesperrt/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Starten' })).toBeNull();

    // Fortschritts-Tab zeigt deutsches Label, niemals rohes "training"
    fireEvent.click(screen.getByRole('button', { name: /Fortschritt/i }));
    expect(screen.getByText('Pause bis morgen')).toBeDefined();
    expect(screen.queryByText(/^training$/)).toBeNull();
  });

  it('zeigt für Kontrollgruppen-Kinder keine Trainingstage und sperrt Einzeltests', () => {
    setupMocks(
      { ...baseChild, studyGroup: 'control' },
      {
        baselineDone: true,
        completedDays: 0,
        nextSessionDay: 1,
        postDone: false,
        nextStep: 'post',
        blockedUntilNextCalendarDay: false,
      },
    );

    render(<DashboardShell />);

    expect(screen.getByText(/Kontrollgruppen-Protokoll/i)).toBeDefined();
    expect(screen.getByText(/Keine Trainings-Intervention in der Kontrollgruppe/i)).toBeDefined();
    const postBtn = screen.getByRole('button', {
      name: /Abschlusstest starten/i,
    }) as HTMLButtonElement;
    expect(postBtn.disabled).toBe(false);

    // Fortschritts-Tab zeigt deutsches Label "Abschlusstest" und "Kontrollgruppe"
    fireEvent.click(screen.getByRole('button', { name: /Fortschritt/i }));
    expect(screen.getAllByText('Abschlusstest').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Kontrollgruppe')).toBeDefined();
    expect(screen.queryByText(/^post$/)).toBeNull();
  });

  it('erlaubt im Freien Modus Einzeltests und meldet Start-Fehler sichtbar statt still zu verwerfen', async () => {
    setupMocks(
      { ...baseChild, studyGroup: undefined },
      {
        baselineDone: true,
        completedDays: 2,
        nextSessionDay: 3,
        postDone: false,
        nextStep: 'training',
        blockedUntilNextCalendarDay: false,
      },
    );
    mockFindInProgressStandalone.mockResolvedValue(null);
    mockGetLatestStandaloneLevel.mockResolvedValue(1);
    mockStartStandaloneSession.mockRejectedValue(new Error('Firestore offline'));

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<DashboardShell />);

    // Einzeltests im Freien Modus verfügbar
    fireEvent.click(screen.getByRole('button', { name: /Einzeltests/i }));
    const startButtons = screen.getAllByRole('button', { name: 'Starten' });
    expect(startButtons.length).toBeGreaterThan(1);

    // Zweiter Button ist erste Übung (erster ist Child ANT)
    await act(async () => {
      fireEvent.click(startButtons[1]!);
    });

    // Fehler sichtbar angezeigt, statt Übung mit leerer sessionId zu starten
    expect(screen.getByRole('alert').textContent).toContain('Firestore offline');
    errSpy.mockRestore();
  });

  it('öffnet die Studien-Erklärseite über die Sidebar im Dashboard', () => {
    setupMocks(
      { ...baseChild, studyGroup: 'trained' },
      {
        baselineDone: true,
        completedDays: 1,
        nextSessionDay: 2,
        postDone: false,
        nextStep: 'training',
        blockedUntilNextCalendarDay: true,
      },
    );

    render(<DashboardShell />);

    const studyTab = screen.getByRole('button', { name: /Studie & Ziel/i });
    fireEvent.click(studyTab);

    expect(studyTab.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 2, name: 'Studie & Ziel' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 4, name: 'Alerting' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 4, name: 'Kohorte 4-Jährige' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 4, name: 'Wissenschaftliche Quellen' })).toBeDefined();
    expect(screen.getByRole('img', { name: /Alerting-Netzwerk/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /Orienting-Netzwerk/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /Exekutive Aufmerksamkeit/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /5-Tage-Studienablauf/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /Normative Referenzbereiche nach Rueda/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Zurück zur Anmeldung/i })).toBeNull();
  });
});
