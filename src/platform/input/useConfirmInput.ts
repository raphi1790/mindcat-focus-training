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
  hasEditableFocus,
  hasInteractiveFocus,
  hasOpenDialog,
  isEditableElement,
  isGlobalShortcutBlocked,
  isInteractiveElement,
} from './focusGuard';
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
  /**
   * Blockiert Confirm-Shortcuts (Tastatur & Gamepad), solange ein Modal-Dialog
   * (`role="dialog"` / `role="alertdialog"`) geöffnet ist. Default `false`,
   * damit bestehende Dialog-Komponenten (z. B. `ExerciseCompletionModal`) weiterarbeiten.
   */
  ignoreWhenDialogOpen?: boolean;
  /**
   * Fordert beim Mount bzw. beim erneuten Aktivieren (`enabled: false → true`),
   * dass ein bereits gedrückt gehaltener Gamepad-Button zuerst losgelassen wird,
   * bevor ein Confirm ausgelöst werden kann (verhindert versehentlichen Neustart).
   */
  requireReleaseOnEnable?: boolean;
  /**
   * Überspringt Tastatur-Confirm (`Enter`/`Space`), wenn ein natives/ARIA-Bedienelement
   * (z. B. `<button>`, `<summary>`, `<a href>`, `[role="tab"]`) fokussiert ist, damit
   * dessen eigene Aktivierung nicht abgefangen wird. Gamepad-Confirm bleibt weiterhin aktiv.
   */
  ignoreInteractiveElements?: boolean;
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
    ignoreWhenDialogOpen = false,
    requireReleaseOnEnable = false,
    ignoreInteractiveElements = false,
  }: ConfirmInputOptions = {},
): void {
  const enabledRef = useRef(enabled);
  const onConfirmRef = useRef(onConfirm);
  const ignoreDialogsRef = useRef(ignoreWhenDialogOpen);
  const requireReleaseRef = useRef(requireReleaseOnEnable);
  const ignoreInteractiveRef = useRef(ignoreInteractiveElements);
  const waitForReleaseRef = useRef(requireReleaseOnEnable);
  const wasPressed = useRef(false);
  const pendingSinceRef = useRef<number | null>(null);

  useEffect(() => {
    ignoreDialogsRef.current = ignoreWhenDialogOpen;
    requireReleaseRef.current = requireReleaseOnEnable;
    ignoreInteractiveRef.current = ignoreInteractiveElements;
  }, [ignoreWhenDialogOpen, requireReleaseOnEnable, ignoreInteractiveElements]);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      wasPressed.current = false;
      pendingSinceRef.current = null;
      waitForReleaseRef.current = requireReleaseRef.current;
    }
  }, [enabled]);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current || e.repeat) return;
      if (isEditableElement(e.target) || hasEditableFocus()) return;
      if (ignoreDialogsRef.current && hasOpenDialog()) return;
      if (
        ignoreInteractiveRef.current &&
        (isInteractiveElement(e.target) || hasInteractiveFocus())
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

      if (exitLatched || waitForReleaseRef.current) {
        if (!isPressed) {
          exitLatched = false;
          waitForReleaseRef.current = false;
        }
        wasPressed.current = isPressed;
        rafId = requestAnimationFrame(poll);
        return;
      }

      if (isGlobalShortcutBlocked(null, ignoreDialogsRef.current)) {
        pendingSinceRef.current = null;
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
