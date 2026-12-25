// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AntConfig } from '../../data/schema';
import ChildAnt, { type AntRunResult } from './ChildAnt';
import { ANT_GEOMETRY, getAntConfigForAge } from './config';
import type { PlannedTrial } from './trials';

const SINGLE_TRIAL: PlannedTrial = {
  cue: 'central',
  flanker: 'congruent',
  position: 'top',
  targetDir: 'L',
  fixationMs: 400,
};

let currentPlannedTrial: PlannedTrial = SINGLE_TRIAL;

vi.mock('./trials', () => ({
  generatePracticeBlock: () => [currentPlannedTrial],
  generateTestBlock: () => [currentPlannedTrial],
}));

let rafQueue: FrameRequestCallback[] = [];
let rafIdCounter = 0;
const pendingRafIds = new Set<number>();

async function flushMicrotasks() {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
}

async function advanceTimers(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function flushFrame(frameMs = 16) {
  await act(async () => {
    vi.advanceTimersByTime(frameMs);
    const queue = rafQueue;
    rafQueue = [];
    for (const cb of queue) cb(performance.now());
    await flushMicrotasks();
  });
}

async function flushNextPaint(frameMs = 16) {
  await flushFrame(frameMs);
  await flushFrame(frameMs);
}

describe('ChildAnt — Kohorten-Antwortfenster & SOA-Timing', () => {
  beforeEach(() => {
    currentPlannedTrial = SINGLE_TRIAL;
    vi.useFakeTimers();
    rafQueue = [];
    pendingRafIds.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = ++rafIdCounter;
      pendingRafIds.add(id);
      rafQueue.push((t) => {
        if (pendingRafIds.has(id)) cb(t);
      });
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      pendingRafIds.delete(id);
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('hält Cue-Dauer (150 ms) und Cue-Target-SOA (600 ms) per Paint-Synchronisation präzise ein', async () => {
    const onComplete = vi.fn<(r: AntRunResult) => void>();
    const compactConfig: AntConfig = {
      ...getAntConfigForAge(6),
      testBlocks: 1,
    };

    render(
      <ChildAnt seed="soa-seed" config={compactConfig} onComplete={onComplete} onCancel={() => {}} />,
    );

    // Übungsblock starten
    fireEvent.click(screen.getByRole('button', { name: /Los geht’s!/i }));
    await flushMicrotasks();

    // Fixation (400 ms) → Cue-Phase startet
    await advanceTimers(400);
    // Double-rAF für Cue-Paint (2 × 16 ms = 32 ms)
    await flushNextPaint(16);
    const cueOnsetTs = performance.now();
    expect(screen.getByText('⭐')).toBeDefined();

    // Cue-Dauer: 150 ms minus 32 ms Paint-Lead = 118 ms → Post-Cue-Phase startet
    await advanceTimers(118);
    // Double-rAF für Post-Cue-Paint → Cue verschwindet exakt 150 ms nach cueOnset
    await flushNextPaint(16);
    const postCueOnsetTs = performance.now();
    expect(postCueOnsetTs - cueOnsetTs).toBe(150);
    expect(screen.queryByText('⭐')).toBeNull();

    // Post-Cue-Fixation: 450 ms minus 32 ms Paint-Lead = 418 ms → Target-Phase startet
    await advanceTimers(418);
    // Double-rAF für Target-Paint → Target erscheint exakt 600 ms nach cueOnset
    await flushNextPaint(16);
    const targetOnsetTs = performance.now();
    expect(targetOnsetTs - cueOnsetTs).toBe(600);
    expect(targetOnsetTs - postCueOnsetTs).toBe(450);
  });

  it('akzeptiert bei 4-Jährigen (targetMaxMs = 2500 ms) Antworten bei 2000 ms und persistiert 4J-Config', async () => {
    const onComplete = vi.fn<(r: AntRunResult) => void>();
    const config4yo: AntConfig = {
      ...getAntConfigForAge(4),
      testBlocks: 1,
    };

    render(
      <ChildAnt seed="age4-seed" ageGroup={4} config={config4yo} onComplete={onComplete} onCancel={() => {}} />,
    );

    // Block 0 (Übung) durchlaufen (Miss nach 2500 ms + 1200 ms Feedback)
    fireEvent.click(screen.getByRole('button', { name: /Los geht’s!/i }));
    await flushMicrotasks();
    await advanceTimers(400);
    await flushNextPaint(16);
    await advanceTimers(118);
    await flushNextPaint(16);
    await advanceTimers(418);
    await flushNextPaint(16);
    await advanceTimers(2500);
    await advanceTimers(1200);

    // Block 1 (Testblock) starten
    fireEvent.click(screen.getByRole('button', { name: /Weiter geht’s!/i }));
    await flushMicrotasks();
    await advanceTimers(400);
    await flushNextPaint(16);
    await advanceTimers(118);
    await flushNextPaint(16);
    await advanceTimers(418);
    await flushNextPaint(16);

    // Antwort nach 2000 ms (über 1700 ms der 6J, innerhalb 2500 ms der 4J)
    await advanceTimers(2000);
    const keyEvent = new KeyboardEvent('keydown', { key: 'ArrowLeft' });
    Object.defineProperty(keyEvent, 'timeStamp', { value: performance.now() });
    await act(async () => {
      window.dispatchEvent(keyEvent);
    });

    // Rest-ITI abwarten bis 4850 ms voll sind
    await advanceTimers(3000);

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0]![0];
    expect(result.config.timings.targetMaxMs).toBe(2500);
    expect(result.config.timings.totalTrialMs).toBe(4850);
    expect(result.rawTrials).toHaveLength(1);
    expect(result.rawTrials[0]!.correct).toBe(true);
    expect(result.rawTrials[0]!.rt).toBe(2000);
  });

  it('wertet bei 6-Jährigen (targetMaxMs = 1700 ms) nach 1700 ms als Timeout-Miss und persistiert 6J-Config', async () => {
    const onComplete = vi.fn<(r: AntRunResult) => void>();
    const config6yo: AntConfig = {
      ...getAntConfigForAge(6),
      testBlocks: 1,
    };

    render(
      <ChildAnt seed="age6-seed" ageGroup={6} config={config6yo} onComplete={onComplete} onCancel={() => {}} />,
    );

    // Block 0 (Übung)
    fireEvent.click(screen.getByRole('button', { name: /Los geht’s!/i }));
    await flushMicrotasks();
    await advanceTimers(400);
    await flushNextPaint(16);
    await advanceTimers(118);
    await flushNextPaint(16);
    await advanceTimers(418);
    await flushNextPaint(16);
    await advanceTimers(1700);
    await advanceTimers(1200);

    // Block 1 (Testblock) — keine Antwort innerhalb 1700 ms → Timeout-Miss
    fireEvent.click(screen.getByRole('button', { name: /Weiter geht’s!/i }));
    await flushMicrotasks();
    await advanceTimers(400);
    await flushNextPaint(16);
    await advanceTimers(118);
    await flushNextPaint(16);
    await advanceTimers(418);
    await flushNextPaint(16);
    await advanceTimers(1700);
    await advanceTimers(2500);

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0]![0];
    expect(result.config.timings.targetMaxMs).toBe(1700);
    expect(result.config.timings.totalTrialMs).toBe(4050);
    expect(result.rawTrials).toHaveLength(1);
    expect(result.rawTrials[0]!.responseDir).toBeNull();
    expect(result.rawTrials[0]!.correct).toBeNull();
    expect(result.rawTrials[0]!.rt).toBeNull();
  });

  it('hält Rueda-2004-Geometriekonstanten ein (Exzentrizität 72–84 px, Verhältnis 0.11–0.18, keine Überlappung)', () => {
    const { fishWidthPx, fishHeightPx, fishGapPx, fishCount, rowWidthPx, verticalOffsetPx } = ANT_GEOMETRY;
    expect(rowWidthPx).toBe(fishCount * fishWidthPx + (fishCount - 1) * fishGapPx);
    expect(verticalOffsetPx).toBeGreaterThanOrEqual(72);
    expect(verticalOffsetPx).toBeLessThanOrEqual(84);

    const ratio = verticalOffsetPx / rowWidthPx;
    expect(ratio).toBeGreaterThanOrEqual(0.11);
    expect(ratio).toBeLessThanOrEqual(0.18);

    // Fixationskreuz `+` (text-6xl = 60 px Box, ±30 px) darf nicht mit Fischreihe oder Cue-Stern überlappen.
    const fixationHalfBoxPx = 30;
    const rowHalfBoxPx = fishHeightPx / 2;
    expect(verticalOffsetPx - rowHalfBoxPx - fixationHalfBoxPx).toBeGreaterThan(0);
    // Double-Cue-Sterne (text-6xl = 60 px Box) haben klaren Abstand zueinander.
    expect(2 * verticalOffsetPx - 60).toBeGreaterThan(0);
  });

  it.each(['top', 'bottom'] as const)(
    'rendert Spatial-Cue und Ziel-Fischreihe in derselben Zone (%s) mit identischem vertikalen Versatz',
    async (position) => {
      currentPlannedTrial = {
        cue: 'spatial',
        flanker: 'congruent',
        position,
        targetDir: 'R',
        fixationMs: 400,
      };
      const otherPosition = position === 'top' ? 'bottom' : 'top';
      const compactConfig: AntConfig = {
        ...getAntConfigForAge(6),
        testBlocks: 1,
      };

      const { getByTestId } = render(
        <ChildAnt seed={`spatial-${position}`} config={compactConfig} onComplete={() => {}} onCancel={() => {}} />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Los geht’s!/i }));
      await flushMicrotasks();

      // Cue-Phase: Stern erscheint exakt in der Zielzone, nicht in der gegenüberliegenden Zone.
      await advanceTimers(400);
      await flushNextPaint(16);
      const targetZone = getByTestId(`ant-zone-${position}`);
      const otherZone = getByTestId(`ant-zone-${otherPosition}`);
      const expectedOffset = position === 'top' ? -ANT_GEOMETRY.verticalOffsetPx : ANT_GEOMETRY.verticalOffsetPx;
      const cueTransform = targetZone.style.transform;

      expect(targetZone.getAttribute('data-offset-px')).toBe(String(expectedOffset));
      expect(targetZone.textContent).toContain('⭐');
      expect(otherZone.textContent).toBe('');

      // Target-Phase: Fischreihe erscheint in derselben Zone mit identischem Transform.
      await advanceTimers(118);
      await flushNextPaint(16);
      await advanceTimers(418);
      await flushNextPaint(16);
      expect(targetZone.style.transform).toBe(cueTransform);
      expect(targetZone.querySelectorAll('svg')).toHaveLength(ANT_GEOMETRY.fishCount);
      expect(otherZone.querySelectorAll('svg')).toHaveLength(0);
    },
  );
});
