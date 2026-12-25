// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXIT_COMBO_GUARD_MS } from './gamepad';
import { useConfirmInput } from './useConfirmInput';

let rafQueue: FrameRequestCallback[] = [];
let mockNow = 100;

function flushRaf(nowMs: number) {
  mockNow = nowMs;
  const queue = rafQueue;
  rafQueue = [];
  for (const cb of queue) cb(nowMs);
}

function makePad(pressed: number[] = []): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) }));
  return { axes: [0, 0], buttons } as unknown as Gamepad;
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

describe('useConfirmInput', () => {
  it('Enter und Space feuern sofort (ohne Repeat)', () => {
    const onConfirm = vi.fn();
    renderHook(() => useConfirmInput(onConfirm));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    });

    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it('Buttons 2 & 3 bestätigen sofort im ersten Frame', () => {
    const onConfirm = vi.fn();
    const currentPad = makePad([2]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useConfirmInput(onConfirm));
    act(() => flushRaf(100));
    act(() => flushRaf(116)); // gehalten → nur einmal

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('versetztes Drücken & Loslassen von 0+1 sowie 8+9 löst kein falsches Confirm aus', () => {
    const onConfirm = vi.fn();
    let currentPad = makePad([0]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useConfirmInput(onConfirm));

    // Button 0 25 ms vor Button 1
    act(() => flushRaf(100));
    currentPad = makePad([0, 1]);
    act(() => flushRaf(125));
    act(() => flushRaf(250));
    // Versetztes Loslassen
    currentPad = makePad([1]);
    act(() => flushRaf(266));
    currentPad = makePad([]);
    act(() => flushRaf(290));

    // System-Exit 8 & 9
    currentPad = makePad([8]);
    act(() => flushRaf(310));
    currentPad = makePad([8, 9]);
    act(() => flushRaf(330));

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('einzelner Druck auf Button 0 bestätigt nach Guard-Fenster bzw. sofort bei kurzem Tap', () => {
    const onConfirm = vi.fn();
    let currentPad = makePad([0]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useConfirmInput(onConfirm));

    // Gehaltener Einzeldruck
    act(() => flushRaf(100));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => flushRaf(100 + EXIT_COMBO_GUARD_MS));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Loslassen + kurzer Tap auf Button 1
    currentPad = makePad([]);
    act(() => flushRaf(200));
    currentPad = makePad([1]);
    act(() => flushRaf(220));
    currentPad = makePad([]);
    act(() => flushRaf(236));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it('requireReleaseOnMount: bereits gehaltener Button feuert erst nach Loslassen und erneutem Druck', () => {
    const onConfirm = vi.fn();
    let currentPad = makePad([2]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useConfirmInput(onConfirm, { requireReleaseOnMount: true }));

    // Weiterhin gehalten → darf NICHT auslösen
    act(() => flushRaf(100));
    act(() => flushRaf(150));
    expect(onConfirm).not.toHaveBeenCalled();

    // Loslassen → noch kein Confirm
    currentPad = makePad([]);
    act(() => flushRaf(180));
    expect(onConfirm).not.toHaveBeenCalled();

    // Erneutes Drücken → genau einmal Confirm
    currentPad = makePad([2]);
    act(() => flushRaf(210));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('ignoreInteractiveTargets: Enter/Space auf Button oder Summary löst kein globales Confirm aus', () => {
    const onConfirm = vi.fn();
    renderHook(() => useConfirmInput(onConfirm, { ignoreInteractiveTargets: true }));

    const button = document.createElement('button');
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    details.appendChild(summary);
    document.body.append(button, details);

    act(() => {
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      summary.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    expect(onConfirm).not.toHaveBeenCalled();

    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);

    button.remove();
    details.remove();
  });
});
