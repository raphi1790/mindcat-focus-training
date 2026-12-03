import type { ChildProgress } from '../data/progress';

/** Kindgerecht-neutrale Kurzbeschreibung des Fortschritts für die Auswahl-Karte. */
export function progressLabel(progress: ChildProgress): string {
  if (progress.blockedUntilNextCalendarDay) {
    return 'Für heute geschafft — weiter geht es morgen!';
  }
  switch (progress.nextStep) {
    case 'baseline':
      return 'Eingangstest steht an';
    case 'training':
      return `Trainingstag ${progress.nextSessionDay} von 5`;
    case 'post':
      return 'Abschlusstest steht an';
    case 'done':
      return 'Programm abgeschlossen';
  }
}

/** Kompaktes deutsches Status-Label für die Fortschritts-Kopfzeile im Dashboard. */
export function nextStepLabel(progress: ChildProgress): string {
  if (progress.blockedUntilNextCalendarDay) {
    return 'Pause bis morgen';
  }
  switch (progress.nextStep) {
    case 'baseline':
      return 'Eingangstest';
    case 'training':
      return `Training (Tag ${progress.nextSessionDay}/5)`;
    case 'post':
      return 'Abschlusstest';
    case 'done':
      return 'Abgeschlossen';
  }
}
