/**
 * "Bestätigen"-Eingabe für Menüs & Go/No-Go (z. B. Kinder-Auswahl, Farmer).
 *
 * Tastatur: Enter/Leertaste (keydown, kein Auto-Repeat, verzögerungsfrei).
 * Gamepad/Arcade: beliebiger Arcade-Button (Rising-Edge, s. gamepad.ts) —
 * Buttons 2 & 3 feuern sofort; Buttons 0 oder 1 warten kurz (`EXIT_COMBO_GUARD_MS`
 * bzw. bis zum Loslassen), damit gleichzeitiges Auslösen der Legacy-Exit-Kombi
 * (0+1) kein falsches Confirm erzeugt.
 */
import { useEffect, useRef } from 'react';
import {
  EXIT_COMBO_GUARD_MS,
  confirmPressedFromGamepad,
  connectedGamepads,
  exitComboPressedFromGamepad,
  isPartialExitFallbackFromGamepad,
} from './gamepad';

export interface ConfirmInputOptions {
  /** Eingabe aktiv? */
  enabled?: boolean;
  /** Muss ein beim Mount bereits gedrückter Arcade-Button erst losgelassen werden? Default: `false`. */
  requireReleaseOnMount?: boolean;
  /** Tastatur-Events auf interaktiven Elementen (Button, Summary, Link, Formularfeld) ignorieren? Default: `false`. */
  ignoreInteractiveTargets?: boolean;
}

function readGamepadConfirm(): {
  anyExitCombo: boolean;
  isPressed: boolean;
  needsGuard: boolean;
} {
  const gamepads = connectedGamepads();
  if (gamepads.some(exitComboPressedFromGamepad)) {
    return { anyExitCombo: true, isPressed: false, needsGuard: false };
  }
  for (const gp of gamepads) {
    if (confirmPressedFromGamepad(gp)) {
      return { anyExitCombo: false, isPressed: true, needsGuard: isPartialExitFallbackFromGamepad(gp) };
    }
  }
  return { anyExitCombo: false, isPressed: false, needsGuard: false };
}

export function useConfirmInput(
  onConfirm: () => void,
  {
    enabled = true,
    requireReleaseOnMount = false,
    ignoreInteractiveTargets = false,
  }: ConfirmInputOptions = {},
): void {
  const enabledRef = useRef(enabled);
  const onConfirmRef = useRef(onConfirm);
  const requireReleaseOnMountRef = useRef(requireReleaseOnMount);
  const ignoreInteractiveTargetsRef = useRef(ignoreInteractiveTargets);
  const wasPressed = useRef(false);
  const pendingSinceRef = useRef<number | null>(null);

  useEffect(() => {
    requireReleaseOnMountRef.current = requireReleaseOnMount;
    ignoreInteractiveTargetsRef.current = ignoreInteractiveTargets;
  }, [requireReleaseOnMount, ignoreInteractiveTargets]);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      wasPressed.current = false;
      pendingSinceRef.current = null;
    }
  }, [enabled]);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  useEffect(() => {
    if (requireReleaseOnMountRef.current) {
      wasPressed.current = readGamepadConfirm().isPressed;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current || e.repeat) return;
      if (
        ignoreInteractiveTargetsRef.current &&
        e.target instanceof Element &&
        e.target.closest('button, summary, a, input, textarea, select') !== null
      ) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        onConfirmRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { passive: false });

    let active = true;
    let exitLatched = false;
    let rafId = 0;

    const poll = () => {
      if (!active) return;

      const { anyExitCombo, isPressed, needsGuard } = readGamepadConfirm();
      if (anyExitCombo) {
        exitLatched = true;
        pendingSinceRef.current = null;
        wasPressed.current = false;
        rafId = requestAnimationFrame(poll);
        return;
      }

      if (exitLatched) {
        if (!isPressed) exitLatched = false;
        wasPressed.current = isPressed;
        rafId = requestAnimationFrame(poll);
        return;
      }

      const now = performance.now();
      const pendingSince = pendingSinceRef.current;
      if (pendingSince !== null && (!isPressed || now - pendingSince >= EXIT_COMBO_GUARD_MS)) {
        pendingSinceRef.current = null;
        if (enabledRef.current) onConfirmRef.current();
      }

      const isRisingEdge = isPressed && !wasPressed.current;
      wasPressed.current = isPressed;

      if (enabledRef.current && isRisingEdge) {
        if (needsGuard) {
          pendingSinceRef.current = now;
        } else {
          onConfirmRef.current();
        }
      }

      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);

    return () => {
      active = false;
      pendingSinceRef.current = null;
      window.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(rafId);
    };
  }, []);
}
