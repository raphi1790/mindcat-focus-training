// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChildProgress } from '../data/progress';
import type { Child, ExerciseId } from '../data/schema';
import TrainingPlanTab from './TrainingPlanTab';

const child: Child = {
  id: 'c-1',
  displayName: 'Milo',
  ageGroup: 6,
  archived: false,
  createdAt: new Date('2026-07-01'),
  studyGroup: 'trained',
};

const readyProgress: ChildProgress = {
  baselineDone: true,
  completedDays: 1,
  nextSessionDay: 2,
  postDone: false,
  nextStep: 'training',
  blockedUntilNextCalendarDay: false,
};

const exercises: ExerciseId[] = ['side', 'chase', 'maze'];

let rafQueue: FrameRequestCallback[] = [];

function flushRaf(nowMs: number) {
  const queue = rafQueue;
  rafQueue = [];
  for (const cb of queue) cb(nowMs);
}

function makePad(pressed: number[] = []): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) }));
  return { axes: [0, 0], buttons } as unknown as Gamepad;
}

describe('TrainingPlanTab — Tastatur- & Arcade-Steuerung (Issue #85)', () => {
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

  it('startet startbereiten Schritt per Enter, Leertaste und Arcade-Button und zeigt Hinweis', () => {
    const onStartSession = vi.fn();
    let currentPad = makePad([]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    render(
      <TrainingPlanTab
        child={child}
        childProgress={readyProgress}
        exerciseSet={exercises}
        onStartSession={onStartSession}
      />,
    );

    expect(screen.getByText(/Arcade-Button zum Starten/i)).toBeDefined();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    expect(onStartSession).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    });
    expect(onStartSession).toHaveBeenCalledTimes(2);

    // Initial neutraler Frame → dann steigende Flanke auf Button 2
    act(() => flushRaf(16));
    currentPad = makePad([2]);
    act(() => flushRaf(32));
    expect(onStartSession).toHaveBeenCalledTimes(3);
  });

  it('blockiert Confirm bei blockedUntilNextCalendarDay, done und Kontrollgruppen-Training', () => {
    const onStartSession = vi.fn();
    const { rerender } = render(
      <TrainingPlanTab
        child={child}
        childProgress={{ ...readyProgress, blockedUntilNextCalendarDay: true }}
        exerciseSet={exercises}
        onStartSession={onStartSession}
      />,
    );
    expect(screen.queryByText(/Arcade-Button zum Starten/i)).toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });

    rerender(
      <TrainingPlanTab
        child={child}
        childProgress={{ ...readyProgress, nextStep: 'done', postDone: true }}
        exerciseSet={exercises}
        onStartSession={onStartSession}
      />,
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });

    rerender(
      <TrainingPlanTab
        child={{ ...child, studyGroup: 'control' }}
        childProgress={readyProgress}
        exerciseSet={exercises}
        onStartSession={onStartSession}
      />,
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    });

    expect(onStartSession).not.toHaveBeenCalled();
  });

  it('blockiert Confirm bei fokussiertem Eingabefeld oder geöffnetem Dialog', () => {
    const onStartSession = vi.fn();
    render(
      <TrainingPlanTab
        child={child}
        childProgress={readyProgress}
        exerciseSet={exercises}
        onStartSession={onStartSession}
      />,
    );

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    input.remove();

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    dialog.remove();

    expect(onStartSession).not.toHaveBeenCalled();
  });

  it('entprellt gehaltene Arcade-Buttons beim Mount und respektiert confirmEnabled=false', () => {
    const onStartSession = vi.fn();
    let currentPad = makePad([2]);
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    const { rerender } = render(
      <TrainingPlanTab
        child={child}
        childProgress={readyProgress}
        exerciseSet={exercises}
        confirmEnabled={false}
        onStartSession={onStartSession}
      />,
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      flushRaf(16);
    });
    expect(onStartSession).not.toHaveBeenCalled();

    rerender(
      <TrainingPlanTab
        child={child}
        childProgress={readyProgress}
        exerciseSet={exercises}
        confirmEnabled={true}
        onStartSession={onStartSession}
      />,
    );
    // Button 2 ist noch gehalten → kein automatischer Start
    act(() => flushRaf(32));
    expect(onStartSession).not.toHaveBeenCalled();

    // Erst nach Loslassen + neuem Druck
    currentPad = makePad([]);
    act(() => flushRaf(48));
    currentPad = makePad([2]);
    act(() => flushRaf(64));
    expect(onStartSession).toHaveBeenCalledTimes(1);
  });

  it('fängt Enter/Space auf einem fokussierten Button oder Link nicht ab', () => {
    const onStartSession = vi.fn();
    render(
      <TrainingPlanTab
        child={child}
        childProgress={readyProgress}
        exerciseSet={exercises}
        onStartSession={onStartSession}
      />,
    );

    const otherBtn = document.createElement('button');
    otherBtn.textContent = 'Logout';
    document.body.appendChild(otherBtn);
    otherBtn.focus();
    const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    const spaceEv = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    act(() => {
      otherBtn.dispatchEvent(enterEv);
      otherBtn.dispatchEvent(spaceEv);
    });
    otherBtn.remove();

    expect(enterEv.defaultPrevented).toBe(false);
    expect(spaceEv.defaultPrevented).toBe(false);
    expect(onStartSession).not.toHaveBeenCalled();
  });
});
