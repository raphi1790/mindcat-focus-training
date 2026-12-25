// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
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
  cleanup();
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

  it('ignoriert Eingaben bei fokussiertem input/select/textarea', () => {
    const onConfirm = vi.fn();
    renderHook(() => useConfirmInput(onConfirm));

    for (const tag of ['input', 'select', 'textarea']) {
      const el = document.createElement(tag);
      document.body.appendChild(el);
      el.focus();
      act(() => {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      });
      el.remove();
    }

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('blockiert Tastatur und Gamepad bei geöffnetem Dialog, wenn ignoreWhenDialogOpen aktiv ist', () => {
    const onConfirm = vi.fn();
    let currentPad = makePad([2]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);

    renderHook(() => useConfirmInput(onConfirm, { ignoreWhenDialogOpen: true }));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      flushRaf(100);
    });
    expect(onConfirm).not.toHaveBeenCalled();

    // Dialog schließt während Button noch gehalten → darf keinen Phantom-Confirm feuern
    dialog.remove();
    act(() => flushRaf(116));
    expect(onConfirm).not.toHaveBeenCalled();

    // Erst nach Loslassen und neuem Druck feuert Confirm
    currentPad = makePad([]);
    act(() => flushRaf(132));
    currentPad = makePad([2]);
    act(() => flushRaf(148));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('wartet mit requireReleaseOnEnable bis ein bereits gehaltener Button losgelassen wurde', () => {
    const onConfirm = vi.fn();
    let currentPad = makePad([2]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    const { rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useConfirmInput(onConfirm, { enabled, requireReleaseOnEnable: true }),
      { initialProps: { enabled: true } },
    );

    // Gehalten beim Mount → blockiert
    act(() => {
      flushRaf(100);
      flushRaf(116);
    });
    expect(onConfirm).not.toHaveBeenCalled();

    // Loslassen + erneuter Druck → feuert einmal
    currentPad = makePad([]);
    act(() => flushRaf(132));
    currentPad = makePad([2]);
    act(() => flushRaf(148));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Re-enable während weiterhin gehalten → blockiert bis Loslassen
    rerender({ enabled: false });
    rerender({ enabled: true });
    act(() => flushRaf(164));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('überspringt Tastatur-Confirm auf fokussierten Buttons/Summary/Links bei ignoreInteractiveElements=true, lässt Gamepad aktiv', () => {
    const onConfirm = vi.fn();
    let currentPad = makePad([]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    renderHook(() => useConfirmInput(onConfirm, { ignoreInteractiveElements: true }));

    const btn = document.createElement('button');
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    details.appendChild(summary);
    document.body.append(btn, details);
    btn.focus();
    const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    const summarySpaceEv = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    act(() => {
      btn.dispatchEvent(enterEv);
      summary.dispatchEvent(summarySpaceEv);
    });
    expect(enterEv.defaultPrevented).toBe(false);
    expect(summarySpaceEv.defaultPrevented).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();

    // Gamepad bestätigt weiterhin
    act(() => flushRaf(100));
    currentPad = makePad([2]);
    act(() => flushRaf(116));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    btn.remove();
    details.remove();
  });
});
