import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEADZONE,
  choiceFromGamepad,
  confirmPressedFromGamepad,
  directionFromGamepad,
  directionVectorFromGamepad,
  exitComboPressedFromGamepad,
  isPartialExitFallbackFromGamepad,
  type GamepadLike,
} from './gamepad';

function pad(overrides: Partial<{ axes: number[]; pressed: number[] }> = {}): GamepadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: overrides.pressed?.includes(i) ?? false,
  }));
  return { axes: overrides.axes ?? [0, 0], buttons };
}

describe('directionFromGamepad', () => {
  it('neutraler Zustand → keine Bewegung', () => {
    expect(directionFromGamepad(pad())).toEqual({ dx: 0, dy: 0 });
  });

  it('Analog-Stick respektiert die Deadzone', () => {
    expect(directionFromGamepad(pad({ axes: [0.29, -0.29] }))).toEqual({ dx: 0, dy: 0 });
    expect(directionFromGamepad(pad({ axes: [0.31, 0] }))).toEqual({ dx: 1, dy: 0 });
    expect(directionFromGamepad(pad({ axes: [-0.31, 0] }))).toEqual({ dx: -1, dy: 0 });
    expect(directionFromGamepad(pad({ axes: [0, -0.31] }))).toEqual({ dx: 0, dy: -1 });
    expect(directionFromGamepad(pad({ axes: [0, 0.31] }))).toEqual({ dx: 0, dy: 1 });
  });

  it('Diagonale aus Stick-Achsen', () => {
    expect(directionFromGamepad(pad({ axes: [0.8, 0.8] }))).toEqual({ dx: 1, dy: 1 });
  });

  it('D-Pad (Buttons 12–15)', () => {
    expect(directionFromGamepad(pad({ pressed: [12] }))).toEqual({ dx: 0, dy: -1 });
    expect(directionFromGamepad(pad({ pressed: [13] }))).toEqual({ dx: 0, dy: 1 });
    expect(directionFromGamepad(pad({ pressed: [14] }))).toEqual({ dx: -1, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [15] }))).toEqual({ dx: 1, dy: 0 });
  });

  it('Arcade-Buttons: 1/3 → links, 0/2 → rechts', () => {
    expect(directionFromGamepad(pad({ pressed: [1] }))).toEqual({ dx: -1, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [3] }))).toEqual({ dx: -1, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [0] }))).toEqual({ dx: 1, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [2] }))).toEqual({ dx: 1, dy: 0 });
  });

  it('fehlende Achsen/Buttons (kurze Arrays) crashen nicht', () => {
    const minimal: GamepadLike = { axes: [], buttons: [] };
    expect(directionFromGamepad(minimal)).toEqual({ dx: 0, dy: 0 });
  });

  it('aktive Exit-Kombination (0+1 oder 8+9) liefert neutral {0, 0}', () => {
    expect(directionFromGamepad(pad({ pressed: [0, 1] }))).toEqual({ dx: 0, dy: 0 });
    expect(directionFromGamepad(pad({ axes: [0.9, -0.9], pressed: [8, 9] }))).toEqual({
      dx: 0,
      dy: 0,
    });
  });

  it('includeActionButtons=false ignoriert Arcade-Buttons 0–3, lässt Stick & D-Pad aktiv', () => {
    expect(directionFromGamepad(pad({ pressed: [0] }), undefined, false)).toEqual({ dx: 0, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [1] }), undefined, false)).toEqual({ dx: 0, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [2] }), undefined, false)).toEqual({ dx: 0, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [3] }), undefined, false)).toEqual({ dx: 0, dy: 0 });
    expect(directionFromGamepad(pad({ pressed: [15] }), undefined, false)).toEqual({ dx: 1, dy: 0 });
    expect(directionFromGamepad(pad({ axes: [-0.8, 0] }), undefined, false)).toEqual({
      dx: -1,
      dy: 0,
    });
  });
});

describe('directionVectorFromGamepad', () => {
  it('neutraler Zustand und Werte innerhalb der radialen Deadzone liefern {0, 0}', () => {
    expect(directionVectorFromGamepad(pad())).toEqual({ dx: 0, dy: 0 });
    expect(directionVectorFromGamepad(pad({ axes: [0.2, 0.2] }))).toEqual({ dx: 0, dy: 0 });
    expect(directionVectorFromGamepad(pad({ axes: [DEFAULT_DEADZONE, 0] }))).toEqual({
      dx: 0,
      dy: 0,
    });
  });

  it('Analog-Stick wird nach radialer Deadzone proportional auf (0..1] skaliert', () => {
    const mid = directionVectorFromGamepad(pad({ axes: [0.65, 0] }));
    expect(mid.dx).toBeCloseTo(0.5, 6);
    expect(mid.dy).toBe(0);
    expect(Math.hypot(mid.dx, mid.dy)).toBeCloseTo(0.5, 6);

    const diag = directionVectorFromGamepad(pad({ axes: [0.5, 0.5] }));
    const rawMag = Math.hypot(0.5, 0.5);
    const expectedMag = (rawMag - DEFAULT_DEADZONE) / (1 - DEFAULT_DEADZONE);
    expect(Math.hypot(diag.dx, diag.dy)).toBeCloseTo(expectedMag, 6);
    expect(Math.hypot(diag.dx, diag.dy)).toBeGreaterThan(0);
    expect(Math.hypot(diag.dx, diag.dy)).toBeLessThan(1);
    expect(diag.dx).toBeCloseTo(diag.dy, 6);
  });

  it('klemmt Maximalausschlag und übersteuerte Achsen auf Länge 1', () => {
    const diagFull = directionVectorFromGamepad(pad({ axes: [0.9, -0.9] }));
    expect(Math.hypot(diagFull.dx, diagFull.dy)).toBeCloseTo(1, 6);
    expect(diagFull.dx).toBeCloseTo(Math.SQRT1_2, 6);
    expect(diagFull.dy).toBeCloseTo(-Math.SQRT1_2, 6);

    const overRange = directionVectorFromGamepad(pad({ axes: [1.5, 0] }));
    expect(overRange).toEqual({ dx: 1, dy: 0 });
  });

  it('D-Pad und digitale Arcade-Buttons liefern exakt Länge 1', () => {
    const dpadRight = directionVectorFromGamepad(pad({ pressed: [15] }));
    expect(Math.hypot(dpadRight.dx, dpadRight.dy)).toBeCloseTo(1, 10);

    const dpadDiag = directionVectorFromGamepad(pad({ pressed: [12, 14] }));
    expect(dpadDiag.dx).toBeCloseTo(-Math.SQRT1_2, 10);
    expect(dpadDiag.dy).toBeCloseTo(-Math.SQRT1_2, 10);
    expect(Math.hypot(dpadDiag.dx, dpadDiag.dy)).toBeCloseTo(1, 10);

    const arcadeLeft = directionVectorFromGamepad(pad({ pressed: [1] }));
    expect(arcadeLeft).toEqual({ dx: -1, dy: 0 });
    expect(Math.hypot(arcadeLeft.dx, arcadeLeft.dy)).toBe(1);
  });

  it('behandelt NaN/Infinity, negative Deadzone und aktive Exit-Kombi sicher', () => {
    expect(directionVectorFromGamepad(pad({ axes: [Number.NaN, 0.5] }))).toEqual({ dx: 0, dy: 0 });
    expect(directionVectorFromGamepad(pad({ axes: [0, 0] }), -0.2)).toEqual({ dx: 0, dy: 0 });
    expect(directionVectorFromGamepad(pad({ axes: [0.5, 0] }), -0.2)).toEqual({ dx: 0.5, dy: 0 });
    expect(directionVectorFromGamepad(pad({ axes: [0.9, 0.9], pressed: [0, 1] }))).toEqual({
      dx: 0,
      dy: 0,
    });
    expect(directionVectorFromGamepad(pad({ axes: [0.9, 0.9], pressed: [8, 9] }))).toEqual({
      dx: 0,
      dy: 0,
    });
  });
});

describe('choiceFromGamepad', () => {
  it('neutral → null', () => {
    expect(choiceFromGamepad(pad())).toBeNull();
  });

  it('Stick links/rechts → L/R (mit Deadzone)', () => {
    expect(choiceFromGamepad(pad({ axes: [-0.8, 0] }))).toBe('L');
    expect(choiceFromGamepad(pad({ axes: [0.8, 0] }))).toBe('R');
    expect(choiceFromGamepad(pad({ axes: [0.2, 0] }))).toBeNull();
  });

  it('D-Pad links/rechts → L/R', () => {
    expect(choiceFromGamepad(pad({ pressed: [14] }))).toBe('L');
    expect(choiceFromGamepad(pad({ pressed: [15] }))).toBe('R');
  });

  it('Arcade-Buttons → L/R', () => {
    expect(choiceFromGamepad(pad({ pressed: [1] }))).toBe('L');
    expect(choiceFromGamepad(pad({ pressed: [3] }))).toBe('L');
    expect(choiceFromGamepad(pad({ pressed: [0] }))).toBe('R');
    expect(choiceFromGamepad(pad({ pressed: [2] }))).toBe('R');
  });

  it('widersprüchliche Eingabe (L+R gleichzeitig) → null', () => {
    expect(choiceFromGamepad(pad({ pressed: [1, 0] }))).toBeNull();
    expect(choiceFromGamepad(pad({ pressed: [14, 15] }))).toBeNull();
  });

  it('System-Exit-Buttons (8 oder 9 allein sowie 8+9) liefern null', () => {
    expect(choiceFromGamepad(pad({ pressed: [8] }))).toBeNull();
    expect(choiceFromGamepad(pad({ pressed: [9] }))).toBeNull();
    expect(choiceFromGamepad(pad({ axes: [-0.9, 0], pressed: [8, 9] }))).toBeNull();
  });
});

describe('confirmPressedFromGamepad', () => {
  it('neutral → false', () => {
    expect(confirmPressedFromGamepad(pad())).toBe(false);
  });

  it('jeder der vier Arcade-Buttons (0-3) bestätigt einzeln', () => {
    expect(confirmPressedFromGamepad(pad({ pressed: [0] }))).toBe(true);
    expect(confirmPressedFromGamepad(pad({ pressed: [1] }))).toBe(true);
    expect(confirmPressedFromGamepad(pad({ pressed: [2] }))).toBe(true);
    expect(confirmPressedFromGamepad(pad({ pressed: [3] }))).toBe(true);
  });

  it('Exit-Kombination (0+1 oder 8+9) bestätigt niemals', () => {
    expect(confirmPressedFromGamepad(pad({ pressed: [0, 1] }))).toBe(false);
    expect(confirmPressedFromGamepad(pad({ pressed: [8] }))).toBe(false);
    expect(confirmPressedFromGamepad(pad({ pressed: [9] }))).toBe(false);
    expect(confirmPressedFromGamepad(pad({ pressed: [8, 9] }))).toBe(false);
    expect(confirmPressedFromGamepad(pad({ pressed: [0, 8, 9] }))).toBe(false);
  });

  it('D-Pad allein bestätigt nicht', () => {
    expect(confirmPressedFromGamepad(pad({ pressed: [12, 13, 14, 15] }))).toBe(false);
  });

  it('fehlende Buttons (kurzes Array) crashen nicht', () => {
    const minimal: GamepadLike = { axes: [], buttons: [] };
    expect(confirmPressedFromGamepad(minimal)).toBe(false);
  });
});

describe('exitComboPressedFromGamepad', () => {
  it('neutral -> false', () => {
    expect(exitComboPressedFromGamepad(pad())).toBe(false);
  });

  it('nur ein einzelner Exit-Button (0, 1, 8 oder 9) -> false', () => {
    expect(exitComboPressedFromGamepad(pad({ pressed: [0] }))).toBe(false);
    expect(exitComboPressedFromGamepad(pad({ pressed: [1] }))).toBe(false);
    expect(exitComboPressedFromGamepad(pad({ pressed: [8] }))).toBe(false);
    expect(exitComboPressedFromGamepad(pad({ pressed: [9] }))).toBe(false);
  });

  it('Buttons 0 und 1 gleichzeitig gedrückt -> true', () => {
    expect(exitComboPressedFromGamepad(pad({ pressed: [0, 1] }))).toBe(true);
  });

  it('dedizierte System-Buttons Select & Start (8 & 9) gleichzeitig gedrückt -> true', () => {
    expect(exitComboPressedFromGamepad(pad({ pressed: [8, 9] }))).toBe(true);
  });

  it('weitere Buttons gedrückt stören die Kombination nicht', () => {
    expect(exitComboPressedFromGamepad(pad({ pressed: [0, 1, 2] }))).toBe(true);
    expect(exitComboPressedFromGamepad(pad({ pressed: [8, 9, 2] }))).toBe(true);
  });

  it('fehlende Buttons crashen nicht', () => {
    const minimal: GamepadLike = { axes: [], buttons: [] };
    expect(exitComboPressedFromGamepad(minimal)).toBe(false);
  });
});

describe('isPartialExitFallbackFromGamepad', () => {
  it('nur true, wenn genau einer von Button 0 oder 1 gedrückt ist', () => {
    expect(isPartialExitFallbackFromGamepad(pad())).toBe(false);
    expect(isPartialExitFallbackFromGamepad(pad({ pressed: [0] }))).toBe(true);
    expect(isPartialExitFallbackFromGamepad(pad({ pressed: [1] }))).toBe(true);
    expect(isPartialExitFallbackFromGamepad(pad({ pressed: [0, 1] }))).toBe(false);
    expect(isPartialExitFallbackFromGamepad(pad({ pressed: [2] }))).toBe(false);
    expect(isPartialExitFallbackFromGamepad(pad({ pressed: [8, 9] }))).toBe(false);
  });
});
