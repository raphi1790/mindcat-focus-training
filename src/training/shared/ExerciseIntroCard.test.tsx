// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StandaloneExerciseView from '../../app/StandaloneExerciseView';
import { EXERCISE_IDS } from '../../data/schema';
import { EXERCISE_CATALOG } from '../catalog';
import { createExerciseProgress } from '../engine';
import { timeLimitForLevel } from '../exercises/chase/collision';
import { ExerciseIntroCard } from './ExerciseIntroCard';

describe('ExerciseIntroCard & Timer-Schutz (Issue #87)', () => {
  let rafQueue: FrameRequestCallback[] = [];
  let rafId = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    rafQueue = [];
    rafId = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return ++rafId;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const flushRafFrame = (timestampMs: number) => {
    const callbacks = [...rafQueue];
    rafQueue = [];
    for (const cb of callbacks) cb(timestampMs);
  };

  it.each(EXERCISE_IDS)('rendert Mini-Szene, Aufgabe, Steuerung & Eltern-Info für %s', (id) => {
    const entry = EXERCISE_CATALOG[id];
    render(<ExerciseIntroCard exerciseId={id} onStart={vi.fn()} />);

    expect(screen.getByTestId(`exercise-intro-${id}`)).toBeDefined();
    expect(screen.getByRole('heading', { name: entry.shortTitle })).toBeDefined();
    expect(screen.getByText(entry.childTask)).toBeDefined();
    expect(screen.getByRole('img')).toBeDefined();
    expect(screen.getByText(/Info für Eltern & Betreuende/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Los geht's!/i })).toBeDefined();
  });

  it('startet per Mausklick sowie über useConfirmInput (Enter / Space)', () => {
    const onStart = vi.fn();
    render(<ExerciseIntroCard exerciseId="side" startLevel={4} onStart={onStart} />);

    expect(screen.getByText('Startet auf Level 4')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Los geht's!/i }));
    expect(onStart).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onStart).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: ' ' });
    expect(onStart).toHaveBeenCalledTimes(3);
  });

  it('ignoriert Enter/Space auf <summary> und „Zurück“-Button sowie bereits gehaltene Arcade-Buttons', () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    let currentPad = {
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 2 })),
    } as unknown as Gamepad;
    const origGetGamepads = Object.getOwnPropertyDescriptor(navigator, 'getGamepads');
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [currentPad],
      configurable: true,
      writable: true,
    });

    try {
      render(<ExerciseIntroCard exerciseId="side" onStart={onStart} onCancel={onCancel} />);

      // Gehaltener Arcade-Button beim Mount darf Intro nicht sofort schließen
      act(() => {
        flushRafFrame(100);
        flushRafFrame(150);
      });
      expect(onStart).not.toHaveBeenCalled();

      // Enter/Space auf <summary> und „Zurück“ dürfen nicht onStart auslösen
      const summary = screen.getByText(/Info für Eltern & Betreuende/i);
      const backBtn = screen.getByRole('button', { name: 'Zurück' });
      fireEvent.keyDown(summary, { key: 'Enter' });
      fireEvent.keyDown(summary, { key: ' ' });
      fireEvent.keyDown(backBtn, { key: 'Enter' });
      fireEvent.keyDown(backBtn, { key: ' ' });
      expect(onStart).not.toHaveBeenCalled();

      // Loslassen + erneuter Druck startet genau einmal
      currentPad = {
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
      } as unknown as Gamepad;
      act(() => {
        flushRafFrame(200);
      });
      currentPad = {
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 2 })),
      } as unknown as Gamepad;
      act(() => {
        flushRafFrame(250);
      });
      expect(onStart).toHaveBeenCalledTimes(1);
    } finally {
      if (origGetGamepads) {
        Object.defineProperty(navigator, 'getGamepads', origGetGamepads);
      } else {
        Reflect.deleteProperty(navigator, 'getGamepads');
      }
    }
  });

  it('lässt den Chase-Countdown während der Intro-Karte NICHT ablaufen und startet Trial 1 erst nach Enter', () => {
    const onComplete = vi.fn();
    const fullLimitSec = (timeLimitForLevel(1) / 1000).toFixed(1);

    render(
      <StandaloneExerciseView
        ageGroup={6}
        active={{
          id: 'chase',
          seed: 'intro-chase-test',
          sessionId: 'sess-chase-1',
          initialLevel: 1,
          initialState: createExerciseProgress(1),
        }}
        completed={null}
        saveError={null}
        onLevelUp={vi.fn()}
        onComplete={onComplete}
        onRetrySave={vi.fn()}
        onClose={vi.fn()}
        onRestart={vi.fn()}
      />,
    );

    // Intro ist sichtbar; Chase ist noch gar nicht gemountet
    expect(screen.getByTestId('exercise-intro-chase')).toBeDefined();
    expect(screen.queryByTestId('chase-umbrella')).toBeNull();

    // Selbst nach 20 Sekunden warten + rAF-Ticks läuft kein Countdown ab
    act(() => {
      vi.advanceTimersByTime(20_000);
      flushRafFrame(20_000);
    });
    expect(screen.getByTestId('exercise-intro-chase')).toBeDefined();
    expect(screen.queryByTestId('chase-umbrella')).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();

    // Bestätigung über useConfirmInput (Enter) mountet Chase frisch bei vollem Zeitlimit
    act(() => {
      fireEvent.keyDown(window, { key: 'Enter' });
    });
    expect(screen.queryByTestId('exercise-intro-chase')).toBeNull();
    expect(screen.getByTestId('chase-umbrella')).toBeDefined();
    expect(screen.getByText(new RegExp(`Zeit: ${fullLimitSec}s`))).toBeDefined();
  });

  it('startet Farmer-Stimulus & ISI-Timer erst nach Bestätigung der Intro-Karte', () => {
    const onComplete = vi.fn();

    render(
      <StandaloneExerciseView
        ageGroup={6}
        active={{
          id: 'farmer',
          seed: 'intro-farmer-test',
          sessionId: 'sess-farmer-1',
          initialLevel: 1,
          initialState: createExerciseProgress(1),
        }}
        completed={null}
        saveError={null}
        onLevelUp={vi.fn()}
        onComplete={onComplete}
        onRetrySave={vi.fn()}
        onClose={vi.fn()}
        onRestart={vi.fn()}
      />,
    );

    expect(screen.getByTestId('exercise-intro-farmer')).toBeDefined();
    expect(screen.queryByTestId('farmer-circle')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(15_000);
      flushRafFrame(15_000);
    });
    expect(screen.queryByTestId('farmer-circle')).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Los geht's!/i }));
    });
    const circle = screen.getByTestId('farmer-circle');
    expect(circle.getAttribute('data-phase')).toBe('isi');
    expect(circle.getAttribute('data-displayed')).toBe('blank');
  });
});
