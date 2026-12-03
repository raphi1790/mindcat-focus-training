// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXIT_COMBO_GUARD_MS } from './gamepad';
import { useChoiceInput, type ChoiceEvent } from './useChoiceInput';

let rafQueue: FrameRequestCallback[] = [];
let mockNow = 100;

function flushRaf(nowMs: number) {
  mockNow = nowMs;
  const queue = rafQueue;
  rafQueue = [];
  for (const cb of queue) cb(nowMs);
}

function makePad(overrides: Partial<{ axes: number[]; pressed: number[] }> = {}): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: overrides.pressed?.includes(i) ?? false,
  }));
  return { axes: overrides.axes ?? [0, 0], buttons } as unknown as Gamepad;
}

beforeEach(() => {
  rafQueue = [];
  mockNow = 100;
  vi.spyOn(performance, 'now').mockImplementation(() => mockNow);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  Object.defineProperty(navigator, 'getGamepads', {
    value: () => [],
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useChoiceInput', () => {
  it('Tastatur feuert verzögerungsfrei und ignoriert repeat', () => {
    const onChoice = vi.fn<(e: ChoiceEvent) => void>();
    renderHook(() => useChoiceInput(onChoice));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', repeat: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    });

    expect(onChoice).toHaveBeenCalledTimes(2);
    expect(onChoice.mock.calls[0]?.[0]).toMatchObject({ choice: 'L', source: 'keyboard' });
    expect(onChoice.mock.calls[1]?.[0]).toMatchObject({ choice: 'R', source: 'keyboard' });
  });

  it('erkennt direkte L↔R-Wechsel zwischen Frames ohne neutralen Zwischenframe', () => {
    const onChoice = vi.fn<(e: ChoiceEvent) => void>();
    let currentPad = makePad({ axes: [-0.9, 0] });
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useChoiceInput(onChoice));

    // Frame 1: direkt Links
    act(() => flushRaf(100));
    // Frame 2: weiterhin Links → kein zweites Event
    act(() => flushRaf(116));
    // Frame 3: direkter Sprung auf Rechts ohne neutralen Frame
    currentPad = makePad({ axes: [0.9, 0] });
    act(() => flushRaf(132));
    // Frame 4: direkter Sprung zurück auf Links
    currentPad = makePad({ axes: [-0.9, 0] });
    act(() => flushRaf(148));

    expect(onChoice).toHaveBeenCalledTimes(3);
    expect(onChoice.mock.calls.map((c) => c[0].choice)).toEqual(['L', 'R', 'L']);
  });

  it('versetztes Drücken & Loslassen der Legacy-Exit-Kombi (0+1) feuert kein falsches L/R', () => {
    const onChoice = vi.fn<(e: ChoiceEvent) => void>();
    let currentPad = makePad({ pressed: [0] });
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useChoiceInput(onChoice));

    // Frame 1: Button 0 kommt 24 ms vor Button 1
    act(() => flushRaf(100));
    act(() => flushRaf(116));
    // Frame 3: Button 1 kommt dazu → Exit-Kombi aktiv
    currentPad = makePad({ pressed: [0, 1] });
    act(() => flushRaf(124));
    // Gehalten über Guard-Fenster hinaus
    act(() => flushRaf(250));
    // Versetztes Loslassen: zuerst 0 los, 1 bleibt 20 ms länger gedrückt
    currentPad = makePad({ pressed: [1] });
    act(() => flushRaf(266));
    act(() => flushRaf(286));
    // Komplett losgelassen
    currentPad = makePad();
    act(() => flushRaf(302));

    expect(onChoice).not.toHaveBeenCalled();
  });

  it('einzelner Druck auf Button 0 oder 1 feuert nach Guard-Fenster mit originalem Onset-Zeitstempel', () => {
    const onChoice = vi.fn<(e: ChoiceEvent) => void>();
    let currentPad = makePad({ pressed: [0] });
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useChoiceInput(onChoice));

    // Button 0 bei t=100 gedrückt
    act(() => flushRaf(100));
    expect(onChoice).not.toHaveBeenCalled();

    // Nach EXIT_COMBO_GUARD_MS immer noch allein → feuert mit timeStamp 100
    act(() => flushRaf(100 + EXIT_COMBO_GUARD_MS));
    expect(onChoice).toHaveBeenCalledTimes(1);
    expect(onChoice.mock.calls[0]?.[0]).toEqual({
      choice: 'R',
      timeStamp: 100,
      source: 'gamepad',
    });

    // Kurzer Tap auf Button 1 (< Guard-Fenster) feuert sofort beim Loslassen mit Onset-Zeitstempel
    currentPad = makePad();
    act(() => flushRaf(200));
    currentPad = makePad({ pressed: [1] });
    act(() => flushRaf(220));
    expect(onChoice).toHaveBeenCalledTimes(1);
    currentPad = makePad();
    act(() => flushRaf(236));
    expect(onChoice).toHaveBeenCalledTimes(2);
    expect(onChoice.mock.calls[1]?.[0]).toEqual({
      choice: 'L',
      timeStamp: 220,
      source: 'gamepad',
    });
  });

  it('Buttons 2 & 3 feuern verzögerungsfrei im ersten Frame; System-Exit 8+9 feuert nie', () => {
    const onChoice = vi.fn<(e: ChoiceEvent) => void>();
    let currentPad = makePad({ pressed: [2] });
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useChoiceInput(onChoice));

    act(() => flushRaf(100));
    expect(onChoice).toHaveBeenCalledTimes(1);
    expect(onChoice.mock.calls[0]?.[0]).toEqual({ choice: 'R', timeStamp: 100, source: 'gamepad' });

    // Select + Start (8 & 9) versetzt gedrückt
    currentPad = makePad({ pressed: [8] });
    act(() => flushRaf(120));
    currentPad = makePad({ pressed: [8, 9] });
    act(() => flushRaf(140));
    expect(onChoice).toHaveBeenCalledTimes(1);
  });
});
