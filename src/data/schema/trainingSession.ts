import { z } from 'zod';
import { ageGroupSchema, dateFromTimestamp } from './common';

/**
 * Ein Trainingstag unter users/{uid}/children/{childId}/trainingSessions/{id}.
 * Metriken orientieren sich an Tabelle 1 der Studie (abgeschlossene Übungen,
 * Trials, Trial-to-Advance-Rate, Fehler-/Miss-Quoten).
 */

/** Übungs-IDs des Rueda-Trainingsprogramms (Plan §6.2). */
export const EXERCISE_IDS = [
  'side',
  'chase',
  'maze',
  'anticipation-visible',
  'anticipation-invisible',
  'discrimination',
  'discrimination-delay',
  'number',
  'number-stroop',
  'farmer', // nur Altersgruppe 6
] as const;

export const exerciseIdSchema = z.enum(EXERCISE_IDS);
export type ExerciseId = z.infer<typeof exerciseIdSchema>;

export const perLevelStatsSchema = z.object({
  level: z.number().int().min(1),
  trials: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  /** Verpasste Trials (Timeouts) auf diesem Level; optional für Alt-Dokumente. */
  missed: z.number().int().nonnegative().optional(),
});
export type PerLevelStats = z.infer<typeof perLevelStatsSchema>;

/**
 * Zod-Spiegel von `ExerciseProgressState` (src/training/engine/exerciseProgress.ts)
 * an der Firestore-Grenze: bildet den Übungs-Fortschritt eines Resume-Checkpoints
 * ab (AP6, Fix-Plan Testrunde 1). Muss strukturell identisch zum Engine-Typ
 * bleiben — ein Test in `schema.test.ts` sichert das ab.
 */
export const exerciseProgressStateSchema = z.object({
  level: z.number().int().min(1),
  streak: z.number().int().nonnegative(),
  qualifierSeenInStreak: z.boolean(),
  /** Latch für erreichte Maximallevel-Meisterung (optional für Alt-Checkpoints). */
  masteredMaxLevel: z.boolean().optional().default(false),
  totalTrials: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  missed: z.number().int().nonnegative(),
  perLevel: z.array(perLevelStatsSchema),
  done: z.boolean(),
  durationMs: z.number().nonnegative().optional(),
  /** Kompakte Roh-Trial-Logs; im Checkpoint mitgeführt, damit Reloads keine Logs verlieren. */
  rawEvents: z.array(z.record(z.string(), z.unknown())).optional(),
});
export type ExerciseProgressStateShape = z.infer<typeof exerciseProgressStateSchema>;

/** Optionales ISO-Kalenderdatum (`YYYY-MM-DD`) für simulierte 5-Tages-Durchläufe. */
export const simulatedDayDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Format YYYY-MM-DD');

/** Dekodierter 2D-Pfadpunkt `[x, y]` in Prozent (`0..100`) für das UI-Replay. */
export type PathPoint = [number, number];

/**
 * Firestore-kompatibles flaches 2D-Pfad-Array `[x0, y0, x1, y1, ...]`
 * (gerade Länge, Werte `0..100`, max. 40 Punkte = 80 Zahlen — keine
 * verschachtelten Arrays, da Firestore diese ablehnt).
 */
export const flatPathSchema = z
  .array(z.number().min(0).max(100))
  .max(80)
  .refine((arr) => arr.length % 2 === 0, 'Pfad-Array muss gerade Länge haben ([x0, y0, ...])');

/** Validiert optionale Pfad-Felder (`catPath`, `targetPath`, `catXPath`, `durationMs`) in `rawEvents`. */
export const rawEventPathFieldsSchema = z.object({
  catPath: flatPathSchema.optional(),
  targetPath: flatPathSchema.optional(),
  catXPath: z.array(z.number().min(0).max(100)).max(40).optional(),
  durationMs: z.number().nonnegative().optional(),
});

function refineRawEventPaths(
  rawEvents: Record<string, unknown>[] | undefined,
  ctx: z.RefinementCtx,
): void {
  if (!rawEvents) return;
  for (let i = 0; i < rawEvents.length; i++) {
    const parsed = rawEventPathFieldsSchema.safeParse(rawEvents[i]);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: 'custom',
          path: ['rawEvents', i, ...issue.path],
          message: issue.message,
        });
      }
    }
  }
}

export const exerciseResultSchema = z.object({
  exerciseId: exerciseIdSchema,
  levelsCompleted: z.number().int().nonnegative(),
  highestLevel: z.number().int().min(1),
  trials: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  missed: z.number().int().nonnegative(),
  /** Trials pro Level-Aufstieg (vgl. Studie Tabelle 1, ~4–5.5). */
  trialToAdvanceRate: z.number().nonnegative(),
  durationMs: z.number().nonnegative(),
  perLevel: z.array(perLevelStatsSchema),
  /** Optionales Detail-Log für Feinanalysen (Struktur übungsspezifisch). */
  rawEvents: z.array(z.record(z.string(), z.unknown())).optional(),
}).superRefine((val, ctx) => refineRawEventPaths(val.rawEvents, ctx));
export type ExerciseResult = z.infer<typeof exerciseResultSchema>;

/**
 * Lebenszyklus eines Trainingstags (AP6): `in-progress` während des Spielens
 * (inkrementell fortgeschrieben, fortsetzbar nach Absturz), `completed` nach
 * echtem Tagesabschluss. Alt-Dokumente ohne Feld gelten als `completed`.
 */
export const trainingSessionStatusSchema = z.enum(['in-progress', 'completed']);
export type TrainingSessionStatus = z.infer<typeof trainingSessionStatusSchema>;

/**
 * Resume-Checkpoint (Write-Form): welche Übung gerade läuft und mit welchem
 * Engine-Zustand sie fortgesetzt wird. `updatedAt` hängt das Repo als
 * `serverTimestamp()` an (nicht Teil des Client-Payloads).
 */
export const trainingCheckpointInputSchema = z.object({
  exerciseIndex: z.number().int().nonnegative(),
  exerciseId: exerciseIdSchema,
  engineState: exerciseProgressStateSchema,
  exerciseState: exerciseProgressStateSchema.optional(),
});
export type TrainingCheckpointInput = z.input<typeof trainingCheckpointInputSchema>;

/** Checkpoint-Lese-Form: zusätzlich der Server-Zeitstempel (→ Date). */
export const trainingCheckpointSchema = trainingCheckpointInputSchema.extend({
  updatedAt: dateFromTimestamp.optional(),
});
export type TrainingCheckpoint = z.infer<typeof trainingCheckpointSchema>;

/** Modus einer Trainingssitzung: Standard-Protokoll vs. freie Einzelübung. */
export const trainingSessionModeSchema = z.enum(['training', 'standalone']);
export type TrainingSessionMode = z.infer<typeof trainingSessionModeSchema>;

/** Create-Payload (Zeitstempel setzt der Server). */
export const trainingSessionInputSchema = z.object({
  /** Bei Standalone-Übungen 0 (oder ausgelassen); beim 5-Tage-Protokoll 1–5. */
  sessionDay: z.number().int().min(0).max(5).optional().default(0),
  mode: trainingSessionModeSchema.optional(),
  ageGroupAtTest: ageGroupSchema,
  /** Seed der Sitzung (Reproduzierbarkeit der Übungs-Zufallsanteile). */
  rngSeed: z.string().min(1),
  /** Optionales simuliertes Kalenderdatum (`YYYY-MM-DD`) für Demo-/Pilotläufe. */
  simulatedDayDate: simulatedDayDateSchema.optional(),
  exercises: z.array(exerciseResultSchema),
});
export type TrainingSessionInput = z.input<typeof trainingSessionInputSchema>;

/**
 * Inkrementelles Update-Payload (AP6): Ergebnisliste und/oder Checkpoint einer
 * laufenden Sitzung. Beide Felder optional — ein Level-Aufstieg schreibt nur
 * den Checkpoint, ein Übungsabschluss die erweiterte Ergebnisliste.
 */
export const trainingSessionProgressSchema = z.object({
  exercises: z.array(exerciseResultSchema).optional(),
  checkpoint: trainingCheckpointInputSchema.optional(),
});
export type TrainingSessionProgress = z.input<typeof trainingSessionProgressSchema>;

/** Persistiertes Dokument (Lese-Schema). */
export const trainingSessionDocSchema = trainingSessionInputSchema.extend({
  timestamp: dateFromTimestamp,
  /** Fehlt bei Alt-Dokumenten (vor AP6) → als abgeschlossen behandeln. */
  status: trainingSessionStatusSchema.default('completed'),
  /** Nur bei laufenden Sitzungen gesetzt; nach Abschluss entfernt. */
  checkpoint: trainingCheckpointSchema.optional(),
  /** Zeitpunkt des echten Tagesabschlusses (fehlt bei Alt-/laufenden Dokumenten). */
  completedAt: dateFromTimestamp.optional(),
});
export type TrainingSessionDoc = z.infer<typeof trainingSessionDocSchema>;

export type TrainingSession = TrainingSessionDoc & { id: string };
