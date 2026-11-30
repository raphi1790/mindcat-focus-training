/**
 * Event-getriebene L/R-Wahlreaktion für den Child ANT.
 *
 * RT-Genauigkeit:
 *  - Tastatur: Zeitstempel direkt aus dem keydown-Event (`e.timeStamp`,
 *    performance-Timeline) — kein Polling-Versatz, keine Frame-Quantisierung.
 *    Auto-Repeat (`e.repeat`) wird ignoriert.
 *  - Gamepad/Arcade: Die Gamepad-API ist Polling-only; abgetastet wird pro
 *    Animation-Frame mit Flankenerkennung (erkennt auch direkte 'L'↔'R'-Wechsel
 *    ohne neutralen Zwischenframe). Stick, D-Pad und Buttons 2/3 feuern sofort;
 *    einzelne Legacy-Exit-Buttons (0 oder 1) warten max. `EXIT_COMBO_GUARD_MS`
 *    (oder bis zum Loslassen), damit gleichzeitiges Drücken von 0+1 für
 *    HoldToExit keine falsche L/R-Antwort auslöst — der RT-Zeitstempel bewahrt
 *    stets den ersten Erkennungszeitpunkt.
 */
import { useEffect, useRef } from 'react';
import {
  EXIT_COMBO_GUARD_MS,
  choiceFromGamepad,
  connectedGamepads,
  exitComboPressedFromGamepad,
  isPartialExitFallbackFromGamepad,
  type Choice,
} from './gamepad';

export interface ChoiceEvent {
  choice: Choice;
  /** performance-Timeline-Zeitstempel des Eingabe-Ereignisses. */
  timeStamp: number;
  source: 'keyboard' | 'gamepad';
}

export interface ChoiceInputOptions {
  /** Eingabe aktiv? Nur im Antwortfenster (TARGET-Phase) true setzen. */
  enabled?: boolean;
}

interface PendingChoice {
  choice: Choice;
  timeStamp: number;
}

function readGamepadChoice(): {
  anyExitCombo: boolean;
  choice: Choice | null;
  needsGuard: boolean;
} {
  const gamepads = connectedGamepads();
  if (gamepads.some(exitComboPressedFromGamepad)) {
    return { anyExitCombo: true, choice: null, needsGuard: false };
  }
  for (const gp of gamepads) {
    const choice = choiceFromGamepad(gp);
    if (choice !== null) {
      return { anyExitCombo: false, choice, needsGuard: isPartialExitFallbackFromGamepad(gp) };
    }
  }
  return { anyExitCombo: false, choice: null, needsGuard: false };
}

export function useChoiceInput(
  onChoice: (event: ChoiceEvent) => void,
  { enabled = true }: ChoiceInputOptions = {},
): void {
  const enabledRef = useRef(enabled);
  const onChoiceRef = useRef(onChoice);
  // Flankenerkennung: zuletzt gesehene Gamepad-Wahl (erlaubt auch direkte L↔R-Wechsel)
  const previousChoice = useRef<Choice | null>(null);
  const pendingRef = useRef<PendingChoice | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      // Beim Deaktivieren zurücksetzen: eine noch gehaltene Taste darf im
      // nächsten Antwortfenster nicht als neue Antwort zählen.
      previousChoice.current = null;
      pendingRef.current = null;
    }
  }, [enabled]);

  useEffect(() => {
    onChoiceRef.current = onChoice;
  }, [onChoice]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current || e.repeat) return;
      let choice: Choice | null = null;
      if (e.key === 'ArrowLeft') choice = 'L';
      if (e.key === 'ArrowRight') choice = 'R';
      if (choice === null) return;
      e.preventDefault();
      onChoiceRef.current({ choice, timeStamp: e.timeStamp, source: 'keyboard' });
    };
    window.addEventListener('keydown', handleKeyDown, { passive: false });

    let active = true;
    let exitLatched = false;
    let rafId = 0;

    const emitChoice = (choice: Choice, timeStamp: number) => {
      if (!enabledRef.current) return;
      onChoiceRef.current({ choice, timeStamp, source: 'gamepad' });
    };

    const poll = () => {
      if (!active) return;

      const { anyExitCombo, choice: current, needsGuard } = readGamepadChoice();
      if (anyExitCombo) {
        exitLatched = true;
        pendingRef.current = null;
        previousChoice.current = null;
        rafId = requestAnimationFrame(poll);
        return;
      }

      if (exitLatched) {
        if (current === null) exitLatched = false;
        previousChoice.current = current;
        rafId = requestAnimationFrame(poll);
        return;
      }

      const now = performance.now();
      const pending = pendingRef.current;
      if (pending !== null && (current !== pending.choice || now - pending.timeStamp >= EXIT_COMBO_GUARD_MS)) {
        pendingRef.current = null;
        emitChoice(pending.choice, pending.timeStamp);
      }

      const isEdge = current !== null && current !== previousChoice.current;
      previousChoice.current = current;

      if (enabledRef.current && isEdge && current !== null) {
        if (needsGuard) {
          pendingRef.current = { choice: current, timeStamp: now };
        } else {
          emitChoice(current, now);
        }
      }

      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);

    return () => {
      active = false;
      pendingRef.current = null;
      window.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(rafId);
    };
  }, []);
}
