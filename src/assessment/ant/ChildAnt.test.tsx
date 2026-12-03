// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AntConfig } from '../../data/schema';
import ChildAnt, { type AntRunResult } from './ChildAnt';
import { getAntConfigForAge } from './config';
import type { PlannedTrial } from './trials';

const SINGLE_TRIAL: PlannedTrial = {
  cue: 'central',
  flanker: 'congruent',
  position: 'top',
  targetDir: 'L',
  fixationMs: 400,
};

vi.mock('./trials', () => ({
  generatePracticeBlock: () => [SINGLE_TRIAL],
  generateTestBlock: () => [SINGLE_TRIAL],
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
});
