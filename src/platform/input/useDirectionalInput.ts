/**
 * 8-Wege-Eingabe für Navigations-Übungen (Side, Chase, Maze, …).
 *
 * Tastatur (Pfeiltasten) + Gamepad/Arcade werden in einer rAF-Schleife
 * zusammengeführt; gehaltene Eingaben wiederholen sich im Abstand von
 * `repeatDelayMs`. Für RT-kritische Wahlreaktionen (ANT) stattdessen
 * useChoiceInput verwenden — dort zählt der Event-Zeitstempel.
 */
import { useEffect, useRef } from 'react';
import {
  hasEditableFocus,
  hasOpenDialog,
  isEditableElement,
  isGlobalShortcutBlocked,
} from './focusGuard';
import { connectedGamepads, directionFromGamepad, type Axis, type Direction } from './gamepad';

export interface DirectionalInputOptions {
  /** Eingabe aktiv? (z. B. false während Feedback-Animationen) */
  enabled?: boolean;
  /** Mindestabstand zwischen zwei Bewegungen bei gehaltener Eingabe. */
  repeatDelayMs?: number;
  /**
   * '4-way' verwirft Diagonalen (z. B. Maze — AP4/Befund E: ein leicht
   * schräg gehaltener Joystick soll keine Diagonalschritte in die Wand
   * erzeugen). Standard '8-way' (Side, Chase, Anticipation).
   */
  mode?: '4-way' | '8-way';
  /**
   * Blockiert Pfeiltasten/Gamepad-Navigation, solange ein Modal-Dialog
   * (`role="dialog"` / `role="alertdialog"`) geöffnet ist. Default `false`.
   */
  ignoreWhenDialogOpen?: boolean;
  /**
   * Ignoriert Arcade-Buttons 0–3 als horizontale Richtung (nur Stick + D-Pad).
   * Empfohlen in Menüs, in denen Buttons 0–3 gleichzeitig zum Bestätigen dienen.
   */
  ignoreActionButtons?: boolean;
}

const ARROW_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const;
type ArrowKey = (typeof ARROW_KEYS)[number];

/**
 * Reine Auflösung einer Rohrichtung nach Eingabemodus — von der rAF-Schleife
 * getrennt, damit die Diagonal-Filterung ohne DOM/rAF testbar ist.
 * Liefert `null`, wenn keine Bewegung ausgelöst werden soll (keine Eingabe,
 * oder Diagonale im '4-way'-Modus).
 */
export function resolveDirection(
  dx: number,
  dy: number,
  mode: '4-way' | '8-way' = '8-way',
): Direction | null {
  const sx = Math.sign(dx) as Axis;
  const sy = Math.sign(dy) as Axis;
  if (sx === 0 && sy === 0) return null;
  if (mode === '4-way' && sx !== 0 && sy !== 0) return null;
  return { dx: sx, dy: sy };
}

export function useDirectionalInput(
  onMove: (direction: Direction) => void,
  {
    enabled = true,
    repeatDelayMs = 200,
    mode = '8-way',
    ignoreWhenDialogOpen = false,
    ignoreActionButtons = false,
  }: DirectionalInputOptions = {},
): void {
  const keys = useRef<Record<ArrowKey, boolean>>({
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  });
  const lastMoveTime = useRef(0);
  const enabledRef = useRef(enabled);
  const ignoreDialogsRef = useRef(ignoreWhenDialogOpen);
  const onMoveRef = useRef(onMove);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    ignoreDialogsRef.current = ignoreWhenDialogOpen;
  }, [ignoreWhenDialogOpen]);

  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const isArrowKey = (key: string): key is ArrowKey =>
      (ARROW_KEYS as readonly string[]).includes(key);

    const resetKeys = () => {
      for (const key of ARROW_KEYS) {
        keys.current[key] = false;
      }
      lastMoveTime.current = 0;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current) return;
      if (isEditableElement(e.target) || hasEditableFocus()) return;
      if (ignoreDialogsRef.current && hasOpenDialog()) return;
      if (isArrowKey(e.key)) {
        e.preventDefault(); // Scrollen verhindern
        keys.current[e.key] = true;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (isArrowKey(e.key)) {
        keys.current[e.key] = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetKeys);
    document.addEventListener('visibilitychange', resetKeys);

    let rafId: number;
    const loop = (time: number) => {
      let dx = 0;
      let dy = 0;

      if (keys.current.ArrowUp) dy -= 1;
      if (keys.current.ArrowDown) dy += 1;
      if (keys.current.ArrowLeft) dx -= 1;
      if (keys.current.ArrowRight) dx += 1;

      for (const gp of connectedGamepads()) {
        const dir = directionFromGamepad(gp, undefined, !ignoreActionButtons);
        if (dir.dx !== 0) dx = dir.dx;
        if (dir.dy !== 0) dy = dir.dy;
      }

      const resolved = resolveDirection(dx, dy, mode);
      const blocked = isGlobalShortcutBlocked(null, ignoreDialogsRef.current);

      if (enabledRef.current && !blocked && resolved) {
        if (time - lastMoveTime.current > repeatDelayMs) {
          onMoveRef.current(resolved);
          lastMoveTime.current = time;
        }
      } else if (dx === 0 && dy === 0) {
        // Ohne Eingabe Timer zurücksetzen → nächster Tastendruck wirkt sofort
        lastMoveTime.current = 0;
      }

      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetKeys);
      document.removeEventListener('visibilitychange', resetKeys);
      cancelAnimationFrame(rafId);
      resetKeys();
    };
  }, [repeatDelayMs, mode, ignoreActionButtons]);
}
