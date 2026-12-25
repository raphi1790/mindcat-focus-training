import { describe, expect, it } from 'vitest';
import {
  MAX_PATH_POINTS,
  createDualPathRecorder,
  createPointPathRecorder,
  createScalarPathRecorder,
  quantizeCoord,
} from './pathRecorder';

describe('pathRecorder (Firestore-safe flat arrays)', () => {
  it('quantisiert Koordinaten auf 0.5 und klemmt auf 0..100', () => {
    expect(quantizeCoord(-5)).toBe(0);
    expect(quantizeCoord(105)).toBe(100);
    expect(quantizeCoord(42.26)).toBe(42.5);
    expect(quantizeCoord(42.24)).toBe(42);
  });

  it('speichert 2D-Pfade flach [x0,y0,...], kappt unter MAX_PATH_POINTS und behält Endpunkt', () => {
    const rec = createPointPathRecorder(100, MAX_PATH_POINTS);
    rec.reset({ x: 10, y: 10 });
    for (let i = 1; i <= 80; i++) {
      rec.sample(150, { x: 10 + i * 1, y: 10 + i * 0.5 });
    }
    const result = rec.finish({ x: 95, y: 80 });
    expect(result.catPath.length % 2).toBe(0);
    expect(result.catPath.length / 2).toBeLessThanOrEqual(MAX_PATH_POINTS);
    expect(result.catPath.every((v) => typeof v === 'number')).toBe(true);
    expect(result.catPath.slice(0, 2)).toEqual([10, 10]);
    expect(result.catPath.slice(-2)).toEqual([95, 80]);
    expect(result.durationMs).toBe(12_000);
  });

  it('behält uniforme Zeit-Samples auch bei Stillstand und kompaktiert Dual-Pfade gemeinsam', () => {
    const dual = createDualPathRecorder(200, 4);
    dual.reset({ x: 50, y: 50 }, { x: 20, y: 20 });
    dual.sample(200, { x: 50, y: 50 }, { x: 25, y: 20 }); // Katze steht still -> Sample bleibt erhalten
    dual.sample(200, { x: 50, y: 50 }, { x: 30, y: 20 });
    dual.sample(200, { x: 52, y: 50 }, { x: 35, y: 20 });
    dual.sample(200, { x: 54, y: 50 }, { x: 40, y: 20 }); // triggert gemeinsame Kompaktierung
    const dOut = dual.finish({ x: 56, y: 50 }, { x: 45, y: 20 });
    expect(dOut.catPath.length).toBe(dOut.targetPath.length);
    expect(dOut.catPath.length % 2).toBe(0);
    expect(dOut.catPath.length / 2).toBeLessThanOrEqual(4);
    expect(dOut.catPath.slice(-2)).toEqual([56, 50]);
    expect(dOut.targetPath.slice(-2)).toEqual([45, 20]);

    const scalar = createScalarPathRecorder(200, 10);
    scalar.reset(50);
    scalar.sample(200, 50); // Stillstand bleibt im Zeitraster
    scalar.sample(250, 62.3);
    const sOut = scalar.finish(75.8);
    expect(sOut.catXPath).toEqual([50, 50, 62.5, 76]);
    expect(sOut.durationMs).toBe(450);
  });
});
