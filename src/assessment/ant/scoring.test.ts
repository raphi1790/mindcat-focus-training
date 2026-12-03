import { describe, expect, it } from 'vitest';
import type { Cue, Flanker, Trial } from '../../data/schema';
import {
  ANTICIPATORY_RT_THRESHOLD_MS,
  EXCLUSION_ERROR_RATE_PERCENT,
  MIN_VALID_RT_MS,
  median,
  scoreAnt,
} from './scoring';

let trialCounter = 0;

/** Test-Trial mit sinnvollen Defaults; correct/rt konsistent gesetzt. */
function makeTrial(
  overrides: Partial<Trial> & { cue: Cue; flanker: Flanker },
): Trial {
  const correct = overrides.correct !== undefined ? overrides.correct : true;
  return {
    index: trialCounter++,
    block: 1,
    position: 'top',
    targetDir: 'L',
    responseDir: correct === null ? null : 'L',
    rt: correct === null ? null : 1000,
    onsetTs: 5000,
    fixationMs: 800,
    ...overrides,
    correct,
  };
}

describe('median', () => {
  it('ist für die leere Menge nicht definiert (null)', () => {
    expect(median([])).toBeNull();
  });

  it('liefert das mittlere Element bei ungerader Anzahl', () => {
    expect(median([300, 100, 200])).toBe(200);
  });

  it('mittelt die beiden mittleren Elemente bei gerader Anzahl', () => {
    expect(median([400, 100, 300, 200])).toBe(250);
  });

  it('verändert die Eingabe nicht', () => {
    const values = [3, 1, 2];
    median(values);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe('scoreAnt — Netzwerk-Scores', () => {
  it('berechnet Alerting, Orienting, Conflict und Overall-RT aus Medianen korrekter Trials', () => {
    const trials: Trial[] = [
      makeTrial({ cue: 'none', flanker: 'neutral', rt: 1000 }),
      makeTrial({ cue: 'none', flanker: 'neutral', rt: 1200 }), // cue:none → 1100
      makeTrial({ cue: 'double', flanker: 'neutral', rt: 900 }), // cue:double → 900
      makeTrial({ cue: 'central', flanker: 'congruent', rt: 1000 }),
      makeTrial({ cue: 'central', flanker: 'congruent', rt: 1100 }), // central 1050, congruent 1050
      makeTrial({ cue: 'spatial', flanker: 'incongruent', rt: 950 }), // spatial 950, incongruent 950
    ];
    const { scores, quality } = scoreAnt(trials);

    expect(scores.alertingRT).toBe(200); // 1100 − 900
    expect(scores.orientingRT).toBe(100); // 1050 − 950
    expect(scores.conflictRT).toBe(-100); // 950 − 1050
    expect(scores.overallRT).toBe(1000); // Median aller 6 korrekten RTs
    expect(scores.overallErrorRate).toBe(0);
    expect(quality.excluded).toBe(false);
    expect(quality.validTrialCount).toBe(6);
  });

  it('ignoriert falsche Antworten und Misses in den RT-Medianen', () => {
    const trials: Trial[] = [
      makeTrial({ cue: 'none', flanker: 'congruent', rt: 1000 }),
      makeTrial({ cue: 'none', flanker: 'congruent', rt: 4, correct: false }),
      makeTrial({ cue: 'none', flanker: 'congruent', correct: null }),
      makeTrial({ cue: 'double', flanker: 'incongruent', rt: 800 }),
      makeTrial({ cue: 'central', flanker: 'congruent', rt: 900 }),
      makeTrial({ cue: 'spatial', flanker: 'incongruent', rt: 700 }),
    ];
    const { scores } = scoreAnt(trials);
    // cue:none-Median nur aus dem korrekten 1000er-Trial:
    expect(scores.alertingRT).toBe(200); // 1000 − 800
  });

  it('berechnet Accuracy je Bedingung in Prozent', () => {
    const trials: Trial[] = [
      makeTrial({ cue: 'none', flanker: 'incongruent' }),
      makeTrial({ cue: 'none', flanker: 'incongruent', correct: false, rt: 900 }),
      makeTrial({ cue: 'double', flanker: 'congruent' }),
      makeTrial({ cue: 'central', flanker: 'congruent' }),
      makeTrial({ cue: 'spatial', flanker: 'incongruent' }),
    ];
    const { scores } = scoreAnt(trials);
    expect(scores.accuracyByCondition['cue:none']).toBe(50);
    expect(scores.accuracyByCondition['flanker:incongruent']).toBeCloseTo((2 / 3) * 100);
    expect(scores.accuracyByCondition['flanker:congruent']).toBe(100);
  });
});

describe('scoreAnt — Fehlerrate & Exclusion', () => {
  // 6 korrekte Trials, die alle 6 Score-Bedingungen abdecken:
  const coveringCorrectTrials = (): Trial[] => [
    makeTrial({ cue: 'none', flanker: 'congruent' }),
    makeTrial({ cue: 'double', flanker: 'incongruent' }),
    makeTrial({ cue: 'central', flanker: 'congruent' }),
    makeTrial({ cue: 'spatial', flanker: 'incongruent' }),
    makeTrial({ cue: 'none', flanker: 'incongruent' }),
    makeTrial({ cue: 'double', flanker: 'congruent' }),
  ];

  it('zählt Misses wie Fehler in die Fehlerrate', () => {
    const trials = [
      ...coveringCorrectTrials(),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: false, rt: 500 }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: null }),
    ];
    const { scores } = scoreAnt(trials);
    expect(scores.overallErrorRate).toBe(25); // 2 von 8
  });

  it('schließt bei exakt 40 % Fehlerrate NICHT aus (Regel ist "> 40 %")', () => {
    const trials = [
      ...coveringCorrectTrials(),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: false, rt: 500 }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: false, rt: 500 }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: null }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: null }),
    ];
    const { scores, quality } = scoreAnt(trials);
    expect(scores.overallErrorRate).toBe(EXCLUSION_ERROR_RATE_PERCENT);
    expect(quality.excluded).toBe(false);
    expect(quality.validTrialCount).toBe(6);
  });

  it('schließt bei Fehlerrate über 40 % aus und dokumentiert den Grund', () => {
    const trials = [
      ...coveringCorrectTrials(),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: false, rt: 500 }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: false, rt: 500 }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: null }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: null }),
      makeTrial({ cue: 'none', flanker: 'neutral', correct: null }),
    ];
    const { scores, quality } = scoreAnt(trials);
    expect(scores.overallErrorRate).toBeGreaterThan(EXCLUSION_ERROR_RATE_PERCENT);
    expect(quality.excluded).toBe(true);
    expect(quality.reason).toContain('Fehlerrate');
  });

  it('schließt aus, wenn eine Score-Bedingung keine korrekten Trials hat', () => {
    // cue:spatial kommt nur als falsche Antwort vor → Orienting nicht berechenbar.
    const trials: Trial[] = [
      makeTrial({ cue: 'none', flanker: 'congruent' }),
      makeTrial({ cue: 'double', flanker: 'incongruent' }),
      makeTrial({ cue: 'central', flanker: 'congruent' }),
      makeTrial({ cue: 'none', flanker: 'incongruent' }),
      makeTrial({ cue: 'spatial', flanker: 'neutral', correct: false, rt: 600 }),
    ];
    const { quality } = scoreAnt(trials);
    expect(quality.excluded).toBe(true);
    expect(quality.reason).toContain('cue:spatial');
  });

  it('markiert ein leeres Trial-Log als ausgeschlossen', () => {
    const { quality } = scoreAnt([]);
    expect(quality.excluded).toBe(true);
    expect(quality.validTrialCount).toBe(0);
  });
});

describe('scoreAnt — Antizipatorischer RT-Filter (< 200 ms)', () => {
  const coveringCorrectTrials = (): Trial[] => [
    makeTrial({ cue: 'none', flanker: 'congruent', rt: 1000 }),
    makeTrial({ cue: 'double', flanker: 'incongruent', rt: 800 }),
    makeTrial({ cue: 'central', flanker: 'congruent', rt: 900 }),
    makeTrial({ cue: 'spatial', flanker: 'incongruent', rt: 700 }),
    makeTrial({ cue: 'none', flanker: 'incongruent', rt: 1100 }),
    makeTrial({ cue: 'double', flanker: 'congruent', rt: 850 }),
  ];

  it('exportiert MIN_VALID_RT_MS und ANTICIPATORY_RT_THRESHOLD_MS als 200 ms', () => {
    expect(MIN_VALID_RT_MS).toBe(200);
    expect(ANTICIPATORY_RT_THRESHOLD_MS).toBe(200);
  });

  it('schließt Trials mit RT < 200 ms aus RT-Medianen, validTrialCount, accuracyByCondition und overallErrorRate als gültige Treffer aus', () => {
    const trials: Trial[] = [
      makeTrial({ cue: 'none', flanker: 'congruent', rt: 150 }), // < 200ms antizipatorisch (ungültig)
      ...coveringCorrectTrials(),
    ];
    const { scores, quality } = scoreAnt(trials);

    // cue:none RT-Median darf nicht durch den 150ms-Trial verzerrt werden:
    // Relevante cue:none Trials: 1000, 1100 -> Median 1050
    // alerting = median(none [1050]) - median(double [800, 850 -> 825]) = 225
    expect(scores.alertingRT).toBe(225);
    // validTrialCount zählt nur korrekte Trials mit RT >= 200 ms (6 von 7):
    expect(quality.validTrialCount).toBe(6);
    // Antizipatorische Antwort zählt als fehlerhaft/ungültig in overallErrorRate (1 von 7):
    expect(scores.overallErrorRate).toBeCloseTo((1 / 7) * 100);
    // Antizipatorische Antwort zählt NICHT als Treffer in accuracyByCondition:
    expect(scores.accuracyByCondition['cue:none']).toBeCloseTo((2 / 3) * 100);
    expect(scores.accuracyByCondition['flanker:congruent']).toBeCloseTo((3 / 4) * 100);
    expect(quality.excluded).toBe(false);
  });

  it('behandelt die Grenze exakt: rt = 199 ms ist ungültig, rt = 200 ms ist gültig', () => {
    const trials: Trial[] = [
      ...coveringCorrectTrials(),
      makeTrial({ cue: 'central', flanker: 'neutral', rt: 199, correct: true }),
      makeTrial({ cue: 'spatial', flanker: 'neutral', rt: 200, correct: true }),
    ];
    const { scores, quality } = scoreAnt(trials);

    // 7 von 8 gültig (199 ms ausgeschlossen, 200 ms gültig):
    expect(quality.validTrialCount).toBe(7);
    expect(scores.overallErrorRate).toBeCloseTo((1 / 8) * 100);
    expect(scores.accuracyByCondition['cue:central']).toBe(50); // 1 von 2
    expect(scores.accuracyByCondition['cue:spatial']).toBe(100); // 2 von 2
    expect(scores.accuracyByCondition['flanker:neutral']).toBe(50); // 1 von 2
  });

  it('fängt blindes Button-Mashing (< 200 ms, zufällig korrekt) über die > 40 %-Exclusion-Regel ab', () => {
    const trials: Trial[] = [
      ...coveringCorrectTrials(), // 6 gültige Trials
      // 5 antizipatorische „Treffer" (5 / 11 = 45.45 % > 40 %):
      makeTrial({ cue: 'none', flanker: 'neutral', rt: 50, correct: true }),
      makeTrial({ cue: 'double', flanker: 'neutral', rt: 80, correct: true }),
      makeTrial({ cue: 'central', flanker: 'neutral', rt: 120, correct: true }),
      makeTrial({ cue: 'spatial', flanker: 'neutral', rt: 150, correct: true }),
      makeTrial({ cue: 'none', flanker: 'neutral', rt: 190, correct: true }),
    ];
    const { scores, quality } = scoreAnt(trials);

    expect(quality.validTrialCount).toBe(6);
    expect(scores.overallErrorRate).toBeCloseTo((5 / 11) * 100);
    expect(scores.overallErrorRate).toBeGreaterThan(EXCLUSION_ERROR_RATE_PERCENT);
    expect(scores.accuracyByCondition['flanker:neutral']).toBe(0);
    expect(quality.excluded).toBe(true);
    expect(quality.reason).toContain('Fehlerrate');
  });

  it('schließt den Lauf aus, wenn durch den < 200 ms Filter eine Bedingung keine gültigen RTs mehr hat', () => {
    const trials: Trial[] = [
      makeTrial({ cue: 'none', flanker: 'congruent', rt: 1000 }),
      makeTrial({ cue: 'double', flanker: 'incongruent', rt: 800 }),
      makeTrial({ cue: 'central', flanker: 'congruent', rt: 900 }),
      makeTrial({ cue: 'none', flanker: 'incongruent', rt: 1100 }),
      makeTrial({ cue: 'double', flanker: 'congruent', rt: 850 }),
      makeTrial({ cue: 'spatial', flanker: 'incongruent', rt: 180 }), // < 200 ms -> spatial hat keine gültigen RTs!
    ];
    const { quality } = scoreAnt(trials);
    expect(quality.excluded).toBe(true);
    expect(quality.reason).toContain('cue:spatial');
    expect(quality.validTrialCount).toBe(5);
  });
});

