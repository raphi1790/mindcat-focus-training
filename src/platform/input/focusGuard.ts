/**
 * Fokus- und Dialog-Schutz für globale Tastatur-/Arcade-Shortcuts.
 * Verhindert, dass Eingaben in Formularfeldern oder bei geöffnetem
 * Modal-Dialog versehentlich Dashboard-Aktionen auslösen.
 */

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object' || !('tagName' in target)) return false;
  const el = target as HTMLElement;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable === true;
}

const INTERACTIVE_SELECTOR =
  'button, a[href], summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"]';

export function isInteractiveElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object' || !('closest' in target)) return false;
  const el = target as Element;
  if (typeof el.closest !== 'function') return false;
  return el.closest(INTERACTIVE_SELECTOR) !== null;
}

export function hasInteractiveFocus(): boolean {
  return typeof document !== 'undefined' && isInteractiveElement(document.activeElement);
}

export function hasEditableFocus(): boolean {
  return typeof document !== 'undefined' && isEditableElement(document.activeElement);
}

export function hasOpenDialog(): boolean {
  if (typeof document === 'undefined') return false;
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
}

export function isGlobalShortcutBlocked(
  target: EventTarget | null,
  respectDialogs: boolean,
): boolean {
  if (isEditableElement(target) || hasEditableFocus()) return true;
  if (respectDialogs && hasOpenDialog()) return true;
  return false;
}
