import type { ExerciseId, PathPoint } from '../../data/schema';

export type ReplaySpeed = 1 | 2 | 4;
export const REPLAY_SPEEDS: readonly ReplaySpeed[] = [1, 2, 4];

export interface ReplayWallBump {
  x: number;
  y: number;
  level: number;
  ts?: number;
}

export interface NormalizedTrialEvent {
  trialIndex: number;
  level: number;
  result: 'correct' | 'error' | 'missed';
  ts?: number;
  durationMs?: number;
  rtMs?: number | null;
  levelUpAfter: boolean;
  wallBumps: ReplayWallBump[];
  raw: Record<string, unknown>;
  catPath?: PathPoint[];
  targetPath?: PathPoint[];
  catXPath?: number[];
}

export function isArenaExercise(id: ExerciseId): boolean {
  return (
    id === 'side' ||
    id === 'chase' ||
    id === 'maze' ||
    id === 'anticipation-visible' ||
    id === 'anticipation-invisible'
  );
}

export function asPointPath(value: unknown): PathPoint[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length % 2 !== 0) return undefined;
  const points: PathPoint[] = [];
  for (let i = 0; i < value.length; i += 2) {
    const x = value[i];
    const y = value[i + 1];
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return undefined;
    }
    points.push([x, y]);
  }
  return points.length > 0 ? points : undefined;
}

export function asScalarPath(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const vals = value.filter((v): v is number => typeof v === 'number');
  return vals.length > 0 ? vals : undefined;
}

/**
 * Normalisiert `rawEvents` einer Übung zu einer sortierten Liste von Trials.
 * Zwischenliegende `wallBump`-Ereignisse werden dem darauffolgenden Maze-Trial
 * zugeordnet; Altdokumente ohne `rawEvents` liefern ein leeres Array.
 */
export function normalizeTrialEvents(
  rawEvents: readonly Record<string, unknown>[] | undefined,
): NormalizedTrialEvent[] {
  if (!rawEvents || rawEvents.length === 0) return [];

  const trials: NormalizedTrialEvent[] = [];
  let pendingBumps: ReplayWallBump[] = [];

  for (const ev of rawEvents) {
    if (ev.type === 'wallBump') {
      if (typeof ev.x === 'number' && typeof ev.y === 'number') {
        pendingBumps.push({
          x: ev.x,
          y: ev.y,
          level: typeof ev.level === 'number' ? ev.level : 1,
          ts: typeof ev.ts === 'number' ? ev.ts : undefined,
        });
      }
      continue;
    }

    const trialIndex = typeof ev.trialIndex === 'number' ? ev.trialIndex : trials.length;
    const level = typeof ev.level === 'number' ? ev.level : 1;
    const rawResult = ev.result;
    const result: 'correct' | 'error' | 'missed' =
      rawResult === 'correct' || rawResult === 'error' || rawResult === 'missed'
        ? rawResult
        : 'correct';
    const rtMs =
      typeof ev.rtMs === 'number' ? ev.rtMs : ev.rtMs === null ? null : undefined;
    const durationMs = typeof ev.durationMs === 'number' ? ev.durationMs : undefined;

    trials.push({
      trialIndex,
      level,
      result,
      ts: typeof ev.ts === 'number' ? ev.ts : undefined,
      durationMs,
      rtMs,
      levelUpAfter: false,
      wallBumps: pendingBumps,
      raw: ev,
      catPath: asPointPath(ev.catPath),
      targetPath: asPointPath(ev.targetPath),
      catXPath: asScalarPath(ev.catXPath),
    });
    pendingBumps = [];
  }

  for (let i = 0; i < trials.length - 1; i++) {
    if (trials[i + 1]!.level > trials[i]!.level) {
      trials[i]!.levelUpAfter = true;
    }
  }
  return trials;
}

export function interpolatePointPath(path: readonly PathPoint[], progress: number): PathPoint {
  if (path.length === 0) return [50, 50];
  if (path.length === 1 || progress <= 0) return path[0]!;
  if (progress >= 1) return path[path.length - 1]!;

  const scaled = progress * (path.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const a = path[idx]!;
  const b = path[Math.min(path.length - 1, idx + 1)]!;
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

export function interpolateScalarPath(path: readonly number[], progress: number): number {
  if (path.length === 0) return 50;
  if (path.length === 1 || progress <= 0) return path[0]!;
  if (progress >= 1) return path[path.length - 1]!;

  const scaled = progress * (path.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const a = path[idx]!;
  const b = path[Math.min(path.length - 1, idx + 1)]!;
  return a + (b - a) * frac;
}

export function formatDisplayDate(simulatedDayDate: string | undefined, timestamp: Date): string {
  if (simulatedDayDate) {
    const [y, m, d] = simulatedDayDate.split('-');
    if (y && m && d) return `${d}.${m}.${y} (simuliert)`;
  }
  return timestamp.toLocaleDateString('de-DE');
}
