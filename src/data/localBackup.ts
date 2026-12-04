import { useEffect } from 'react';
import { z } from 'zod';
import {
  ageGroupSchema,
  assessmentInputSchema,
  exerciseResultSchema,
  type AgeGroup,
  type AssessmentInput,
  type ExerciseResult,
} from './schema';

/**
 * Lokaler Notfall-Puffer (localStorage) + JSON-Download + `beforeunload`-Schutz
 * für zeitkritische Messläufe (Child ANT, Trainingstage).
 *
 * Verhindert Datenverlust bei WLAN-/Firestore-Ausfällen: abgeschlossene Läufe
 * werden vor dem Write lokal gepuffert, nach Erfolg sofort entfernt und bei
 * erneutem Start automatisch zur Wiederherstellung angeboten.
 */

const pendingAssessmentBackupSchema = z.object({
  savedAt: z.string(),
  input: assessmentInputSchema,
});
export type PendingAssessmentBackup = z.infer<typeof pendingAssessmentBackupSchema>;

const pendingTrainingBackupSchema = z.object({
  savedAt: z.string(),
  sessionDay: z.number().int().min(0).max(5),
  ageGroupAtTest: ageGroupSchema,
  rngSeed: z.string().min(1),
  exercises: z.array(exerciseResultSchema),
});
export type PendingTrainingBackup = z.infer<typeof pendingTrainingBackupSchema>;

function assessmentBackupKey(uid: string, childId: string): string {
  return `mindcat:pending-assessment:${uid}:${childId}`;
}

function trainingBackupKey(uid: string, childId: string, sessionDay: number): string {
  return `mindcat:pending-training:${uid}:${childId}:day${sessionDay}`;
}

function safeStorageGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // Quota überschritten oder Storage gesperrt — Lauf bleibt im RAM & per JSON-Download sicherbar.
  }
}

function safeStorageRemove(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function savePendingAssessment(uid: string, childId: string, input: AssessmentInput): void {
  const payload: PendingAssessmentBackup = { savedAt: new Date().toISOString(), input };
  safeStorageSet(assessmentBackupKey(uid, childId), JSON.stringify(payload));
}

export function loadPendingAssessment(uid: string, childId: string): PendingAssessmentBackup | null {
  const raw = safeStorageGet(assessmentBackupKey(uid, childId));
  if (!raw) return null;
  try {
    const parsed = pendingAssessmentBackupSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearPendingAssessment(uid: string, childId: string): void {
  safeStorageRemove(assessmentBackupKey(uid, childId));
}

export function savePendingTrainingSession(
  uid: string,
  childId: string,
  sessionDay: number,
  data: { ageGroupAtTest: AgeGroup; rngSeed: string; exercises: ExerciseResult[] },
): void {
  const payload: PendingTrainingBackup = {
    savedAt: new Date().toISOString(),
    sessionDay,
    ...data,
  };
  safeStorageSet(trainingBackupKey(uid, childId, sessionDay), JSON.stringify(payload));
}

export function loadPendingTrainingSession(
  uid: string,
  childId: string,
  sessionDay: number,
): PendingTrainingBackup | null {
  const raw = safeStorageGet(trainingBackupKey(uid, childId, sessionDay));
  if (!raw) return null;
  try {
    const parsed = pendingTrainingBackupSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearPendingTrainingSession(
  uid: string,
  childId: string,
  sessionDay: number,
): void {
  safeStorageRemove(trainingBackupKey(uid, childId, sessionDay));
}

/** Lädt ein Notfall-Backup als formatierte JSON-Datei im Browser herunter. */
export function downloadEmergencyBackup(filename: string, data: unknown): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** Warnt vor versehentlichem Tab-Schließen/Reload während aktiver Sitzung oder ungespeichertem Fehler. */
export function useBeforeUnloadWarning(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [active]);
}
