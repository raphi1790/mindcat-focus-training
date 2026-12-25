// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Child, ExerciseId } from '../data/schema';
import { EXIT_COMBO_GUARD_MS } from '../platform/input';
import StandaloneTestsTab from './StandaloneTestsTab';

const freeChild: Child = {
  id: 'c-free',
  displayName: 'Lina',
  ageGroup: 6,
  archived: false,
  createdAt: new Date('2026-07-01'),
  studyGroup: undefined,
};

const exercises: ExerciseId[] = ['side', 'chase', 'maze', 'number'];

let rafQueue: FrameRequestCallback[] = [];
let mockNow = 1000;

function flushRaf(nowMs: number) {
  mockNow = nowMs;
  const queue = rafQueue;
  rafQueue = [];
  for (const cb of queue) cb(nowMs);
}

function makePad(pressed: number[] = [], axes: [number, number] = [0, 0]): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) }));
  return { axes, buttons } as unknown as Gamepad;
}

describe('StandaloneTestsTab — Tastatur- & Arcade-Steuerung (Issue #85)', () => {
  beforeEach(() => {
    rafQueue = [];
    mockNow = 1000;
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

  it('navigiert Kacheln mit Pfeiltasten, zeigt ring-4 ring-purple-500 und startet per Enter', () => {
    const onStartInterimAnt = vi.fn();
    const onStartExercise = vi.fn();

    const { container } = render(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );

    const getFocusedTile = () => container.querySelector('[data-focused="true"]');
    expect(getFocusedTile()?.textContent).toContain('Child ANT');
    expect(getFocusedTile()?.className).toContain('ring-4');
    expect(getFocusedTile()?.className).toContain('ring-purple-500');

    // Rechts → erste Übung ('side')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      flushRaf(300);
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
    });
    expect(getFocusedTile()?.textContent).toContain('Side');

    // Unten (3 Spalten) → vierte Übung ('number', Index 4)
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      flushRaf(600);
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown' }));
    });
    expect(getFocusedTile()?.textContent).toContain('Number');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    expect(onStartExercise).toHaveBeenCalledWith('number');
    expect(onStartInterimAnt).not.toHaveBeenCalled();
  });

  it('startet Child ANT bei Index 0 per Arcade-Confirm', () => {
    const onStartInterimAnt = vi.fn();
    const onStartExercise = vi.fn();
    let currentPad = makePad([]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    render(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );

    act(() => flushRaf(16));
    currentPad = makePad([2]);
    act(() => flushRaf(32));

    expect(onStartInterimAnt).toHaveBeenCalledTimes(1);
    expect(onStartExercise).not.toHaveBeenCalled();
  });

  it('blockiert Navigation & Start im Studien-Modus, bei Input-Fokus und offenem Dialog', () => {
    const onStartInterimAnt = vi.fn();
    const onStartExercise = vi.fn();

    const { rerender } = render(
      <StandaloneTestsTab
        child={{ ...freeChild, studyGroup: 'trained' }}
        exerciseSet={exercises}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    expect(onStartInterimAnt).not.toHaveBeenCalled();

    // Freier Modus, aber offener Dialog blockiert sowohl Richtung als auch Confirm
    rerender(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      flushRaf(300);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    dialog.remove();

    expect(onStartInterimAnt).not.toHaveBeenCalled();
    expect(onStartExercise).not.toHaveBeenCalled();

    const select = document.createElement('select');
    document.body.appendChild(select);
    select.focus();
    act(() => {
      select.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    select.remove();

    expect(onStartInterimAnt).not.toHaveBeenCalled();
  });

  it('Arcade-Button 0 und 1 verschieben bei realistischen rAF-Zeitstempeln keinen Kachel-Fokus', () => {
    const onStartInterimAnt = vi.fn();
    const onStartExercise = vi.fn();
    let currentPad = makePad([]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    const { container } = render(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );

    const getFocusedTile = () => container.querySelector('[data-focused="true"]');
    act(() => flushRaf(1000));

    // Button 0 drücken und über das Guard-Fenster halten → muss Child ANT starten, nicht 'side'!
    currentPad = makePad([0]);
    act(() => flushRaf(1016));
    act(() => flushRaf(1016 + EXIT_COMBO_GUARD_MS));

    expect(getFocusedTile()?.textContent).toContain('Child ANT');
    expect(onStartInterimAnt).toHaveBeenCalledTimes(1);
    expect(onStartExercise).not.toHaveBeenCalled();

    // Loslassen und Button 1 drücken → Fokus bleibt auf Index 0
    currentPad = makePad([]);
    act(() => flushRaf(1200));
    currentPad = makePad([1]);
    act(() => flushRaf(1216));
    act(() => flushRaf(1216 + EXIT_COMBO_GUARD_MS));

    expect(getFocusedTile()?.textContent).toContain('Child ANT');
    expect(onStartInterimAnt).toHaveBeenCalledTimes(2);
    expect(onStartExercise).not.toHaveBeenCalled();
  });

  it('löst Fokus von einem Button bei Pfeilnavigation, synchronisiert Starten-Button-Focus und klemmt bei kleinerem exerciseSet', () => {
    const onStartInterimAnt = vi.fn();
    const onStartExercise = vi.fn();

    const { container, rerender } = render(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );

    const getFocusedTile = () => container.querySelector('[data-focused="true"]');

    // Tab-Fokus auf letzten 'Starten'-Button synchronisiert Kachel-Fokus
    const startButtons = screen.getAllByRole('button', { name: 'Starten' });
    act(() => {
      startButtons[startButtons.length - 1]!.focus();
    });
    expect(getFocusedTile()?.textContent).toContain('Number');

    // Schrumpft exerciseSet (z. B. 6J → 4J), wird Fokus sauber geklemmt
    rerender(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={['side']}
        startError={null}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );
    expect(getFocusedTile()?.textContent).toContain('Side');

    // Externer Sidebar-Button fokussiert → Pfeil links löst Fokus, Enter startet fokussierte Kachel
    const sidebarBtn = document.createElement('button');
    sidebarBtn.textContent = 'Einzeltests';
    document.body.appendChild(sidebarBtn);
    sidebarBtn.focus();
    expect(document.activeElement).toBe(sidebarBtn);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      flushRaf(1500);
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft' }));
    });
    expect(document.activeElement).not.toBe(sidebarBtn);
    expect(getFocusedTile()?.textContent).toContain('Child ANT');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    expect(onStartInterimAnt).toHaveBeenCalledTimes(1);
    sidebarBtn.remove();
  });

  it('entprellt confirmEnabled=false und wartet auf Loslassen gehaltener Arcade-Buttons', () => {
    const onStartInterimAnt = vi.fn();
    const onStartExercise = vi.fn();
    let currentPad = makePad([2]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    const { rerender } = render(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        confirmEnabled={false}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      flushRaf(1016);
    });
    expect(onStartInterimAnt).not.toHaveBeenCalled();

    rerender(
      <StandaloneTestsTab
        child={freeChild}
        exerciseSet={exercises}
        startError={null}
        confirmEnabled={true}
        onStartInterimAnt={onStartInterimAnt}
        onStartExercise={onStartExercise}
      />,
    );
    act(() => flushRaf(1032));
    expect(onStartInterimAnt).not.toHaveBeenCalled();

    currentPad = makePad([]);
    act(() => flushRaf(1048));
    currentPad = makePad([2]);
    act(() => flushRaf(1064));
    expect(onStartInterimAnt).toHaveBeenCalledTimes(1);
  });
});
