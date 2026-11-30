/**
 * Plattform-Eingabe-Hook für die Kindersicherung (`HoldToExit`):
 * kapselt Escape-Taste, Fenster-Fokusverlust (`blur` / `visibilitychange`)
 * sowie Gamepad-/Arcade-Exit-Kombinationen (Select+Start `8 & 9` oder
 * Legacy-Fallback `0 & 1`) zentral in `src/platform/input/`.
 */
import { useEffect, useRef } from 'react';
import { connectedGamepads, exitComboPressedFromGamepad } from './gamepad';

export interface HoldToExitInputCallbacks {
  onStart: () => void;
  onCancel: () => void;
}

export interface HoldToExitInputOptions {
  /** Eingabe aktiv? Default `true`. */
  enabled?: boolean;
}

export function useHoldToExitInput(
  { onStart, onCancel }: HoldToExitInputCallbacks,
  { enabled = true }: HoldToExitInputOptions = {},
): void {
  const onStartRef = useRef(onStart);
  const onCancelRef = useRef(onCancel);
  const enabledRef = useRef(enabled);
  const arcadeHoldingRef = useRef(false);

  useEffect(() => {
    onStartRef.current = onStart;
    onCancelRef.current = onCancel;
  }, [onStart, onCancel]);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      arcadeHoldingRef.current = false;
      onCancelRef.current();
    }
  }, [enabled]);

  useEffect(() => {
    const cancelAll = () => {
      arcadeHoldingRef.current = false;
      onCancelRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current || e.key !== 'Escape' || e.repeat) return;
      onStartRef.current();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      onCancelRef.current();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', cancelAll);
    document.addEventListener('visibilitychange', cancelAll);

    let active = true;
    let rafId = 0;

    const poll = () => {
      if (!active) return;

      const isCombo =
        enabledRef.current && connectedGamepads().some(exitComboPressedFromGamepad);

      if (isCombo && !arcadeHoldingRef.current) {
        arcadeHoldingRef.current = true;
        onStartRef.current();
      } else if (!isCombo && arcadeHoldingRef.current) {
        arcadeHoldingRef.current = false;
        onCancelRef.current();
      }

      rafId = requestAnimationFrame(poll);
    };

    rafId = requestAnimationFrame(poll);

    return () => {
      active = false;
      arcadeHoldingRef.current = false;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', cancelAll);
      document.removeEventListener('visibilitychange', cancelAll);
      cancelAnimationFrame(rafId);
    };
  }, []);
}
