// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveDirection, useDirectionalInput } from './useDirectionalInput';

describe('resolveDirection (AP4/Befund E: 4-way für Maze)', () => {
  it('8-way (Standard) lässt Diagonalen unverändert durch', () => {
    expect(resolveDirection(1, 1, '8-way')).toEqual({ dx: 1, dy: 1 });
    expect(resolveDirection(-1, -1, '8-way')).toEqual({ dx: -1, dy: -1 });
    expect(resolveDirection(1, 1)).toEqual({ dx: 1, dy: 1 }); // Default = 8-way
  });

  it('4-way verwirft Diagonalen (kein Move, kein Achsen-Fallback)', () => {
    expect(resolveDirection(1, 1, '4-way')).toBeNull();
    expect(resolveDirection(-1, 1, '4-way')).toBeNull();
    expect(resolveDirection(1, -1, '4-way')).toBeNull();
    expect(resolveDirection(-1, -1, '4-way')).toBeNull();
  });

  it('4-way lässt reine Achsen-Bewegung unverändert durch', () => {
    expect(resolveDirection(1, 0, '4-way')).toEqual({ dx: 1, dy: 0 });
    expect(resolveDirection(-1, 0, '4-way')).toEqual({ dx: -1, dy: 0 });
    expect(resolveDirection(0, 1, '4-way')).toEqual({ dx: 0, dy: 1 });
    expect(resolveDirection(0, -1, '4-way')).toEqual({ dx: 0, dy: -1 });
  });

  it('keine Eingabe liefert in beiden Modi null', () => {
    expect(resolveDirection(0, 0, '4-way')).toBeNull();
    expect(resolveDirection(0, 0, '8-way')).toBeNull();
  });

  it('normalisiert Beträge > 1 auf ±1 (Sign)', () => {
    expect(resolveDirection(5, 0, '4-way')).toEqual({ dx: 1, dy: 0 });
    expect(resolveDirection(-3, 3, '8-way')).toEqual({ dx: -1, dy: 1 });
  });
});

describe('useDirectionalInput — Blur & Visibility-Reset', () => {
  let rafQueue: FrameRequestCallback[] = [];

  function flushRaf(time: number) {
    const queue = rafQueue;
    rafQueue = [];
    for (const cb of queue) cb(time);
  }

  beforeEach(() => {
    rafQueue = [];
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
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stoppt gehaltene Pfeiltaste sofort bei window blur und setzt Repeat-Intervall zurück', () => {
    const onMove = vi.fn();
    renderHook(() => useDirectionalInput(onMove, { repeatDelayMs: 200 }));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      flushRaf(250);
    });
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenLastCalledWith({ dx: 1, dy: 0 });

    // Fokusverlust ohne keyup → gehaltene Taste und Timer werden geleert
    act(() => {
      window.dispatchEvent(new Event('blur'));
      flushRaf(500);
      flushRaf(800);
    });
    expect(onMove).toHaveBeenCalledTimes(1);

    // Neuer Tastendruck wirkt sofort (lastMoveTime wurde auf 0 zurückgesetzt)
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      flushRaf(810);
    });
    expect(onMove).toHaveBeenCalledTimes(2);
    expect(onMove).toHaveBeenLastCalledWith({ dx: -1, dy: 0 });
  });

  it('stoppt gehaltene Pfeiltaste sofort bei document visibilitychange', () => {
    const onMove = vi.fn();
    renderHook(() => useDirectionalInput(onMove, { repeatDelayMs: 200 }));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      flushRaf(250);
    });
    expect(onMove).toHaveBeenCalledTimes(1);

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      flushRaf(500);
      flushRaf(800);
    });
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it('ruft bei enabled=false kein preventDefault auf Pfeiltasten auf', () => {
    const onMove = vi.fn();
    renderHook(() => useDirectionalInput(onMove, { enabled: false }));

    const ev = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    act(() => {
      window.dispatchEvent(ev);
      flushRaf(300);
    });

    expect(ev.defaultPrevented).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('ignoriert Arcade-Buttons 0–3 mit ignoreActionButtons=true', () => {
    const onMove = vi.fn();
    let currentPad = {
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 })),
    } as unknown as Gamepad;
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useDirectionalInput(onMove, { ignoreActionButtons: true }));
    act(() => flushRaf(1000));
    expect(onMove).not.toHaveBeenCalled();

    currentPad = {
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 15 })),
    } as unknown as Gamepad;
    act(() => flushRaf(1300));
    expect(onMove).toHaveBeenCalledWith({ dx: 1, dy: 0 });
  });
});
