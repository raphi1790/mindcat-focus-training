import { useCallback, useState } from 'react';
import { moveGridFocus } from '../children/gridNav';
import { isStudyMode } from '../data/progress';
import type { Child, ExerciseId } from '../data/schema';
import {
  isInteractiveElement,
  useConfirmInput,
  useDirectionalInput,
  type Direction,
} from '../platform/input';
import {
  CHILD_ANT_CATALOG_ENTRY,
  EXERCISE_CATALOG,
  NETWORK_META,
  formatProgressionSummary,
} from '../training/catalog';

const GRID_COLUMNS = 3;

interface StandaloneTestsTabProps {
  child: Child;
  exerciseSet: readonly ExerciseId[];
  startError: string | null;
  confirmEnabled?: boolean;
  onStartInterimAnt: () => void;
  onStartExercise: (id: ExerciseId) => void;
}

export default function StandaloneTestsTab({
  child,
  exerciseSet,
  startError,
  confirmEnabled = true,
  onStartInterimAnt,
  onStartExercise,
}: StandaloneTestsTabProps) {
  const studyMode = isStudyMode(child.studyGroup);
  const totalItems = 1 + exerciseSet.length;
  const [focusedIndex, setFocusedIndex] = useState(0);
  const clampedFocusedIndex = Math.min(focusedIndex, totalItems - 1);

  const handleMove = useCallback(
    (direction: Direction) => {
      // Fokus auf Sidebar- oder Kachel-Button lösen, damit nachfolgendes Enter
      // die per Pfeiltasten/Joystick markierte Kachel startet statt den alten Button.
      if (
        typeof document !== 'undefined' &&
        document.activeElement instanceof HTMLElement &&
        isInteractiveElement(document.activeElement)
      ) {
        document.activeElement.blur();
      }
      setFocusedIndex((current) => {
        const clamped = Math.min(current, totalItems - 1);
        return moveGridFocus(clamped, direction, totalItems, GRID_COLUMNS);
      });
    },
    [totalItems],
  );

  const handleConfirm = useCallback(() => {
    if (studyMode) return;
    if (clampedFocusedIndex === 0) {
      onStartInterimAnt();
      return;
    }
    const exerciseId = exerciseSet[clampedFocusedIndex - 1];
    if (exerciseId) onStartExercise(exerciseId);
  }, [studyMode, clampedFocusedIndex, exerciseSet, onStartInterimAnt, onStartExercise]);

  useDirectionalInput(handleMove, {
    enabled: !studyMode,
    ignoreWhenDialogOpen: true,
    ignoreActionButtons: true,
  });

  useConfirmInput(handleConfirm, {
    enabled: !studyMode && confirmEnabled,
    ignoreWhenDialogOpen: true,
    requireReleaseOnEnable: true,
    ignoreInteractiveElements: true,
  });

  if (studyMode) {
    const groupLabel =
      child.studyGroup === 'control' ? 'Studie — Kontrollgruppe' : 'Studie — Trainingsgruppe';
    return (
      <div
        role="status"
        className="bg-amber-50 border border-amber-200 rounded-2xl p-8 max-w-2xl space-y-3"
      >
        <div className="flex items-center gap-3 text-amber-900">
          <span className="text-3xl" aria-hidden="true">
            🔒
          </span>
          <h3 className="text-xl font-bold">Einzeltests im Studien-Modus gesperrt</h3>
        </div>
        <p className="text-sm text-amber-800 leading-relaxed">
          <strong>{child.displayName}</strong> ist als Studienkind ({groupLabel}) registriert.
          Freie Einzelübungen und Interim-ANT-Läufe sind gesperrt, um Übungs- und Retest-Effekte
          außerhalb des Rueda-Protokolls zu verhindern.
        </p>
        <p className="text-xs text-amber-700">
          Für Demos oder freies Üben kann in der Kinder-Verwaltung ein Profil im Modus „Freies
          Training (kein Studienprotokoll)&quot; angelegt werden.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {startError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium"
        >
          {startError}
        </div>
      )}

      <p className="text-sm text-slate-500 font-medium">
        Mit Pfeiltasten oder Joystick auswählen, mit Enter, Leertaste oder Arcade-Button starten.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Child ANT (sachliche Beschreibung ohne verspielte Overlays im Test) */}
        <article
          data-focused={clampedFocusedIndex === 0 ? 'true' : undefined}
          onMouseEnter={() => setFocusedIndex(0)}
          className={`bg-white p-7 rounded-2xl shadow-sm border flex flex-col transition-all ${
            clampedFocusedIndex === 0
              ? 'border-purple-500 ring-4 ring-purple-500 ring-offset-2 shadow-lg'
              : 'border-purple-100 hover:border-purple-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <span className="text-4xl" aria-hidden="true">
              {CHILD_ANT_CATALOG_ENTRY.icon}
            </span>
            <span className="px-2.5 py-1 rounded-full border text-[11px] font-bold bg-indigo-50 text-indigo-700 border-indigo-200">
              {CHILD_ANT_CATALOG_ENTRY.networkBadge}
            </span>
          </div>

          <h3 className="text-xl font-bold text-slate-800 mb-3">{CHILD_ANT_CATALOG_ENTRY.label}</h3>

          <div className="space-y-2.5 text-sm text-slate-600 flex-1 mb-4">
            <p>
              <strong className="text-slate-700">Was tun?</strong>{' '}
              {CHILD_ANT_CATALOG_ENTRY.childTask}
            </p>
            <p>
              <strong className="text-slate-700">Was bewirkt es?</strong>{' '}
              {CHILD_ANT_CATALOG_ENTRY.scienceSummary}
            </p>
            <p className="text-xs text-slate-500">
              Läuft hier als Interim-Messung (zählt nicht als Baseline/Post).
            </p>
          </div>

          <details className="mb-5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
            <summary className="px-3 py-2 font-semibold text-slate-700 cursor-pointer select-none">
              Ablauf &amp; Messzweck
            </summary>
            <div className="px-3 pb-2.5 pt-1 space-y-1.5 border-t border-slate-200/70">
              <p>
                <strong>Funktion:</strong> {CHILD_ANT_CATALOG_ENTRY.cognitiveFunction}
              </p>
              <p>{CHILD_ANT_CATALOG_ENTRY.assessmentNote}</p>
              <p>
                <strong>Steuerung:</strong> {CHILD_ANT_CATALOG_ENTRY.controlLabel}
              </p>
            </div>
          </details>

          <button
            type="button"
            onFocus={() => setFocusedIndex(0)}
            onClick={onStartInterimAnt}
            className="w-full bg-purple-600 text-white font-bold py-3 rounded-xl hover:bg-purple-700 transition-colors cursor-pointer"
          >
            Starten
          </button>
        </article>

        {/* Alle altersgerechten Rueda-Trainingsübungen */}
        {exerciseSet.map((id, idx) => {
          const tileIndex = idx + 1;
          const isFocused = clampedFocusedIndex === tileIndex;
          const entry = EXERCISE_CATALOG[id];
          const networkMeta = NETWORK_META[entry.network];

          return (
            <article
              key={id}
              data-focused={isFocused ? 'true' : undefined}
              onMouseEnter={() => setFocusedIndex(tileIndex)}
              className={`bg-white p-7 rounded-2xl shadow-sm border flex flex-col transition-all ${
                isFocused
                  ? 'border-purple-500 ring-4 ring-purple-500 ring-offset-2 shadow-lg'
                  : 'border-slate-100 hover:border-purple-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className="text-4xl" aria-hidden="true">
                  {entry.icon}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${networkMeta.toneClass}`}
                >
                  {entry.networkBadge}
                </span>
              </div>

              <h3 className="text-xl font-bold text-slate-800 mb-3">{entry.label}</h3>

              <div className="space-y-2.5 text-sm text-slate-600 flex-1 mb-4">
                <p>
                  <strong className="text-slate-700">Was tun?</strong> {entry.childTask}
                </p>
                <p>
                  <strong className="text-slate-700">Was bewirkt es?</strong> {entry.scienceSummary}
                </p>
              </div>

              <details className="mb-5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                <summary className="px-3 py-2 font-semibold text-slate-700 cursor-pointer select-none">
                  Level-Steigerung &amp; Alltag
                </summary>
                <div className="px-3 pb-2.5 pt-1 space-y-1.5 border-t border-slate-200/70">
                  <p>
                    <strong>Funktion:</strong> {entry.cognitiveFunction}
                  </p>
                  <p>
                    <strong>Alltagsbezug:</strong> {entry.everydayRelevance}
                  </p>
                  <p>
                    <strong>Steuerung:</strong> {entry.controlLabel}
                  </p>
                  <p className="text-slate-500">
                    <strong>Adaptives Level-System:</strong>{' '}
                    {formatProgressionSummary(entry.progression)}.{' '}
                    {entry.progression.harderByLevel}
                  </p>
                </div>
              </details>

              <button
                type="button"
                onFocus={() => setFocusedIndex(tileIndex)}
                onClick={() => onStartExercise(id)}
                className="w-full bg-green-500 text-white font-bold py-3 rounded-xl hover:bg-green-600 transition-colors cursor-pointer"
              >
                Starten
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
