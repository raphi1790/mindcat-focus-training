/**
 * Pure Gamepad-/Arcade-Auswertung — von den React-Hooks getrennt, damit die
 * Mapping-Logik ohne DOM testbar ist.
 *
 * Unterstützte Hardware (Scope-Entscheidung: Tastatur + Arcade):
 *  - Analog-Stick (Achsen 0/1) mit Deadzone
 *  - D-Pad (Standard-Mapping, Buttons 12–15)
 *  - Arcade-Buttons (Speedlink-Mapping):
 *      Buttons 1, 3 (links rund/dreieckig)  → LINKS
 *      Buttons 0, 2 (rechts rund/dreieckig) → RECHTS
 *  - Abbruch-Kombination (HoldToExit, 3 s halten):
 *      Primär: Dedizierte System-Buttons Select + Start (8 & 9) — komplett
 *      kollisionsfrei mit L/R und Confirm (empfohlen für Child ANT & Übungen).
 *      Fallback: Buttons 0 & 1 gleichzeitig für 2-Button-Arcade-Panels ohne
 *      System-Buttons; durch `EXIT_COMBO_GUARD_MS` vor Fehleingaben bei
 *      minimalem Tastendruck-Versatz geschützt.
 */

export type Axis = -1 | 0 | 1;

export interface Direction {
  dx: Axis;
  dy: Axis;
}

export type Choice = 'L' | 'R';

export const DEFAULT_DEADZONE = 0.3;

/** Dedizierte System-Buttons (Select/Back = 8, Start = 9) für kollisionsfreien Exit. */
export const EXIT_SYSTEM_BUTTONS = [8, 9] as const;
/** Legacy-Exit-Kombination (Buttons 0 & 1) für 2-Button-Arcade-Panels ohne System-Buttons. */
export const EXIT_FALLBACK_BUTTONS = [0, 1] as const;
/**
 * Kurzes Entprellfenster (ms, ~3 Frames bei 60 Hz) für Gamepad-Buttons 0 & 1,
 * damit ein leichter menschlicher Versatz beim gleichzeitigen Auslösen der
 * Legacy-Exit-Kombi keine falsche L/R- oder Confirm-Eingabe auslöst.
 * Tastatur-Events sowie Stick, D-Pad und Buttons 2 & 3 bleiben verzögerungsfrei;
 * der RT-Zeitstempel bewahrt stets den ersten Erkennungszeitpunkt.
 */
export const EXIT_COMBO_GUARD_MS = 50;

/** Minimale strukturelle Sicht auf ein Gamepad (erleichtert Tests). */
export interface GamepadLike {
  axes: ReadonlyArray<number>;
  buttons: ReadonlyArray<{ pressed: boolean }>;
}

const DPAD = { up: 12, down: 13, left: 14, right: 15 } as const;
const ARCADE_LEFT = [1, 3] as const;
const ARCADE_RIGHT = [0, 2] as const;
/**
 * "Bestätigen"-Eingabe für Menüs/Auswahl-Screens (z. B. Kinder-Auswahl).
 * Dort ist L/R-Semantik irrelevant, jeder Arcade-Button bestätigt.
 */
const ACTION_BUTTONS = [0, 1, 2, 3] as const;

function pressed(gp: GamepadLike, index: number): boolean {
  return gp.buttons[index]?.pressed === true;
}

/**
 * 8-Wege-Richtung aus einem Gamepad (für Navigations-Übungen).
 * Priorität: Analog-Stick → D-Pad → Arcade-Buttons (nur horizontal).
 * Bei aktiver Exit-Kombination neutral `{ dx: 0, dy: 0 }`.
 */
export function directionFromGamepad(
  gp: GamepadLike,
  deadzone: number = DEFAULT_DEADZONE,
): Direction {
  if (exitComboPressedFromGamepad(gp)) return { dx: 0, dy: 0 };

  let dx = 0;
  let dy = 0;

  const xAxis = gp.axes[0] ?? 0;
  const yAxis = gp.axes[1] ?? 0;
  if (xAxis < -deadzone) dx = -1;
  if (xAxis > deadzone) dx = 1;
  if (yAxis < -deadzone) dy = -1;
  if (yAxis > deadzone) dy = 1;

  if (pressed(gp, DPAD.up)) dy = -1;
  if (pressed(gp, DPAD.down)) dy = 1;
  if (pressed(gp, DPAD.left)) dx = -1;
  if (pressed(gp, DPAD.right)) dx = 1;

  if (ARCADE_LEFT.some((i) => pressed(gp, i))) dx = -1;
  if (ARCADE_RIGHT.some((i) => pressed(gp, i))) dx = 1;

  return { dx: Math.sign(dx) as Axis, dy: Math.sign(dy) as Axis };
}

/**
 * Binäre L/R-Wahl aus einem Gamepad (für den ANT).
 * Bei gleichzeitigem L+R (widersprüchlich) oder aktiver Exit-Kombi → null.
 */
export function choiceFromGamepad(
  gp: GamepadLike,
  deadzone: number = DEFAULT_DEADZONE,
): Choice | null {
  if (exitComboPressedFromGamepad(gp)) return null;

  const xAxis = gp.axes[0] ?? 0;
  const left =
    xAxis < -deadzone || pressed(gp, DPAD.left) || ARCADE_LEFT.some((i) => pressed(gp, i));
  const right =
    xAxis > deadzone || pressed(gp, DPAD.right) || ARCADE_RIGHT.some((i) => pressed(gp, i));

  if (left && right) return null;
  if (left) return 'L';
  if (right) return 'R';
  return null;
}

/**
 * Arcade-Abbruch (HoldToExit): dedizierte System-Buttons Select & Start (8 & 9)
 * oder Legacy-Kombination Buttons 0 & 1 gleichzeitig gedrückt.
 */
export function exitComboPressedFromGamepad(gp: GamepadLike): boolean {
  const systemCombo =
    pressed(gp, EXIT_SYSTEM_BUTTONS[0]) && pressed(gp, EXIT_SYSTEM_BUTTONS[1]);
  const fallbackCombo =
    pressed(gp, EXIT_FALLBACK_BUTTONS[0]) && pressed(gp, EXIT_FALLBACK_BUTTONS[1]);
  return systemCombo || fallbackCombo;
}

/**
 * True, wenn genau einer der Legacy-Exit-Buttons (0 oder 1) gedrückt ist.
 * Dient dem kurzen Chord-Guard in `useChoiceInput` / `useConfirmInput`.
 */
export function isPartialExitFallbackFromGamepad(gp: GamepadLike): boolean {
  return pressed(gp, EXIT_FALLBACK_BUTTONS[0]) !== pressed(gp, EXIT_FALLBACK_BUTTONS[1]);
}

/**
 * Bestätigen/Auswählen (für Navigations-Menüs & Farmer, nicht für den ANT).
 * Bei aktiver Exit-Kombination immer false, damit 0+1 kein Confirm auslöst.
 */
export function confirmPressedFromGamepad(gp: GamepadLike): boolean {
  if (exitComboPressedFromGamepad(gp)) return false;
  return ACTION_BUTTONS.some((i) => pressed(gp, i));
}

/** Alle verbundenen Gamepads (null-bereinigt); getrennt für Testbarkeit. */
export function connectedGamepads(): GamepadLike[] {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  return Array.from(navigator.getGamepads()).filter((gp): gp is Gamepad => gp !== null);
}
