import { describe, expect, it } from 'vitest';
import type { Assessment, TrainingSession } from '../data/schema';
import {
  buildExportFilePrefix,
  buildFullExportJson,
  csvEscape,
  scoresToCsv,
  sessionsToCsv,
  slugifyFilename,
  trialsToCsv,
} from './exportData';

function makeAssessment(overrides: Partial<Assessment> = {}): Assessment {
  return {
    id: 'a1',
    phase: 'baseline',
    ageGroupAtTest: 6,
    rngSeed: 'seed-1',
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
      overallRT: 1000,
      conflictRT: 100,
      alertingRT: 50,
      orientingRT: 30,
      overallErrorRate: 10,
      accuracyByCondition: {},
    },
    quality: { excluded: false, validTrialCount: 1 },
    rawTrials: [
      {
        index: 0,
        block: 1,
        cue: 'none',
        flanker: 'congruent',
        position: 'top',
        targetDir: 'L',
        responseDir: 'L',
        correct: true,
        rt: 900,
        onsetTs: 1234,
        fixationMs: 800,
      },
    ],
    timestamp: new Date('2026-01-01T10:00:00.000Z'),
    ...overrides,
  };
}

function makeSession(overrides: Partial<TrainingSession> = {}): TrainingSession {
  return {
    id: 's1',
    sessionDay: 1,
    ageGroupAtTest: 6,
    rngSeed: 'seed-s1',
    exercises: [
      {
        exerciseId: 'side',
        levelsCompleted: 2,
        highestLevel: 2,
        trials: 21,
        correct: 18,
        errors: 2,
        missed: 1,
        trialToAdvanceRate: 5,
        durationMs: 60_000,
        perLevel: [{ level: 1, trials: 21, correct: 18, errors: 2 }],
      },
    ],
    timestamp: new Date('2026-01-02T09:00:00.000Z'),
    status: 'completed',
    ...overrides,
  };
}

describe('trialsToCsv', () => {
  it('erzeugt Header + eine Zeile pro Trial mit Assessment-Kontext', () => {
    const csv = trialsToCsv([makeAssessment()]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      'assessmentId,phase,timestamp,rngSeed,trialIndex,block,cue,flanker,position,targetDir,responseDir,correct,rt,onsetTs,fixationMs',
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('a1,baseline,2026-01-01T10:00:00.000Z,seed-1,0,1,none,congruent,top,L,L,true,900,1234,800');
  });

  it('liefert nur die Kopfzeile ohne Assessments', () => {
    const csv = trialsToCsv([]);
    expect(csv.split('\n')).toHaveLength(1);
  });
});

describe('csvEscape (RFC-4180 & Formula Injection Schutz)', () => {
  it('neutralisiert formeleinleitende Zeichen (=, +, @, \\t, \\r und nicht-numerisches -)', () => {
    expect(csvEscape('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(csvEscape('+1+1')).toBe('"\'+1+1"');
    expect(csvEscape('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(csvEscape('\t=1+1')).toBe('"\'\t=1+1"');
    expect(csvEscape('\r=1+1')).toBe('"\'\r=1+1"');
    expect(csvEscape('-1+1')).toBe('"\'-1+1"');
    expect(csvEscape('-cmd|"/C calc"!A0')).toBe('"\'-cmd|""/C calc""!A0"');
  });

  it('verfälscht reine negative Zahlenwerte nicht (weder Number noch numerische Strings)', () => {
    expect(csvEscape(-15)).toBe('-15');
    expect(csvEscape(-12.5)).toBe('-12.5');
    expect(csvEscape('-15')).toBe('-15');
    expect(csvEscape('-12.5')).toBe('-12.5');
  });

  it('quotet CRLF (\\r\\n), einzelnes \\r, \\n, Kommas und Anführungszeichen', () => {
    expect(csvEscape('Zeile 1\r\nZeile 2')).toBe('"Zeile 1\r\nZeile 2"');
    expect(csvEscape('Nur\rCR')).toBe('"Nur\rCR"');
    expect(csvEscape('A, B')).toBe('"A, B"');
    expect(csvEscape('Er sagte "Hi"')).toBe('"Er sagte ""Hi"""');
  });
});

describe('scoresToCsv', () => {
  it('erzeugt eine Zeile pro Assessment mit Scores und Quality', () => {
    const excluded = makeAssessment({
      id: 'a2',
      phase: 'post',
      quality: { excluded: true, reason: 'Fehlerrate 45.0 % > 40 %', validTrialCount: 50 },
    });
    const csv = scoresToCsv([makeAssessment(), excluded]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toContain('a2,post');
    expect(lines[2]).toContain('Fehlerrate 45.0 % > 40 %');
  });

  it('quotet Feldwerte mit Komma (CSV-Escaping)', () => {
    const withComma = makeAssessment({
      quality: { excluded: true, reason: 'Bedingung A, Bedingung B fehlen', validTrialCount: 0 },
    });
    const csv = scoresToCsv([withComma]);
    expect(csv.split('\n')[1]).toContain('"Bedingung A, Bedingung B fehlen"');
  });

  it('neutralisiert Formula-Payloads in exclusionReason und erhält negative Scores unverändert', () => {
    const withFormula = makeAssessment({
      scores: {
        overallRT: 1000,
        conflictRT: -15,
        alertingRT: -5.5,
        orientingRT: 20,
        overallErrorRate: 10,
        accuracyByCondition: {},
      },
      quality: { excluded: true, reason: '=HYPERLINK("http://evil","Click")', validTrialCount: 0 },
    });
    const row = scoresToCsv([withFormula]).split('\n')[1]!;
    expect(row).toContain(',1000,-15,-5.5,20,');
    expect(row).toContain('"\'=HYPERLINK(""http://evil"",""Click"")"');
  });
});

describe('sessionsToCsv', () => {
  it('erzeugt eine Zeile pro Übungsergebnis inkl. mode-Spalte (training vs. standalone)', () => {
    const standalone = makeSession({ id: 's-free', mode: 'standalone', sessionDay: 0 });
    const csv = sessionsToCsv([makeSession(), standalone]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      'sessionId,mode,sessionDay,timestamp,exerciseId,levelsCompleted,highestLevel,trials,correct,errors,missed,trialToAdvanceRate,durationMs',
    );
    expect(lines[1]).toBe('s1,training,1,2026-01-02T09:00:00.000Z,side,2,2,21,18,2,1,5,60000');
    expect(lines[2]).toBe('s-free,standalone,0,2026-01-02T09:00:00.000Z,side,2,2,21,18,2,1,5,60000');
  });

  it('blendet laufende (in-progress) Sitzungen aus (AP6)', () => {
    const running = makeSession({ id: 's2', status: 'in-progress' });
    const csv = sessionsToCsv([makeSession(), running]);
    // Nur Kopfzeile + eine Zeile der abgeschlossenen Sitzung.
    expect(csv.split('\n')).toHaveLength(2);
    expect(csv).not.toContain('s2');
  });
});

describe('buildFullExportJson', () => {
  it('serialisiert Kind inkl. child.id, Assessments und Sessions mit ISO-Zeitstempel', () => {
    const json = buildFullExportJson(
      { id: 'child-abc12345', displayName: 'Kater Blau', ageGroup: 6, studyGroup: 'trained' },
      [makeAssessment()],
      [makeSession()],
    ) as Record<string, unknown>;

    expect(json.child).toEqual({
      id: 'child-abc12345',
      displayName: 'Kater Blau',
      ageGroup: 6,
      studyGroup: 'trained',
    });
    expect(Array.isArray(json.assessments)).toBe(true);
    const [assessment] = json.assessments as Record<string, unknown>[];
    expect(assessment!.timestamp).toBe('2026-01-01T10:00:00.000Z');
    const [session] = json.trainingSessions as Record<string, unknown>[];
    expect(session!.timestamp).toBe('2026-01-02T09:00:00.000Z');
  });

  it('lässt laufende (in-progress) Sitzungen aus dem Export (AP6)', () => {
    const json = buildFullExportJson(
      { id: 'child-1', displayName: 'Kater Blau', ageGroup: 6, studyGroup: 'trained' },
      [],
      [makeSession(), makeSession({ id: 's2', status: 'in-progress' })],
    ) as Record<string, unknown>;
    const sessions = json.trainingSessions as Record<string, unknown>[];
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.id).toBe('s1');
  });

  it('setzt studyGroup auf null, wenn nicht gepflegt', () => {
    const json = buildFullExportJson(
      { id: 'child-2', displayName: 'Kater Grün', ageGroup: 4, studyGroup: undefined },
      [],
      [],
    ) as Record<string, unknown>;
    expect((json.child as Record<string, unknown>).studyGroup).toBeNull();
    expect((json.child as Record<string, unknown>).id).toBe('child-2');
  });
});

describe('slugifyFilename & buildExportFilePrefix', () => {
  it('macht aus Anzeigenamen einen dateisicheren Slug', () => {
    expect(slugifyFilename('Kater Blau!')).toBe('kater-blau');
    expect(slugifyFilename('  Émile  ')).toBe('mile');
  });

  it('fällt auf "kind" zurück, wenn nichts übrig bleibt', () => {
    expect(slugifyFilename('!!!')).toBe('kind');
  });

  it('erzeugt ein pseudonymisiertes Dateinamen-Präfix aus child.id (max. 8 Zeichen)', () => {
    expect(buildExportFilePrefix('AbC123456789')).toBe('mindcat-abc12345');
    expect(buildExportFilePrefix('c1')).toBe('mindcat-c1');
  });
});
