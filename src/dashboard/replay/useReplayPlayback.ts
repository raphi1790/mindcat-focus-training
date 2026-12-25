import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReplaySpeed } from './types';

interface UseReplayPlaybackOptions {
  /** Basis-Dauer eines Trials bei Geschwindigkeit 1× (ms). */
  durationMs: number;
  /** Wechselt dieser Schlüssel (z. B. Trial-Index), startet der Fortschritt bei 0. */
  resetKey: string | number;
  /** Optionaler Callback beim Erreichen von `progress = 1` (z. B. Auto-Advance). */
  onEnded?: () => void;
}

export interface ReplayPlayback {
  playing: boolean;
  speed: ReplaySpeed;
  progress: number;
  setPlaying: (next: boolean) => void;
  togglePlay: () => void;
  setSpeed: (next: ReplaySpeed) => void;
  seek: (nextProgress: number) => void;
  restart: () => void;
}

export function useReplayPlayback({
  durationMs,
  resetKey,
  onEnded,
}: UseReplayPlaybackOptions): ReplayPlayback {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);
  const onEndedRef = useRef(onEnded);
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    if (prevKeyRef.current === resetKey) return;
    prevKeyRef.current = resetKey;
    progressRef.current = 0;
    setProgress(0);
  }, [resetKey]);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let cancelled = false;
    let lastTs = performance.now();
    const safeDuration = Math.max(200, durationMs);

    const step = (ts: number) => {
      if (cancelled) return;
      const dt = Math.max(0, ts - lastTs);
      lastTs = ts;
      const next = progressRef.current + (dt * speed) / safeDuration;

      if (next >= 1) {
        progressRef.current = 1;
        setProgress(1);
        const handleEnd = onEndedRef.current;
        if (handleEnd) {
          handleEnd();
        } else {
          setPlaying(false);
        }
        return;
      }

      progressRef.current = next;
      setProgress(next);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [playing, speed, durationMs, resetKey]);

  const togglePlay = useCallback(() => {
    if (!playing && progressRef.current >= 1) {
      progressRef.current = 0;
      setProgress(0);
    }
    setPlaying((prev) => !prev);
  }, [playing]);

  const seek = useCallback((nextProgress: number) => {
    const clamped = Math.min(1, Math.max(0, nextProgress));
    progressRef.current = clamped;
    setProgress(clamped);
  }, []);

  const restart = useCallback(() => {
    progressRef.current = 0;
    setProgress(0);
    setPlaying(true);
  }, []);

  return { playing, speed, progress, setPlaying, togglePlay, setSpeed, seek, restart };
}
