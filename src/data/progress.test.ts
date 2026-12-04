import { describe, expect, it } from 'vitest';
import { computeChildProgress, isStudyMode } from './progress';

const ok = { excluded: false };
const excluded = { excluded: true };
const allFiveDays = [
  { sessionDay: 1 },
  { sessionDay: 2 },
  { sessionDay: 3 },
  { sessionDay: 4 },
  { sessionDay: 5 },
];

describe('computeChildProgress', () => {
  it('neues Kind → Baseline steht an', () => {
    const p = computeChildProgress([], []);
    expect(p).toEqual({
      baselineDone: false,
      completedDays: 0,
      nextSessionDay: 1,
      postDone: false,
      nextStep: 'baseline',
      blockedUntilNextCalendarDay: false,
    });
  });

  it('ausgeschlossene Baseline (>40 % Fehler) zählt nicht — Baseline erneut', () => {
    const p = computeChildProgress([{ phase: 'baseline', quality: excluded }], []);
    expect(p.baselineDone).toBe(false);
    expect(p.nextStep).toBe('baseline');
  });

  it('gültige Baseline, kein Training → Trainingstag 1', () => {
    const p = computeChildProgress([{ phase: 'baseline', quality: ok }], []);
    expect(p.nextStep).toBe('training');
    expect(p.nextSessionDay).toBe(1);
  });

  it('mitten im Training → zählt distinkte Tage und wählt nächsten fehlenden Tag', () => {
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [{ sessionDay: 1 }, { sessionDay: 2 }, { sessionDay: 3 }],
    );
    expect(p.completedDays).toBe(3);
    expect(p.nextSessionDay).toBe(4);
    expect(p.nextStep).toBe('training');
  });

  it('zählt Tage lückenlos: nur Tag 5 (ohne 1–4) zählt als 1 Tag, nicht als fertiges Training', () => {
    const p = computeChildProgress([{ phase: 'baseline', quality: ok }], [{ sessionDay: 5 }]);
    expect(p.completedDays).toBe(1);
    expect(p.nextSessionDay).toBe(1);
    expect(p.nextStep).toBe('training');
  });

  it('zählt doppelte Einträge für denselben Tag nur einmal', () => {
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [{ sessionDay: 1 }, { sessionDay: 1 }, { sessionDay: 3 }],
    );
    expect(p.completedDays).toBe(2);
    expect(p.nextSessionDay).toBe(2);
    expect(p.nextStep).toBe('training');
  });

  it('laufende (in-progress) Sitzung zählt nicht als abgeschlossener Tag (AP6)', () => {
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [
        { sessionDay: 1, status: 'completed' },
        { sessionDay: 2, status: 'in-progress' },
      ],
    );
    // Tag 2 läuft noch → abgeschlossene Tage = 1, nächster Tag = 2.
    expect(p.completedDays).toBe(1);
    expect(p.nextSessionDay).toBe(2);
    expect(p.nextStep).toBe('training');
  });

  it('Training fertig (alle 5 Tage 1–5) → Post-Test steht an', () => {
    const p = computeChildProgress([{ phase: 'baseline', quality: ok }], allFiveDays);
    expect(p.completedDays).toBe(5);
    expect(p.nextStep).toBe('post');
    expect(p.nextSessionDay).toBe(5);
  });

  it('Interim-Assessments beeinflussen den Ablauf nicht', () => {
    const p = computeChildProgress(
      [
        { phase: 'baseline', quality: ok },
        { phase: 'interim', quality: ok },
      ],
      allFiveDays,
    );
    expect(p.nextStep).toBe('post');
  });

  it('ausgeschlossener Post-Test → Post erneut', () => {
    const p = computeChildProgress(
      [
        { phase: 'baseline', quality: ok },
        { phase: 'post', quality: excluded },
      ],
      allFiveDays,
    );
    expect(p.postDone).toBe(false);
    expect(p.nextStep).toBe('post');
  });

  it('kompletter Durchlauf → done', () => {
    const p = computeChildProgress(
      [
        { phase: 'baseline', quality: ok },
        { phase: 'post', quality: ok },
      ],
      allFiveDays,
    );
    expect(p).toEqual({
      baselineDone: true,
      completedDays: 5,
      nextSessionDay: 5,
      postDone: true,
      nextStep: 'done',
      blockedUntilNextCalendarDay: false,
    });
  });

  it('Post ohne Baseline (Datenanomalie) → trotzdem zuerst Baseline', () => {
    const p = computeChildProgress([{ phase: 'post', quality: ok }], []);
    expect(p.nextStep).toBe('baseline');
  });

  it('Standalone-Sitzungen (mode: standalone oder sessionDay: 0) beeinflussen den Studienfortschritt nicht', () => {
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [
        { sessionDay: 0, mode: 'standalone', status: 'completed' },
        { sessionDay: 0, mode: 'standalone', status: 'in-progress' },
        { sessionDay: 1, mode: 'training', status: 'completed' },
        { sessionDay: 0, mode: 'standalone', status: 'completed' },
      ],
    );
    expect(p.completedDays).toBe(1);
    expect(p.nextSessionDay).toBe(2);
    expect(p.nextStep).toBe('training');
  });
});

describe('computeChildProgress — Dual-Modus (Issue #71)', () => {
  it('erkennt Studien-Modus vs. Freien Modus über isStudyMode', () => {
    expect(isStudyMode('trained')).toBe(true);
    expect(isStudyMode('control')).toBe(true);
    expect(isStudyMode(undefined)).toBe(false);
  });

  it('Kalendertag-Sperre im Studien-Modus (trained): blockiert zweiten Trainingstag am selben lokalen Kalendertag', () => {
    const sameDayMorning = new Date(2026, 6, 20, 10, 0, 0);
    const sameDayAfternoon = new Date(2026, 6, 20, 16, 30, 0);
    const nextDayMorning = new Date(2026, 6, 21, 8, 0, 0);

    const sessions = [
      { sessionDay: 1, mode: 'training' as const, status: 'completed' as const, completedAt: sameDayMorning },
    ];

    const blocked = computeChildProgress([{ phase: 'baseline', quality: ok }], sessions, {
      studyGroup: 'trained',
      now: sameDayAfternoon,
    });
    expect(blocked.nextStep).toBe('training');
    expect(blocked.nextSessionDay).toBe(2);
    expect(blocked.blockedUntilNextCalendarDay).toBe(true);

    const unlocked = computeChildProgress([{ phase: 'baseline', quality: ok }], sessions, {
      studyGroup: 'trained',
      now: nextDayMorning,
    });
    expect(unlocked.nextStep).toBe('training');
    expect(unlocked.nextSessionDay).toBe(2);
    expect(unlocked.blockedUntilNextCalendarDay).toBe(false);
  });

  it('Kalendertag-Sperre nutzt timestamp als Fallback wenn completedAt fehlt und ignoriert in-progress Sitzungen', () => {
    const today = new Date(2026, 6, 20, 14, 0, 0);
    const yesterday = new Date(2026, 6, 19, 14, 0, 0);

    const fallbackBlocked = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [{ sessionDay: 1, status: 'completed', timestamp: today }],
      { studyGroup: 'trained', now: today },
    );
    expect(fallbackBlocked.blockedUntilNextCalendarDay).toBe(true);

    // Eine heute begonnene in-progress Sitzung darf Fortsetzen nicht blockieren:
    const resumable = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [
        { sessionDay: 1, status: 'completed', completedAt: yesterday },
        { sessionDay: 2, status: 'in-progress', timestamp: today },
      ],
      { studyGroup: 'trained', now: today },
    );
    expect(resumable.nextSessionDay).toBe(2);
    expect(resumable.blockedUntilNextCalendarDay).toBe(false);
  });

  it('Freier Modus (studyGroup undefined): keine Kalendertag-Sperre am selben Tag', () => {
    const today = new Date(2026, 6, 20, 14, 0, 0);
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: ok }],
      [{ sessionDay: 1, status: 'completed', completedAt: today }],
      { studyGroup: undefined, now: today },
    );
    expect(p.nextStep).toBe('training');
    expect(p.nextSessionDay).toBe(2);
    expect(p.blockedUntilNextCalendarDay).toBe(false);
  });

  it('Kontrollgruppe (studyGroup control): Ablauf ist Baseline → Post → Done (nie Trainingstage)', () => {
    const beforeBaseline = computeChildProgress([], [], { studyGroup: 'control' });
    expect(beforeBaseline.nextStep).toBe('baseline');

    const afterBaseline = computeChildProgress([{ phase: 'baseline', quality: ok }], [], {
      studyGroup: 'control',
    });
    expect(afterBaseline.nextStep).toBe('post');
    expect(afterBaseline.blockedUntilNextCalendarDay).toBe(false);

    const afterPost = computeChildProgress(
      [
        { phase: 'baseline', quality: ok },
        { phase: 'post', quality: ok },
      ],
      [],
      { studyGroup: 'control' },
    );
    expect(afterPost.nextStep).toBe('done');
  });
});
