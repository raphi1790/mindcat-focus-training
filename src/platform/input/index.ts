export {
  DEFAULT_DEADZONE,
  EXIT_COMBO_GUARD_MS,
  EXIT_FALLBACK_BUTTONS,
  EXIT_SYSTEM_BUTTONS,
  choiceFromGamepad,
  confirmPressedFromGamepad,
  connectedGamepads,
  directionFromGamepad,
  directionVectorFromGamepad,
  exitComboPressedFromGamepad,
  isPartialExitFallbackFromGamepad,
} from './gamepad';
export type { Axis, Choice, Direction, DirectionVector, GamepadLike } from './gamepad';
export {
  hasEditableFocus,
  hasInteractiveFocus,
  hasOpenDialog,
  isEditableElement,
  isGlobalShortcutBlocked,
  isInteractiveElement,
} from './focusGuard';
export { useDirectionalInput } from './useDirectionalInput';
export type { DirectionalInputOptions } from './useDirectionalInput';
export { useChoiceInput } from './useChoiceInput';
export type { ChoiceEvent, ChoiceInputOptions } from './useChoiceInput';
export { useConfirmInput } from './useConfirmInput';
export type { ConfirmInputOptions } from './useConfirmInput';
export { useHoldToExitInput } from './useHoldToExitInput';
export type { HoldToExitInputCallbacks, HoldToExitInputOptions } from './useHoldToExitInput';
export { moveSelection, useArraySelectInput } from './useArraySelectInput';
export type { ArraySelectInputOptions } from './useArraySelectInput';
export {
  clampDirectionVector,
  normalizeDirection,
  useContinuousDirection,
} from './useContinuousDirection';
export type { ContinuousDirection, ContinuousDirectionOptions } from './useContinuousDirection';
