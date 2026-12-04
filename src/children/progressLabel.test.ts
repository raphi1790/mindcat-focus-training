import { describe, expect, it } from 'vitest';
import { nextStepLabel, progressLabel } from './progressLabel';
import { computeChildProgress } from '../data/progress';

const allFiveDays = [
  { sessionDay: 1 },
  { sessionDay: 2 },
  { sessionDay: 3 },
  { sessionDay: 4 },
  { sessionDay: 5 },
];

describe('progressLabel', () => {
  it('neues Kind → Eingangstest steht an', () => {
    const p = computeChildProgress([], []);
    expect(progressLabel(p)).toBe('Eingangstest steht an');
    expect(nextStepLabel(p)).toBe('Eingangstest');
  });

  it('mitten im Training → nennt den nächsten Tag', () => {
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: { excluded: false } }],
      [{ sessionDay: 1 }, { sessionDay: 2 }],
    );
    expect(progressLabel(p)).toBe('Trainingstag 3 von 5');
    expect(nextStepLabel(p)).toBe('Training (Tag 3/5)');
  });

  it('Kalendertag-Sperre aktiv → meldet Pause bis morgen', () => {
    const today = new Date(2026, 6, 20, 15, 0, 0);
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: { excluded: false } }],
      [{ sessionDay: 1, status: 'completed', completedAt: today }],
      { studyGroup: 'trained', now: today },
    );
    expect(progressLabel(p)).toBe('Für heute geschafft — weiter geht es morgen!');
    expect(nextStepLabel(p)).toBe('Pause bis morgen');
  });

  it('Training fertig → Abschlusstest steht an', () => {
    const p = computeChildProgress(
      [{ phase: 'baseline', quality: { excluded: false } }],
      allFiveDays,
    );
    expect(progressLabel(p)).toBe('Abschlusstest steht an');
    expect(nextStepLabel(p)).toBe('Abschlusstest');
  });

  it('alles erledigt → Programm abgeschlossen', () => {
    const p = computeChildProgress(
      [
        { phase: 'baseline', quality: { excluded: false } },
        { phase: 'post', quality: { excluded: false } },
      ],
      allFiveDays,
    );
    expect(progressLabel(p)).toBe('Programm abgeschlossen');
    expect(nextStepLabel(p)).toBe('Abgeschlossen');
  });
});
