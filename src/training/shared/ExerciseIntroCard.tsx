import type { ExerciseId } from '../../data/schema';
import { useConfirmInput } from '../../platform/input';
import { TrainingBackdrop } from '../../ui';
import { EXERCISE_CATALOG, NETWORK_META, formatProgressionSummary } from '../catalog';
import { ExerciseIntroScene } from './ExerciseIntroScene';

export interface ExerciseIntroCardProps {
  exerciseId: ExerciseId;
  /** Optionales Startlevel (z. B. bei Fortsetzung oder Carry-Over > 1). */
  startLevel?: number;
  /** Optionaler Hinweis im 5-Tage-Training (z. B. "Übung 2"). */
  sessionBadge?: string;
  onStart: () => void;
  onCancel?: () => void;
}

/**
 * Kindgerechte, grafisch unterstützte Startkarte vor Trial 1 jeder
 * Trainingsübung (Issue #87). Die eigentliche Übungskomponente wird erst nach
 * Bestätigung gemountet, sodass während der Erklärung keinerlei Spiel-Timer,
 * Countdowns oder `durationMs`-Stoppuhren laufen.
 *
 * Darf ausschließlich für Trainingsübungen genutzt werden — niemals in den
 * standardisierten Child-ANT-Testblöcken (`AGENTS.md` §2).
 */
export function ExerciseIntroCard({
  exerciseId,
  startLevel,
  sessionBadge,
  onStart,
  onCancel,
}: ExerciseIntroCardProps) {
  const entry = EXERCISE_CATALOG[exerciseId];
  const networkMeta = NETWORK_META[entry.network];

  useConfirmInput(onStart, { requireReleaseOnEnable: true, ignoreInteractiveElements: true });

  return (
    <TrainingBackdrop>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="exercise-intro-title"
        data-testid={`exercise-intro-${exerciseId}`}
        className="w-full max-w-2xl mx-4 my-4 max-h-[94vh] overflow-y-auto bg-white/95 backdrop-blur-sm rounded-3xl shadow-xl border border-white px-6 py-6 sm:px-8 sm:py-7 text-slate-800"
      >
        {/* Kopfzeile */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-4xl sm:text-5xl shrink-0" aria-hidden="true">
              {entry.icon}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                {sessionBadge && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-700">
                    {sessionBadge}
                  </span>
                )}
                {startLevel !== undefined && startLevel > 1 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                    Startet auf Level {startLevel}
                  </span>
                )}
              </div>
              <h2
                id="exercise-intro-title"
                className="text-2xl sm:text-3xl font-extrabold text-slate-800 leading-tight"
              >
                {entry.shortTitle}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{entry.label}</p>
            </div>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="shrink-0 text-xs font-semibold text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Zurück
            </button>
          )}
        </div>

        {/* Visuelle Mini-Szene */}
        <div className="w-full h-36 sm:h-40 mb-5 rounded-2xl overflow-hidden bg-slate-50 border border-slate-100 p-2">
          <ExerciseIntroScene exerciseId={exerciseId} />
        </div>

        {/* Kindgerechte Aufgabenbeschreibung */}
        <div className="mb-4 text-center sm:text-left">
          <p className="text-base sm:text-lg font-medium text-slate-700 leading-relaxed">
            {entry.childTask}
          </p>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span aria-hidden="true">✅</span>
              {entry.childGoal}
            </span>
            {entry.childAvoid && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <span aria-hidden="true">🚫</span>
                Vermeiden: {entry.childAvoid}
              </span>
            )}
          </div>
        </div>

        {/* Steuerungs-Badges (Tastatur + Arcade) */}
        <div
          className={`grid grid-cols-1 gap-2.5 mb-5 ${entry.controls.length > 1 ? 'sm:grid-cols-2' : ''}`}
        >
          {entry.controls.map((badge) => (
            <div
              key={badge.label}
              className="flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5"
            >
              <span className="text-2xl shrink-0" aria-hidden="true">
                {badge.icon}
              </span>
              <div className="min-w-0 text-xs leading-snug">
                <div className="font-bold text-slate-700">{badge.label}</div>
                <div className="text-slate-500">
                  <span className="font-medium text-slate-600">Tastatur:</span> {badge.keyboard}
                </div>
                <div className="text-slate-500">
                  <span className="font-medium text-slate-600">Arcade:</span> {badge.arcade}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Großer Start-Button */}
        <button
          type="button"
          onClick={onStart}
          className="w-full bg-purple-600 text-white font-extrabold py-4 rounded-2xl hover:bg-purple-700 active:scale-[0.99] transition-all text-xl sm:text-2xl shadow-md cursor-pointer"
        >
          Los geht&apos;s! 🚀
        </button>
        <p className="text-xs text-slate-400 text-center mt-2">
          Klick, Enter, Leertaste oder Arcade-Button drücken
        </p>

        {/* Kurzer Einklapp-Hinweis für Eltern / Betreuende */}
        <details className="mt-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-left">
          <summary className="px-4 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer flex items-center justify-between gap-2 select-none">
            <span>Info für Eltern &amp; Betreuende</span>
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${networkMeta.toneClass}`}
            >
              {entry.networkBadge}
            </span>
          </summary>
          <div className="px-4 pb-3 pt-1 text-xs text-slate-600 space-y-1.5 border-t border-slate-200/70">
            <p>
              <strong>Trainiert:</strong> {entry.cognitiveFunction}
            </p>
            <p>{entry.scienceSummary}</p>
            <p>
              <strong>Im Alltag:</strong> {entry.everydayRelevance}
            </p>
            <p className="text-slate-500">
              <strong>Steigerung:</strong> {formatProgressionSummary(entry.progression)}.{' '}
              {entry.progression.harderByLevel}
            </p>
          </div>
        </details>
      </div>
    </TrainingBackdrop>
  );
}
