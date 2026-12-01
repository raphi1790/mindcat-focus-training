// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTrialRng } from '../../../platform/rng';
import { createExerciseProgress } from '../../engine';
import { FARMER_FLASH_MS, FARMER_ISI_MS, generateFarmerTrial, type FarmerStimulusKind } from './generator';
import FarmerExercise from './FarmerExercise';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function findSeedWithSequence(level: number, kinds: FarmerStimulusKind[]): string {
  for (let n = 0; n < 5000; n++) {
    const seed = `farmer-seq-${level}-${n}`;
    const matches = kinds.every((k, i) => generateFarmerTrial(createTrialRng(seed, i), level).kind === k);
    if (matches) return seed;
  }
  throw new Error(`Kein Seed für Sequenz ${kinds.join(',')} auf Level ${level} gefunden`);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function pressConfirm() {
  act(() => {
    fireEvent.keyDown(window, { key: 'Enter' });
  });
}

function streakLabel(container: HTMLElement): string | null {
  return container.querySelector('[aria-label*="Sternen"]')?.getAttribute('aria-label') ?? null;
}

describe('FarmerExercise — Go/No-Go, Morph-Fairness, ISI & rAF-Timing (Issue #66)', () => {
  it('zeigt konsistente Tasten-/Arcade-Überschrift und startet mit 300ms Blank-ISI', () => {
    const seed = findSeedWithSequence(1, ['sheep']);
    const { container, getByTestId } = render(
      <FarmerExercise ageGroup={6} seed={seed} onComplete={() => {}} onCancel={() => {}} />,
    );

    expect(container.textContent).toContain('Schaf → drücken! Wolf → still halten!');
    expect(container.textContent).not.toContain('klicken');

    const circle = getByTestId('farmer-circle');
    expect(circle.getAttribute('data-phase')).toBe('isi');
    expect(circle.getAttribute('data-displayed')).toBe('blank');
    expect(circle.textContent).toBe('');

    // Tastendruck während ISI wird ignoriert
    pressConfirm();
    expect(circle.getAttribute('data-phase')).toBe('isi');

    // Nach 300ms ISI (+ rAF-Frame) erscheint das Schaf
    advance(FARMER_ISI_MS + 32);
    expect(circle.getAttribute('data-phase')).toBe('stimulus');
    expect(circle.getAttribute('data-displayed')).toBe('sheep');
    expect(circle.textContent).toBe('🐑');
  });

  it('Morph-Trial: Druck solange noch 🐑 sichtbar ist zählt als correct (kein Fehler!), aber ohne No-Go-Qualifier', () => {
    const seed = findSeedWithSequence(5, ['morph']);
    const onLevelUp = vi.fn();

    // Bereits 5 Schafe im Streak, noch kein No-Go-Qualifier gesehen
    const { container, getByTestId } = render(
      <FarmerExercise
        ageGroup={6}
        seed={seed}
        initialState={{
          ...createExerciseProgress(5),
          level: 5,
          streak: 5,
          qualifierSeenInStreak: false,
          totalTrials: 0,
        }}
        onComplete={() => {}}
        onCancel={() => {}}
        onLevelUp={onLevelUp}
      />,
    );

    const circle = getByTestId('farmer-circle');
    // ISI abschließen → Morph-Trial beginnt sichtbar als 🐑
    advance(FARMER_ISI_MS + 32);
    expect(circle.getAttribute('data-displayed')).toBe('sheep');

    // 100 ms nach Onset (< morphDelayMs 250 ms auf L5): 🐑 ist noch sichtbar!
    advance(100);
    expect(circle.getAttribute('data-displayed')).toBe('sheep');
    pressConfirm();

    // Kein Fehler: grüner Flash, Streak steigt auf 6, aber KEIN Level-Up mangels No-Go-Qualifier!
    expect(circle.getAttribute('data-phase')).toBe('flash');
    expect(circle.className).toContain('bg-green-100');
    expect(streakLabel(container)).toBe('6 von 6 Sternen bis zum nächsten Level');
    expect(onLevelUp).not.toHaveBeenCalled();
  });

  it('Morph-Trial: Druck NACH Erscheinen von 🐺 zählt als Inhibitionsfehler und setzt Streak zurück', () => {
    const seed = findSeedWithSequence(5, ['morph']);
    const trial = generateFarmerTrial(createTrialRng(seed, 0), 5);
    expect(trial.morphDelayMs).toBe(250);

    const { container, getByTestId } = render(
      <FarmerExercise
        ageGroup={6}
        seed={seed}
        initialState={{ ...createExerciseProgress(5), level: 5, streak: 3 }}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );

    const circle = getByTestId('farmer-circle');
    advance(FARMER_ISI_MS + 32);
    expect(circle.getAttribute('data-displayed')).toBe('sheep');

    // Nach morphDelayMs (250 ms + Paint-Frames) erscheint 🐺
    advance(trial.morphDelayMs! + 48);
    expect(circle.getAttribute('data-displayed')).toBe('wolf');
    expect(circle.textContent).toBe('🐺');

    pressConfirm();
    expect(circle.getAttribute('data-phase')).toBe('flash');
    expect(circle.className).toContain('bg-red-100');
    expect(streakLabel(container)).toBe('0 von 6 Sternen bis zum nächsten Level');
  });

  it('Morph-Trial: Zurückhalten bis Ablauf von responseWindowMs nach Wolf-Onset zählt als correct + No-Go-Qualifier (Level-Up)', () => {
    const seed = findSeedWithSequence(5, ['morph']);
    const trial = generateFarmerTrial(createTrialRng(seed, 0), 5);
    const onLevelUp = vi.fn();

    const { getByTestId } = render(
      <FarmerExercise
        ageGroup={6}
        seed={seed}
        initialState={{
          ...createExerciseProgress(5),
          level: 5,
          streak: 5,
          qualifierSeenInStreak: false,
          totalTrials: 0,
        }}
        onComplete={() => {}}
        onCancel={() => {}}
        onLevelUp={onLevelUp}
      />,
    );

    const circle = getByTestId('farmer-circle');
    // ISI -> 🐑 -> Morph zu 🐺
    advance(FARMER_ISI_MS + 32);
    advance(trial.morphDelayMs! + 48);
    expect(circle.getAttribute('data-displayed')).toBe('wolf');

    // Vor Ablauf von responseWindowMs noch kein Abschluss
    advance(trial.responseWindowMs - 100);
    expect(circle.getAttribute('data-phase')).toBe('stimulus');
    expect(onLevelUp).not.toHaveBeenCalled();

    // Nach Ablauf von responseWindowMs nach Wolf-Onset: correct + satisfiesQualifier=true → Level 6!
    advance(160);
    expect(circle.getAttribute('data-phase')).toBe('flash');
    expect(circle.className).toContain('bg-green-100');
    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]?.[0]).toMatchObject({ level: 6, totalTrials: 1 });
  });

  it('Wolf-Trial: Druck ist Fehler, Zurückhalten liefert correct + Qualifier', () => {
    const seed = findSeedWithSequence(1, ['wolf']);
    const trial = generateFarmerTrial(createTrialRng(seed, 0), 1);
    const onLevelUp = vi.fn();

    const { getByTestId } = render(
      <FarmerExercise
        ageGroup={6}
        seed={seed}
        initialState={{
          ...createExerciseProgress(1),
          level: 1,
          streak: 5,
          qualifierSeenInStreak: false,
          totalTrials: 0,
        }}
        onComplete={() => {}}
        onCancel={() => {}}
        onLevelUp={onLevelUp}
      />,
    );

    const circle = getByTestId('farmer-circle');
    advance(FARMER_ISI_MS + 32);
    expect(circle.getAttribute('data-displayed')).toBe('wolf');

    advance(trial.responseWindowMs + 64);
    expect(circle.className).toContain('bg-green-100');
    expect(onLevelUp).toHaveBeenCalledTimes(1);
    expect(onLevelUp.mock.calls[0]?.[0]).toMatchObject({ level: 2, totalTrials: 1 });
  });

  it('schaltet zwischen zwei aufeinanderfolgenden Schafen ein sichtbares Blank-ISI (300 ms)', () => {
    const seed = findSeedWithSequence(1, ['sheep', 'sheep']);
    const { getByTestId } = render(
      <FarmerExercise ageGroup={6} seed={seed} onComplete={() => {}} onCancel={() => {}} />,
    );

    const circle = getByTestId('farmer-circle');
    // Trial 0 startet als Schaf
    advance(FARMER_ISI_MS + 32);
    expect(circle.getAttribute('data-displayed')).toBe('sheep');

    // Korrekt drücken → 450 ms Flash
    pressConfirm();
    expect(circle.getAttribute('data-phase')).toBe('flash');
    expect(circle.className).toContain('bg-green-100');

    // Nach 450 ms Flash: leeres Blank-ISI statt nahtlosem nächsten Schaf
    advance(FARMER_FLASH_MS + 48);
    expect(circle.getAttribute('data-phase')).toBe('isi');
    expect(circle.getAttribute('data-displayed')).toBe('blank');
    expect(circle.textContent).toBe('');

    // Mitten im ISI (nach 150 ms) weiterhin leer
    advance(150);
    expect(circle.getAttribute('data-phase')).toBe('isi');
    expect(circle.textContent).toBe('');

    // Nach insgesamt >= 300 ms ISI erscheint Schaf #2
    advance(200);
    expect(circle.getAttribute('data-phase')).toBe('stimulus');
    expect(circle.getAttribute('data-displayed')).toBe('sheep');
    expect(circle.textContent).toBe('🐑');
  });
});
