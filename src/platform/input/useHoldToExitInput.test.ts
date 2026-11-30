// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHoldToExitInput } from './useHoldToExitInput';

let rafQueue: FrameRequestCallback[] = [];

function flushRaf(time = 16) {
  const queue = rafQueue;
  rafQueue = [];
  for (const cb of queue) cb(time);
}

function makePad(pressed: number[]): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) }));
  return { axes: [0, 0], buttons } as unknown as Gamepad;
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useHoldToExitInput', () => {
  it('startet bei Escape keydown (ignoriert repeat) und bricht bei keyup ab', () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    renderHook(() => useHoldToExitInput({ onStart, onCancel }));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat: false }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat: true }));
    });
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('bricht bei window blur und document visibilitychange ab', () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    renderHook(() => useHoldToExitInput({ onStart, onCancel }));

    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('erkennt Select+Start (8 & 9) und Legacy (0 & 1) per Gamepad-Polling', () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    let currentPad = makePad([]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useHoldToExitInput({ onStart, onCancel }));

    act(() => flushRaf(16));
    expect(onStart).not.toHaveBeenCalled();

    // Select + Start (8 & 9)
    currentPad = makePad([8, 9]);
    act(() => flushRaf(32));
    act(() => flushRaf(48)); // gehalten → kein zweites onStart
    expect(onStart).toHaveBeenCalledTimes(1);

    // Loslassen eines Buttons → onCancel
    currentPad = makePad([8]);
    act(() => flushRaf(64));
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Legacy 0 & 1
    currentPad = makePad([0, 1]);
    act(() => flushRaf(80));
    expect(onStart).toHaveBeenCalledTimes(2);

    currentPad = makePad([0]);
    act(() => flushRaf(96));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('ignoriert Eingaben bei enabled=false und bricht beim Deaktivieren ab', () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useHoldToExitInput({ onStart, onCancel }, { enabled }),
      { initialProps: { enabled: true } },
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onStart).toHaveBeenCalledTimes(1);

    rerender({ enabled: false });
    expect(onCancel).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
