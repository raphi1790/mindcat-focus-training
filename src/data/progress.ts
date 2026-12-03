import type {
  AssessmentPhase,
  AssessmentQuality,
  StudyGroup,
  TrainingSessionMode,
  TrainingSessionStatus,
} from './schema';

/**
 * Studienablauf pro Kind:
 * - Trainingsgruppe / Freier Modus: Baseline-ANT → 5 Trainingstage → Post-ANT.
 * - Kontrollgruppe (`studyGroup === 'control'`): Baseline-ANT → Post-ANT (keine Trainingstage).
 *
 * Pure Funktion (ohne Firestore), damit die Ablauflogik deterministisch testbar ist.
 */

export const TOTAL_TRAINING_DAYS = 5;

export interface ProgressAssessment {
  phase: AssessmentPhase;
  quality: Pick<AssessmentQuality, 'excluded'>;
  timestamp?: Date;
}

export interface ProgressSession {
  sessionDay?: number;
  /** Modus: Standard-Protokoll vs. freie Einzelübung (Issue #15). */
  mode?: TrainingSessionMode;
  /**
   * Lebenszyklus (AP6). Fehlt bei Alt-Daten → wie `completed` behandelt.
   * Laufende (`in-progress`) Sitzungen zählen nicht als abgeschlossener Tag.
   */
  status?: TrainingSessionStatus;
  /** Zeitpunkt des echten Tagesabschlusses (für Kalendertag-Sperre im Studienmodus). */
  completedAt?: Date;
  /** Erstellungszeitpunkt (Fallback bei Alt-Dokumenten ohne `completedAt`). */
  timestamp?: Date;
}

export type NextStep = 'baseline' | 'training' | 'post' | 'done';

export interface ChildProgressOptions {
  /** Studiengruppe des Kindes: `'trained'` | `'control'` = Studien-Modus; `undefined` = Freier Modus. */
  studyGroup?: StudyGroup;
  /** Referenzzeitpunkt für die Kalendertag-Sperre (Default: `new Date()`). */
  now?: Date;
}

export interface ChildProgress {
  /** Gültige (nicht ausgeschlossene) Baseline vorhanden? */
  baselineDone: boolean;
  /** Anzahl distinkter abgeschlossener Protokoll-Trainingstage (0–5). */
  completedDays: number;
  /** Nächster fehlender Trainingstag (1–5); bei fertigem Training 5. */
  nextSessionDay: number;
  /** Gültiger Post-Test vorhanden? */
  postDone: boolean;
  /** Was steht als Nächstes an? */
  nextStep: NextStep;
  /**
   * True im strikten Studien-Modus (`studyGroup === 'trained'`), wenn am heutigen
   * lokalen Kalendertag bereits ein Protokoll-Trainingstag abgeschlossen wurde.
   */
  blockedUntilNextCalendarDay: boolean;
}

/** True, wenn für das Kind das strikte wissenschaftliche Studienprotokoll gilt. */
export function isStudyMode(studyGroup?: StudyGroup): boolean {
  return studyGroup === 'trained' || studyGroup === 'control';
}

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isCompletedProtocolSession(s: ProgressSession): s is ProgressSession & { sessionDay: number } {
  return (
    s.status !== 'in-progress' &&
    s.mode !== 'standalone' &&
    typeof s.sessionDay === 'number' &&
    Number.isInteger(s.sessionDay) &&
    s.sessionDay >= 1 &&
    s.sessionDay <= TOTAL_TRAINING_DAYS
  );
}

function firstMissingTrainingDay(completedDaySet: ReadonlySet<number>): number {
  for (let day = 1; day <= TOTAL_TRAINING_DAYS; day++) {
    if (!completedDaySet.has(day)) return day;
  }
  return TOTAL_TRAINING_DAYS;
}

export function computeChildProgress(
  assessments: readonly ProgressAssessment[],
  sessions: readonly ProgressSession[],
  options?: ChildProgressOptions,
): ChildProgress {
  // Ausgeschlossene Läufe (>40 % Fehler) zählen nicht als erledigt:
  // Der Test muss wiederholt werden, das Roh-Dokument bleibt erhalten.
  const baselineDone = assessments.some((a) => a.phase === 'baseline' && !a.quality.excluded);
  const postDone = assessments.some((a) => a.phase === 'post' && !a.quality.excluded);

  // Lückenlose Zählung distinkter abgeschlossener Protokolltage 1..5 — laufende
  // (`in-progress`) Sitzungen und freie Standalone-Übungen zählen nicht.
  const completedProtocolSessions = sessions.filter(isCompletedProtocolSession);
  const completedDaySet = new Set(completedProtocolSessions.map((s) => s.sessionDay));
  const completedDays = completedDaySet.size;

  const isControl = options?.studyGroup === 'control';
  const trainingDone = isControl || completedDays >= TOTAL_TRAINING_DAYS;
  const nextSessionDay = completedDays >= TOTAL_TRAINING_DAYS
    ? TOTAL_TRAINING_DAYS
    : firstMissingTrainingDay(completedDaySet);

  let nextStep: NextStep;
  if (!baselineDone) {
    nextStep = 'baseline';
  } else if (!trainingDone) {
    nextStep = 'training';
  } else if (!postDone) {
    nextStep = 'post';
  } else {
    nextStep = 'done';
  }

  // Kalendertag-Sperre im strikten Studien-Modus: höchstens 1 abgeschlossener
  // Protokoll-Trainingstag pro lokalem Kalendertag (`completedAt ?? timestamp`).
  const referenceNow = options?.now ?? new Date();
  const hasCompletedTrainingToday =
    options?.studyGroup === 'trained' &&
    completedProtocolSessions.some((s) => {
      const completionDate = s.completedAt ?? s.timestamp;
      return completionDate instanceof Date && isSameLocalCalendarDay(completionDate, referenceNow);
    });
  const blockedUntilNextCalendarDay = nextStep === 'training' && hasCompletedTrainingToday;

  return {
    baselineDone,
    completedDays,
    nextSessionDay,
    postDone,
    nextStep,
    blockedUntilNextCalendarDay,
  };
}
