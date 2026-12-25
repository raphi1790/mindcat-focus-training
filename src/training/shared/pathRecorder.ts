import type { Vec2 } from './arenaMath';

/**
 * Kompakter Trajektorien-Recorder für kontinuierliche Bewegungs-Übungen
 * (`Side`, `Chase`, `Maze`, `Anticipation`). Quantisiert Prozentkoordinaten
 * (`0..100`) auf `0.5` und speichert 2D-Pfade als **flaches `number[]`**
 * (`[x0, y0, x1, y1, ...]`), da Cloud Firestore verschachtelte Arrays ablehnt.
 * Uniforme Zeit-Samples bewahren die Zeitachse für `Chase`/`Anticipation`.
 */

export const PATH_SAMPLE_INTERVAL_MS = 200;
export const MAX_PATH_POINTS = 32;

export function quantizeCoord(value: number): number {
  const clamped = Math.min(100, Math.max(0, value));
  return Math.round(clamped * 2) / 2;
}

function compactFlatPoints(flat: number[], finalX: number, finalY: number): void {
  const pointCount = flat.length / 2;
  const kept: number[] = [];
  for (let i = 0; i < pointCount; i += 2) {
    kept.push(flat[i * 2]!, flat[i * 2 + 1]!);
  }
  kept[kept.length - 2] = finalX;
  kept[kept.length - 1] = finalY;
  flat.length = 0;
  flat.push(...kept);
}

function compactScalars(vals: number[], finalVal: number): void {
  const kept: number[] = [];
  for (let i = 0; i < vals.length; i += 2) {
    kept.push(vals[i]!);
  }
  kept[kept.length - 1] = finalVal;
  vals.length = 0;
  vals.push(...kept);
}

function pushFlatPoint(flat: number[], pos: Vec2, maxPoints: number, skipIfSame: boolean): void {
  const qx = quantizeCoord(pos.x);
  const qy = quantizeCoord(pos.y);
  const len = flat.length;
  if (skipIfSame && len >= 2 && flat[len - 2] === qx && flat[len - 1] === qy) return;
  if (len / 2 < maxPoints) {
    flat.push(qx, qy);
    return;
  }
  compactFlatPoints(flat, qx, qy);
}

function pushScalar(vals: number[], value: number, maxPoints: number, skipIfSame: boolean): void {
  const q = quantizeCoord(value);
  if (skipIfSame && vals.length > 0 && vals[vals.length - 1] === q) return;
  if (vals.length < maxPoints) {
    vals.push(q);
    return;
  }
  compactScalars(vals, q);
}

export interface PointPathRecorder {
  reset: (initial?: Vec2) => void;
  sample: (dtMs: number, pos: Vec2) => void;
  finish: (finalPos?: Vec2) => { catPath: number[]; durationMs: number };
}

export function createPointPathRecorder(
  intervalMs = PATH_SAMPLE_INTERVAL_MS,
  maxPoints = MAX_PATH_POINTS,
): PointPathRecorder {
  let elapsedMs = 0;
  let lastSampleMs = 0;
  let catPath: number[] = [];

  return {
    reset(initial) {
      elapsedMs = 0;
      lastSampleMs = 0;
      catPath = initial ? [quantizeCoord(initial.x), quantizeCoord(initial.y)] : [];
    },
    sample(dtMs, pos) {
      elapsedMs += Math.max(0, dtMs);
      if (catPath.length === 0) {
        pushFlatPoint(catPath, pos, maxPoints, false);
        lastSampleMs = elapsedMs;
        return;
      }
      if (elapsedMs - lastSampleMs < intervalMs) return;
      pushFlatPoint(catPath, pos, maxPoints, false);
      lastSampleMs = elapsedMs;
    },
    finish(finalPos) {
      if (finalPos) pushFlatPoint(catPath, finalPos, maxPoints, true);
      return { catPath, durationMs: Math.round(elapsedMs) };
    },
  };
}

export interface DualPathRecorder {
  reset: (catInit?: Vec2, targetInit?: Vec2) => void;
  sample: (dtMs: number, catPos: Vec2, targetPos: Vec2) => void;
  finish: (
    catFinal?: Vec2,
    targetFinal?: Vec2,
  ) => { catPath: number[]; targetPath: number[]; durationMs: number };
}

export function createDualPathRecorder(
  intervalMs = PATH_SAMPLE_INTERVAL_MS,
  maxPoints = MAX_PATH_POINTS,
): DualPathRecorder {
  let elapsedMs = 0;
  let lastSampleMs = 0;
  let catPath: number[] = [];
  let targetPath: number[] = [];

  const pushPair = (catPos: Vec2, targetPos: Vec2, skipIfBothSame: boolean) => {
    const cx = quantizeCoord(catPos.x);
    const cy = quantizeCoord(catPos.y);
    const tx = quantizeCoord(targetPos.x);
    const ty = quantizeCoord(targetPos.y);
    const len = catPath.length;
    if (
      skipIfBothSame &&
      len >= 2 &&
      catPath[len - 2] === cx &&
      catPath[len - 1] === cy &&
      targetPath[len - 2] === tx &&
      targetPath[len - 1] === ty
    ) {
      return;
    }
    if (len / 2 < maxPoints) {
      catPath.push(cx, cy);
      targetPath.push(tx, ty);
      return;
    }
    compactFlatPoints(catPath, cx, cy);
    compactFlatPoints(targetPath, tx, ty);
  };

  return {
    reset(catInit, targetInit) {
      elapsedMs = 0;
      lastSampleMs = 0;
      catPath = catInit ? [quantizeCoord(catInit.x), quantizeCoord(catInit.y)] : [];
      targetPath = targetInit ? [quantizeCoord(targetInit.x), quantizeCoord(targetInit.y)] : [];
    },
    sample(dtMs, catPos, targetPos) {
      elapsedMs += Math.max(0, dtMs);
      if (catPath.length === 0) {
        pushPair(catPos, targetPos, false);
        lastSampleMs = elapsedMs;
        return;
      }
      if (elapsedMs - lastSampleMs < intervalMs) return;
      pushPair(catPos, targetPos, false);
      lastSampleMs = elapsedMs;
    },
    finish(catFinal, targetFinal) {
      if (catFinal && targetFinal) {
        pushPair(catFinal, targetFinal, true);
      } else if (catFinal) {
        pushFlatPoint(catPath, catFinal, maxPoints, true);
      } else if (targetFinal) {
        pushFlatPoint(targetPath, targetFinal, maxPoints, true);
      }
      return { catPath, targetPath, durationMs: Math.round(elapsedMs) };
    },
  };
}

export interface ScalarPathRecorder {
  reset: (initial?: number) => void;
  sample: (dtMs: number, value: number) => void;
  finish: (finalValue?: number) => { catXPath: number[]; durationMs: number };
}

export function createScalarPathRecorder(
  intervalMs = PATH_SAMPLE_INTERVAL_MS,
  maxPoints = MAX_PATH_POINTS,
): ScalarPathRecorder {
  let elapsedMs = 0;
  let lastSampleMs = 0;
  let catXPath: number[] = [];

  return {
    reset(initial) {
      elapsedMs = 0;
      lastSampleMs = 0;
      catXPath = initial !== undefined ? [quantizeCoord(initial)] : [];
    },
    sample(dtMs, value) {
      elapsedMs += Math.max(0, dtMs);
      if (catXPath.length === 0) {
        pushScalar(catXPath, value, maxPoints, false);
        lastSampleMs = elapsedMs;
        return;
      }
      if (elapsedMs - lastSampleMs < intervalMs) return;
      pushScalar(catXPath, value, maxPoints, false);
      lastSampleMs = elapsedMs;
    },
    finish(finalValue) {
      if (finalValue !== undefined) pushScalar(catXPath, finalValue, maxPoints, true);
      return { catXPath, durationMs: Math.round(elapsedMs) };
    },
  };
}
